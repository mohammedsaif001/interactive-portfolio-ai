import { recordChat, type ChatRecorder } from "./chatLog";
import { MAX_BODY_BYTES } from "./config";
import { ndjsonResponse, parseJson, readBody } from "./http";
import type { ChatResult } from "./runChat";
import type { ChatEvent, ChatRequest, UnavailableReason } from "./types";
import { parseChatRequest } from "./validate";

export type ChatHandlerDeps = {
  /** Why AI replies are off for this visitor, or null if they are on. */
  gate(headers: Headers): Promise<UnavailableReason | null>;
  /** Searches and calls the model. Only reached when the gate allows it. */
  run(chat: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatEvent, ChatResult>;
  /** Saves each chat after its response. */
  record?: ChatRecorder;
};

const fail = (error: "invalid" | "too_long", status: 400 | 413) => Response.json({ error }, { status });

async function* unavailable(reason: UnavailableReason): AsyncGenerator<ChatEvent, undefined> {
  yield { type: "unavailable", reason };
  return undefined;
}

export async function handleChat(request: Request, deps: ChatHandlerDeps): Promise<Response> {
  const body = await readBody(request, MAX_BODY_BYTES);
  if (body === null) return fail("too_long", 413);
  const parsed = parseChatRequest(parseJson(body));
  if (!parsed.ok) return fail(parsed.error, parsed.error === "too_long" ? 413 : 400);

  const abort = new AbortController();
  const blocked = await deps.gate(request.headers);
  if (blocked) return ndjsonResponse(unavailable(blocked), abort);

  const events = deps.run(parsed.value, AbortSignal.any([request.signal, abort.signal]));
  return ndjsonResponse(deps.record ? recordChat(events, parsed.value, request.headers, deps.record) : events, abort);
}
