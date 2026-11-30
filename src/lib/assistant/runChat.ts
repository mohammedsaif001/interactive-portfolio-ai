import { RETRIEVAL_TIMEOUT_MS } from "./config";
import { streamWithFallback } from "./fallback";
import { createLeakGuard, createOffTopicGate } from "./guard";
import { createMarkerFilter } from "./markerFilter";
import { maskContacts } from "./mask";
import { buildSystemPrompt, NO_INFO_MARKER, OFF_TOPIC_MARKER, OFF_TOPIC_REPLY, PROTECTED_RULES } from "./prompt";
import type { ChatEvent, ChatRequest, ChatTurn, Match } from "./types";

/** Shown if the model signals missing information without writing anything else. */
export const NO_INFO_REPLY = 'I don\'t have that information. Please use the "Get in touch" link or email Mohammed.';

export type ChatDeps = {
  retrieve(messages: ChatTurn[]): Promise<Match[]>;
  stream(model: string, system: string, messages: ChatTurn[], signal: AbortSignal): AsyncIterable<string>;
  /** Main model first, then the backup. */
  models: string[];
  basicFacts: string;
  /** Addresses that masking keeps, such as Mohammed's own. */
  allowedEmails: string[];
  /** Aborts when the visitor disconnects. */
  signal: AbortSignal;
  retrievalTimeoutMs?: number;
  logError(stage: "retrieval" | "model", error: unknown): void;
};

export type ChatResult = {
  /** The masked question. The unmasked one is not passed on. */
  question: string;
  answer: string;
  /** The model that wrote the answer, or null if none did. */
  model: string | null;
  chunkIds: string[];
  unanswered: boolean;
};

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Timed out")), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export async function* runChat(request: ChatRequest, deps: ChatDeps): AsyncGenerator<ChatEvent, ChatResult> {
  // Masked first, so that neither the search nor the model ever sees contact details.
  const messages = request.messages.map(({ role, text }) => ({ role, text: maskContacts(text, deps.allowedEmails) }));
  const result: ChatResult = {
    question: messages[messages.length - 1].text,
    answer: "",
    model: null,
    chunkIds: [],
    unanswered: false,
  };

  let matches: Match[] | null = null;
  try {
    matches = await withTimeout(deps.retrieve(messages), deps.retrievalTimeoutMs ?? RETRIEVAL_TIMEOUT_MS);
  } catch (error) {
    deps.logError("retrieval", error);
  }
  if (deps.signal.aborted) return result;

  result.chunkIds = matches?.map((m) => m.id) ?? [];
  const sources = [...new Set((matches ?? []).map((m) => `${m.title} › ${m.heading}`))];
  const system = buildSystemPrompt(deps.basicFacts, matches);

  // Reply text passes three filters: the off-topic signal, the missing-information marker, then the leak guard.
  const gate = createOffTopicGate(OFF_TOPIC_MARKER);
  const marker = createMarkerFilter(NO_INFO_MARKER);
  const guard = createLeakGuard(PROTECTED_RULES, [deps.basicFacts, NO_INFO_REPLY, OFF_TOPIC_REPLY, ...(matches ?? []).map((m) => m.text)]);
  const refused = () => gate.offTopic() || guard.leaked();
  const filter = (text: string) => guard.push(marker.push(text));
  let shown = "";
  let writer: string | null = null;

  /** The events needed to show a piece of text. Sources go just before the first one. */
  function* show(text: string): Generator<ChatEvent> {
    // Nothing visible yet means nothing worth sending.
    if (!text || (!shown && !text.trim())) return;
    if (!shown && sources.length > 0) yield { type: "sources", sources };
    shown += text;
    result.model = writer;
    result.answer = shown.trim();
    yield { type: "text", text };
  }

  try {
    const replies = streamWithFallback(deps.models, (model) => deps.stream(model, system, messages, deps.signal));
    for await (const piece of replies) {
      writer = piece.model;
      yield* show(filter(gate.push(piece.text)));
      // Nothing more of this reply will be shown, so the model is stopped.
      if (refused()) break;
    }
  } catch (error) {
    result.unanswered = marker.found();
    // Text that was held back while it was being checked is still part of the partial reply,
    // so it is shown and saved.
    yield* show(guard.flush());
    if (deps.signal.aborted) return result;
    deps.logError("model", error);
    yield shown ? { type: "interrupted" } : { type: "unavailable", reason: "ai" };
    return result;
  }

  if (!refused()) {
    yield* show(filter(gate.flush()));
    yield* show(guard.push(marker.flush()));
    yield* show(guard.flush());
  }
  if (refused()) {
    // The searched sections are not listed under a refusal.
    if (!shown) sources.length = 0;
    yield* show(shown ? `\n\n${OFF_TOPIC_REPLY}` : OFF_TOPIC_REPLY);
  } else {
    result.unanswered = marker.found();
    if (!shown) yield* show(NO_INFO_REPLY);
  }
  yield { type: "done" };
  return result;
}
