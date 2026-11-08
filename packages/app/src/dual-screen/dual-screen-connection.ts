import { getDualSnapshot, subscribeDualSnapshot } from "./native";
import { computeDualActive, useDualScreenStore } from "./dual-screen-store";

/**
 * JS logs land in logcat as `ReactNativeJS`; the `PaseoDual` prefix is what keeps them greppable
 * next to the native ones.
 */
export function dualLog(message: string): void {
  console.log(`PaseoDual: ${message}`);
}

/**
 * Feeds the store from native snapshots, starting from one.
 *
 * Subscribing first is what closes the gap: a surface can mount while `getDualSnapshot()` is in
 * flight, and reading the snapshot first would lose it. The store then keeps whichever payload has
 * the higher sequence, so a snapshot older than an event that just arrived cannot overwrite it.
 * Returns the unsubscribe function.
 */
export function connectDualScreenState(): () => void {
  const unsubscribe = subscribeDualSnapshot((snapshot) => {
    useDualScreenStore.getState().applySnapshot(snapshot);
    const state = useDualScreenStore.getState();
    dualLog(
      `state reason=${snapshot.reason} seq=${snapshot.sequence} active=${computeDualActive(state.dual)} ` +
        `mounted=${snapshot.dual.surfaceMounted} visible=${snapshot.dual.surfaceVisible} ` +
        `displayOn=${snapshot.dual.displayOn} foreground=${snapshot.dual.foreground} ` +
        `displayId=${snapshot.dual.displayId} epoch=${snapshot.dual.generation} ` +
        `surface=${state.surface ? `${state.surface.widthDp.toFixed(1)}x${state.surface.heightDp.toFixed(1)}dp` : "none"} ` +
        `ime=${state.ime.bottomDp.toFixed(1)}dp`,
    );
  });

  const snapshot = getDualSnapshot();
  useDualScreenStore.getState().applySnapshot(snapshot);
  dualLog(
    `state snapshot seq=${snapshot.sequence} active=${computeDualActive(snapshot.dual)} ` +
      `mounted=${snapshot.dual.surfaceMounted} visible=${snapshot.dual.surfaceVisible} ` +
      `displayOn=${snapshot.dual.displayOn} foreground=${snapshot.dual.foreground} ` +
      `displayId=${snapshot.dual.displayId} epoch=${snapshot.dual.generation}`,
  );

  return unsubscribe;
}
