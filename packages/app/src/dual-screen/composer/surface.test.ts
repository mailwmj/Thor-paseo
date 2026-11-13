import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { resolveComposerBottomPlacement } from "@/composer/dock/internal/capacity";
import { resolveTopComposerFullscreen } from "@/dual-top-clean";
import { SPACING } from "@/styles/theme";
import {
  resolveBottomComposerGeometry,
  resolveBottomContentOffset,
  resolveBottomImeShift,
} from "./keyboard-lift";

describe("upper composer fullscreen", () => {
  it("preserves fullscreen in single-screen mode and ignores lower fullscreen in dual-screen mode", () => {
    expect(resolveTopComposerFullscreen(true, false)).toBe(true);
    expect(resolveTopComposerFullscreen(true, true)).toBe(false);
    expect(resolveTopComposerFullscreen(false, false)).toBe(false);
  });
});

describe("lower dock keyboard placement", () => {
  const spacing = SPACING[4];

  it("lifts the composer once, above the IME, for the measured Thor surface", () => {
    const g = resolveBottomComposerGeometry({
      surfaceHeight: 468.3,
      imeHeight: 261.5,
      safeAreaBottom: 0,
      contentSpacing: spacing,
    });
    expect(g.shift).toBeCloseTo(261.5);
    expect(g.lift).toBeCloseTo(261.5);
    expect(g.imeTop).toBeCloseTo(206.8);
    expect(g.composerBottom).toBeCloseTo(468.3 - spacing - 261.5);
    expect(g.composerBottom).toBeLessThanOrEqual(g.imeTop);
    expect(g.composerBottom).toBeGreaterThan(0);
    expect(g.capacity).toBeGreaterThan(0);
  });

  it("keeps the composer inside the surface for other heights and a safe-area bottom", () => {
    for (const [surfaceHeight, imeHeight, safeAreaBottom] of [
      [468.3, 0, 0],
      [468.3, 261.5, 24],
      [540, 300, 0],
      [400, 261.5, 0],
    ]) {
      const g = resolveBottomComposerGeometry({
        surfaceHeight,
        imeHeight,
        safeAreaBottom,
        contentSpacing: spacing,
      });
      expect(g.composerBottom).toBeLessThanOrEqual(surfaceHeight - imeHeight + 0.001);
      expect(g.composerBottom).toBeGreaterThan(0);
    }
  });

  it("cancels exactly the dock's own lift, so the conversation page keeps its chrome", () => {
    // THOR(bottom-keyboard): the dock translates its whole surface; the page content cancels the
    // same distance and reserves it, which is what keeps the header and tab bar on screen.
    const g = resolveBottomComposerGeometry({
      surfaceHeight: 468.3,
      imeHeight: 261.5,
      safeAreaBottom: 0,
      contentSpacing: spacing,
    });
    const placement = resolveComposerBottomPlacement({
      safeAreaBottom: 0,
      contentSpacing: spacing,
    });
    expect(resolveBottomContentOffset(g.shift, placement.keyboardGap)).toBeCloseTo(g.lift);
    // Nothing is reserved or cancelled while the keyboard is closed.
    expect(resolveBottomContentOffset(0, placement.keyboardGap)).toBe(0);
  });

  it("applies no shift without an IME", () => {
    expect(resolveBottomImeShift(0, 24)).toBe(0);
  });

  it("places the dock by the re-attached surface's inset, not the one it had before", () => {
    // THOR(ux-v2 R2-01): same surface size, different window inset. Only the new reading counts, so
    // the frame's bottom edge follows it and the tool row stays on screen.
    const before = resolveBottomComposerGeometry({
      surfaceHeight: 468.3,
      imeHeight: 0,
      safeAreaBottom: 0,
      contentSpacing: spacing,
    });
    const after = resolveBottomComposerGeometry({
      surfaceHeight: 468.3,
      imeHeight: 0,
      safeAreaBottom: 29.5,
      contentSpacing: spacing,
    });
    expect(before.composerBottom).toBeCloseTo(468.3 - spacing);
    expect(after.composerBottom).toBeCloseTo(468.3 - 29.5);
    expect(after.lift).toBe(0);
  });

  it("never moves the dock below its resting place, whatever inset the window reports", () => {
    // THOR(ux-v2 R2-01): a stale window can report a negative bottom inset, which used to feed a
    // negative gap into the lift and push the whole dock off the bottom edge.
    const g = resolveBottomComposerGeometry({
      surfaceHeight: 468.3,
      imeHeight: 0,
      safeAreaBottom: -29.5,
      contentSpacing: spacing,
    });
    expect(g.lift).toBe(0);
    expect(g.composerBottom).toBeCloseTo(468.3 - spacing);
  });

  // The dock applies the whole IME displacement, so the window must not also pan or resize. The
  // Kotlin side cannot be built or run on this machine; this keeps the flag from being dropped.
  it("keeps the lower window from panning or resizing on its own", () => {
    const source = readFileSync(
      new URL(
        "../../../modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/BottomPresentation.kt",
        import.meta.url,
      ),
      "utf8",
    );
    expect(source).toContain("SOFT_INPUT_ADJUST_NOTHING");
  });
});
