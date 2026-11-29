export type ChatTurn = { role: "user" | "assistant"; text: string };
export type ChatRequest = { chatId: string; ref: string; messages: ChatTurn[] };
export type Chunk = { id: string; title: string; heading: string; text: string };
export type Match = Chunk & { score: number };
export type UnavailableReason = "limit" | "region" | "paused" | "ai";

// The chat API streams one event per line (NDJSON).
export type ChatEvent =
  | { type: "sources"; sources: string[] }
  | { type: "text"; text: string }
  | { type: "unavailable"; reason: UnavailableReason }
  | { type: "interrupted" }
  | { type: "done" };
