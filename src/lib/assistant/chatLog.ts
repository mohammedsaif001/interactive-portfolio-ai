import type { ChatResult } from "./runChat";
import type { ChatRequest } from "./types";

/** What is saved about one question and its reply. Contact details are already masked. */
export type ChatLog = ChatResult & {
  chatId: string;
  ref: string;
  /** Approximate location. Only kept when the chat is first created. */
  country: string;
  city: string;
};

/** The city header is percent-encoded. A badly encoded value is kept as it is. */
export function decodeCity(header: string | null): string {
  let city = header ?? "";
  try {
    city = decodeURIComponent(city);
  } catch {
    // Not valid encoding.
  }
  return city.replace(/\p{Cc}+/gu, " ").trim().slice(0, 100);
}

function location(headers: Headers) {
  const country = headers.get("x-vercel-ip-country")?.trim().toUpperCase() ?? "";
  return { country: /^[A-Z]{2}$/.test(country) ? country : "", city: decodeCity(headers.get("x-vercel-ip-city")) };
}

export type ChatRecorder = {
  /** Next.js `after`: runs the task once the response is finished. */
  after(task: () => Promise<void>): void;
  save(log: ChatLog): Promise<void>;
  logError(stage: "chat log", error: unknown): void;
};

/**
 * Passes the chat through and saves its result after the response. It must be called while the
 * request is being handled, because that is when `after` can be registered.
 */
export function recordChat<E>(
  events: AsyncGenerator<E, ChatResult>,
  chat: ChatRequest,
  headers: Headers,
  recorder: ChatRecorder,
): AsyncGenerator<E, ChatResult> {
  const details = { chatId: chat.chatId, ref: chat.ref, ...location(headers) };
  let settle!: (result: ChatResult | null) => void;
  const finished = new Promise<ChatResult | null>((resolve) => (settle = resolve));

  recorder.after(async () => {
    const result = await finished;
    if (!result) return;
    try {
      await recorder.save({ ...details, ...result });
    } catch (error) {
      // The visitor already has the reply. Only the log is lost.
      recorder.logError("chat log", error);
    }
  });

  return (async function* () {
    try {
      const result = yield* events;
      settle(result);
      return result;
    } finally {
      // Covers a chat that threw. A promise keeps its first value, so a saved result is unchanged.
      settle(null);
    }
  })();
}
