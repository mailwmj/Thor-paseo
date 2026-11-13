import { describe, expect, it } from "vitest";
import { THOR_STICK_MAX_DP_PER_SECOND, isStickScrollable, stickScrollStep } from "./stick-scroll";
import { THOR_STICK_DEADZONE } from "./stick-deflection";

/** The scroll speed the step represents, in dp per second. */
function speed(axisY: number): number {
  return stickScrollStep(axisY, 1000);
}

describe("stick scroll", () => {
  it("does not move the upper screen inside the deadzone", () => {
    expect(stickScrollStep(0, 16)).toBe(0);
    expect(stickScrollStep(THOR_STICK_DEADZONE, 16)).toBe(0);
    expect(stickScrollStep(-THOR_STICK_DEADZONE, 16)).toBe(0);
    expect(stickScrollStep(THOR_STICK_DEADZONE / 2, 16)).toBe(0);
    expect(isStickScrollable(THOR_STICK_DEADZONE)).toBe(false);
  });

  it("scrolls the way the stick is pushed", () => {
    // +1 is the stick pushed down, towards the user: newer content, a larger offset.
    expect(speed(1)).toBeGreaterThan(0);
    expect(speed(-1)).toBeLessThan(0);
    // A small push past the deadzone keeps the direction.
    expect(speed(THOR_STICK_DEADZONE + 0.05)).toBeGreaterThan(0);
    expect(speed(-THOR_STICK_DEADZONE - 0.05)).toBeLessThan(0);
  });

  it("rises linearly with the deflection and stops at the ceiling", () => {
    const quarter = speed(THOR_STICK_DEADZONE + (1 - THOR_STICK_DEADZONE) / 4);
    const half = speed(THOR_STICK_DEADZONE + (1 - THOR_STICK_DEADZONE) / 2);
    const full = speed(1);
    expect(half).toBeCloseTo(quarter * 2, 6);
    expect(full).toBeCloseTo(quarter * 4, 6);
    expect(full).toBe(THOR_STICK_MAX_DP_PER_SECOND);
    // Speed starts where the thumb pushed past the deadzone instead of jumping to a share of it.
    expect(speed(THOR_STICK_DEADZONE + 0.01)).toBeLessThan(THOR_STICK_MAX_DP_PER_SECOND / 50);
  });

  it("clamps a reading outside the axis range instead of scrolling faster", () => {
    expect(speed(4)).toBe(THOR_STICK_MAX_DP_PER_SECOND);
    expect(speed(-4)).toBe(-THOR_STICK_MAX_DP_PER_SECOND);
  });

  it("scales the step with the time it is held for", () => {
    expect(stickScrollStep(1, 8)).toBeCloseTo(speed(1) * 0.008, 6);
    expect(stickScrollStep(1, 33)).toBeCloseTo(speed(1) * 0.033, 6);
    // Frame time that is missing or backwards never scrolls.
    expect(stickScrollStep(1, 0)).toBe(0);
    expect(stickScrollStep(1, -16)).toBe(0);
  });

  it("treats a reading that is not a number as a stick at rest", () => {
    expect(stickScrollStep(Number.NaN, 16)).toBe(0);
    expect(stickScrollStep(Number.POSITIVE_INFINITY, 16)).toBe(0);
    expect(isStickScrollable(Number.NaN)).toBe(false);
  });
});
