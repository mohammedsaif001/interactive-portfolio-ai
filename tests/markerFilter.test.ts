import { describe, expect, it } from "vitest";
import { createMarkerFilter } from "@/lib/assistant/markerFilter";
import { NO_INFO_MARKER } from "@/lib/assistant/prompt";

function run(pieces: string[]) {
  const filter = createMarkerFilter(NO_INFO_MARKER);
  const sent = pieces.map((piece) => filter.push(piece));
  sent.push(filter.flush());
  return { sent, text: sent.join(""), found: filter.found() };
}

describe("createMarkerFilter", () => {
  it("passes ordinary text through unchanged", () => {
    expect(run(["Hello ", "there."])).toMatchObject({ text: "Hello there.", found: false });
  });

  it("removes the marker and reports it", () => {
    expect(run([`I don't have that. ${NO_INFO_MARKER}`])).toMatchObject({ text: "I don't have that. ", found: true });
  });

  it("removes the marker however it is split, without ever sending part of it", () => {
    const reply = `No details.${NO_INFO_MARKER}`;
    for (let cut = 1; cut < reply.length; cut++) {
      const result = run([reply.slice(0, cut), reply.slice(cut)]);

      expect(result.text).toBe("No details.");
      expect(result.found).toBe(true);
      expect(result.sent.some((piece) => piece.includes("["))).toBe(false);
    }
  });

  it("removes the marker sent one character at a time", () => {
    expect(run([..."Ok " + NO_INFO_MARKER])).toMatchObject({ text: "Ok ", found: true });
  });

  it("removes every copy, wherever it appears", () => {
    expect(run([`A ${NO_INFO_MARKER} B ${NO_INFO_MARKER}`])).toMatchObject({ text: "A  B ", found: true });
  });

  it("does not hold back more than a possible start of the marker", () => {
    const filter = createMarkerFilter(NO_INFO_MARKER);

    expect(filter.push("Array [0] works")).toBe("Array [0] works");
    expect(filter.push(" see [")).toBe(" see ");
    expect(filter.push("1]")).toBe("[1]");
  });

  it("keeps a single bracket at the end of a reply", () => {
    expect(run(["See ["])).toMatchObject({ text: "See [", found: false });
  });

  it("drops a marker that was cut off at the end", () => {
    expect(run(["Not sure. [[NO_IN"])).toMatchObject({ text: "Not sure. ", found: true });
  });
});
