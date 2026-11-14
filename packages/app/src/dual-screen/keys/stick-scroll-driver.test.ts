import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THOR_STICK_MAX_DP_PER_SECOND } from "./stick-scroll";
import {
  THOR_STICK_STALE_MS,
  THOR_STICK_TICK_MS,
  createStickScrollDriver,
  type ThorStickScrollSink,
} from "./stick-scroll-driver";

/** A sink that records every step, in dp, so a test can read the scroll the driver produced. */
function recordingSink(label = "sink"): ThorStickScrollSink & {
  steps: number[];
  events: string[];
} {
  const steps: number[] = [];
  const events: string[] = [];
  return {
    steps,
    events,
    begin: () => events.push(`${label}:begin`),
    end: () => events.push(`${label}:end`),
    scrollBy: (deltaDp: number) => steps.push(deltaDp),
  };
}

function createDriver(options: { canScroll?: () => boolean } = {}) {
  let now = 0;
  const driver = createStickScrollDriver({
    now: () => now,
    canScroll: options.canScroll ?? (() => true),
  });
  return {
    driver,
    /**
     * Moves the clock and lets the frame timers that are due run. The clock moves in frames, as it
     * does on a device: a single jump would make every tick inside the window read "no time has
     * passed" and the driver would produce one step instead of one per frame.
     */
    advance(ms: number) {
      for (let elapsed = 0; elapsed < ms; elapsed += THOR_STICK_TICK_MS) {
        const step = Math.min(THOR_STICK_TICK_MS, ms - elapsed);
        now += step;
        vi.advanceTimersByTime(step);
      }
    },
  };
}

