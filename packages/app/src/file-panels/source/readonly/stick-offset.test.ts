import { describe, expect, it } from "vitest";
import { nextStickOffset } from "./stick-offset";

/** Content is 3000 tall in a 1000 viewport: the offset may run from 0 to 2000. */
const measured = { offsetY: 0, viewportHeight: 1000, contentHeight: 3000 };

describe("nextStickOffset", () => {
  it("moves by the step while there is room in both directions", () => {
    expect(nextStickOffset({ ...measured, offsetY: 500 }, 120)).toBe(620);
    expect(nextStickOffset({ ...measured, offsetY: 500 }, -120)).toBe(380);
  });

  it("stops at the top of the content", () => {
    expect(nextStickOffset({ ...measured, offsetY: 40 }, -120)).toBe(0);
  });

  it("stops at the end of the content", () => {
    expect(nextStickOffset({ ...measured, offsetY: 1950 }, 120)).toBe(2000);
  });

  it("does not spend a reverse push on surplus offset pushed past the end", () => {
    // Pushing at the end must not bank offset the list never took: the first reverse step moves.
    let offsetY = 1990;
    for (let step = 0; step < 3; step += 1) {
      offsetY = nextStickOffset({ offsetY, viewportHeight: 1000, contentHeight: 3000 }, 120);
    }
    const reversed = nextStickOffset({ offsetY, viewportHeight: 1000, contentHeight: 3000 }, -120);

    expect(offsetY).toBe(2000);
    expect(reversed).toBe(1880);
  });

  it("cannot scroll content that fits the viewport", () => {
    const short = { offsetY: 0, viewportHeight: 1000, contentHeight: 600 };

    expect(nextStickOffset(short, 120)).toBe(0);
    expect(nextStickOffset({ ...short, offsetY: 40 }, -120)).toBe(0);
  });

  it("leaves the offset alone until the list has been measured", () => {
    expect(nextStickOffset({ offsetY: 0, viewportHeight: 0, contentHeight: 0 }, 120)).toBe(0);
    expect(nextStickOffset({ offsetY: 120, viewportHeight: 0, contentHeight: 3000 }, 120)).toBe(
      120,
    );
  });
});
