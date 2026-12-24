import { MAX_HISTORY_CHARS, MAX_HISTORY_TURNS, MAX_MESSAGE_CHARS } from "./config";
import type { ChatRequest, ChatTurn, Lead } from "./types";

// Everything from the browser is untrusted, including the chat history.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEAD_EMAIL = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]{2,}$/;
export const LEAD_LIMITS = { name: 100, email: 254, phone: 40, company: 100, role: 100, message: 2000 } as const;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isTurn = (value: unknown): value is ChatTurn =>
  isObject(value) && (value.role === "user" || value.role === "assistant") && typeof value.text === "string";

/** A link tag: letters, numbers, hyphens and underscores, at most 40. */
export const cleanRef = (value: unknown): string =>
  typeof value === "string" ? value.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) : "";

/**
 * Shortens an earlier turn. The last word and any number before the cut are dropped too,
 * so that half an email or phone number cannot slip past masking.
 */
function trimTurn(text: string): string {
  if (text.length <= MAX_HISTORY_CHARS) return text;
  return text
    .slice(0, MAX_HISTORY_CHARS)
    .replace(/\S{1,100}$/, "")
    .replace(/[+(]*\d[\d\s.()+-]*$/, "")
    .trimEnd();
}

export function parseChatRequest(body: unknown): { ok: true; value: ChatRequest } | { ok: false; error: "invalid" | "too_long" } {
  const invalid = { ok: false, error: "invalid" } as const;
  if (!isObject(body) || typeof body.chatId !== "string" || !UUID.test(body.chatId)) return invalid;
  const { messages } = body;
  if (!Array.isArray(messages) || !messages.every(isTurn)) return invalid;

  const last = messages.at(-1);
  const question = last?.text.trim();
  if (last?.role !== "user" || !question) return invalid;
  if (question.length > MAX_MESSAGE_CHARS) return { ok: false, error: "too_long" };

  const history = messages
    .slice(0, -1)
    .slice(-MAX_HISTORY_TURNS)
    .map(({ role, text }) => ({ role, text: trimTurn(text.trim()) }))
    .filter((turn) => turn.text);
  while (history[0]?.role === "assistant") history.shift();

  return {
    ok: true,
    value: { chatId: body.chatId, ref: cleanRef(body.ref), messages: [...history, { role: "user", text: question }] },
  };
}

/** `spam` means the hidden website field, which people never see, was filled in. */
export function parseLead(body: unknown): { ok: true; spam: boolean; value: Lead } | { ok: false } {
  if (!isObject(body)) return { ok: false };

  const fields = {} as Record<keyof typeof LEAD_LIMITS, string>;
  for (const [key, max] of Object.entries(LEAD_LIMITS) as [keyof typeof LEAD_LIMITS, number][]) {
    const raw = body[key] ?? "";
    if (typeof raw !== "string") return { ok: false };
    // Only the message keeps line breaks, so no other field can add lines to the alert email.
    const clean =
      key === "message"
        ? raw.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
        : raw.replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, " ");
    fields[key] = clean.trim();
    if (fields[key].length > max) return { ok: false };
  }
  if (!fields.name || !LEAD_EMAIL.test(fields.email)) return { ok: false };

  const chatId = typeof body.chatId === "string" && UUID.test(body.chatId) ? body.chatId : "";
  return {
    ok: true,
    spam: Boolean(body.website),
    value: { ...fields, chatId, ref: cleanRef(body.ref) },
  };
}
