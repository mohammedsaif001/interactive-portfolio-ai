import { describe, expect, it, vi } from "vitest";
import { emptyLead, sendLead, showLeadCard } from "@/lib/assistant/clientLead";

describe("showLeadCard", () => {
  it("appears from the third successful answer", () => {
    expect(showLeadCard({ answers: 2, hidden: false })).toBe(false);
    expect(showLeadCard({ answers: 3, hidden: false })).toBe(true);
    expect(showLeadCard({ answers: 9, hidden: false })).toBe(true);
  });

  it("stays away once dismissed or once details were sent", () => {
    expect(showLeadCard({ answers: 9, hidden: true })).toBe(false);
  });
});

describe("sendLead", () => {
  const payload = { ...emptyLead, name: "Asha", email: "asha@acme.com", chatId: "id", ref: "tag" };
  const reply = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

  it("posts the details and reports success only when the server confirms it", async () => {
    const fetch = reply(200, { ok: true });

    expect(await sendLead(payload, fetch)).toEqual({ type: "sent" });
    expect(fetch).toHaveBeenCalledWith("/api/leads", expect.objectContaining({ method: "POST", body: JSON.stringify(payload) }));
  });

  it("passes on why the server refused", async () => {
    expect(await sendLead(payload, reply(400, { ok: false, error: "invalid" }))).toEqual({ type: "invalid" });
    expect(await sendLead(payload, reply(429, { ok: false, error: "limit" }))).toEqual({ type: "limit" });
    expect(await sendLead(payload, reply(503, { ok: false, error: "failed" }))).toEqual({ type: "failed" });
  });

  it("never shows success for an unexpected or unreadable reply", async () => {
    for (const fetch of [
      reply(200, {}),
      reply(500, { ok: true }),
      vi.fn<typeof globalThis.fetch>(async () => new Response("<html>", { status: 200 })),
      vi.fn<typeof globalThis.fetch>(async () => Promise.reject(new TypeError("offline"))),
    ]) {
      expect(await sendLead(payload, fetch)).toEqual({ type: "failed" });
    }
  });
});
