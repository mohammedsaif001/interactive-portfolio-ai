import { describe, expect, it, vi } from "vitest";
import { syncIndex, type IndexRecord, type SyncDeps } from "@/lib/assistant/indexSync";

const chunk = (id: string) => ({ id, title: "Doc", heading: "Part", text: `Text of ${id}` });

/** An in-memory stand-in for the index, so no test calls a real service. */
function fakeIndex(initialIds: string[] = []) {
  const ids = new Set(initialIds);
  const calls: string[] = [];
  const deps: SyncDeps = {
    embed: vi.fn(async (chunks) => chunks.map(() => [1])),
    upsert: vi.fn(async (records: IndexRecord[]) => {
      calls.push("upsert");
      for (const record of records) ids.add(record.id);
    }),
    listIds: vi.fn(async () => {
      calls.push("list");
      return [...ids];
    }),
    deleteIds: vi.fn(async (stale: string[]) => {
      calls.push("delete");
      for (const id of stale) ids.delete(id);
    }),
  };
  return { ids, calls, deps };
}

describe("syncIndex", () => {
  it("upserts every chunk with its title, heading and text as metadata", async () => {
    const { deps } = fakeIndex();

    await syncIndex([chunk("a#1")], deps);

    expect(deps.upsert).toHaveBeenCalledWith([
      { id: "a#1", values: [1], metadata: { title: "Doc", heading: "Part", text: "Text of a#1" } },
    ]);
  });

  it("removes IDs that no longer exist, after the upsert", async () => {
    const { ids, calls, deps } = fakeIndex(["a#1", "old#1", "old#2"]);

    const result = await syncIndex([chunk("a#1"), chunk("a#2")], deps);

    expect(result).toEqual({ upserted: 2, removed: 2 });
    expect([...ids].sort()).toEqual(["a#1", "a#2"]);
    expect(calls).toEqual(["upsert", "list", "delete"]);
  });

  it("does not call delete when nothing is stale", async () => {
    const { deps } = fakeIndex(["a#1"]);

    expect(await syncIndex([chunk("a#1")], deps)).toEqual({ upserted: 1, removed: 0 });
    expect(deps.deleteIds).not.toHaveBeenCalled();
  });

  it("changes nothing when there are no local chunks", async () => {
    const { ids, calls, deps } = fakeIndex(["a#1"]);

    await expect(syncIndex([], deps)).rejects.toThrow(/no chunks/i);
    expect(calls).toEqual([]);
    expect(deps.embed).not.toHaveBeenCalled();
    expect([...ids]).toEqual(["a#1"]);
  });

  it("deletes nothing when the upsert fails", async () => {
    const { deps } = fakeIndex(["old#1"]);
    deps.upsert = vi.fn(async () => {
      throw new Error("upsert failed");
    });

    await expect(syncIndex([chunk("a#1")], deps)).rejects.toThrow("upsert failed");
    expect(deps.deleteIds).not.toHaveBeenCalled();
  });

  it("refuses duplicate IDs before changing anything", async () => {
    const { calls, deps } = fakeIndex();

    await expect(syncIndex([chunk("a#1"), chunk("a#1")], deps)).rejects.toThrow(/duplicate/i);
    expect(calls).toEqual([]);
  });
});
