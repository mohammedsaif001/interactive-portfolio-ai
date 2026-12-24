import { describe, expect, it } from "vitest";
import { LONG_MESSAGE_CHARS, MAX_MESSAGE_CHARS, MAX_SEARCH_PARTS, SEARCH_PART_CHARS } from "@/lib/assistant/config";
import { buildSearchTexts, mergeMatches, OVERVIEW_SEARCH_TEXT } from "@/lib/assistant/search";
import type { ChatTurn, Match } from "@/lib/assistant/types";

const user = (text: string): ChatTurn => ({ role: "user", text });
const bot = (text: string): ChatTurn => ({ role: "assistant", text });
const words = (text: string) => text.split(/\s+/).filter(Boolean);

/** The parts of a long message, without the overview search added after them. */
const messageParts = (messages: ChatTurn[]) => buildSearchTexts(messages).slice(0, -1);

describe("buildSearchTexts", () => {
  it("searches a short first question once", () => {
    expect(buildSearchTexts([user("What is Grounded Brain?")])).toEqual(["What is Grounded Brain?"]);
  });

  it("searches a follow-up alone and with the last two visitor messages", () => {
    const messages = [user("One"), bot("A"), user("Two"), bot("B"), user("Three"), bot("C"), user("What was hard?")];

    expect(buildSearchTexts(messages)).toEqual(["What was hard?", "Two\nThree\nWhat was hard?"]);
  });

  it("never searches with assistant text", () => {
    const texts = buildSearchTexts([bot("Greeting SECRET"), user("Hi"), bot("Reply SECRET"), user("More?")]);

    expect(texts.join(" ")).not.toContain("SECRET");
  });

  it("returns nothing without a visitor message", () => {
    expect(buildSearchTexts([])).toEqual([]);
  });

  it("does not split a message at the long-message limit", () => {
    const text = "a".repeat(LONG_MESSAGE_CHARS);

    expect(buildSearchTexts([user(text)])).toEqual([text]);
  });

  it("adds one search for the overview documents after a long message", () => {
    const texts = buildSearchTexts([user("We need careful engineers. ".repeat(60))]);

    expect(texts.at(-1)).toBe(OVERVIEW_SEARCH_TEXT);
    expect(texts.filter((text) => text === OVERVIEW_SEARCH_TEXT)).toHaveLength(1);
    expect(buildSearchTexts([user("What is Grounded Brain?")])).not.toContain(OVERVIEW_SEARCH_TEXT);
  });

  it("splits a long message into parts that cover all of it, in order", () => {
    const message = Array.from({ length: 40 }, (_, i) => `Requirement ${i}: build and review services. Ship them.`).join("\n");

    const parts = messageParts([user("earlier"), bot("x"), user(message)]);

    expect(parts.length).toBeGreaterThan(1);
    expect(words(parts.join(" "))).toEqual(words(message));
    expect(parts.every((p) => p.length <= SEARCH_PART_CHARS)).toBe(true);
  });

  it("makes parts larger instead of dropping the end of a 6000-character message", () => {
    const message = `${"We need careful engineers. ".repeat(230).slice(0, MAX_MESSAGE_CHARS - 20)} FINAL_REQUIREMENT`;

    const parts = messageParts([user(message)]);

    expect(parts.length).toBeLessThanOrEqual(MAX_SEARCH_PARTS);
    expect(parts[parts.length - 1]).toMatch(/FINAL_REQUIREMENT$/);
    expect(words(parts.join(" "))).toEqual(words(message));
  });

  it("covers a long message with no spaces, lines or sentences", () => {
    const message = "x".repeat(MAX_MESSAGE_CHARS);

    const parts = messageParts([user(message)]);

    expect(parts.length).toBeLessThanOrEqual(MAX_SEARCH_PARTS);
    expect(parts.join("")).toBe(message);
  });
});

const match = (id: string, score = 0.9): Match => ({ id, score, title: "T", heading: "H", text: id });

describe("mergeMatches", () => {
  it("takes turns between result lists", () => {
    const merged = mergeMatches([[match("a1"), match("a2"), match("a3")], [match("b1"), match("b2")]], 4);

    expect(merged.map((m) => m.id)).toEqual(["a1", "b1", "a2", "b2"]);
  });

  it("removes duplicates and still fills the cap", () => {
    const merged = mergeMatches([[match("same"), match("a2")], [match("same"), match("b2")]], 3);

    expect(merged.map((m) => m.id)).toEqual(["same", "a2", "b2"]);
  });

  it("applies a minimum score only when given", () => {
    const results = [[match("high", 0.8), match("low", 0.2)]];

    expect(mergeMatches(results, 5)).toHaveLength(2);
    expect(mergeMatches(results, 5, 0.5).map((m) => m.id)).toEqual(["high"]);
  });

  it("handles empty lists", () => {
    expect(mergeMatches([], 5)).toEqual([]);
    expect(mergeMatches([[], []], 5)).toEqual([]);
  });
});
