import { describe, expect, it } from "vitest";
import * as config from "@/lib/assistant/config";

describe("assistant config", () => {
  it("uses positive whole numbers for every setting", () => {
    const values = Object.values(config);

    expect(values.length).toBeGreaterThan(0);
    for (const value of values) {
      expect(Number.isInteger(value) && value > 0).toBe(true);
    }
  });

  it("keeps the message and search sizes in order", () => {
    expect(config.MAX_HISTORY_CHARS).toBeLessThanOrEqual(config.MAX_MESSAGE_CHARS);
    expect(config.LONG_MESSAGE_CHARS).toBeLessThan(config.MAX_MESSAGE_CHARS);
    expect(config.SEARCH_PART_CHARS).toBeLessThanOrEqual(config.LONG_MESSAGE_CHARS);
  });

  it("leaves room in the context for the search results", () => {
    expect(config.TOP_K).toBeLessThanOrEqual(config.MAX_CONTEXT_CHUNKS);
    expect(config.MAX_CONTEXT_CHUNKS).toBeLessThanOrEqual(config.MAX_CONTEXT_CHUNKS_LONG);
    // Every part of a long message can contribute at least one chunk.
    expect(config.MAX_SEARCH_PARTS).toBeLessThanOrEqual(config.MAX_CONTEXT_CHUNKS_LONG);
  });
});
