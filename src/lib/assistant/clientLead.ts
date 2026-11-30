// The browser's side of the contact form. No secrets here: this file is sent to visitors.
import { LEAD_CARD_AFTER_ANSWERS } from "./config";
import type { Lead } from "./types";

/** What the visitor types. `website` is the hidden spam trap, which people never see. */
export type LeadFields = Pick<Lead, "name" | "email" | "phone" | "company" | "role" | "message"> & { website: string };

export const emptyLead: LeadFields = { name: "", email: "", phone: "", company: "", role: "", message: "", website: "" };

export type LeadOutcome = { type: "sent" | "invalid" | "limit" | "failed" };

/** `hidden` means the visitor said "Not now" or has already sent their details. */
export const showLeadCard = ({ answers, hidden }: { answers: number; hidden: boolean }): boolean =>
  !hidden && answers >= LEAD_CARD_AFTER_ANSWERS;

export async function sendLead(payload: LeadFields & Pick<Lead, "chatId" | "ref">, send: typeof fetch = fetch): Promise<LeadOutcome> {
  try {
    const response = await send("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await response.json()) as { ok?: unknown; error?: unknown };
    // Success is shown only when the server says the details are saved.
    if (response.ok && body.ok === true) return { type: "sent" };
    return { type: body.error === "invalid" || body.error === "limit" ? body.error : "failed" };
  } catch {
    return { type: "failed" };
  }
}
