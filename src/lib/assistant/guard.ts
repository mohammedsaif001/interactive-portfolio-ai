// Guardrails applied to the reply in code, so they do not depend on the model obeying its instructions.
import { createMarkerFilter } from "./markerFilter";

/**
 * Handles the model's signal for a request that is out of scope. If a reply starts with it,
 * nothing else the model writes is shown, and the caller sends a fixed refusal instead.
 */
export function createOffTopicGate(marker: string) {
  let start = "";
  let decided = false;
  let offTopic = false;
  const later = createMarkerFilter(marker);

  return {
    push(text: string): string {
      if (offTopic) return "";
      if (decided) return later.push(text);
      start += text;
      const trimmed = start.trimStart();
      if (trimmed.startsWith(marker)) {
        offTopic = true;
        return "";
      }
      // Held while it could still turn out to be the signal.
      if (marker.startsWith(trimmed)) return "";
      decided = true;
      return later.push(start);
    },
    /** Call once, after the last piece. */
    flush(): string {
      if (offTopic) return "";
      if (decided) return later.flush();
      // A signal that was cut off still counts.
      if (start.trim().length > 1) {
        offTopic = true;
        return "";
      }
      return start;
    },
    offTopic: () => offTopic,
  };
}

/** This many words in a row copied from the instructions counts as a leak. */
const LEAK_WORDS = 8;

const wordsOf = (text: string) => [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ word: m[0].toLowerCase(), at: m.index }));

function runsOf(texts: string[]): string[][] {
  return texts.flatMap((text) => {
    const words = wordsOf(text).map((w) => w.word);
    return Array.from({ length: Math.max(0, words.length - LEAK_WORDS + 1) }, (_, i) => words.slice(i, i + LEAK_WORDS));
  });
}

/**
 * Stops a reply that copies the instructions. It compares words only, so letter case and
 * punctuation make no difference. A translation or a rewording would get past it; what really
 * protects secrets is that none are ever put in the prompt.
 *
 * `allowed` is text the reply may repeat, such as the basic facts and the searched sections.
 */
export function createLeakGuard(secret: string[], allowed: string[]) {
  const allowedRuns = new Set(runsOf(allowed).map((run) => run.join(" ")));
  const secretRuns = runsOf(secret).filter((run) => !allowedRuns.has(run.join(" ")));
  const full = new Set(secretRuns.map((run) => run.join(" ")));
  const starts = new Set(secretRuns.flatMap((run) => run.slice(0, -1).map((_, i) => run.slice(0, i + 1).join(" "))));

  let text = "";
  let sent = 0;
  let leaked = false;

  function release(final: boolean): string {
    if (leaked) return "";
    const found = wordsOf(text);
    // The last word may still be growing, so it is not judged until more text arrives.
    const growing = !final && /[\p{L}\p{N}]$/u.test(text);
    const words = growing ? found.slice(0, -1) : found;
    const joined = (from: number, to: number) => words.slice(from, to).map((w) => w.word).join(" ");
    const upTo = (end: number) => {
      const piece = text.slice(sent, Math.max(sent, end));
      sent += piece.length;
      return piece;
    };

    for (let i = 0; i + LEAK_WORDS <= words.length; i++) {
      if (full.has(joined(i, i + LEAK_WORDS))) {
        leaked = true;
        return upTo(words[i].at);
      }
    }
    if (final) return upTo(text.length);

    // Held back: any ending that could be the start of a copied run, and the growing word.
    let end = growing ? found[found.length - 1].at : text.length;
    for (let i = Math.max(0, words.length - LEAK_WORDS + 1); i < words.length; i++) {
      if (starts.has(joined(i, words.length))) {
        end = words[i].at;
        break;
      }
    }
    return upTo(end);
  }

  return {
    push(piece: string): string {
      text += piece;
      return release(false);
    },
    /** Call once, after the last piece. */
    flush: () => release(true),
    leaked: () => leaked,
  };
}
