import { sharedRootInstances } from "../shared/instances";

/**
 * THOR(p2-33): one step through the upper screen's tabs, in the bar's own order.
 *
 * Two inputs ask for it — the key table's `{kind:"top-tab"}` intent (a flick of the left stick
 * names it through `stickFlickIntent`) and the upper screen's own tab command — and they have to be
 * the same step, or a stick flick and a key press would walk different tabs. The upper screen's own
 * action list is where that command lives; this is only the door to it.
 */
export function stepTopTab(delta: 1 | -1): void {
  sharedRootInstances.dispatcher.dispatch({
    id: "workspace.tab.navigate-relative",
    scope: "workspace",
    delta,
  });
}
