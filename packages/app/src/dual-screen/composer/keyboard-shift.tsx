import { useEffect, useMemo, type ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSharedValue } from "react-native-reanimated";
import { KeyboardShiftContext } from "@/keyboard/shift/internal/context";
import { resolveBottomImeShift } from "./keyboard-lift";
import { useBottomImeInset } from "@/dual-screen/dual-screen-store";

/** Feed the Presentation window's inset to the existing dock and keyboard shift contract. */
export function BottomKeyboardShiftProvider({ children }: { children: ReactNode }) {
  const ime = useBottomImeInset();
  const safeBottom = useSafeAreaInsets().bottom;
  const shift = useSharedValue(0);
  const layoutShift = useSharedValue(0);
  const bottomInset = useSharedValue(safeBottom);
  const isMoving = useSharedValue(false);
  useEffect(() => {
    bottomInset.value = safeBottom;
    shift.value = resolveBottomImeShift(ime, safeBottom);
    layoutShift.value = shift.value;
  }, [bottomInset, ime, layoutShift, safeBottom, shift]);
  const value = useMemo(
    () => ({ shift, layoutShift, bottomInset, isMoving }),
    [shift, layoutShift, bottomInset, isMoving],
  );
  return <KeyboardShiftContext.Provider value={value}>{children}</KeyboardShiftContext.Provider>;
}
