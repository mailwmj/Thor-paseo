import { useEffect } from "react";
import { subscribeGamepadStick } from "../native";
import { canScrollUpperScreen } from "./key-table";
import { readThorKeyContext } from "./press-context";
import { readStickFlick } from "./stick-deflection";
import { stepTopTab } from "./top-tab-step";
import { upperScroll } from "./upper-scroll";

/**
 * THOR(left-stick): the one subscriber for gamepad stick readings (P2-UX §4, card P2-14).
 *
 * Native publishes from whichever screen has focus, so this lives in the upper root like the key
 * host, and the scrolling it drives is the upper screen's current tab (`upper-scroll.ts`). What the
 * lower screen is showing is read when a reading lands, never closed over a render.
 *
 * P2-33 gives the upper screen to the **left** stick: ↑↓ scroll it, and one ←→ flick steps one tab.
 * The flick is latched (`stick-deflection.ts`), because a held stick keeps publishing and one push
 * to the right would otherwise walk every tab. The right stick still scrolls the upper screen until
 * P2-33b gives it the lower one.
 */
export function ThorStickHost() {
  useEffect(() => {
    /** Whether the next flick counts; only coming back to rest re-arms it. */
    let armed = true;
    return subscribeGamepadStick((event) => {
      upperScroll.publish(event.axisY);
      if (event.stick !== "left") return;
      const flick = readStickFlick(armed, { x: event.axisX ?? 0, y: event.axisY });
      armed = flick.armed;
      if (flick.direction === null) return;
      // A card or a sheet is asking something: the upper screen is the key table's, and the tab bar
      // is no more reachable by a flick than by L1/R1.
      if (!canScrollUpperScreen(readThorKeyContext())) return;
      stepTopTab(flick.direction);
    });
  }, []);
  return null;
}
