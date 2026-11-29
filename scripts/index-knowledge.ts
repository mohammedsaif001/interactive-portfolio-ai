// Makes the Pinecone index match the Markdown files in knowledge/. Run: npm run index:knowledge
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chunkMarkdown } from "@/lib/assistant/chunk";
import { syncIndex } from "@/lib/assistant/indexSync";
import { embedDocuments } from "@/lib/server/gemini";
import { deleteIds, ensureIndex, listAllIds, upsertRecords } from "@/lib/server/pinecone";

async function main() {
  const folder = "knowledge";
  const files = readdirSync(folder).filter((file) => file.endsWith(".md"));
  const chunks = files.flatMap((file) => chunkMarkdown(file.replace(/\.md$/, ""), readFileSync(join(folder, file), "utf8")));
  console.log(`Read ${files.length} documents: ${chunks.length} chunks.`);
  // Checked here too, so that an empty folder does not even create the index.
  if (chunks.length === 0) throw new Error("Found no chunks to index. The index was not changed.");

  console.log(`Index: ${await ensureIndex()}.`);
  const { upserted, removed } = await syncIndex(chunks, {
    embed: embedDocuments,
    upsert: upsertRecords,
    listIds: listAllIds,
    deleteIds,
  });
  console.log(`Upserted ${upserted} chunks. Removed ${removed}.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? `${error.name}: ${error.message}` : "Indexing failed.");
  process.exitCode = 1;
});
