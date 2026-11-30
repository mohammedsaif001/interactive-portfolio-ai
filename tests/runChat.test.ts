import { describe, expect, it, vi } from "vitest";
import { EMAIL_PLACEHOLDER, PHONE_PLACEHOLDER } from "@/lib/assistant/placeholders";
import { NO_INFO_MARKER } from "@/lib/assistant/prompt";
import { NO_INFO_REPLY, runChat, type ChatDeps, type ChatResult } from "@/lib/assistant/runChat";
import type { ChatEvent, ChatRequest, ChatTurn, Match } from "@/lib/assistant/types";

const match = (id: string, heading: string): Match => ({ id, title: "Doc", heading, text: `text ${id}`, score: 1 });

const request = (...texts: string[]): ChatRequest => ({
  chatId: "3f2b8c1e-9a4d-4f6b-8c2a-1d5e7f9a0b3c",
  ref: "",
  messages: texts.map((text, i) => ({ role: i % 2 ? "assistant" : "user", text }) as ChatTurn),
});

type Script = (string | Error)[];

function fakeDeps(scripts: Record<string, Script>, overrides: Partial<ChatDeps> = {}) {
  const stream = vi.fn<ChatDeps["stream"]>(async function* (model) {
    for (const step of scripts[model]) {
      if (step instanceof Error) throw step;
      yield step;
    }
  });
  return {
    retrieve: vi.fn(async () => [match("a#1", "One"), match("a#2", "Two"), match("a#2b", "Two")]),
    models: ["main", "backup"],
    basicFacts: "FACTS_BLOCK",
    allowedEmails: ["me@mohammed.test"],
    signal: new AbortController().signal,
    logError: vi.fn(),
    ...overrides,
    // Kept last so that its mock type is not widened.
    stream,
  } satisfies ChatDeps;
}

async function run(chat: ChatRequest, deps: ChatDeps) {
  const generator = runChat(chat, deps);
  const events: ChatEvent[] = [];
  let step = await generator.next();
  while (!step.done) {
    events.push(step.value);
    step = await generator.next();
  }
  const text = events.map((e) => (e.type === "text" ? e.text : "")).join("");
  return { events, text, types: events.map((e) => e.type), result: step.value as ChatResult };
}

/** The leak guard can split text differently, so neighbouring events of one type count once. */
const inOrder = (types: string[]) => types.filter((type, i) => type !== types[i - 1]);

