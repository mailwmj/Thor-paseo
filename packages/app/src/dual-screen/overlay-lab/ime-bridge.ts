import { create } from "zustand";
import { subscribeBottomImeInset } from "../native";
import { labLog } from "./store";

interface BottomImeState {
  /** Visible IME height of the bottom window, in dp. 0 when the keyboard is closed. */
  bottomDp: number;
}

/**
 * Minimal P2-01 bridge for O6. `react-native-keyboard-controller` measures the activity window, so
 * its shift stays 0 for the bottom screen; the bottom window's own IME inset comes from the Thor
 * native module instead. This is the whole bridge: one number, measured where the keyboard is.
 */
export const useBottomImeStore = create<BottomImeState>(() => ({ bottomDp: 0 }));

export function startBottomImeBridge(): () => void {
  return subscribeBottomImeInset(({ bottomPx, densityDpi }) => {
    const bottomDp = densityDpi > 0 ? Math.round(bottomPx / (densityDpi / 160)) : 0;
    if (useBottomImeStore.getState().bottomDp === bottomDp) return;
    useBottomImeStore.setState({ bottomDp });
    labLog("O6", `下层 IME 实测 inset=${bottomPx}px (${bottomDp}dp)`);
  });
}
