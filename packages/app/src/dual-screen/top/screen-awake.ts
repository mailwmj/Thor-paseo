import { useEffect } from "react";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { dualLog } from "../dual-screen-connection";

/**
 * One tag, owned by this hook: another feature's keep-awake is released by its own unmount, never
 * by this one, so the two locks cannot cancel each other.
 */
export const THOR_SCREEN_AWAKE_TAG = "thor-dual-top";

/**
 * UX-11 §A-3: the user reported "应用打开一会儿就进入系统的屏幕保护". While the lower screen is up the
 * user is reading or watching an agent work with no hand on the device, so the system's
 * `screen_off_timeout` fires with the app still in front of them.
 *
 * `active` is the dual-screen fact (`computeDualActive`: bottom window visible, its display on, app
 * in the foreground), not a timer of our own. Leaving the app or closing the lower screen drops the
 * lock, and from then on the system timeout keeps the screen exactly as it would without this hook.
 */
export function useScreenAwake(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    void activateKeepAwakeAsync(THOR_SCREEN_AWAKE_TAG);
    dualLog(`screen awake on tag=${THOR_SCREEN_AWAKE_TAG}`);
    return () => {
      void deactivateKeepAwake(THOR_SCREEN_AWAKE_TAG);
      dualLog(`screen awake off tag=${THOR_SCREEN_AWAKE_TAG}`);
    };
  }, [active]);
}
