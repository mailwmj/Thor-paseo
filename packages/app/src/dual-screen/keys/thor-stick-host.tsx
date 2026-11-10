import { useEffect } from "react";
import { subscribeGamepadStick } from "../native";
import { upperScroll } from "./upper-scroll";

/**
 * THOR(right-stick): the one subscriber for gamepad stick readings (P2-UX §4, card P2-14).
 *
 * Native publishes from whichever screen has focus, so this lives in the upper root like the key
 * host, and the scrolling it drives is the upper screen's current tab (`upper-scroll.ts`). What the
 * lower screen is showing is read per frame from the stores, never closed over a render.
 */
export function ThorStickHost() {
  useEffect(() => subscribeGamepadStick((event) => upperScroll.publish(event.axisY)), []);
  return null;
}
