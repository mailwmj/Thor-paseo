import { describe, expect, it } from "vitest";

import { FOCUS_SCROLL_MARGIN, revealOffset, type FocusScrollViewport } from "./focus-scroll";

/** A 400dp box whose top edge sits at y=100, scrolled to the top. */
const viewport: FocusScrollViewport = { top: 100, height: 400, offset: 0 };

describe("revealing the cursor's row (card R1-03)", () => {
  it("leaves the scroll alone when the row shows whole with 16dp either side", () => {
    expect(revealOffset({ y: 100 + FOCUS_SCROLL_MARGIN, height: 48 }, viewport)).toBeNull();
    expect(
      revealOffset(
        { y: 100 + FOCUS_SCROLL_MARGIN, height: 400 - 2 * FOCUS_SCROLL_MARGIN },
        viewport,
      ),
    ).toBeNull();
  });

  it("scrolls a row that runs under the bottom of the box up by its own overhang", () => {
    // The row ends 20dp below the box's last margin.
    const row = { y: 100 + 400 - FOCUS_SCROLL_MARGIN - 28, height: 48 };
    expect(revealOffset(row, viewport)).toBe(20);
  });

  it("scrolls a row that starts above the box's top margin down to that margin", () => {
    // The box is already scrolled 100dp; the row now starts 4dp above the margin.
    const scrolled = { ...viewport, offset: 100 };
    expect(revealOffset({ y: 100 + 12, height: 48 }, scrolled)).toBe(96);
  });

  it("never scrolls past the content's start", () => {
    // Row at the very top, scrolled 4dp down: aligning its top would mean a negative offset.
    expect(revealOffset({ y: 100 - 4, height: 48 }, { ...viewport, offset: 4 })).toBe(0);
  });

  it("aligns a row taller than the box at the top margin", () => {
    // Both margins cannot hold; the top is what the cursor keeps, as before the card.
    const row = { y: 100 + 120, height: 500 };
    const next = revealOffset(row, viewport);
    expect(next).toBe(120 - FOCUS_SCROLL_MARGIN);
  });

  it("does not scroll before the box has been laid out", () => {
    expect(revealOffset({ y: 400, height: 48 }, { top: 0, height: 0, offset: 0 })).toBeNull();
  });

  it("takes the box's own layout height, not the content's", () => {
    // The same row is visible in a tall box and hidden in a short one.
    const row = { y: 100 + 200, height: 48 };
    expect(revealOffset(row, viewport)).toBeNull();
    expect(revealOffset(row, { ...viewport, height: 120 })).toBe(200 + 48 + 16 - 120);
  });
});
