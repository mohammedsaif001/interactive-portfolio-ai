import { describe, expect, it, vi } from "vitest";
import { MAX_CONTEXT_CHUNKS, MAX_CONTEXT_CHUNKS_LONG, TOP_K } from "@/lib/assistant/config";
import { retrieve } from "@/lib/assistant/retrieve";

/** Each search returns its own TOP_K results, so the caps are visible. */
function fakeDeps() {
  const embed = vi.fn(async (texts: string[]) => texts.map((_, i) => [i]));
  const search = vi.fn(async ([part]: number[], topK: number) =>
    Array.from({ length: topK }, (_, rank) => ({ id: `${part}-${rank}`, score: 1, title: "T", heading: "H", text: "x" })),
  );
  return { embed, search };
}

describe("retrieve", () => {
  it("embeds all search texts in one request and searches each", async () => {
    const deps = fakeDeps();

    const matches = await retrieve(
      [
        { role: "user", text: "Tell me about Grounded Brain" },
        { role: "assistant", text: "It is a notebook." },
        { role: "user", text: "What was hard?" },
      ],
      deps,
    );

    expect(deps.embed).toHaveBeenCalledTimes(1);
    expect(deps.search.mock.calls).toEqual([
      [[0], TOP_K],
      [[1], TOP_K],
    ]);
    expect(matches).toHaveLength(MAX_CONTEXT_CHUNKS);
  });

  it("allows more chunks for a long message", async () => {
    const long = "We need someone who can design services. ".repeat(60);

    const matches = await retrieve([{ role: "user", text: long }], fakeDeps());

    expect(matches).toHaveLength(MAX_CONTEXT_CHUNKS_LONG);
  });

  it("makes no calls without a visitor message", async () => {
    const deps = fakeDeps();

    expect(await retrieve([], deps)).toEqual([]);
    expect(deps.embed).not.toHaveBeenCalled();
  });

  it("lets errors reach the caller", async () => {
    const deps = fakeDeps();
    deps.search.mockRejectedValueOnce(new Error("search down"));

    await expect(retrieve([{ role: "user", text: "Hi" }], deps)).rejects.toThrow("search down");
  });
});
