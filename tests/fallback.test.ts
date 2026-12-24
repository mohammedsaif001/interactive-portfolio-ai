import { describe, expect, it, vi } from "vitest";
import { streamWithFallback, toModelContents } from "@/lib/assistant/fallback";

type Script = (string | Error)[];

/** A fake model: yields its strings, and throws where the script has an Error. */
function fakeOpen(scripts: Record<string, Script>) {
  return vi.fn(async function* (model: string) {
    for (const step of scripts[model]) {
      if (step instanceof Error) throw step;
      yield step;
    }
  });
}

async function collect(stream: AsyncIterable<{ model: string; text: string }>) {
  const pieces: { model: string; text: string }[] = [];
  try {
    for await (const piece of stream) pieces.push(piece);
  } catch (error) {
    return { pieces, error: error as Error };
  }
  return { pieces, error: undefined };
}

describe("streamWithFallback", () => {
  it("uses only the first model when it works", async () => {
    const open = fakeOpen({ main: ["Hel", "lo"], backup: ["no"] });

    const { pieces } = await collect(streamWithFallback(["main", "backup"], open));

    expect(pieces).toEqual([
      { model: "main", text: "Hel" },
      { model: "main", text: "lo" },
    ]);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["fails before sending text", [new Error("quota")]],
    ["returns nothing", []],
    ["returns only empty pieces", ["", ""]],
    ["fails after only empty pieces", ["", new Error("broke")]],
  ])("tries the backup when the first model %s", async (_name, script) => {
    const open = fakeOpen({ main: script, backup: ["Backup reply"] });

    const { pieces, error } = await collect(streamWithFallback(["main", "backup"], open));

    expect(error).toBeUndefined();
    expect(pieces).toEqual([{ model: "backup", text: "Backup reply" }]);
  });

  it("passes the error on, without switching, once text has been sent", async () => {
    const open = fakeOpen({ main: ["Partial", new Error("stream broke")], backup: ["no"] });

    const { pieces, error } = await collect(streamWithFallback(["main", "backup"], open));

    expect(pieces).toEqual([{ model: "main", text: "Partial" }]);
    expect(error?.message).toBe("stream broke");
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("throws when every model fails", async () => {
    const open = fakeOpen({ main: [new Error("one")], backup: [] });

    const { pieces, error } = await collect(streamWithFallback(["main", "backup"], open));

    expect(pieces).toEqual([]);
    expect(error).toBeInstanceOf(AggregateError);
    expect((error as AggregateError).errors).toHaveLength(2);
    expect(open).toHaveBeenCalledTimes(2);
  });
});

describe("toModelContents", () => {
  it("maps assistant turns to Gemini's model role", () => {
    expect(
      toModelContents([
        { role: "user", text: "Hi" },
        { role: "assistant", text: "Hello" },
      ]),
    ).toEqual([
      { role: "user", parts: [{ text: "Hi" }] },
      { role: "model", parts: [{ text: "Hello" }] },
    ]);
  });
});
