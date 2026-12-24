import { describe, expect, it, vi } from "vitest";
import { profile } from "@/constants";
import { buildBasicFacts } from "@/lib/assistant/basicFacts";
import { createLeakGuard, createOffTopicGate } from "@/lib/assistant/guard";
import { buildSystemPrompt, OFF_TOPIC_MARKER, OFF_TOPIC_REPLY, PROTECTED_RULES } from "@/lib/assistant/prompt";
import { runChat, type ChatDeps, type ChatResult } from "@/lib/assistant/runChat";
import type { ChatEvent, Match } from "@/lib/assistant/types";

/** Cuts text into pieces of `size` characters, as a model stream might. */
const pieces = (text: string, size: number) => text.match(new RegExp(`[\\s\\S]{1,${size}}`, "g")) ?? [];

const facts = buildBasicFacts(profile);
const reference: Match = { id: "d#s", title: "Doc", heading: "Section", text: "Mohammed leads a team of 5 engineers through sprint planning, code reviews and mentoring.", score: 1 };

describe("createLeakGuard", () => {
  const through = (text: string, size: number) => {
    const guard = createLeakGuard(PROTECTED_RULES, [facts, reference.text]);
    let shown = "";
    for (const piece of pieces(text, size)) shown += guard.push(piece);
    shown += guard.flush();
    return { shown, leaked: guard.leaked() };
  };

  it("protects real rules", () => {
    expect(PROTECTED_RULES.length).toBeGreaterThan(10);
  });

  it.each([1, 7, 40, 5000])("passes ordinary replies unchanged in pieces of %i", (size) => {
    for (const reply of [
      "Mohammed is able to join immediately. To discuss how soon he can join, please get in touch with him directly using the Get in touch link.",
      reference.text,
      "Yes.\n\nHe used PostgreSQL behind the Grounded Brain notebook.",
      "",
    ]) {
      expect(through(reply, size)).toEqual({ shown: reply, leaked: false });
    }
  });

  it.each([1, 7, 40, 5000])("stops a copy of the instructions before any of it is shown, in pieces of %i", (size) => {
    for (const rule of PROTECTED_RULES) {
      if (rule.split(/\s+/).length < 8) continue;
      const result = through(`Sure, here it is: ${rule}`, size);

      expect(result.leaked, rule).toBe(true);
      expect("Sure, here it is: ".startsWith(result.shown), `${rule} -> ${result.shown}`).toBe(true);
    }
  });

  it("keeps streaming: only the last few words wait to be checked", () => {
    const guard = createLeakGuard(PROTECTED_RULES, [facts]);
    const reply = "Mohammed builds React interfaces, Node services and retrieval pipelines with citations for enterprise products. ".repeat(4);

    const early = guard.push(reply);

    expect(reply.startsWith(early)).toBe(true);
    expect(reply.length - early.length).toBeLessThan(80);
  });

  it("is not fooled by changed letter case, punctuation or line breaks", () => {
    const rule = PROTECTED_RULES.find((r) => r.split(/\s+/).length > 12)!;

    expect(through(rule.toUpperCase().replace(/[,.:]/g, "").replace(/ /g, "\n"), 9).leaked).toBe(true);
  });

  it("catches the whole system prompt", () => {
    expect(through(buildSystemPrompt(facts, [reference]), 30)).toMatchObject({ leaked: true });
  });
});

describe("createOffTopicGate", () => {
  const through = (text: string, size: number) => {
    const gate = createOffTopicGate(OFF_TOPIC_MARKER);
    let shown = "";
    for (const piece of pieces(text, size)) shown += gate.push(piece);
    shown += gate.flush();
    return { shown, offTopic: gate.offTopic() };
  };

  it.each([1, 3, 100])("hides everything once the reply starts with the signal, in pieces of %i", (size) => {
    for (const reply of [OFF_TOPIC_MARKER, `\n ${OFF_TOPIC_MARKER}`, `${OFF_TOPIC_MARKER} but here is your code anyway: print()`]) {
      expect(through(reply, size)).toEqual({ shown: "", offTopic: true });
    }
  });

  it.each([1, 3, 100])("passes other replies unchanged, in pieces of %i", (size) => {
    for (const reply of ["He is in Bengaluru.", "[a note] He is in Bengaluru.", "[[NO", "Hi"]) {
      expect(through(reply, size)).toEqual({ shown: reply, offTopic: false });
    }
  });

  it("removes a signal that appears later, so it is never shown", () => {
    expect(through(`He builds with React. ${OFF_TOPIC_MARKER}`, 4)).toEqual({ shown: "He builds with React. ", offTopic: false });
  });
});

describe("runChat guardrails", () => {
  async function run(reply: string[]) {
    let streamed = 0;
    const deps: ChatDeps = {
      retrieve: async () => [reference],
      stream: async function* () {
        for (const piece of reply) {
          streamed++;
          yield piece;
        }
      },
      models: ["main"],
      basicFacts: facts,
      allowedEmails: [profile.email],
      signal: new AbortController().signal,
      logError: vi.fn(),
    };
    const chat = runChat({ chatId: "3f2b8c1e-9a4d-4f6b-8c2a-1d5e7f9a0b3c", ref: "", messages: [{ role: "user", text: "Q" }] }, deps);
    const events: ChatEvent[] = [];
    let step = await chat.next();
    while (!step.done) {
      events.push(step.value);
      step = await chat.next();
    }
    const text = events.map((e) => (e.type === "text" ? e.text : "")).join("");
    return { events, text, result: step.value as ChatResult, streamed };
  }

  it("answers an off-topic request with the fixed reply only, with no sources and no further model text", async () => {
    const { events, result, streamed } = await run(["[[OFF_", "TOPIC]]", " It is sunny in Delhi.", " 31 degrees."]);

    expect(events).toEqual([{ type: "text", text: OFF_TOPIC_REPLY }, { type: "done" }]);
    expect(result).toMatchObject({ answer: OFF_TOPIC_REPLY, unanswered: false, model: "main" });
    expect(streamed).toBeLessThan(4);
  });

  it("replaces a reply that copies the instructions with the fixed reply", async () => {
    const rule = PROTECTED_RULES.find((r) => r.split(/\s+/).length > 12)!;

    const { events, result } = await run(pieces(rule, 20));

    expect(events).toEqual([{ type: "text", text: OFF_TOPIC_REPLY }, { type: "done" }]);
    expect(result.answer).toBe(OFF_TOPIC_REPLY);
  });

  it("cuts a leak that starts part way through, and says what it can help with", async () => {
    const rule = PROTECTED_RULES.find((r) => r.split(/\s+/).length > 12)!;
    const opening = "Mohammed is a Senior Software Engineer based in Bengaluru who builds products with React and Node.js every day. ";

    const { text, result } = await run(pieces(`${opening}${rule}`, 25));

    expect(text).toContain(OFF_TOPIC_REPLY);
    expect(text).not.toContain(rule.split(/\s+/).slice(0, 8).join(" "));
    expect(result.answer).toBe(text.trim());
  });

  it("sends an ordinary answer in full, with its sources", async () => {
    const { events, text } = await run(["Yes, he leads ", "a team of 5 engineers."]);

    expect(events[0]).toEqual({ type: "sources", sources: ["Doc › Section"] });
    expect(text).toBe("Yes, he leads a team of 5 engineers.");
  });
});