describe("stick scroll driver", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("turns a held stick into one step per frame", () => {
    const sink = recordingSink();
    const { driver, advance } = createDriver();
    driver.attach(sink);

    driver.publish(1);
    advance(THOR_STICK_TICK_MS);
    advance(THOR_STICK_TICK_MS);

    expect(sink.steps).toHaveLength(2);
    // Full push, one frame: the ramp's ceiling over the frame's own duration.
    expect(sink.steps[0]).toBeCloseTo(
      (THOR_STICK_MAX_DP_PER_SECOND * THOR_STICK_TICK_MS) / 1000,
      6,
    );
  });

  it("stops when the stick is let go", () => {
    const sink = recordingSink();
    const { driver, advance } = createDriver();
    driver.attach(sink);

    driver.publish(0.8);
    advance(THOR_STICK_TICK_MS);
    driver.publish(0);
    const afterRelease = sink.steps.length;
    for (let frame = 0; frame < 10; frame += 1) advance(THOR_STICK_TICK_MS);

    expect(afterRelease).toBe(1);
    expect(sink.steps).toHaveLength(afterRelease);
  });

  it("does not scroll while the stick sits inside the deadzone", () => {
    const sink = recordingSink();
    const { driver, advance } = createDriver();
    driver.attach(sink);

    driver.publish(0.1);
    advance(THOR_STICK_TICK_MS * 4);

    expect(sink.steps).toEqual([]);
  });

  it("stops scrolling when the readings stop arriving", () => {
    const sink = recordingSink();
    const { driver, advance } = createDriver();
    driver.attach(sink);

    driver.publish(1);
    advance(THOR_STICK_TICK_MS);
    expect(sink.steps.length).toBe(1);

    // A stream that went quiet: a lost release, or the window losing the pad.
    advance(THOR_STICK_STALE_MS + THOR_STICK_TICK_MS);
    const afterSilence = sink.steps.length;
    for (let frame = 0; frame < 10; frame += 1) advance(THOR_STICK_TICK_MS);
    expect(sink.steps).toHaveLength(afterSilence);
  });

  it("keeps scrolling while native repeats a held reading", () => {
    const sink = recordingSink();
    const { driver, advance } = createDriver();
    driver.attach(sink);

    // A held stick: a reading every 50ms, the cadence native repeats at.
    for (let repeat = 0; repeat < 20; repeat += 1) {
      driver.publish(1);
      advance(50);
    }

    expect(sink.steps.length).toBeGreaterThan(20);
  });

  it("scrolls the surface that attached last and falls back when it detaches", () => {
    const oldTab = recordingSink();
    const newTab = recordingSink();
    const { driver, advance } = createDriver();
    driver.attach(oldTab);
    const detachNewTab = driver.attach(newTab);

    driver.publish(1);
    advance(THOR_STICK_TICK_MS);
    expect(newTab.steps).toHaveLength(1);
    expect(oldTab.steps).toHaveLength(0);

    detachNewTab();
    advance(THOR_STICK_TICK_MS);
    expect(newTab.steps).toHaveLength(1);
    expect(oldTab.steps).toHaveLength(1);
  });

  it("scrolls nothing when no surface is attached", () => {
    const { driver, advance } = createDriver();
    driver.publish(1);
    expect(() => advance(THOR_STICK_TICK_MS)).not.toThrow();
  });

  it("refuses to scroll while a card or an overlay holds the lower screen", () => {
    let canScroll = true;
    const sink = recordingSink();
    const { driver, advance } = createDriver({ canScroll: () => canScroll });
    driver.attach(sink);

    canScroll = false;
    driver.publish(1);
    advance(THOR_STICK_TICK_MS * 4);
    expect(sink.steps).toEqual([]);

    canScroll = true;
    driver.publish(1);
    advance(THOR_STICK_TICK_MS);
    expect(sink.steps).toHaveLength(1);
  });

  it("stops a scroll that is already running when a card arrives", () => {
    let canScroll = true;
    const sink = recordingSink();
    const { driver, advance } = createDriver({ canScroll: () => canScroll });
    driver.attach(sink);

    driver.publish(1);
    advance(THOR_STICK_TICK_MS);
    canScroll = false;
    advance(THOR_STICK_TICK_MS * 4);
    const whenCardArrived = sink.steps.length;
    advance(THOR_STICK_TICK_MS * 10);

    expect(whenCardArrived).toBe(1);
    expect(sink.steps).toHaveLength(whenCardArrived);
  });

  // The gesture is the surface's cue to stop following its end, exactly as a drag start is; it must
  // open once per gesture and close exactly once, whatever ended the gesture.
  it("opens one gesture per hold and closes it when the stick is let go", () => {
    const sink = recordingSink();
    const { driver, advance } = createDriver();
    driver.attach(sink);

    driver.publish(1);
    advance(THOR_STICK_TICK_MS * 3);
    driver.publish(0);

    expect(sink.events).toEqual(["sink:begin", "sink:end"]);
  });

  it("closes the gesture when the readings stop arriving", () => {
    const sink = recordingSink();
    const { driver, advance } = createDriver();
    driver.attach(sink);

    driver.publish(1);
    advance(THOR_STICK_TICK_MS);
    advance(THOR_STICK_STALE_MS + THOR_STICK_TICK_MS);

    expect(sink.events).toEqual(["sink:begin", "sink:end"]);
  });

  it("closes the gesture when a card takes the screen", () => {
    let canScroll = true;
    const sink = recordingSink();
    const { driver, advance } = createDriver({ canScroll: () => canScroll });
    driver.attach(sink);

    driver.publish(1);
    advance(THOR_STICK_TICK_MS);
    canScroll = false;
    advance(THOR_STICK_TICK_MS);

    expect(sink.events).toEqual(["sink:begin", "sink:end"]);
  });

  it("closes the gesture of a surface that goes away mid-hold", () => {
    const sink = recordingSink();
    const { driver, advance } = createDriver();
    const detach = driver.attach(sink);

    driver.publish(1);
    advance(THOR_STICK_TICK_MS);
    detach();

    expect(sink.events).toEqual(["sink:begin", "sink:end"]);
  });

  it("moves the open gesture to the tab that becomes the target", () => {
    const firstTab = recordingSink("first");
    const secondTab = recordingSink("second");
    const { driver, advance } = createDriver();
    driver.attach(firstTab);

    driver.publish(1);
    advance(THOR_STICK_TICK_MS);
    driver.attach(secondTab);
    advance(THOR_STICK_TICK_MS);

    expect(firstTab.events).toEqual(["first:begin", "first:end"]);
    expect(secondTab.events).toEqual(["second:begin"]);
    expect(secondTab.steps).toHaveLength(1);
  });

  it("scrolls the tab the user came back to, not the one left mounted last", () => {
    const firstTab = recordingSink("first");
    const secondTab = recordingSink("second");
    const { driver, advance } = createDriver();
    // Both tabs stay mounted; only the visible one is attached at a time, so coming back to the
    // first tab attaches it again and makes it the newest attachment.
    const detachFirst = driver.attach(firstTab);
    driver.publish(1);
    advance(THOR_STICK_TICK_MS);
    detachFirst();
    const detachSecond = driver.attach(secondTab);
    advance(THOR_STICK_TICK_MS);
    detachSecond();
    driver.attach(firstTab);
    advance(THOR_STICK_TICK_MS);

    expect(firstTab.steps).toHaveLength(2);
    expect(secondTab.steps).toHaveLength(1);
  });

  it("opens no gesture for a stick inside the deadzone", () => {
    const sink = recordingSink();
    const { driver, advance } = createDriver();
    driver.attach(sink);

    driver.publish(0.1);
    advance(THOR_STICK_TICK_MS * 4);

    expect(sink.events).toEqual([]);
    expect(sink.steps).toEqual([]);
  });
});
