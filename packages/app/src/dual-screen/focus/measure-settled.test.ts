import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ThorFocusRect } from "./focus-geometry";
import { measureRectUntilSettled, sameFocusRect } from "./measure-settled";

/** A rect whose y walks down to its resting place over `steps` readings, the way a rising panel does. */
function fallingPanel(steps: number) {
  const readings: ThorFocusRect[] = [];
  return {
    readings,
    measure(report: (rect: ThorFocusRect) => void) {
      const step = readings.length;
      const y = 900 - Math.round((100 * Math.min(step, steps)) / steps);
      const rect = { x: 12, y, width: 120, height: 32 };
      readings.push(rect);
      // `measureInWindow` answers after the frame that asked, never inside it.
      queueMicrotask(() => report(rect));
    },
  };
}

/** A host that never reports the same corner twice, as a layer does while it is still moving. */
function restlessHost(readings: ThorFocusRect[] = []) {
  const measure = vi.fn((report: (rect: ThorFocusRect) => void) => {
    const rect = { x: 0, y: readings.length + 1, width: 0, height: 0 };
    readings.push(rect);
    queueMicrotask(() => report(rect));
  });
  return measure;
}

/** Lets every queued measurement and scheduled frame run. */
async function drainFrames(frames = 40) {
  for (let i = 0; i < frames; i += 1) {
    await vi.advanceTimersByTimeAsync(17);
  }
}

describe("measureRectUntilSettled", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps reading while the panel is rising and hands the settled rect last", async () => {
    const panel = fallingPanel(10);
    let latest: ThorFocusRect | null = null;
    const stop = measureRectUntilSettled(panel.measure, (rect) => {
      latest = rect;
    });

    await drainFrames();
    stop();

    // The panel's last step is where it stops; nothing after that moves.
    expect(latest).toEqual({ x: 12, y: 800, width: 120, height: 32 });
    // It read through the rise instead of stopping on the first pair of equal readings.
    expect(panel.readings.length).toBeGreaterThan(10);
    // The ring was drawn from the settled coordinates, not from the ones the panel had in flight.
    expect(panel.readings.at(-1)?.y).toBe(800);
  });

  it("tells the caller only about the readings that move", async () => {
    const panel = fallingPanel(2);
    const drawn: number[] = [];
    const stop = measureRectUntilSettled(panel.measure, (rect) => drawn.push(rect.y));
    await drainFrames();
    stop();
    // The three positions it passed through, then the one it rests on: no repeat was published.
    expect(drawn).toEqual([900, 850, 800]);
  });

  it("stops reading once the coordinates stop changing", async () => {
    const panel = fallingPanel(2);
    const stop = measureRectUntilSettled(panel.measure, () => {});
    await drainFrames();
    const settledReadings = panel.readings.length;
    // A few more frames must not ask again: the run ended on its own.
    await drainFrames(10);
    expect(panel.readings.length).toBe(settledReadings);
    stop();
  });

  it("gives up on a host whose coordinates never settle", async () => {
    // The run has to end anyway, or every press would still be measuring when the next one arrives.
    const measure = restlessHost();
    measureRectUntilSettled(measure, () => {});
    await drainFrames(60);
    const calls = measure.mock.calls.length;
    expect(calls).toBeLessThan(40);
    await drainFrames(10);
    expect(measure.mock.calls.length).toBe(calls);
  });

  it("reads once for a host that never answers, and stops when told to", async () => {
    const measure = vi.fn<(report: (rect: ThorFocusRect) => void) => void>(() => {});
    const stop = measureRectUntilSettled(measure, () => {});
    await drainFrames(2);
    expect(measure.mock.calls.length).toBe(1);
    stop();
    await drainFrames(10);
    expect(measure.mock.calls.length).toBe(1);
  });
});

describe("sameFocusRect", () => {
  it("compares every side", () => {
    const rect = { x: 1, y: 2, width: 3, height: 4 };
    expect(sameFocusRect(rect, { ...rect })).toBe(true);
    expect(sameFocusRect(rect, { ...rect, y: 3 })).toBe(false);
    expect(sameFocusRect(rect, { ...rect, width: 4 })).toBe(false);
    expect(sameFocusRect(rect, { ...rect, height: 5 })).toBe(false);
  });
});
