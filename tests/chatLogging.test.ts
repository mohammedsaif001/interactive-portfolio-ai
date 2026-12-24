import { describe, expect, it, vi } from "vitest";
import { handleChat, type ChatHandlerDeps } from "@/lib/assistant/chatHandler";
import { decodeCity, type ChatLog } from "@/lib/assistant/chatLog";
import { EMAIL_PLACEHOLDER } from "@/lib/assistant/placeholders";
import { runChat, type ChatDeps } from "@/lib/assistant/runChat";

const chatId = "3f2b8c1e-9a4d-4f6b-8c2a-1d5e7f9a0b3c";
const headers = { "x-vercel-ip-country": "IN", "x-vercel-ip-city": "S%C3%A3o%20Paulo" };

function setup(options: { stream?: ChatDeps["stream"]; save?: (log: ChatLog) => Promise<void>; blocked?: boolean } = {}) {
  const tasks: (() => Promise<void>)[] = [];
  const save = vi.fn(options.save ?? (async () => {}));
  const logError = vi.fn();
  const stream: ChatDeps["stream"] =
    options.stream ??
    async function* () {
      yield "He works ";
      yield "in Bengaluru.";
    };
  const deps: ChatHandlerDeps = {
    gate: async () => (options.blocked ? "limit" : null),
    run: (chat, signal) =>
      runChat(chat, {
        retrieve: async () => [{ id: "experience#overview", title: "Experience", heading: "Overview", text: "t", score: 1 }],
        stream,
        models: ["main-model"],
        basicFacts: "",
        allowedEmails: [],
        signal,
        logError,
      }),
    record: { after: (task) => void tasks.push(task), save, logError },
  };
  const send = (text: string) =>
    handleChat(
      new Request("http://test/api/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({ chatId, ref: "acme-1", messages: [{ role: "user", text }] }),
      }),
      deps,
    );
  /** What after() would run once the response is finished. */
  const runTasks = () => Promise.all(tasks.map((task) => task()));
  return { send, runTasks, tasks, save, logError };
}

describe("chat logging", () => {
  it("saves the masked question, the answer and how it was made, after the response", async () => {
    const chat = setup();
    const response = await chat.send("Reach me at recruiter@acme.com. Where is he?");
    await response.text();
    expect(chat.save).not.toHaveBeenCalled();

    await chat.runTasks();

    expect(chat.save).toHaveBeenCalledExactlyOnceWith({
      chatId,
      ref: "acme-1",
      country: "IN",
      city: "São Paulo",
      question: `Reach me at ${EMAIL_PLACEHOLDER}. Where is he?`,
      answer: "He works in Bengaluru.",
      model: "main-model",
      chunkIds: ["experience#overview"],
      unanswered: false,
    });
  });

  it("saves a partial answer when the reply breaks part way", async () => {
    const chat = setup({
      stream: async function* () {
        yield "He works ";
        throw new Error("broke");
      },
    });

    await (await chat.send("Where is he?")).text();
    await chat.runTasks();

    expect(chat.save.mock.calls[0][0]).toMatchObject({ answer: "He works", model: "main-model" });
  });

  it("saves what it has when the visitor leaves part way", async () => {
    const chat = setup();
    const reader = (await chat.send("Where is he?")).body!.getReader();
    await reader.read();
    const finished = chat.runTasks();
    await reader.cancel();
    await finished;

    expect(chat.save).toHaveBeenCalledOnce();
    expect(chat.save.mock.calls[0][0].question).toBe("Where is he?");
  });

  it("still replies when saving fails, and logs no message text", async () => {
    const chat = setup({ save: async () => Promise.reject(new Error("db down")) });

    const reply = await (await chat.send("Where is he?")).text();
    await expect(chat.runTasks()).resolves.toBeDefined();

    expect(reply).toContain('"done"');
    expect(chat.logError).toHaveBeenCalledWith("chat log", expect.any(Error));
    expect(JSON.stringify(chat.logError.mock.calls)).not.toContain("Where is he?");
  });

  it("never leaves the saving task waiting when the chat itself throws", async () => {
    const chat = setup();
    const broken = await handleChat(
      new Request("http://test/api/chat", {
        method: "POST",
        body: JSON.stringify({ chatId, ref: "", messages: [{ role: "user", text: "Hi" }] }),
      }),
      {
        gate: async () => null,
        run: async function* () {
          throw new Error("unexpected");
        },
        record: { after: (task) => void chat.tasks.push(task), save: chat.save, logError: chat.logError },
      },
    );

    await broken.text();
    await chat.runTasks();

    expect(chat.save).not.toHaveBeenCalled();
  });

  it("logs nothing for a blocked chat", async () => {
    const chat = setup({ blocked: true });

    await (await chat.send("Where is he?")).text();

    expect(chat.tasks).toHaveLength(0);
    expect(chat.save).not.toHaveBeenCalled();
  });
});

describe("decodeCity", () => {
  it("decodes the header and survives a badly encoded one", () => {
    expect(decodeCity("S%C3%A3o%20Paulo")).toBe("São Paulo");
    expect(decodeCity("Bengaluru")).toBe("Bengaluru");
    expect(decodeCity("100%")).toBe("100%");
    expect(decodeCity(null)).toBe("");
  });

  it("removes control characters and limits the length", () => {
    expect(decodeCity("A%00B%0AC")).toBe("A B C");
    expect(decodeCity("x".repeat(500))).toHaveLength(100);
  });
});
