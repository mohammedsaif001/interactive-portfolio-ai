import { describe, expect, it, vi } from "vitest";
import { handleChat, type ChatHandlerDeps } from "@/lib/assistant/chatHandler";
import { chatGate, checkUsage, clientIp, parseLimit, visitorHash, type Increment } from "@/lib/assistant/limits";
import { runChat } from "@/lib/assistant/runChat";
import type { ChatEvent } from "@/lib/assistant/types";

const now = new Date("2026-11-30T10:45:12.345Z");
const limits = { hourly: 2, daily: 3 };

/** An in-memory stand-in for the usage table. */
function counters() {
  const rows = new Map<string, number>();
  const increment: Increment = async (key, windowStart) => {
    const id = `${key}|${windowStart.toISOString()}`;
    rows.set(id, (rows.get(id) ?? 0) + 1);
    return rows.get(id)!;
  };
  return { rows, increment: vi.fn(increment) };
}

const use = (increment: Increment, visitor = "v1", at = now) => checkUsage({ scope: "chat", visitor, limits, now: at }, increment);

describe("checkUsage", () => {
  it("counts the visitor by the hour and everyone by the UTC day", async () => {
    const { rows, increment } = counters();

    expect(await use(increment)).toBe("ok");
    expect([...rows.keys()]).toEqual(["chat:visitor:v1|2026-11-30T10:00:00.000Z", "chat:all|2026-11-30T00:00:00.000Z"]);
  });

  it("allows exactly the hourly limit, then blocks until the next hour", async () => {
    const { increment } = counters();

    expect([await use(increment), await use(increment), await use(increment)]).toEqual(["ok", "ok", "limit"]);
    expect(await use(increment, "v1", new Date("2026-11-30T11:00:00Z"))).toBe("ok");
  });

  it("blocks everyone once the daily total is used up", async () => {
    const { increment } = counters();

    for (const visitor of ["a", "b", "c"]) expect(await use(increment, visitor)).toBe("ok");
    expect(await use(increment, "d")).toBe("limit");
  });

  it("does not let a blocked visitor use up the daily total", async () => {
    const { rows, increment } = counters();

    for (let i = 0; i < 10; i++) await use(increment);

    expect(rows.get("chat:all|2026-11-30T00:00:00.000Z")).toBe(2);
  });

  it("keeps each scope separate and lets a database error reach the caller", async () => {
    const { rows, increment } = counters();
    await checkUsage({ scope: "lead", visitor: "v1", limits, now }, increment);

    expect([...rows.keys()][0]).toMatch(/^lead:visitor:v1\|/);
    await expect(use(async () => Promise.reject(new Error("db down")))).rejects.toThrow("db down");
  });
});

describe("visitor keys", () => {
  it("hashes the address with the secret, so the address itself is never stored", () => {
    const key = visitorHash("203.0.113.9", "secret-a");

    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).toBe(visitorHash("203.0.113.9", "secret-a"));
    expect(key).not.toBe(visitorHash("203.0.113.9", "secret-b"));
    expect(key).not.toContain("203.0.113.9");
  });

  it("takes the address from Vercel's header first", () => {
    expect(clientIp(new Headers({ "x-vercel-forwarded-for": "203.0.113.9", "x-forwarded-for": "10.0.0.1" }))).toBe("203.0.113.9");
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers())).toBe("unknown");
  });

  it("accepts only a positive whole number as a limit", () => {
    expect(parseLimit("20")).toBe(20);
    for (const value of [undefined, "", "0", "-1", "2.5", "twenty"]) expect(() => parseLimit(value)).toThrow();
  });
});

describe("a blocked chat", () => {
  const body = { chatId: "3f2b8c1e-9a4d-4f6b-8c2a-1d5e7f9a0b3c", ref: "", messages: [{ role: "user", text: "Hi" }] };

  /** Runs the real handler, gate and chat logic, with fake services that record their calls. */
  async function chat(options: { country?: string; increment?: Increment; paid?: boolean }) {
    const retrieve = vi.fn(async () => []);
    const stream = vi.fn(async function* () {
      yield "Hello";
    });
    const increment = vi.fn(options.increment ?? counters().increment);
    const logError = vi.fn();
    const deps: ChatHandlerDeps = {
      gate: (headers) =>
        chatGate(headers, {
          paid: options.paid ?? false,
          production: true,
          checkUsage: () => checkUsage({ scope: "chat", visitor: "v", limits, now }, increment),
          logError,
        }),
      run: (request, signal) =>
        runChat(request, { retrieve, stream, models: ["m"], basicFacts: "", allowedEmails: [], signal, logError }),
    };
    const headers = new Headers(options.country ? { "x-vercel-ip-country": options.country } : {});
    const response = await handleChat(new Request("http://test/api/chat", { method: "POST", headers, body: JSON.stringify(body) }), deps);
    const events = (await response.text()).trim().split("\n").map((line) => JSON.parse(line) as ChatEvent);
    return { events, retrieve, stream, increment, logError };
  }

  it("answers an allowed visitor", async () => {
    const result = await chat({ country: "IN" });

    expect(result.events.at(-1)).toEqual({ type: "done" });
    expect(result.stream).toHaveBeenCalledOnce();
  });

  it.each(["DE", "CH", "GB", undefined])("makes no AI or database call for a restricted region (%s)", async (country) => {
    const result = await chat({ country });

    expect(result.events).toEqual([{ type: "unavailable", reason: "region" }]);
    expect(result.retrieve).not.toHaveBeenCalled();
    expect(result.stream).not.toHaveBeenCalled();
    expect(result.increment).not.toHaveBeenCalled();
  });

  it("makes no AI call over the limit", async () => {
    const result = await chat({ country: "IN", increment: async () => 999 });

    expect(result.events).toEqual([{ type: "unavailable", reason: "limit" }]);
    expect(result.retrieve).not.toHaveBeenCalled();
    expect(result.stream).not.toHaveBeenCalled();
  });

  it("pauses replies, with no AI call, when the usage check fails", async () => {
    const result = await chat({ country: "IN", increment: async () => Promise.reject(new Error("db down")) });

    expect(result.events).toEqual([{ type: "unavailable", reason: "paused" }]);
    expect(result.retrieve).not.toHaveBeenCalled();
    expect(result.stream).not.toHaveBeenCalled();
    expect(result.logError).toHaveBeenCalledWith("usage", expect.any(Error));
  });
});

describe("handleChat input", () => {
  const deps = { gate: vi.fn(async () => null), run: vi.fn() } as unknown as ChatHandlerDeps;
  const send = (body: string) => handleChat(new Request("http://test/api/chat", { method: "POST", body }), deps);

  it("rejects bad or oversized input before counting it", async () => {
    expect((await send("not json")).status).toBe(400);
    expect((await send("x".repeat(300 * 1024))).status).toBe(413);
    expect(deps.gate).not.toHaveBeenCalled();
    expect(deps.run).not.toHaveBeenCalled();
  });
});
