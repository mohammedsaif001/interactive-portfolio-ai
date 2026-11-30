// The browser's side of the chat. No secrets here: this file is sent to visitors.
import { MAX_HISTORY_TURNS } from "./config";
import type { ChatEvent, ChatRequest, ChatTurn, UnavailableReason } from "./types";

export type SendOutcome =
  | { type: "done" }
  | { type: "unavailable"; reason: UnavailableReason }
  | { type: "interrupted" }
  | { type: "network" }
  | { type: "too_long" };

type RandomSource = Pick<Crypto, "getRandomValues"> & { randomUUID?: () => string };

/** A random UUID. `randomUUID` is missing on plain HTTP, such as a phone testing over the local network. */
export function createId(source: RandomSource = crypto): string {
  if (source.randomUUID) return source.randomUUID();
  const bytes = source.getRandomValues(new Uint8Array(16));
  // The version and variant bits that make it a version 4 UUID.
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The real conversation turns to send: the new message and the recent ones before it. */
export function toRequestTurns(turns: readonly ChatTurn[]): ChatTurn[] {
  return turns
    .filter((turn) => turn.text.trim())
    .slice(-(MAX_HISTORY_TURNS + 1))
    .map(({ role, text }) => ({ role, text }));
}

/** Reads one JSON event per line. A line, or even one character, can be split between network pieces. */
export async function* readChatEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = done ? "" : lines.pop()!;
      for (const line of lines) if (line.trim()) yield JSON.parse(line) as ChatEvent;
      if (done) return;
    }
  } finally {
    // Stops the download if the caller has what it needs.
    reader.cancel().catch(() => {});
  }
}

/** Sends the conversation, passes reply text to `onText` as it arrives, and says how it ended. */
export async function sendChat(
  request: ChatRequest,
  onText: (text: string) => void,
  options: { fetch?: typeof fetch; signal?: AbortSignal; onSources?: (sources: string[]) => void } = {},
): Promise<SendOutcome> {
  let received = false;
  let outcome: SendOutcome | undefined;
  // A reply that stopped part way is kept and can be retried. With no reply at all, it never arrived.
  const broken = (): SendOutcome => (received ? { type: "interrupted" } : { type: "network" });

  try {
    const response = await (options.fetch ?? fetch)("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: options.signal,
    });
    if (response.status === 413) return { type: "too_long" };
    if (!response.ok || !response.body) return { type: "network" };

    // The stream is read to its end, even after the last event, so that the request is not aborted.
    for await (const event of readChatEvents(response.body)) {
      if (event.type === "sources") {
        options.onSources?.(event.sources);
      } else if (event.type === "text") {
        received = true;
        onText(event.text);
      } else if (event.type === "done") {
        outcome = { type: "done" };
      } else if (event.type === "unavailable") {
        outcome = { type: "unavailable", reason: event.reason };
      } else if (event.type === "interrupted") {
        outcome = broken();
      }
    }
    return outcome ?? broken();
  } catch {
    return outcome ?? broken();
  }
}