describe("runChat", () => {
  it("streams a reply with unique sources first and done last", async () => {
    const { events, types, result } = await run(request("What is it?"), fakeDeps({ main: ["It ", "works."] }));

    expect(inOrder(types)).toEqual(["sources", "text", "done"]);
    expect(events.map((e) => (e.type === "text" ? e.text : "")).join("")).toBe("It works.");
    expect(events[0]).toEqual({ type: "sources", sources: ["Doc › One", "Doc › Two"] });
    expect(result).toEqual({
      question: "What is it?",
      answer: "It works.",
      model: "main",
      chunkIds: ["a#1", "a#2", "a#2b"],
      unanswered: false,
    });
  });

  it("masks every turn before search and the model, keeping Mohammed's email", async () => {
    const deps = fakeDeps({ main: ["Ok"] });

    const { result } = await run(
      request("I am a@b.com", "Call +91 98765 43210", "Is me@mohammed.test right? Mine: c@d.com"),
      deps,
    );

    const masked = [
      { role: "user", text: `I am ${EMAIL_PLACEHOLDER}` },
      { role: "assistant", text: `Call ${PHONE_PLACEHOLDER}` },
      { role: "user", text: `Is me@mohammed.test right? Mine: ${EMAIL_PLACEHOLDER}` },
    ];
    expect(deps.retrieve).toHaveBeenCalledWith(masked);
    expect(deps.stream.mock.calls[0][2]).toEqual(masked);
    expect(result.question).toBe(masked[2].text);
  });

  it("puts the basic facts and retrieved text in the prompt", async () => {
    const deps = fakeDeps({ main: ["Ok"] });

    await run(request("Hi"), deps);

    expect(deps.stream.mock.calls[0][1]).toContain("FACTS_BLOCK");
    expect(deps.stream.mock.calls[0][1]).toContain("text a#1");
  });

  it("still answers when retrieval fails", async () => {
    const deps = fakeDeps(
      { main: ["Basic answer"] },
      { retrieve: vi.fn(async () => Promise.reject(Object.assign(new Error("secret detail"), { status: 401 }))) },
    );

    const { types, text, result } = await run(request("Where is he based?"), deps);

    expect(types).toEqual(["text", "done"]);
    expect(text).toBe("Basic answer");
    expect(result.chunkIds).toEqual([]);
    expect(deps.stream.mock.calls[0][1]).toContain("temporarily unavailable");
    expect(deps.logError).toHaveBeenCalledWith("retrieval", expect.anything());
  });

  it("gives up on a retrieval that hangs", async () => {
    const deps = fakeDeps({ main: ["Basic answer"] }, { retrieve: () => new Promise<Match[]>(() => {}), retrievalTimeoutMs: 20 });

    const { text } = await run(request("Hi"), deps);

    expect(text).toBe("Basic answer");
    expect(deps.stream.mock.calls[0][1]).toContain("temporarily unavailable");
  });

  it("uses the backup model and records it", async () => {
    const { text, result } = await run(request("Hi"), fakeDeps({ main: [new Error("busy")], backup: ["From backup"] }));

    expect(text).toBe("From backup");
    expect(result.model).toBe("backup");
  });

  it("reports the assistant unavailable when all models fail, with no error details", async () => {
    const deps = fakeDeps({ main: [new Error("secret detail")], backup: [new Error("secret detail")] });

    const { events, result } = await run(request("Hi"), deps);

    expect(events).toEqual([{ type: "unavailable", reason: "ai" }]);
    expect(JSON.stringify(events)).not.toContain("secret");
    expect(result).toMatchObject({ answer: "", model: null, unanswered: false });
    expect(deps.logError).toHaveBeenCalledWith("model", expect.anything());
  });

  it("reports an interruption after some text, keeping it and not switching models", async () => {
    const deps = fakeDeps({ main: ["Partial reply", new Error("broke")], backup: ["no"] });

    const { types, text, result } = await run(request("Hi"), deps);

    expect(inOrder(types)).toEqual(["sources", "text", "interrupted"]);
    expect(text).toBe("Partial reply");
    expect(result).toMatchObject({ answer: "Partial reply", model: "main" });
    expect(deps.stream).toHaveBeenCalledTimes(1);
  });

  it("calls it unavailable if the reply broke before anything was shown", async () => {
    const { events } = await run(request("Hi"), fakeDeps({ main: ["[[NO", new Error("broke")] }));

    expect(events.at(-1)).toEqual({ type: "unavailable", reason: "ai" });
    expect(events.some((e) => e.type === "text")).toBe(false);
  });

  it("hides the marker and flags the question as unanswered", async () => {
    const [a, b] = [NO_INFO_MARKER.slice(0, 4), NO_INFO_MARKER.slice(4)];

    const { text, result } = await run(request("Salary?"), fakeDeps({ main: [`I don't have that. ${a}`, b] }));

    expect(text).toBe("I don't have that. ");
    expect(result).toMatchObject({ answer: "I don't have that.", unanswered: true });
  });

  it("never shows an empty reply when the model sends only the marker", async () => {
    const { types, text, result } = await run(request("?"), fakeDeps({ main: [NO_INFO_MARKER] }));

    expect(text).toBe(NO_INFO_REPLY);
    expect(types.at(-1)).toBe("done");
    expect(result).toMatchObject({ answer: NO_INFO_REPLY, unanswered: true });
  });

  it("stops quietly when the visitor disconnects", async () => {
    const controller = new AbortController();
    const deps = fakeDeps({}, { signal: controller.signal });
    deps.stream.mockImplementation(async function* () {
      yield "Part";
      controller.abort();
      throw new DOMException("aborted", "AbortError");
    });

    const { types, result } = await run(request("Hi"), deps);

    expect(types).toEqual(["sources", "text"]);
    expect(result.answer).toBe("Part");
    expect(deps.logError).not.toHaveBeenCalled();
  });

  it("does not call the model if the visitor left during retrieval", async () => {
    const controller = new AbortController();
    const deps = fakeDeps(
      { main: ["no"] },
      { signal: controller.signal, retrieve: vi.fn(async () => (controller.abort(), [])) },
    );

    const { events } = await run(request("Hi"), deps);

    expect(events).toEqual([]);
    expect(deps.stream).not.toHaveBeenCalled();
  });
});
