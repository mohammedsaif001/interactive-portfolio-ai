import type { Lead } from "./types";
import { parseLead } from "./validate";

export type LeadDeps = {
  /** Counts this submission against the form's own limits. */
  checkLimit(): Promise<"ok" | "limit">;
  /** Saves the lead and returns its ID. */
  save(lead: Lead): Promise<string>;
  sendAlert(lead: Lead): Promise<void>;
  setAlertStatus(id: string, status: "sent" | "failed"): Promise<void>;
  /** Mohammed's address, offered when the form cannot take the details. */
  contactEmail: string;
  logError(stage: "lead save" | "lead alert" | "lead status", error: unknown): void;
};

export type LeadResponse = {
  status: 200 | 400 | 429 | 503;
  body: { ok: true } | { ok: false; error: "invalid" } | { ok: false; error: "limit" | "failed"; email: string };
};

const success: LeadResponse = { status: 200, body: { ok: true } };

/** Handles one contact form submission. It never calls the model or the search. */
export async function submitLead(body: unknown, deps: LeadDeps): Promise<LeadResponse> {
  const parsed = parseLead(body);
  if (!parsed.ok) return { status: 400, body: { ok: false, error: "invalid" } };
  // A bot is told it worked, so that it has no reason to try something else.
  if (parsed.spam) return success;

  const refuse = (status: 429 | 503, error: "limit" | "failed"): LeadResponse => ({
    status,
    body: { ok: false, error, email: deps.contactEmail },
  });

  let id: string;
  try {
    if ((await deps.checkLimit()) === "limit") return refuse(429, "limit");
    id = await deps.save(parsed.value);
  } catch (error) {
    deps.logError("lead save", error);
    return refuse(503, "failed");
  }

  // From here the details are safe in the database, so the visitor is told it worked.
  let alert: "sent" | "failed" = "sent";
  try {
    await deps.sendAlert(parsed.value);
  } catch (error) {
    alert = "failed";
    deps.logError("lead alert", error);
  }
  try {
    await deps.setAlertStatus(id, alert);
  } catch (error) {
    deps.logError("lead status", error);
  }
  return success;
}

/** The alert Mohammed receives, as plain text. */
export function alertEmail(lead: Lead): { subject: string; text: string } {
  const rows: [string, string][] = [
    ["Name", lead.name],
    ["Email", lead.email],
    ["Phone", lead.phone],
    ["Company", lead.company],
    ["Role", lead.role],
    ["Link tag", lead.ref],
    ["Chat ID", lead.chatId],
  ];
  return {
    subject: `Portfolio lead: ${lead.name}${lead.company ? ` (${lead.company})` : ""}`,
    text: [...rows.map(([label, value]) => `${label}: ${value || "-"}`), "", "Message:", lead.message || "-"].join("\n"),
  };
}

/** Resend reports a refused email in its result, not by throwing. */
export function sentOrThrow(result: { data: unknown; error: { name: string; statusCode: number | null; message: string } | null }): void {
  if (!result.error) return;
  const error = new Error("The email was not sent.");
  throw Object.assign(error, { name: result.error.name, status: result.error.statusCode ?? undefined });
}
