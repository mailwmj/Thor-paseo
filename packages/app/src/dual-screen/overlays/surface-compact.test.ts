import { describe, expect, it } from "vitest";
import { resolveOverlayCompactLayout } from "./surface-compact";

describe("resolveOverlayCompactLayout", () => {
  it("fixes the lower surface's overlays to the sheet, whatever it measures", () => {
    expect(resolveOverlayCompactLayout(true)).toBe(true);
  });

  it("leaves the upper screen and single-screen mode on the window breakpoint", () => {
    expect(resolveOverlayCompactLayout(false)).toBeUndefined();
  });
});
