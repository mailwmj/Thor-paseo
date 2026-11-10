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

// THOR(notifications): the lower screen's half of a notification tap, behind the same build flag.
const openAgentConversation: ((target: { serverId: string; agentId: string }) => void) | null =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Same isolation as above.
      (
        require("./dual-screen/notifications/tap-open") as typeof import("./dual-screen/notifications/tap-open")
      ).openThorAgentConversation
    : null;

export function ThorDualMount() {
  return DualScreenHost ? <DualScreenHost /> : null;
}

/**
 * THOR(notifications): the upper screen navigates in `@/notification-open`; the lower screen opens
 * the tapped agent's conversation page through here. A no-op in an ordinary build.
 */
export function openThorNotificationAgent(target: { serverId: string; agentId: string }): void {
  openAgentConversation?.(target);
}
