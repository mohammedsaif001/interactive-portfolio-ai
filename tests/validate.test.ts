import { describe, expect, it } from "vitest";
import { MAX_HISTORY_CHARS, MAX_HISTORY_TURNS, MAX_MESSAGE_CHARS } from "@/lib/assistant/config";
import { cleanRef, parseChatRequest, parseLead } from "@/lib/assistant/validate";

const chatId = "3f2b8c1e-9a4d-4f6b-8c2a-1d5e7f9a0b3c";
const user = (text: string) => ({ role: "user", text });
const bot = (text: string) => ({ role: "assistant", text });
const request = (messages: unknown, extra: object = {}) => ({ chatId, ref: "acme", messages, ...extra });

describe("parseChatRequest", () => {
  it("accepts a valid request and drops extra fields", () => {
    const result = parseChatRequest(request([{ role: "user", text: "  Hi  ", extra: 1 }], { admin: true }));

    expect(result).toEqual({ ok: true, value: { chatId, ref: "acme", messages: [{ role: "user", text: "Hi" }] } });
  });

  it.each([
    ["nothing", undefined],
    ["null", null],
    ["a string", "hi"],
    ["a list", []],
    ["no messages", request([])],
    ["messages that are not a list", request("hi")],
    ["a bad chat ID", { ...request([user("Hi")]), chatId: "abc" }],
    ["a missing chat ID", { messages: [user("Hi")] }],
    ["an unknown role", request([{ role: "system", text: "x" }, user("Hi")])],
    ["text that is not a string", request([{ role: "user", text: 5 }])],
    ["an entry that is not an object", request([null, user("Hi")])],
    ["an assistant message last", request([user("Hi"), bot("Hello")])],
    ["a blank new message", request([user("   ")])],
  ])("rejects %s", (_name, body) => {
    expect(parseChatRequest(body)).toEqual({ ok: false, error: "invalid" });
  });

  it("accepts a new message at the limit and rejects one over it", () => {
    expect(parseChatRequest(request([user("a".repeat(MAX_MESSAGE_CHARS))])).ok).toBe(true);
    expect(parseChatRequest(request([user("a".repeat(MAX_MESSAGE_CHARS + 1))]))).toEqual({ ok: false, error: "too_long" });
  });

  it("trims the number and length of earlier turns, never the new message", () => {
    const earlier = Array.from({ length: 30 }, (_, i) => (i % 2 ? bot(`a${i}`) : user(`q${i}`.padEnd(MAX_HISTORY_CHARS + 50, "x"))));
    const newest = "n".repeat(MAX_MESSAGE_CHARS);

    const result = parseChatRequest(request([...earlier, user(newest)]));

    if (!result.ok) throw new Error("expected a valid request");
    expect(result.value.messages.length).toBeLessThanOrEqual(MAX_HISTORY_TURNS + 1);
    expect(result.value.messages.slice(0, -1).every((m) => m.text.length <= MAX_HISTORY_CHARS)).toBe(true);
    expect(result.value.messages.at(-1)?.text).toBe(newest);
  });

  it.each(["jane.doe@acme-corp.com", "+91 98765 43210", "9876543210"])(
    "leaves no piece of %s when trimming cuts through it",
    (contact) => {
      // Whole words, ending 5 characters before the limit, so the cut falls inside the contact detail.
      const padding = "word ".repeat((MAX_HISTORY_CHARS - 5) / 5).trimEnd();
      const turn = `${padding} ${contact} and more`;
      expect(turn.slice(0, MAX_HISTORY_CHARS)).toContain(contact.slice(0, 5));
      expect(turn.slice(0, MAX_HISTORY_CHARS)).not.toContain(contact);

      const result = parseChatRequest(request([user(turn), user("new")]));

      if (!result.ok) throw new Error("expected a valid request");
      expect(result.value.messages[0].text).toMatch(/word$/);
    },
  );

  it("starts the history with a visitor message", () => {
    const turns = Array.from({ length: MAX_HISTORY_TURNS + 1 }, (_, i) => (i % 2 ? bot(`a${i}`) : user(`q${i}`)));

    const result = parseChatRequest(request([...turns, user("new")]));

    if (!result.ok) throw new Error("expected a valid request");
    expect(result.value.messages[0].role).toBe("user");
  });

  it("cleans the link tag", () => {
    const result = parseChatRequest(request([user("Hi")], { ref: "<script>x" }));

    expect(result.ok && result.value.ref).toBe("scriptx");
  });
});

describe("cleanRef", () => {
  it.each([
    ["acme-2026_A", "acme-2026_A"],
    ["a b/c?d=1", "abcd1"],
    ["a".repeat(60), "a".repeat(40)],
    [undefined, ""],
    [42, ""],
    [["x"], ""],
  ])("cleans %j", (input, expected) => {
    expect(cleanRef(input)).toBe(expected);
  });
});

const lead = { name: "Jane Doe", email: "jane@acme.com" };
const empty = { phone: "", company: "", role: "", message: "", chatId: "", ref: "" };

describe("parseLead", () => {
  it("accepts the required fields alone", () => {
    expect(parseLead(lead)).toEqual({ ok: true, spam: false, value: { ...lead, ...empty } });
  });

  it("accepts and trims every field", () => {
    const full = { ...lead, phone: " +91 98765 43210 ", company: "Acme", role: "Lead", message: "Line 1\nLine 2", chatId, ref: "acme" };

    const result = parseLead(full);

    expect(result.ok && result.value).toEqual({ ...full, phone: "+91 98765 43210" });
  });

  it.each([
    ["nothing", undefined],
    ["a list", []],
    ["no name", { email: lead.email }],
    ["a blank name", { ...lead, name: "  " }],
    ["no email", { name: lead.name }],
    ["an email without a domain", { ...lead, email: "jane@acme" }],
    ["an email with spaces", { ...lead, email: "ja ne@acme.com" }],
    ["two addresses", { ...lead, email: "a@b.com,c@d.com" }],
    ["a name that is not text", { ...lead, name: 5 }],
    ["a company that is not text", { ...lead, company: {} }],
  ])("rejects %s", (_name, body) => {
    expect(parseLead(body)).toEqual({ ok: false });
  });

  it("removes line breaks from single-line fields, so they cannot add email headers", () => {
    const result = parseLead({ ...lead, name: "Jane\r\nBcc: x@y.com", company: "A\nB\u2028C" });

    expect(result.ok && result.value.name).toBe("Jane Bcc: x@y.com");
    expect(result.ok && result.value.company).toBe("A B C");
  });

  it.each([
    ["name", 100],
    ["phone", 40],
    ["company", 100],
    ["role", 100],
    ["message", 2000],
  ] as const)("limits %s to %i characters", (field, max) => {
    expect(parseLead({ ...lead, [field]: "a".repeat(max) }).ok).toBe(true);
    expect(parseLead({ ...lead, [field]: "a".repeat(max + 1) })).toEqual({ ok: false });
  });

  it("rejects an over-long email", () => {
    expect(parseLead({ ...lead, email: `${"a".repeat(250)}@b.com` })).toEqual({ ok: false });
  });

  it("drops a chat ID that is not a UUID and cleans the link tag", () => {
    const result = parseLead({ ...lead, chatId: "nope", ref: "a b!" });

    expect(result.ok && [result.value.chatId, result.value.ref]).toEqual(["", "ab"]);
  });

  it("marks a filled hidden website field as spam", () => {
    expect(parseLead({ ...lead, website: "http://spam.example" })).toMatchObject({ ok: true, spam: true });
    expect(parseLead({ ...lead, website: "" })).toMatchObject({ ok: true, spam: false });
  });
});
