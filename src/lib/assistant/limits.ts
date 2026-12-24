import { createHmac } from "node:crypto";
import { isRegionBlocked } from "./region";
import type { UnavailableReason } from "./types";

/** Requests allowed for one visitor each hour, and for all visitors each UTC day. */
export type Limits = { hourly: number; daily: number };

/** Adds one to a counter and returns its new value. */
export type Increment = (key: string, windowStart: Date) => Promise<number>;

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const startOf = (time: Date, size: number) => new Date(Math.floor(time.getTime() / size) * size);

/** Throws if the database does. The caller decides what that means. */
export async function checkUsage(
  { scope, visitor, limits, now }: { scope: "chat" | "lead"; visitor: string; limits: Limits; now: Date },
  increment: Increment,
): Promise<"ok" | "limit"> {
  // The visitor is checked first, so a blocked visitor does not use up the daily total.
  if ((await increment(`${scope}:visitor:${visitor}`, startOf(now, HOUR_MS))) > limits.hourly) return "limit";
  if ((await increment(`${scope}:all`, startOf(now, DAY_MS))) > limits.daily) return "limit";
  return "ok";
}

/** A keyed hash, so that the database never holds a readable IP address. */
export const visitorHash = (ip: string, secret: string): string => createHmac("sha256", secret).update(ip).digest("hex");

/** Vercel overwrites these headers, so on Vercel a visitor cannot fake them. */
export function clientIp(headers: Headers): string {
  const value = headers.get("x-vercel-forwarded-for") ?? headers.get("x-forwarded-for") ?? "";
  // Visitors with no address share one counter.
  return value.split(",")[0].trim() || "unknown";
}

export function parseLimit(value: string | undefined): number {
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1) throw new Error("A usage limit must be a positive whole number.");
  return limit;
}

/** Decides whether a chat may use AI. Null means it may. */
export async function chatGate(
  headers: Headers,
  deps: {
    paid: boolean;
    production: boolean;
    checkUsage(headers: Headers): Promise<"ok" | "limit">;
    logError(stage: "usage", error: unknown): void;
  },
): Promise<UnavailableReason | null> {
  // First, so that a restricted visitor needs no database or AI call.
  if (isRegionBlocked(headers.get("x-vercel-ip-country"), deps)) return "region";
  try {
    return (await deps.checkUsage(headers)) === "limit" ? "limit" : null;
  } catch (error) {
    deps.logError("usage", error);
    return "paused";
  }
}
