import {
  resolveComposerBottomPlacement,
  resolveComposerCapacity,
} from "@/composer/dock/internal/capacity";
import { resolveKeyboardLift, resolveKeyboardShift } from "@/keyboard/shift/internal/policy";

/**
 * The lower window's keyboard shift, from the IME height its own window reports. The window is
 * not resized or panned by Android (`BottomPresentation` sets `SOFT_INPUT_ADJUST_NOTHING`), so this
 * is the only displacement the dock applies.
 */
export function resolveBottomImeShift(imeHeight: number, safeAreaBottom: number): number {
  return resolveKeyboardShift({
    rawKeyboardHeight: imeHeight,
    keyboardProgress: imeHeight > 0 ? 1 : 0,
    bottomInset: safeAreaBottom,
    isIos: false,
    iosMinHeight: 0,
  });
}

/**
 * How far the docked composer rises above its resting place. `KeyboardTranslateView` moves the
 * whole dock surface by this much, so page content that must stay put cancels it and reserves the
 * same height instead (`stationary-content.tsx`).
 */
export function resolveBottomContentOffset(shift: number, keyboardGap: number): number {
  "worklet";
  return resolveKeyboardLift({ shift, enabled: true, bottomClearance: 0, keyboardGap });
}

/**
 * Where the docked composer ends up, in dp from the top of the lower surface. It must sit above
 * the IME and inside the surface; the tab bar above it may be covered.
 */
export function resolveBottomComposerGeometry(input: {
  surfaceHeight: number;
  imeHeight: number;
  safeAreaBottom: number;
  contentSpacing: number;
}) {
  const shift = resolveBottomImeShift(input.imeHeight, input.safeAreaBottom);
  const placement = resolveComposerBottomPlacement({
    safeAreaBottom: input.safeAreaBottom,
    contentSpacing: input.contentSpacing,
  });
  const lift = resolveBottomContentOffset(shift, placement.keyboardGap);
  return {
    shift,
    lift,
    imeTop: input.surfaceHeight - input.imeHeight,
    composerBottom: input.surfaceHeight - placement.restingPadding - lift,
    capacity: resolveComposerCapacity({
      height: input.surfaceHeight,
      bottomInset: 0,
      safeAreaBottom: input.safeAreaBottom,
      keyboardShift: shift,
      keyboardGap: placement.keyboardGap,
      centered: false,
    }),
  };
}
