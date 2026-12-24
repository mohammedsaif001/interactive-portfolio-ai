import "server-only";
import { Resend } from "resend";
import { alertEmail, sentOrThrow } from "@/lib/assistant/submitLead";
import type { Lead } from "@/lib/assistant/types";
import { requireEnv } from "./env";

const TIMEOUT_MS = 8_000;
/** Resend's shared sender. Without a verified domain it sends only to the account's own address. */
const FROM = "Portfolio chat <onboarding@resend.dev>";

export async function sendLeadAlert(lead: Lead): Promise<void> {
  const resend = new Resend(requireEnv("RESEND_API_KEY"));
  sentOrThrow(
    await resend.emails.send(
      { from: FROM, to: requireEnv("LEAD_ALERT_TO"), replyTo: lead.email, ...alertEmail(lead) },
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    ),
  );
}
