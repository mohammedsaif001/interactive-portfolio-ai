import { describe, expect, it, vi } from "vitest";
import { ndjsonResponse, readBody } from "@/lib/assistant/http";
import type { ChatEvent } from "@/lib/assistant/types";

const post = (body: BodyInit, headers?: HeadersInit) => new Request("http://test/api", { method: "POST", body, headers });

describe("readBody", () => {
  it("returns a body within the limit", async () => {
    expect(await readBody(post("héllo"), 100)).toBe("héllo");
  });

  it("rejects a declared size over the limit without reading", async () => {
    expect(await readBody(post("x", { "content-length": "101" }), 100)).toBeNull();
  });

  it("counts bytes while reading, whatever the header says", async () => {
    const chunks = new ReadableStream({
      start(controller) {
        for (let i = 0; i < 20; i++) controller.enqueue(new TextEncoder().encode("éééé"));
        controller.close();
      },
    });
    const request = new Request("http://test/api", { method: "POST", body: chunks, duplex: "half" } as RequestInit);

    expect(await readBody(request, 100)).toBeNull();
  });

  it("handles an empty body", async () => {
    expect(await readBody(new Request("http://test/api", { method: "POST" }), 100)).toBe("");
  });
});

async function* events(list: ChatEvent[]) {
  yield* list;
  return "result";
}

describe("ndjsonResponse", () => {
  it("sends one event per line, without caching or transforming", async () => {
    const list: ChatEvent[] = [{ type: "text", text: "a\nb" }, { type: "done" }];

    const response = ndjsonResponse(events(list), new AbortController());

    expect(response.headers.get("content-type")).toBe("application/x-ndjson; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-store, no-transform");
    const lines = (await response.text()).trimEnd().split("\n");
    expect(lines.map((line) => JSON.parse(line))).toEqual(list);
  });

  it("aborts the work and still finishes it when the reader leaves", async () => {
    const abort = new AbortController();
    const finished = vi.fn();
    async function* work(): AsyncGenerator<ChatEvent, string> {
      yield { type: "text", text: "first" };
      yield { type: "text", text: "second" };
      return "partial result";
    }

    const response = ndjsonResponse(work(), abort, finished);
    const reader = response.body!.getReader();
    await reader.read();
    await reader.cancel();

    expect(abort.signal.aborted).toBe(true);
    await vi.waitFor(() => expect(finished).toHaveBeenCalledWith("partial result"));
    expect(finished).toHaveBeenCalledTimes(1);
  });

  it("reports the result once after a normal reply", async () => {
    const finished = vi.fn();

    await ndjsonResponse(events([{ type: "done" }]), new AbortController(), finished).text();

    expect(finished.mock.calls).toEqual([["result"]]);
  });

  it("ends the stream without error details if the work throws", async () => {
    async function* broken(): AsyncGenerator<ChatEvent, string> {
      yield { type: "text", text: "a" };
      throw new Error("secret detail");
    }

    const body = await ndjsonResponse(broken(), new AbortController()).text();

    expect(body).not.toContain("secret");
    expect(body.trimEnd().split("\n").at(-1)).toBe('{"type":"interrupted"}');
  });
});
