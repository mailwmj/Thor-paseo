/**
 * UX-11 §A-1: the upper tab rail has to move itself when the lower screen's "↑ 上屏打开" selects a
 * chip that is not fully on it. Without the reveal the content arrives and the chip stays clipped
 * past the right edge, so the user cannot tell which tab they are looking at.
 */
import { describe, expect, it } from "vitest";
import { resolveActiveTabScrollOffset } from "./tab-rail-reveal";

const RAIL = { rowPadding: 4, gap: 4, viewportWidth: 400 };

describe("resolveActiveTabScrollOffset", () => {
  it("leaves the rail alone when the selected chip is already fully visible", () => {
    expect(
      resolveActiveTabScrollOffset({
        ...RAIL,
        tabWidths: [120, 120, 120],
        activeIndex: 1,
        offset: 0,
      }),
    ).toBeNull();
  });

  it("does not scroll for a chip that ends exactly at the right edge", () => {
    // 4 + 96 + 4 + 96 + 4 + 96 + 4 = 304 content width, 400 viewport: everything fits.
    expect(
      resolveActiveTabScrollOffset({
        ...RAIL,
        tabWidths: [96, 96, 96],
        activeIndex: 2,
        offset: 0,
      }),
    ).toBeNull();
  });

  it("scrolls right so the selected chip clears the right edge", () => {
    // Chip 2 runs from 204 to 300; a 250-wide viewport cuts its last 50dp.
    expect(
      resolveActiveTabScrollOffset({
        ...RAIL,
        tabWidths: [96, 96, 96],
        activeIndex: 2,
        offset: 0,
        viewportWidth: 250,
      }),
    ).toBe(54);
  });

  it("scrolls left when the selection is behind the current offset", () => {
    // Chip 1 starts at 128 and the rail is panned to 200; 100 is as far left as it goes.
    expect(
      resolveActiveTabScrollOffset({
        ...RAIL,
        tabWidths: [120, 120, 120, 120],
        activeIndex: 1,
        offset: 200,
      }),
    ).toBe(100);
  });

  it("never scrolls past the end of the content", () => {
    const offset = resolveActiveTabScrollOffset({
      ...RAIL,
      tabWidths: [200, 200],
      activeIndex: 1,
      offset: 0,
      viewportWidth: 200,
    });
    // Content is 412 wide, so 212 already shows the last chip right up to its padding.
    expect(offset).toBe(212);
  });

  it("does nothing without a layout, a viewport or a selection", () => {
    expect(
      resolveActiveTabScrollOffset({ ...RAIL, tabWidths: [], activeIndex: 0, offset: 0 }),
    ).toBeNull();
    expect(
      resolveActiveTabScrollOffset({
        ...RAIL,
        tabWidths: [120],
        activeIndex: 0,
        offset: 0,
        viewportWidth: 0,
      }),
    ).toBeNull();
    expect(
      resolveActiveTabScrollOffset({
        ...RAIL,
        tabWidths: [120],
        activeIndex: -1,
        offset: 0,
      }),
    ).toBeNull();
    expect(
      resolveActiveTabScrollOffset({
        ...RAIL,
        tabWidths: [120],
        activeIndex: 3,
        offset: 0,
      }),
    ).toBeNull();
  });
});
