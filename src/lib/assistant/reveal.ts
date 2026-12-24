// Shows reply text smoothly. The model sends it in a few large blocks, which would otherwise
// appear all at once.

/** The slowest pace, in characters a second. */
const MIN_SPEED = 120;
/** A large backlog speeds up so that it is mostly shown within about this many seconds. */
const CATCH_UP_SECONDS = 0.45;

/** How many characters should be visible after `elapsedMs` more time. */
export function revealLength(shown: number, total: number, elapsedMs: number): number {
  const speed = Math.max(MIN_SPEED, (total - shown) / CATCH_UP_SECONDS);
  return Math.min(total, shown + Math.max(1, Math.round((speed * elapsedMs) / 1000)));
}

type TypistOptions = {
  /** Runs the callback before the next repaint, passing the time in milliseconds. */
  schedule?: (frame: (now: number) => void) => unknown;
  /** True when text should appear at once, as for visitors who ask for less motion. */
  instant?: () => boolean;
};

export function createTypist(show: (visible: string) => void, options: TypistOptions = {}) {
  const schedule = options.schedule ?? ((frame) => requestAnimationFrame(frame));
  let text = "";
  let shown = 0;
  let running = false;
  let stopped = false;
  let previous: number | undefined;
  const waiting: (() => void)[] = [];

  const release = () => {
    for (const done of waiting.splice(0)) done();
  };

  function frame(now: number) {
    if (stopped) return;
    // A long gap, such as a hidden tab, counts as one short step.
    const elapsed = previous === undefined ? 16 : Math.min(now - previous, 100);
    previous = now;
    shown = revealLength(shown, text.length, elapsed);
    // Do not cut an emoji in two.
    if (/[\ud800-\udbff]/.test(text.charAt(shown - 1))) shown++;
    show(text.slice(0, shown));

    if (shown < text.length) {
      schedule(frame);
    } else {
      running = false;
      previous = undefined;
      release();
    }
  }

  return {
    add(piece: string) {
      if (stopped) return;
      text += piece;
      if (!running && options.instant?.()) {
        shown = text.length;
        show(text);
      } else if (!running) {
        running = true;
        schedule(frame);
      }
    },
    /** Resolves when all the text added so far is visible. */
    finish(): Promise<void> {
      return !running || stopped ? Promise.resolve() : new Promise((resolve) => waiting.push(resolve));
    },
    stop() {
      stopped = true;
      release();
    },
  };
}

/**
 * Where the conversation should scroll to while following a reply: the bottom, but never so
 * far that the first line of the reply leaves the view.
 */
export function followTarget(bottom: number, replyTop: number | null, margin = 12): number {
  return replyTop === null ? bottom : Math.max(0, Math.min(bottom, replyTop - margin));
}
