import type { ComponentType } from "react";
import { THOR_DUAL_ENABLED } from "./dual-build-flag";

/**
 * Top-screen Thor host, resolved only when the build flag is on.
 *
 * The upstream layout imports this module, not `src/dual-screen/`: with the flag inlined as false
 * the `require` below never runs, so no dual-screen module is evaluated and nothing subscribes to
 * native events in an ordinary build.
 */
const DualScreenHost: ComponentType | null = THOR_DUAL_ENABLED
  ? // oxlint-disable-next-line import/no-commonjs -- The conditional require is the isolation itself.
    (require("./dual-screen/top-host") as typeof import("./dual-screen/top-host")).ThorDualHost
  : null;

export function ThorDualMount() {
  return DualScreenHost ? <DualScreenHost /> : null;
}
