import "server-only";
import { profile } from "@/constants";
import { buildBasicFacts } from "@/lib/assistant/basicFacts";
import { MAX_BODY_BYTES } from "@/lib/assistant/config";
import { ndjsonResponse, readBody } from "@/lib/assistant/http";
import { retrieve } from "@/lib/assistant/retrieve";
import { runChat } from "@/lib/assistant/runChat";
import { parseChatRequest } from "@/lib/assistant/validate";
import { embedQueries, streamModel } from "@/lib/server/gemini";
import { logError } from "@/lib/server/log";
import { searchIndex } from "@/lib/server/pinecone";

// Seconds. Covers a slow search and then two full model attempts.
export const maxDuration = 90;

const fail = (error: "invalid" | "too_long", status: 400 | 413) => Response.json({ error }, { status });

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// Only POST is exported, so Next.js answers other methods with 405.
export async function POST(request: Request): Promise<Response> {
  const body = await readBody(request, MAX_BODY_BYTES);
  if (body === null) return fail("too_long", 413);
  const parsed = parseChatRequest(parseJson(body));
  if (!parsed.ok) return fail(parsed.error, parsed.error === "too_long" ? 413 : 400);

  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal]);

  const events = runChat(parsed.value, {
    retrieve: (messages) => retrieve(messages, { embed: embedQueries, search: searchIndex }),
    stream: streamModel,
    // With no model set, the visitor is told the assistant is unavailable.
    models: [process.env.GEMINI_MODEL, process.env.GEMINI_FALLBACK_MODEL].filter((model): model is string => Boolean(model)),
    basicFacts: buildBasicFacts(profile),
    allowedEmails: [profile.email],
    signal,
    logError,
  });

  return ndjsonResponse(events, abort);
}
