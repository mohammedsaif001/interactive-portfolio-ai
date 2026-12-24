import "server-only";
import { checkUsage, clientIp, visitorHash, type Increment, type Limits } from "@/lib/assistant/limits";
import { db } from "./db";
import { requireEnv } from "./env";

/** A slow database counts as a failed one, so the visitor is not left waiting. */
const TIMEOUT_MS = 5_000;

const increment: Increment = async (key, windowStart) => {
  // One statement, so two requests at the same moment cannot both read the old count.
  const rows = await db().query(
    `insert into usage (visitor_key, window_start, count) values ($1, $2, 1)
     on conflict (visitor_key, window_start) do update set count = usage.count + 1
     returning count`,
    [key, windowStart.toISOString()],
    { fetchOptions: { signal: AbortSignal.timeout(TIMEOUT_MS) } },
  );
  return Number(rows[0].count);
};

/** Counts this request for the visitor and for everyone. Throws if it cannot be counted. */
export function countRequest(scope: "chat" | "lead", headers: Headers, limits: Limits): Promise<"ok" | "limit"> {
  const visitor = visitorHash(clientIp(headers), requireEnv("VISITOR_HASH_SECRET"));
  return checkUsage({ scope, visitor, limits, now: new Date() }, increment);
}
