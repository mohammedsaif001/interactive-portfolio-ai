import "server-only";
import { GoogleGenAI } from "@google/genai";
import { EMBEDDING_SIZE, MAX_OUTPUT_TOKENS, MODEL_TIMEOUT_MS } from "@/lib/assistant/config";
import { documentInput, embedInBatches, queryInput, retryOnQuota } from "@/lib/assistant/embedding";
import { toModelContents } from "@/lib/assistant/fallback";
import type { ChatTurn, Chunk } from "@/lib/assistant/types";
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

/** One attempt with one model. No retries here: a failure moves on to the backup model. */
export async function* streamModel(
  model: string,
  system: string,
  messages: ChatTurn[],
  signal: AbortSignal,
  /** The answer tests use this to report token counts. */
  onUsage?: (tokens: { prompt: number; reply: number }) => void,
): AsyncIterable<string> {
  // A visitor who has left must not cost another request.
  signal.throwIfAborted();
  const stream = await gemini().models.generateContentStream({
    model,
    contents: toModelContents(messages),
    config: {
      systemInstruction: system,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      abortSignal: AbortSignal.any([signal, AbortSignal.timeout(MODEL_TIMEOUT_MS)]),
    },
  });
  for await (const chunk of stream) {
    const usage = chunk.usageMetadata;
    if (onUsage && usage?.promptTokenCount) onUsage({ prompt: usage.promptTokenCount, reply: usage.candidatesTokenCount ?? 0 });
    if (chunk.text) yield chunk.text;
  }
}
