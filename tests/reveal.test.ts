import { describe, expect, it, vi } from "vitest";
import { createTypist, followTarget, revealLength } from "@/lib/assistant/reveal";

describe("revealLength", () => {
  it("always moves forward and never past the end", () => {
    expect(revealLength(0, 500, 16)).toBeGreaterThan(0);
    expect(revealLength(10, 11, 1)).toBe(11);
    expect(revealLength(498, 500, 1000)).toBe(500);
    expect(revealLength(500, 500, 16)).toBe(500);
  });

  it("moves faster when more text is waiting", () => {
    expect(revealLength(0, 2000, 16)).toBeGreaterThan(revealLength(0, 200, 16));
  });

  it.each([100, 400, 1500])("shows a %i-character block gradually, within 3 seconds", (total) => {
    let shown = 0;
    let frames = 0;
    let biggestStep = 0;
    while (shown < total) {
      const next = revealLength(shown, total, 16);
      biggestStep = Math.max(biggestStep, next - shown);
      shown = next;
      frames++;
    }

    expect(frames).toBeGreaterThan(20);
    expect(frames * 16).toBeLessThan(3000);
    expect(biggestStep).toBeLessThan(total / 10);
  });
});

/** A typist whose animation frames are run by hand. */
function manualTypist(instant = false) {
  const queue: ((now: number) => void)[] = [];
  const shown: string[] = [];
  let now = 0;
  const typist = createTypist((text) => shown.push(text), { schedule: (frame) => queue.push(frame), instant: () => instant });
  const frame = () => queue.shift()?.((now += 16));
  const runAll = () => {
    for (let i = 0; queue.length && i < 5000; i++) frame();
  };
  return { typist, shown, frame, runAll, queue };
}

describe("createTypist", () => {
  it("reveals a large block over many frames, ending with all of it", () => {
    const { typist, shown, runAll } = manualTypist();

    typist.add("a".repeat(400));
    expect(shown).toEqual([]);
    runAll();

    expect(shown.length).toBeGreaterThan(20);
    expect(shown.every((text, i) => i === 0 || text.length > shown[i - 1].length)).toBe(true);
    expect(shown.at(-1)).toBe("a".repeat(400));
  });

  it("keeps one frame loop when more text arrives while revealing", () => {
    const { typist, shown, frame, runAll, queue } = manualTypist();

    typist.add("Hello ");
    frame();
    typist.add("world");
    expect(queue).toHaveLength(1);
    runAll();

    expect(shown.at(-1)).toBe("Hello world");
  });

  it("finishes only after everything is shown", async () => {
    const { typist, runAll } = manualTypist();
    const done = vi.fn();
    typist.add("x".repeat(200));

    const finished = typist.finish().then(done);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    runAll();
    await finished;

    expect(done).toHaveBeenCalled();
  });

  it("finishes at once when there is nothing left", async () => {
    await expect(manualTypist().typist.finish()).resolves.toBeUndefined();
  });

  it("shows text immediately when motion is reduced", () => {
    const { typist, shown, queue } = manualTypist(true);

    typist.add("All at once");

    expect(shown).toEqual(["All at once"]);
    expect(queue).toHaveLength(0);
  });

  it("never shows half of an emoji", () => {
    const { typist, shown, runAll } = manualTypist();

    typist.add("🚀".repeat(100));
    runAll();

    expect(shown.every((text) => !/[\ud800-\udbff]$/.test(text))).toBe(true);
    expect(shown.at(-1)).toBe("🚀".repeat(100));
  });

  it("stops for good, releasing anyone waiting", async () => {
    const { typist, shown, frame, runAll } = manualTypist();
    typist.add("y".repeat(300));
    frame();
    const finished = typist.finish();

    typist.stop();
    runAll();
    typist.add("more");

    await finished;
    expect(shown).toHaveLength(1);
  });
});

describe("followTarget", () => {
  it("follows the bottom while there is no reply yet", () => {
    expect(followTarget(900, null)).toBe(900);
  });

  it("follows the bottom while the whole reply still fits", () => {
    expect(followTarget(300, 500)).toBe(300);
  });

  it("stops where the start of a long reply reaches the top", () => {
    expect(followTarget(900, 500)).toBe(488);
  });

  it("never goes below zero", () => {
    expect(followTarget(100, 4)).toBe(0);
  });
});
