import "server-only";
import { profile } from "@/constants";
import { LEAD_LIMITS_PER_VISITOR_HOUR, LEAD_LIMITS_PER_DAY, MAX_LEAD_BODY_BYTES } from "@/lib/assistant/config";
import { parseJson, readBody } from "@/lib/assistant/http";
import { submitLead } from "@/lib/assistant/submitLead";
import { sendLeadAlert } from "@/lib/server/email";
import { saveLead, setAlertStatus } from "@/lib/server/leads";
import { logError } from "@/lib/server/log";
import { countRequest } from "@/lib/server/usage";

// Seconds. Covers a slow database and a slow email.
export const maxDuration = 30;

// The contact form works in every region, because nothing here uses AI.
export async function POST(request: Request): Promise<Response> {
  const body = await readBody(request, MAX_LEAD_BODY_BYTES);
  if (body === null) return Response.json({ ok: false, error: "invalid" }, { status: 413 });

  const result = await submitLead(parseJson(body), {
    checkLimit: () => countRequest("lead", request.headers, { hourly: LEAD_LIMITS_PER_VISITOR_HOUR, daily: LEAD_LIMITS_PER_DAY }),
    save: saveLead,
    sendAlert: sendLeadAlert,
    setAlertStatus,
    contactEmail: profile.email,
    logError,
  });
  return Response.json(result.body, { status: result.status });
}
