import "server-only";
import type { Lead } from "@/lib/assistant/types";
import { db } from "./db";

const TIMEOUT_MS = 8_000;
const options = () => ({ fetchOptions: { signal: AbortSignal.timeout(TIMEOUT_MS) } });
const clean = (text: string) => text.replaceAll(String.fromCharCode(0), "");

export async function saveLead(lead: Lead): Promise<string> {
  // consented_at takes its default: sending the form is the consent shown beside the button.
  const values = [lead.name, lead.email, lead.phone, lead.company, lead.role, lead.message, lead.ref, lead.chatId];
  const rows = await db().query(
    `insert into leads (name, email, phone, company, role, message, ref, chat_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
    values.map(clean),
    options(),
  );
  return String(rows[0].id);
}

export async function setAlertStatus(id: string, status: "sent" | "failed"): Promise<void> {
  await db().query(`update leads set alert_status = $2 where id = $1`, [id, status], options());
}
