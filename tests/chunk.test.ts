import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chunkMarkdown } from "@/lib/assistant/chunk";

describe("chunkMarkdown", () => {
  it("makes one chunk per ## section, keeping the title and heading", () => {
    const md = "# My Doc\n\n## First part\n\nAlpha.\n\n## Second part\n\nBeta.\n\n### Detail\n\nGamma.\n";

    expect(chunkMarkdown("my-doc", md)).toEqual([
      { id: "my-doc#first-part", title: "My Doc", heading: "First part", text: "Alpha." },
      { id: "my-doc#second-part", title: "My Doc", heading: "Second part", text: "Beta.\n\n### Detail\n\nGamma." },
    ]);
  });

  it("calls text before the first section Overview", () => {
    const [first] = chunkMarkdown("doc", "# Title\n\nIntro text.\n\n## Next\n\nMore.");

    expect(first).toEqual({ id: "doc#overview", title: "Title", heading: "Overview", text: "Intro text." });
  });

  it("numbers repeated headings", () => {
    const md = "# T\n\n## Role\n\nOne.\n\n## Role\n\nTwo.\n\n## Role!\n\nThree.";

    expect(chunkMarkdown("doc", md).map((c) => c.id)).toEqual(["doc#role", "doc#role-2", "doc#role-3"]);
  });

  it("keeps IDs unique when a numbered ID matches a real heading", () => {
    const md = "# T\n\n## Role 2\n\nOne.\n\n## Role\n\nTwo.\n\n## Role\n\nThree.";
    const ids = chunkMarkdown("doc", md).map((c) => c.id);

    expect(new Set(ids).size).toBe(3);
  });

  it("splits long sections at paragraph breaks without losing text", () => {
    const paragraphs = ["a", "b", "c", "d"].map((letter) => letter.repeat(600));
    const chunks = chunkMarkdown("doc", `# T\n\n## Long\n\n${paragraphs.join("\n\n")}`);

    expect(chunks.map((c) => c.id)).toEqual(["doc#long", "doc#long-2"]);
    expect(chunks.every((c) => c.heading === "Long" && c.text.length <= 1500)).toBe(true);
    expect(chunks.map((c) => c.text).join("\n\n")).toBe(paragraphs.join("\n\n"));
  });

  it("keeps a single oversized paragraph whole", () => {
    const text = "x".repeat(2000);

    expect(chunkMarkdown("doc", `# T\n\n## Big\n\n${text}`).map((c) => c.text)).toEqual([text]);
  });

  it("handles Windows line endings and a byte order mark", () => {
    const chunks = chunkMarkdown("doc", "\ufeff# T\r\n\r\n## A\r\n\r\nLine one\r\nLine two\r\n");

    expect(chunks).toEqual([{ id: "doc#a", title: "T", heading: "A", text: "Line one\nLine two" }]);
  });

  it("removes HTML comments, including ones that span lines or contain headings", () => {
    const md = "<!-- author\nnote -->\n# T\n\n## A\n\nKeep <!-- hide --> this.\n\n<!--\n## Secret\n\nPrivate\n-->";
    const chunks = chunkMarkdown("doc", md);

    expect(chunks.map((c) => c.heading)).toEqual(["A"]);
    expect(chunks[0].text).not.toMatch(/hide|Private|<!--/);
  });

  it("fails on an unclosed comment instead of indexing the note", () => {
    expect(() => chunkMarkdown("doc", "# T\n\n## A\n\nText\n<!-- private note")).toThrow(/doc.*comment/i);
  });

  it("skips empty sections", () => {
    const md = "# T\n\n## Empty\n\n## Only a comment\n\n<!-- later -->\n\n## Real\n\nText.";

    expect(chunkMarkdown("doc", md).map((c) => c.heading)).toEqual(["Real"]);
  });

  it("fails clearly when the title is missing", () => {
    expect(() => chunkMarkdown("no-title", "## A\n\nText.")).toThrow(/no-title.*title/i);
  });

  it("chunks every knowledge document with unique IDs", () => {
    const chunks = readdirSync("knowledge")
      .filter((file) => file.endsWith(".md"))
      .flatMap((file) => chunkMarkdown(file.replace(/\.md$/, ""), readFileSync(`knowledge/${file}`, "utf8")));

    expect(chunks.length).toBeGreaterThan(0);
    expect(new Set(chunks.map((c) => c.id)).size).toBe(chunks.length);
  });
});
