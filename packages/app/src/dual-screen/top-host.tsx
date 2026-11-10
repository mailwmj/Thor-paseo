import { useEffect } from "react";
import { connectDualScreenState } from "./dual-screen-connection";
import { connectKeepAlive } from "./keep-alive";
import { ThorKeyHost } from "./keys/thor-key-host";
import { ThorStickHost } from "./keys/thor-stick-host";
import { connectAgentNotifications } from "./notifications/connect";

/**
 * Top-screen half of the dual-screen feature: keeps the shared store fed from native events, starts
 * the keep-alive foreground service on the way out of the foreground (P2-17), hosts the gamepad
 * subscribers — presses (P2-13) and the right stick's scroll (P2-14) — and raises local
 * notifications for agent state changes (P2-18).
 * Mounted from `src/dual-build-mount.tsx`, so it only exists in a dual-screen build.
 */
export function ThorDualHost() {
  useEffect(() => connectDualScreenState(), []);
  useEffect(() => connectKeepAlive(), []);
  // THOR(notifications): only the top screen mounts this; the two surfaces share one JS context.
  useEffect(() => connectAgentNotifications(), []);
  return (
    <>
      <ThorKeyHost />
      <ThorStickHost />
    </>
  );
}
