import {
  getDualSnapshot,
  subscribeBottomImeInset,
  subscribeBottomSurfaceMetrics,
  subscribeDualState,
} from "./native";
import { computeDualActive, useDualScreenStore } from "./dual-screen-store";

/**
 * JS logs land in logcat as `ReactNativeJS`; the `PaseoDual` prefix is what keeps them greppable
 * next to the native ones.
 */
export function dualLog(message: string): void {
  console.log(`PaseoDual: ${message}`);
}

/**
 * Feeds the store from native events, starting from a snapshot.
 *
 * The snapshot matters for a cold start: native has already decided whether the surface is mounted
 * and the display is on, and an event-only view would report "no dual screen" until the next thing
 * changed. Returns the unsubscribe function.
 */
export function connectDualScreenState(): () => void {
  // Subscribe first, then take the snapshot. The other order loses anything that changes while
  // `getDualSnapshot()` is in flight: the surface can mount between the read and the subscription,
  // and the store would sit on the stale value until the next unrelated event.
  const unsubscribeDual = subscribeDualState((state) => {
    useDualScreenStore.getState().applyDualState(state);
    dualLog(
      `state reason=${state.reason} active=${computeDualActive(state)} mounted=${state.surfaceMounted} ` +
        `displayOn=${state.displayOn} foreground=${state.foreground} displayId=${state.displayId} ` +
        `epoch=${state.generation}`,
    );
  });

  const unsubscribeMetrics = subscribeBottomSurfaceMetrics((metrics) => {
    useDualScreenStore.getState().applySurfaceMetrics(metrics);
    const surface = useDualScreenStore.getState().surface;
    dualLog(
      `surface epoch=${metrics.generation} ${metrics.widthPx}x${metrics.heightPx}px ` +
        `@${metrics.densityDpi}dpi = ${surface?.widthDp.toFixed(1)}x${surface?.heightDp.toFixed(1)}dp`,
    );
  });

  const unsubscribeIme = subscribeBottomImeInset((inset) => {
    useDualScreenStore.getState().applyImeInset(inset);
    const ime = useDualScreenStore.getState().ime;
    dualLog(
      `ime epoch=${inset.generation} bottom=${inset.bottomPx}px = ${ime.bottomDp.toFixed(1)}dp`,
    );
  });

  // The snapshot only fills in what no event has reported yet: `applySnapshot` compares per-field
  // generations, so a snapshot taken before a newer event cannot overwrite that event's value.
  const snapshot = getDualSnapshot();
  useDualScreenStore.getState().applySnapshot(snapshot);
  dualLog(
    `state snapshot active=${computeDualActive(snapshot.dual)} mounted=${snapshot.dual.surfaceMounted} ` +
      `displayOn=${snapshot.dual.displayOn} foreground=${snapshot.dual.foreground} ` +
      `displayId=${snapshot.dual.displayId} epoch=${snapshot.dual.generation}`,
  );

  return () => {
    unsubscribeDual();
    unsubscribeMetrics();
    unsubscribeIme();
  };
}
