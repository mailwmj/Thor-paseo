import { useEffect } from "react";
import { nextConsoleTabId } from "../console/console-tab-store";
import { subscribeGamepadStick } from "../native";
import { applyThorKeyIntent } from "./apply-intent";
import { canScrollUpperScreen, canStepLowerTab, stickFlickIntent } from "./key-table";
import { lowerScroll } from "./lower-scroll";
import { readThorKeyContext } from "./press-context";
import { readStickFlick } from "./stick-deflection";
import { createThorKeyHandlers } from "./thor-key-handlers";
import { upperScroll } from "./upper-scroll";

/**
 * THOR(left-stick): the one subscriber for gamepad stick readings (P2-UX §4, card P2-14).
 *
 * Native publishes from whichever screen has focus, so this lives in the upper root like the key
 * host, and each reading is routed to the screen the card gave its stick:
 *
 * - **left** → the upper screen (`upper-scroll.ts`): ↑↓ scroll it, and one ←→ flick steps one tab.
 * - **right** → the lower screen (`lower-scroll.ts`): ↑↓ scroll the page, the menu or the sheet that
 *   is up, and one ←→ flick steps one tab of the lower bar (P2-33b).
 *
 * A flick is latched per stick (`stick-deflection.ts`), because a held stick keeps publishing and
 * one push to the right would otherwise walk every tab. The latches are separate: one thumb pushing
 * the right stick must not swallow the left stick's next push.
 *
 * What the lower screen is showing is read when a reading lands, never closed over a render.
 */
export function ThorStickHost() {
  useEffect(() => {
    /** Whether the next flick counts, per stick; only coming back to rest re-arms one. */
    let leftArmed = true;
    let rightArmed = true;
    // THOR(p2-33b): a flick names the key table's intent and hands the whole thing to the table's
    // dispatcher, the same one a press goes through — so a flick and a key that steps a bar cannot
    // end up in two different places. A stick never steps a workspace, so it has no list to give.
    const handlers = createThorKeyHandlers();
    return subscribeGamepadStick((event) => {
      // Absent means the right stick: a build from before the split published one combined reading.
      if (event.stick === "left") {
        upperScroll.publish(event.axisY);
        const flick = readStickFlick(leftArmed, { x: event.axisX ?? 0, y: event.axisY });
        leftArmed = flick.armed;
        if (flick.direction === null) return;
        // A card or a sheet is asking something: the upper screen is the key table's, and the tab
        // bar is no more reachable by a flick than workspaces are by L2/R2 (THOR(p2-34b)).
        if (!canScrollUpperScreen(readThorKeyContext())) return;
        applyThorKeyIntent(stickFlickIntent(flick.direction), handlers);
        return;
      }
      lowerScroll.publish(event.axisY, event.axisX ?? 0);
      const flick = readStickFlick(rightArmed, { x: event.axisX ?? 0, y: event.axisY });
      rightArmed = flick.armed;
      if (flick.direction === null) return;
      const context = readThorKeyContext();
      if (!canStepLowerTab(context)) return;
      // The bar's own order, so a flick and a touch on the next segment land on the same tab.
      applyThorKeyIntent(
        { kind: "bottom-tab", tab: nextConsoleTabId(context.bottomTab, flick.direction) },
        handlers,
      );
    });
  }, []);
  return null;
}
