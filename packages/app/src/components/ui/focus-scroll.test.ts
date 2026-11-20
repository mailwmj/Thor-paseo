import { describe, expect, it, vi } from "vitest";
import { PixelRatio } from "react-native";

import {
  FOCUS_SCROLL_MARGIN,
  clampScrollOffset,
  canScrollOffset,
  revealOffset,
  type FocusScrollViewport,
} from "./focus-scroll";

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

describe("keeping rows out of the band the fade covers (card R2-06)", () => {
  /** The question card's body: 224dp of box, 32dp of fade drawn over its bottom. */
  const fadedBox: FocusScrollViewport = { top: 100, height: 224, offset: 0, bottomInset: 32 };

  it("scrolls a row that would end under the fade up until it clears it", () => {
    // The row ends 24dp above the box's bottom: past the margin the box keeps, but behind the fade.
    const row = { y: 100 + 152, height: 48 };
    // It has to come up until it ends 16dp above the fade's upper edge (224 - 32 - 16 = 176).
    expect(revealOffset(row, fadedBox)).toBe(200 - 176);
    // Without the fade it is visible already, which is what the card used to accept.
    expect(revealOffset(row, { ...fadedBox, bottomInset: 0 })).toBeNull();
  });

  it("leaves a row that clears the fade alone", () => {
    expect(revealOffset({ y: 100 + 16, height: 48 }, fadedBox)).toBeNull();
  });

  it("treats a row too tall for the visible region as too tall for the box", () => {
    // An expanded option with a long description: 170 + 2 * 16 > 224 - 32, so it keeps its top
    // margin instead of trying to show both.
    const row = { y: 100 + 150, height: 170 };
    expect(revealOffset(row, fadedBox)).toBe(150 - FOCUS_SCROLL_MARGIN);
    // The same row does fit the box itself, and then it keeps both margins.
    expect(revealOffset(row, { ...fadedBox, bottomInset: 0 })).toBe(320 - 208);
  });
});

// THOR(p2-33b): the lower screen's stick scrolls a region by steps, and the region is the only
// thing that knows where its content ends.
describe("a stick step at the end of the content (card P2-33b)", () => {
  /** A 1000dp list in a 400dp box: the last offset it can show is 600. */
  const stepDown = (offset: number) => clampScrollOffset(offset + 40, 1000, 400);

  it("holds the offset at the content's end however many steps run past it", () => {
    let offset = 0;
    for (let frame = 0; frame < 40; frame += 1) offset = stepDown(offset);
    expect(offset).toBe(600);
  });

  it("moves on the first step back after the end", () => {
    let offset = 600;
    // Twenty frames pushed against the bottom: the screen reported nothing for any of them.
    for (let frame = 0; frame < 20; frame += 1) offset = stepDown(offset);
    expect(offset).toBe(600);
    expect(clampScrollOffset(offset - 40, 1000, 400)).toBe(560);
  });

  it("never goes above the content's start", () => {
    expect(clampScrollOffset(-40, 1000, 400)).toBe(0);
  });

  it("holds at the start when the content is shorter than the box", () => {
    expect(clampScrollOffset(40, 100, 400)).toBe(0);
  });

  it("clamps measured empty content and leaves an unmeasured viewport alone", () => {
    expect(clampScrollOffset(120, 0, 400)).toBe(0);
    expect(clampScrollOffset(120, 1000, 0)).toBe(120);
    expect(clampScrollOffset(-20, 0, 400)).toBe(0);
  });
});

describe("measured stick edges", () => {
  it("uses one physical pixel of edge tolerance", () => {
    const scale = vi.spyOn(PixelRatio, "get").mockReturnValue(2);
    expect(canScrollOffset("up", 0.5, 1000, 400)).toBe(false);
    expect(canScrollOffset("up", 0.51, 1000, 400)).toBe(true);
    expect(canScrollOffset("down", 599.5, 1000, 400)).toBe(false);
    expect(canScrollOffset("down", 599.49, 1000, 400)).toBe(true);
    scale.mockRestore();
  });

  it("distinguishes unknown and short content from scrollable content", () => {
    expect(canScrollOffset("up", 0, null, 400)).toBe("unknown");
    expect(canScrollOffset("down", 0, 100, 0)).toBe("unknown");
    expect(canScrollOffset("down", 0, 0, 400)).toBe(false);
    expect(canScrollOffset("up", 0, 100, 400)).toBe(false);
    expect(canScrollOffset("down", 0, 1000, 400)).toBe(true);
  });
});
