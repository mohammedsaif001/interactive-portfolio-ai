import { describe, expect, it, vi } from "vitest";
import { EMBEDDING_SIZE } from "@/lib/assistant/config";
import { documentInput, embedInBatches, EMBED_BATCH_SIZE, queryInput, QUOTA_ATTEMPTS, retryOnQuota } from "@/lib/assistant/embedding";

const vector = (first = 0) => [first, ...Array<number>(EMBEDDING_SIZE - 1).fill(0)];

describe("embedding inputs", () => {
  it("prefixes documents with their title and keeps the heading in the text", () => {
    const chunk = { id: "a#b", title: "Doc", heading: "Part", text: "Body." };

    expect(documentInput(chunk)).toBe("title: Doc | text: Part\nBody.");
  });

  it("prefixes queries with the search task", () => {
    expect(queryInput("What was hard?")).toBe("task: search result | query: What was hard?");
  });
});

const quotaError = (message = "Quota exceeded. Please retry in 2.4s.") => Object.assign(new Error(message), { status: 429 });

describe("retryOnQuota", () => {
  it("waits for the suggested time, then tries again", async () => {
    const sleep = vi.fn(async () => {});
    const run = vi.fn().mockRejectedValueOnce(quotaError()).mockResolvedValue("done");

    await expect(retryOnQuota(run, sleep)).resolves.toBe("done");
    expect(sleep).toHaveBeenCalledWith(3400);
  });

  it("waits a minute when no time is suggested, and never longer", async () => {
    const sleep = vi.fn(async () => {});
    const run = vi
      .fn()
      .mockRejectedValueOnce(quotaError("Quota exceeded."))
      .mockRejectedValueOnce(quotaError("Please retry in 9000s."))
      .mockResolvedValue("done");

    await retryOnQuota(run, sleep);

    expect(sleep.mock.calls).toEqual([[60_000], [60_000]]);
  });

  it("gives up after a few tries, so a used-up daily quota does not hang", async () => {
    const run = vi.fn().mockRejectedValue(quotaError());

    await expect(retryOnQuota(run, async () => {})).rejects.toThrow(/quota/i);
    expect(run).toHaveBeenCalledTimes(QUOTA_ATTEMPTS);
  });

  it("passes other errors on at once", async () => {
    const run = vi.fn().mockRejectedValue(Object.assign(new Error("bad key"), { status: 400 }));

    await expect(retryOnQuota(run, async () => {})).rejects.toThrow("bad key");
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe("embedInBatches", () => {
  it("sends batches within the limit and keeps the order", async () => {
    const texts = Array.from({ length: EMBED_BATCH_SIZE * 2 + 5 }, (_, i) => String(i));
    const send = vi.fn(async (batch: string[]) => batch.map((text) => vector(Number(text))));

    const vectors = await embedInBatches(texts, send);

    expect(send.mock.calls.map(([batch]) => batch.length)).toEqual([EMBED_BATCH_SIZE, EMBED_BATCH_SIZE, 5]);
    expect(vectors.map((v) => v[0])).toEqual(texts.map(Number));
  });

  it("makes no call for an empty list", async () => {
    const send = vi.fn(async () => []);

    expect(await embedInBatches([], send)).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });

  it("throws when the number of vectors is wrong, such as one combined vector", async () => {
    await expect(embedInBatches(["a", "b"], async () => [vector()])).rejects.toThrow(/2 .*got 1/);
  });

  it("throws when a vector has the wrong size", async () => {
    await expect(embedInBatches(["a"], async () => [[1, 2, 3]])).rejects.toThrow(/size 3/);
  });
});
