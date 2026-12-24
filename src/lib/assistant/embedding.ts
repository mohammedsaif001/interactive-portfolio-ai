import { EMBEDDING_SIZE } from "./config";
import type { Chunk } from "./types";

/** Most texts sent in one embedding request. */
export const EMBED_BATCH_SIZE = 100;

// gemini-embedding-2 takes the task as a text prefix instead of a taskType setting.
export const documentInput = (chunk: Chunk) => `title: ${chunk.title} | text: ${chunk.heading}\n${chunk.text}`;
export const queryInput = (text: string) => `task: search result | query: ${text}`;

export const QUOTA_ATTEMPTS = 4;
const MAX_WAIT_MS = 60_000;

/**
 * Retries a call that hit a per-minute quota (HTTP 429), waiting as long as the error suggests.
 * Only for indexing: a waiting visitor should not be held up like this.
 */
export async function retryOnQuota<T>(run: () => Promise<T>, sleep: (ms: number) => Promise<unknown>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      const { status, message = "" } = error as { status?: number; message?: string };
      if (status !== 429 || attempt >= QUOTA_ATTEMPTS) throw error;
      const seconds = Number(/retry in ([\d.]+)s/i.exec(message)?.[1]);
      // One extra second, because the suggested time is a minimum.
      await sleep(seconds ? Math.min(Math.ceil(seconds * 1000) + 1000, MAX_WAIT_MS) : MAX_WAIT_MS);
    }
  }
}

/** Embeds texts in order, and checks that every text got its own vector of the right size. */
export async function embedInBatches(texts: string[], send: (batch: string[]) => Promise<number[][]>): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let start = 0; start < texts.length; start += EMBED_BATCH_SIZE) {
    const batch = texts.slice(start, start + EMBED_BATCH_SIZE);
    const result = await send(batch);
    if (result.length !== batch.length) {
      throw new Error(`Embedding: expected ${batch.length} vectors, got ${result.length}`);
    }
    for (const values of result) {
      if (values.length !== EMBEDDING_SIZE) {
        throw new Error(`Embedding: expected vectors of size ${EMBEDDING_SIZE}, got size ${values.length}`);
      }
    }
    vectors.push(...result);
  }
  return vectors;
}
