import "server-only";
import { Pinecone } from "@pinecone-database/pinecone";
import { EMBEDDING_SIZE } from "@/lib/assistant/config";
import type { ChunkMetadata, IndexRecord } from "@/lib/assistant/indexSync";
import type { Match } from "@/lib/assistant/types";
import { requireEnv } from "./env";

const NAMESPACE = "knowledge";
const BATCH_SIZE = 100;

let client: Pinecone | undefined;
const pinecone = () => (client ??= new Pinecone({ apiKey: requireEnv("PINECONE_API_KEY") }));
const knowledge = () => pinecone().index<ChunkMetadata>({ name: requireEnv("PINECONE_INDEX") }).namespace(NAMESPACE);

const batches = <T>(items: T[]) =>
  Array.from({ length: Math.ceil(items.length / BATCH_SIZE) }, (_, i) => items.slice(i * BATCH_SIZE, (i + 1) * BATCH_SIZE));

/** Creates the index if it is missing. Fails if an existing one can't take our own vectors. */
export async function ensureIndex(): Promise<"created" | "exists"> {
  const name = requireEnv("PINECONE_INDEX");
  const { indexes = [] } = await pinecone().listIndexes();

  if (!indexes.some((index) => index.name === name)) {
    await pinecone().createIndex({
      name,
      dimension: EMBEDDING_SIZE,
      metric: "cosine",
      // The free plan's region.
      spec: { serverless: { cloud: "aws", region: "us-east-1" } },
      waitUntilReady: true,
      timeout: 120_000,
    });
    return "created";
  }

  const { schema } = await pinecone().describeIndex(name);
  const fields: Record<string, unknown> = schema?.fields ?? {};
  const dense = fields["_values"] as { dimension?: number; metric?: string } | undefined;
  // An index set up for Pinecone's own embedding model has other fields instead of _values.
  if (!dense || dense.dimension !== EMBEDDING_SIZE || dense.metric !== "cosine") {
    throw new Error(
      `Pinecone index "${name}" must be a plain dense index (${EMBEDDING_SIZE} dimensions, cosine, no Pinecone embedding model). ` +
        "Delete it or set PINECONE_INDEX to a new name.",
    );
  }
  return "exists";
}

export async function upsertRecords(records: IndexRecord[]): Promise<void> {
  for (const batch of batches(records)) await knowledge().upsert({ records: batch });
}

export async function listAllIds(): Promise<string[]> {
  const ids: string[] = [];
  let paginationToken: string | undefined;
  do {
    const page = await knowledge().listPaginated({ paginationToken });
    for (const vector of page.vectors ?? []) if (vector.id) ids.push(vector.id);
    paginationToken = page.pagination?.next;
  } while (paginationToken);
  return ids;
}

export async function deleteIds(ids: string[]): Promise<void> {
  for (const batch of batches(ids)) await knowledge().deleteMany({ ids: batch });
}

export async function searchIndex(vector: number[], topK: number): Promise<Match[]> {
  const { matches = [] } = await knowledge().query({ vector, topK, includeMetadata: true });
  return matches.flatMap(({ id, score = 0, metadata }) =>
    metadata ? [{ id, score, title: metadata.title, heading: metadata.heading, text: metadata.text }] : [],
  );
}
