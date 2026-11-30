import { describe, expect, it, vi } from "vitest";
import { createId, readChatEvents, sendChat, toRequestTurns } from "@/lib/assistant/clientChat";
import { MAX_HISTORY_TURNS } from "@/lib/assistant/config";
import { parseChatRequest } from "@/lib/assistant/validate";
import type { ChatEvent, ChatTurn } from "@/lib/assistant/types";

/** A stream that delivers the given text in pieces of `size` bytes. */
function byteStream(text: string, size: number, failAtEnd = false) {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at < bytes.length) controller.enqueue(bytes.slice(at, (at += size)));
      else if (failAtEnd) controller.error(new Error("connection lost"));
      else controller.close();
    },
  });
}

const lines = (...events: ChatEvent[]) => events.map((e) => `${JSON.stringify(e)}\n`).join("");

async function all(stream: ReadableStream<Uint8Array>) {
  const events: ChatEvent[] = [];
  for await (const event of readChatEvents(stream)) events.push(event);
  return events;
}

describe("readChatEvents", () => {
  const events: ChatEvent[] = [{ type: "text", text: "Bengaluru › ✓\nsecond line" }, { type: "done" }];

  it.each([1, 2, 3, 7, 1000])("reads lines split into %i-byte pieces", async (size) => {
    expect(await all(byteStream(lines(...events), size))).toEqual(events);
  });

  it("reads a last line without a newline and skips blank lines", async () => {
    expect(await all(byteStream(`\n${lines(events[0])}\n{"type":"done"}`, 5))).toEqual(events);
  });
});

describe("createId", () => {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it("uses randomUUID when available", () => {
    expect(createId({ randomUUID: () => "a-b-c-d-e", getRandomValues: crypto.getRandomValues.bind(crypto) })).toBe("a-b-c-d-e");
  });

  it("makes a valid, different UUID without randomUUID, as on plain HTTP", () => {
    const insecure = { getRandomValues: crypto.getRandomValues.bind(crypto) };

    const ids = Array.from({ length: 50 }, () => createId(insecure));

    expect(ids.every((id) => uuid.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(50);
  });

  it("makes an ID the server accepts even from all-zero or all-one bytes", () => {
    for (const byte of [0, 255]) {
      const id = createId({ getRandomValues: <T extends ArrayBufferView | null>(a: T) => ((a as unknown as Uint8Array).fill(byte), a) });

      expect(id).toMatch(uuid);
      expect(parseChatRequest({ chatId: id, ref: "", messages: [{ role: "user", text: "Hi" }] }).ok).toBe(true);
    }
  });
});

describe("toRequestTurns", () => {
  it("sends only role and text, for the new message and recent history", () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: `m${i}`, time: "1:00" }) as const);

    const turns = toRequestTurns([...items]);

    expect(turns).toHaveLength(MAX_HISTORY_TURNS + 1);
    expect(turns.at(-1)).toEqual({ role: "assistant", text: "m29" });
  });

  it("leaves out empty replies", () => {
    expect(toRequestTurns([{ role: "assistant", text: " " }, { role: "user", text: "Hi" }])).toEqual([{ role: "user", text: "Hi" }]);
  });
});

const turns: ChatTurn[] = [{ role: "user", text: "Hi" }];
const meta = { chatId: "3f2b8c1e-9a4d-4f6b-8c2a-1d5e7f9a0b3c", ref: "acme" };
const reply = (body: ReadableStream<Uint8Array>, status = 200) => vi.fn(async () => new Response(body, { status }));

async function send(fetchFn: typeof fetch) {
  let text = "";
  const outcome = await sendChat({ ...meta, messages: turns }, (piece) => (text += piece), { fetch: fetchFn });
  return { outcome, text };
}

describe("sendChat", () => {
  it("posts the request and passes text on as it arrives", async () => {
    const fetchFn = reply(
      byteStream(lines({ type: "sources", sources: ["a"] }, { type: "text", text: "Hel" }, { type: "text", text: "lo" }, { type: "done" }), 4),
    );

    expect(await send(fetchFn)).toEqual({ outcome: { type: "done" }, text: "Hello" });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/chat");
    expect(JSON.parse(init.body as string)).toEqual({ ...meta, messages: turns });
  });

  it("passes on the searched sections, apart from the reply text", async () => {
    const onSources = vi.fn();
    const body = byteStream(lines({ type: "sources", sources: ["Doc › One", "Doc › Two"] }, { type: "text", text: "Hi" }, { type: "done" }), 9);
    let text = "";

    await sendChat({ ...meta, messages: turns }, (piece) => (text += piece), { fetch: reply(body), onSources });

    expect(onSources).toHaveBeenCalledExactlyOnceWith(["Doc › One", "Doc › Two"]);
    expect(text).toBe("Hi");
  });

  it("lets a finished stream close by itself instead of aborting the request", async () => {
    const cancel = vi.fn();
    const pieces = [lines({ type: "text", text: "Hi" }, { type: "done" })];
    // The server closes the stream a moment after the last event.
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const piece = pieces.shift();
        if (piece) return controller.enqueue(new TextEncoder().encode(piece));
        await new Promise((resolve) => setTimeout(resolve, 5));
        controller.close();
      },
      cancel,
    });

    expect(await send(reply(body))).toEqual({ outcome: { type: "done" }, text: "Hi" });
    expect(cancel).not.toHaveBeenCalled();
  });

  it("still reports done if the connection drops after the last event", async () => {
    expect((await send(reply(byteStream(lines({ type: "text", text: "Hi" }, { type: "done" }), 100, true)))).outcome).toEqual({ type: "done" });
  });

  it("reports why the assistant is unavailable", async () => {
    const { outcome } = await send(reply(byteStream(lines({ type: "unavailable", reason: "limit" }), 100)));

    expect(outcome).toEqual({ type: "unavailable", reason: "limit" });
  });

  it.each([
    ["the server says so", byteStream(lines({ type: "text", text: "Part" }, { type: "interrupted" }), 100)],
    ["the stream ends early", byteStream(lines({ type: "text", text: "Part" }), 100)],
    ["the connection drops", byteStream(lines({ type: "text", text: "Part" }), 100, true)],
    ["a line is cut off", byteStream(`${lines({ type: "text", text: "Part" })}{"type":"te`, 100)],
  ])("keeps partial text and reports an interruption when %s", async (_name, body) => {
    expect(await send(reply(body))).toEqual({ outcome: { type: "interrupted" }, text: "Part" });
  });

  it("reports a too long message", async () => {
    const { outcome } = await send(reply(byteStream('{"error":"too_long"}', 100), 413));

    expect(outcome).toEqual({ type: "too_long" });
  });

  it.each([
    ["the request fails", vi.fn(async () => Promise.reject(new TypeError("offline")))],
    ["the server returns an error", reply(byteStream("oops", 100), 500)],
    ["nothing arrives", reply(byteStream("", 100))],
    ["the response is not the chat stream", reply(byteStream("<html>", 100))],
  ])("reports a network error when %s", async (_name, fetchFn) => {
    expect((await send(fetchFn as typeof fetch)).outcome).toEqual({ type: "network" });
  });
});
