import "server-only";
import { GoogleGenAI } from "@google/genai";
import { EMBEDDING_SIZE } from "@/lib/assistant/config";
import { documentInput, embedInBatches, queryInput, retryOnQuota } from "@/lib/assistant/embedding";
import type { Chunk } from "@/lib/assistant/types";
import { requireEnv } from "./env";

let client: GoogleGenAI | undefined;
const gemini = () => (client ??= new GoogleGenAI({ apiKey: requireEnv("GEMINI_API_KEY") }));

async function sendBatch(batch: string[], timeoutMs: number): Promise<number[][]> {
  const response = await gemini().models.embedContent({
    model: requireEnv("GEMINI_EMBEDDING_MODEL"),
    // One content object per text. A plain list of strings gives one combined vector.
    contents: batch.map((text) => ({ parts: [{ text }] })),
    config: { outputDimensionality: EMBEDDING_SIZE, httpOptions: { timeout: timeoutMs } },
  });
  return (response.embeddings ?? []).map((e) => e.values ?? []);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Indexing waits out the free tier's per-minute limit, which counts every text. */
export const embedDocuments = (chunks: Chunk[]) =>
  embedInBatches(chunks.map(documentInput), (batch) => retryOnQuota(() => sendBatch(batch, 60_000), sleep));

/** Used while a visitor waits, so it gives up sooner than indexing does. */
export const embedQueries = (texts: string[]) => embedInBatches(texts.map(queryInput), (batch) => sendBatch(batch, 10_000));
