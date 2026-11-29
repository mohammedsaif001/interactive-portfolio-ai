import { LONG_MESSAGE_CHARS, MAX_CONTEXT_CHUNKS, MAX_CONTEXT_CHUNKS_LONG, TOP_K } from "./config";
import { buildSearchTexts, mergeMatches } from "./search";
import type { ChatTurn, Match } from "./types";

export type RetrieveDeps = {
  embed(texts: string[]): Promise<number[][]>;
  search(vector: number[], topK: number): Promise<Match[]>;
};

/** Finds the knowledge chunks for the newest visitor message. Errors are left to the caller. */
export async function retrieve(messages: ChatTurn[], deps: RetrieveDeps): Promise<Match[]> {
  const texts = buildSearchTexts(messages);
  if (texts.length === 0) return [];

  const vectors = await deps.embed(texts);
  const results = await Promise.all(vectors.map((vector) => deps.search(vector, TOP_K)));

  const question = [...messages].reverse().find((m) => m.role === "user")!.text.trim();
  const limit = question.length > LONG_MESSAGE_CHARS ? MAX_CONTEXT_CHUNKS_LONG : MAX_CONTEXT_CHUNKS;
  // No minimum score yet. It is tuned with the answer tests.
  return mergeMatches(results, limit);
}
