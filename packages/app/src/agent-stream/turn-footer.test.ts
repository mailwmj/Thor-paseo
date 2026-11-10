/**
 * UX-11 §A-4: "上屏最后的内容可以再往下一点，最下面空白有点多". The turn footer's bottom spacing is
 * what the upper screen's composer covers in an ordinary build; with the composer on the lower
 * screen that spacing is a hole under the last line, so dual-screen mode cuts it to one gap.
 */
import { describe, expect, it } from "vitest";
import { resolveTurnFooterBottomSpacing, TURN_FOOTER_BOTTOM_SPACING } from "./turn-footer";

describe("resolveTurnFooterBottomSpacing", () => {
  it("keeps the composer clearance when the upper screen has a composer", () => {
    expect(resolveTurnFooterBottomSpacing(false)).toBe(TURN_FOOTER_BOTTOM_SPACING);
  });

  it("leaves a 16dp gap when the composer is on the lower screen", () => {
    expect(resolveTurnFooterBottomSpacing(true)).toBe(16);
  });
});
