import { useEffect } from "react";
import { Dimensions, useWindowDimensions } from "react-native";
import { useBottomSheetModalInternal } from "@gorhom/bottom-sheet";
import { useAnimatedReaction, runOnJS } from "react-native-reanimated";
import { useIsCompactFormFactor } from "@/constants/layout";
import { useKeyboardShift } from "@/keyboard/shift";
import { labLog } from "./store";

/**
 * Whether the shared sheet queue can reach this root at all. Gorhom keeps the modal stack in a
 * React context, so a second RN root can only see it if something in this tree provides it.
 * Rendered outside `OverlayLabProviders`, so a non-null context here would mean the top root's
 * stack is genuinely shared.
 */
export function SheetQueueIsolationProbe() {
  const internal = useBottomSheetModalInternal(true);
  useEffect(() => {
    labLog(
      "O2",
      internal
        ? "gorhom modal 队列 context：存在（与上屏同栈）"
        : "gorhom modal 队列 context：null（下屏 root 看不到上屏的栈）",
    );
  }, [internal]);
  return null;
}

/**
 * O6: what `KeyboardShiftProvider` actually computes for this window. Every change lands in the
 * lab log, so a screenshot shows the shift value the dock moved by.
 */
export function KeyboardShiftProbe() {
  const { shift, layoutShift } = useKeyboardShift();
  useAnimatedReaction(
    () => ({ shift: Math.round(shift.value), layout: Math.round(layoutShift.value) }),
    (current, previous) => {
      if (previous && current.shift === previous.shift && current.layout === previous.layout)
        return;
      runOnJS(labLog)("O6", `shift=${current.shift} layoutShift=${current.layout}`);
    },
    [],
  );
  return null;
}

/** O7: breakpoint and window metrics as this root sees them. */
export function MetricsProbe() {
  const compact = useIsCompactFormFactor();
  const window = useWindowDimensions();
  useEffect(() => {
    const dimensions = Dimensions.get("window");
    labLog(
      "O7",
      `compact=${compact} useWindowDimensions=${Math.round(window.width)}x${Math.round(window.height)} ` +
        `Dimensions.get=${Math.round(dimensions.width)}x${Math.round(dimensions.height)} ` +
        `scale=${dimensions.scale} fontScale=${dimensions.fontScale}`,
    );
  }, [compact, window.width, window.height]);
  return null;
}
