import type { ChatTurn } from "./types";

/** The shape Gemini expects: its name for the assistant is `model`. */
export const toModelContents = (messages: ChatTurn[]) =>
  messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.text }] }));

/**
 * Streams from the first model that works. The next one is tried only while nothing has been
 * sent, so a visitor never gets two half-replies joined together.
 */
export async function* streamWithFallback(
  models: string[],
  open: (model: string) => AsyncIterable<string>,
): AsyncGenerator<{ model: string; text: string }> {
  const errors: unknown[] = [];

  for (const model of models) {
    let sent = false;
    try {
      for await (const text of open(model)) {
        if (!text) continue;
        sent = true;
        yield { model, text };
      }
      if (sent) return;
      errors.push(new Error(`${model} returned an empty response`));
    } catch (error) {
      if (sent) throw error;
      errors.push(error);
    }
  }

  throw new AggregateError(errors, "All models failed");
}
