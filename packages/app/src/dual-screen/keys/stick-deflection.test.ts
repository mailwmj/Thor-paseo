import { describe, expect, it } from "vitest";
import { isStickAtRest, readStickFlick, stickFlickDirection } from "./stick-deflection";

/**
 * P2-33: the left stick's sideways flick, as arithmetic. The card fixed three numbers before the pad
 * had reported anything: a deadzone no smaller than the jitter L3 makes, a flick threshold, and how
 * much more sideways than up a push has to lean to count. `thor-results/P2-30/keys-before.txt` has
 * the jitter (about −0.30 on `AXIS_Y`), and the rest is the card's starting value.
 */
describe("a stick reading at rest", () => {
  it("is inside the deadzone on both axes", () => {
    expect(isStickAtRest({ x: 0, y: 0 })).toBe(true);
    expect(isStickAtRest({ x: 0.34, y: -0.34 })).toBe(true);
  });

  it("is not the jitter an L3 press makes", () => {
    // The measured −0.30 stays inside the deadzone, so a click never arms or flicks.
    expect(isStickAtRest({ x: 0.02, y: -0.3 })).toBe(true);
  });

  it("is not a push", () => {
    expect(isStickAtRest({ x: 0.36, y: 0 })).toBe(false);
    expect(isStickAtRest({ x: 0, y: 0.36 })).toBe(false);
  });
});

describe("the flick one reading asks for", () => {
  it("is one direction per push, either way", () => {
    expect(stickFlickDirection({ x: 1, y: 0 })).toBe(1);
    expect(stickFlickDirection({ x: -1, y: 0 })).toBe(-1);
  });

  it("starts past the threshold, not at it", () => {
    expect(stickFlickDirection({ x: 0.69, y: 0 })).toBeNull();
    expect(stickFlickDirection({ x: 0.7, y: 0 })).toBeNull();
    expect(stickFlickDirection({ x: 0.71, y: 0 })).toBe(1);
    expect(stickFlickDirection({ x: -0.71, y: 0 })).toBe(-1);
  });

  it("ignores a push that leans, which is a thumb rolling rather than flicking", () => {
    // Twice as sideways as up counts; anything less is a diagonal push, and a diagonal push is the
    // scroll's, not the tab bar's.
    expect(stickFlickDirection({ x: 0.8, y: 0.4 })).toBeNull();
    expect(stickFlickDirection({ x: 0.9, y: 0.3 })).toBe(1);
    expect(stickFlickDirection({ x: 0.9, y: -0.3 })).toBe(1);
    expect(stickFlickDirection({ x: 0.85, y: 0.41 })).toBeNull();
  });

  it("ignores a reading the scroll is already using", () => {
    // Sideways enough and still leaning past the deadzone: the upper screen is scrolling, so this
    // thumb is not asking for another tab.
    expect(stickFlickDirection({ x: 0.85, y: 0.4 })).toBeNull();
    expect(stickFlickDirection({ x: 0.85, y: 0.34 })).toBe(1);
  });

  it("is nothing for a reading that is not a number", () => {
    expect(stickFlickDirection({ x: Number.NaN, y: 0 })).toBeNull();
    expect(stickFlickDirection({ x: 1, y: Number.NaN })).toBeNull();
  });
});

describe("the latch between two flicks", () => {
  it("fires once for a push that stays out there", () => {
    const first = readStickFlick(true, { x: 0.9, y: 0 });
    expect(first).toEqual({ direction: 1, armed: false });
    // The thumb is still out to the right: the same push, not a second flick.
    expect(readStickFlick(first.armed, { x: 0.95, y: 0 })).toEqual({
      direction: null,
      armed: false,
    });
    expect(readStickFlick(false, { x: 1, y: 0 })).toEqual({ direction: null, armed: false });
  });

  it("arms again only once the stick is back inside the deadzone", () => {
    const armed = readStickFlick(true, { x: 0.9, y: 0 });
    const back = readStickFlick(armed.armed, { x: 0.2, y: 0.1 });
    expect(back).toEqual({ direction: null, armed: true });
    expect(readStickFlick(back.armed, { x: 0.9, y: 0 })).toEqual({ direction: 1, armed: false });
  });

  it("stays armed through readings that are not flicks", () => {
    expect(readStickFlick(true, { x: 0.5, y: 0.2 })).toEqual({ direction: null, armed: true });
    expect(readStickFlick(true, { x: 0, y: -0.9 })).toEqual({ direction: null, armed: true });
  });
});
