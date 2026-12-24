import { LONG_MESSAGE_CHARS, MAX_SEARCH_PARTS, SEARCH_PART_CHARS } from "./config";
import type { ChatTurn, Match } from "./types";

/** Lines, then sentences, then words. Only a word longer than a whole part is cut. */
function pieces(text: string, size: number): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?;])\s+/))
    .flatMap((sentence) => (sentence.length > size ? sentence.split(/\s+/) : [sentence]))
    .flatMap((piece) => piece.match(new RegExp(`.{1,${size}}`, "g")) ?? []);
}

function pack(units: string[], size: number): string[] {
  const parts: string[] = [];
  let part = "";
  for (const unit of units) {
    const joined = part ? `${part} ${unit}` : unit;
    if (part && joined.length > size) {
      parts.push(part);
      part = unit;
    } else {
      part = joined;
    }
  }
  if (part) parts.push(part);
  return parts;
}

/** Covers the whole message. When it needs too many parts, the parts grow; nothing is dropped. */
function splitLong(message: string): string[] {
  let size = Math.max(SEARCH_PART_CHARS, Math.ceil(message.length / MAX_SEARCH_PARTS));
  let parts = pack(pieces(message, size), size);
  while (parts.length > MAX_SEARCH_PARTS) {
    size = Math.ceil(size * 1.1);
    parts = pack(pieces(message, size), size);
  }
  return parts;
}

/**
 * Searched along with the parts of a long message, usually a job description. A job's wording can
 * miss a relevant project, so this brings in the overview documents that list them.
 */
export const OVERVIEW_SEARCH_TEXT = "Overview of Mohammed's GenAI projects, AI assistant work and technical skills";

/** What to search for. Only the visitor's own words are used. */
export function buildSearchTexts(messages: ChatTurn[]): string[] {
  const visitor = messages.filter((m) => m.role === "user").map((m) => m.text.trim());
  const question = visitor.pop();
  if (!question) return [];
  if (question.length > LONG_MESSAGE_CHARS) return [...splitLong(question), OVERVIEW_SEARCH_TEXT];

  const earlier = visitor.slice(-2);
  // The second text lets a follow-up such as "what was hard about it?" find the right topic.
  return earlier.length > 0 ? [question, [...earlier, question].join("\n")] : [question];
}

/** Takes turns between the result lists, so that every searched part contributes. */
export function mergeMatches(results: Match[][], limit: number, minScore?: number): Match[] {
  const merged = new Map<string, Match>();
  const deepest = Math.max(0, ...results.map((list) => list.length));

  for (let rank = 0; rank < deepest; rank++) {
    for (const list of results) {
      const match = list[rank];
      if (merged.size >= limit) return [...merged.values()];
      if (!match || merged.has(match.id) || (minScore !== undefined && match.score < minScore)) continue;
      merged.set(match.id, match);
    }
  }
  return [...merged.values()];
}
