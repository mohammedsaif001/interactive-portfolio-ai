import type { Chunk } from "./types";

/** Sections longer than this are split at paragraph breaks. */
const MAX_CHUNK_CHARS = 1500;

const slug = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "section";

/** Groups whole paragraphs into parts. A single paragraph over the limit stays whole. */
function splitSection(text: string): string[] {
  const parts: string[] = [];
  let part = "";
  for (const paragraph of text.split(/\n\s*\n/)) {
    const joined = part ? `${part}\n\n${paragraph}` : paragraph;
    if (part && joined.length > MAX_CHUNK_CHARS) {
      parts.push(part);
      part = paragraph;
    } else {
      part = joined;
    }
  }
  if (part) parts.push(part);
  return parts;
}

/**
 * Splits a knowledge document into one chunk per `## ` section.
 * `source` is the file name without `.md`. HTML comments are author notes and are never returned.
 */
export function chunkMarkdown(source: string, markdown: string): Chunk[] {
  const clean = markdown
    .replace(/^\ufeff/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/<!--[\s\S]*?-->/g, "");
  // Failing is safer than indexing a note that was meant to stay private.
  if (clean.includes("<!--")) throw new Error(`${source}: a comment is not closed with -->`);

  const lines = clean.split("\n");
  const titleAt = lines.findIndex((line) => line.trim() !== "");
  const title = /^# +(.+)$/.exec(lines[titleAt] ?? "")?.[1].trim();
  if (!title) throw new Error(`${source}: the document must start with a "# Title" line`);

  const sections = [{ heading: "Overview", lines: [] as string[] }];
  for (const line of lines.slice(titleAt + 1)) {
    const heading = /^## +(.+)$/.exec(line)?.[1].trim();
    if (heading) sections.push({ heading, lines: [] });
    else sections[sections.length - 1].lines.push(line);
  }

  const used = new Set<string>();
  const nextId = (base: string) => {
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return id;
  };

  return sections.flatMap(({ heading, lines: body }) => {
    const text = body.join("\n").trim();
    if (!text) return [];
    return splitSection(text).map((part) => ({ id: nextId(`${source}#${slug(heading)}`), title, heading, text: part }));
  });
}
