import type { Chunk } from "./types";

export type ChunkMetadata = Pick<Chunk, "title" | "heading" | "text">;
export type IndexRecord = { id: string; values: number[]; metadata: ChunkMetadata };

export type SyncDeps = {
  embed(chunks: Chunk[]): Promise<number[][]>;
  upsert(records: IndexRecord[]): Promise<void>;
  /** Every ID in the index, across all pages. */
  listIds(): Promise<string[]>;
  deleteIds(ids: string[]): Promise<void>;
};

/** Makes the index match the local chunks. Nothing is deleted unless the upsert succeeded. */
export async function syncIndex(chunks: Chunk[], deps: SyncDeps): Promise<{ upserted: number; removed: number }> {
  // An empty list would otherwise delete the whole index, for example after a wrong folder path.
  if (chunks.length === 0) throw new Error("Found no chunks to index. The index was not changed.");
  const current = new Set(chunks.map((c) => c.id));
  if (current.size !== chunks.length) throw new Error("Duplicate chunk IDs. The index was not changed.");

  const vectors = await deps.embed(chunks);
  await deps.upsert(
    chunks.map(({ id, title, heading, text }, i) => ({ id, values: vectors[i], metadata: { title, heading, text } })),
  );

  const stale = (await deps.listIds()).filter((id) => !current.has(id));
  if (stale.length > 0) await deps.deleteIds(stale);

  return { upserted: chunks.length, removed: stale.length };
}
