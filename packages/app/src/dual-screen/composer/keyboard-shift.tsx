import { useEffect, useMemo, type ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSharedValue } from "react-native-reanimated";
import { KeyboardShiftContext } from "@/keyboard/shift/internal/context";
import { resolveBottomImeShift } from "./keyboard-lift";
import { useBottomImeInset, useBottomSurfaceGeneration } from "@/dual-screen/dual-screen-store";

/** Feed the Presentation window's inset to the existing dock and keyboard shift contract. */
export function BottomKeyboardShiftProvider({ children }: { children: ReactNode }) {
  const ime = useBottomImeInset();
  const generation = useBottomSurfaceGeneration();
  // THOR(ux-v2 R2-01): an inset below zero is not a layout this window can have. A surface that is
  // rebuilt under an older window can report one, and through `keyboardGap` it moved the whole dock
  // down off the bottom edge until the app restarted.
  const safeBottom = Math.max(0, useSafeAreaInsets().bottom);
  const shift = useSharedValue(0);
  const layoutShift = useSharedValue(0);
  const bottomInset = useSharedValue(safeBottom);
  const isMoving = useSharedValue(false);
  useEffect(() => {
    // THOR(ux-v2 R2-01): the shared values outlive the window that wrote them, so they are re-set
    // whenever the surface underneath changes — even when this window happens to read the same
    // numbers as the last one. Nothing measured against the previous surface survives its rebuild.
    bottomInset.value = safeBottom;
    shift.value = resolveBottomImeShift(ime, safeBottom);
    layoutShift.value = shift.value;
  }, [bottomInset, generation, ime, layoutShift, safeBottom, shift]);
  const value = useMemo(
    () => ({ shift, layoutShift, bottomInset, isMoving }),
    [shift, layoutShift, bottomInset, isMoving],
  );
  return <KeyboardShiftContext.Provider value={value}>{children}</KeyboardShiftContext.Provider>;
}
