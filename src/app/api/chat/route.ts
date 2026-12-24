import "server-only";
import { after } from "next/server";
import { saveChatLog } from "@/lib/server/chatStore";
import { profile } from "@/constants";
import { buildBasicFacts } from "@/lib/assistant/basicFacts";
import { handleChat } from "@/lib/assistant/chatHandler";
import { chatGate, parseLimit } from "@/lib/assistant/limits";
import { retrieve } from "@/lib/assistant/retrieve";
import { runChat } from "@/lib/assistant/runChat";
import { embedQueries, streamModel } from "@/lib/server/gemini";
import { logError } from "@/lib/server/log";
import { searchIndex } from "@/lib/server/pinecone";
import { countRequest } from "@/lib/server/usage";

// Seconds. Covers a slow search and then two full model attempts.
export const maxDuration = 90;

// Only POST is exported, so Next.js answers other methods with 405.
export function POST(request: Request): Promise<Response> {
  return handleChat(request, {
    gate: (headers) =>
      chatGate(headers, {
        paid: process.env.PAID_GEMINI === "true",
        production: process.env.NODE_ENV === "production",
        // Missing limit settings throw, which pauses AI replies instead of running without limits.
        checkUsage: async (visitor) =>
          countRequest("chat", visitor, {
            hourly: parseLimit(process.env.CHAT_HOURLY_LIMIT),
            daily: parseLimit(process.env.CHAT_DAILY_LIMIT),
          }),
        logError,
      }),
    run: (chat, signal) =>
      runChat(chat, {
        retrieve: (messages) => retrieve(messages, { embed: embedQueries, search: searchIndex }),
        stream: streamModel,
        // With no model set, the visitor is told the assistant is unavailable.
        models: [process.env.GEMINI_MODEL, process.env.GEMINI_FALLBACK_MODEL].filter((model): model is string => Boolean(model)),
        basicFacts: buildBasicFacts(profile),
        allowedEmails: [profile.email],
        signal,
        logError,
      }),
    record: { after, save: saveChatLog, logError },
  });
}
