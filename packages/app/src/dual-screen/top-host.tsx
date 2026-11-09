import { useEffect } from "react";
import { connectDualScreenState } from "./dual-screen-connection";
import { connectKeepAlive } from "./keep-alive";

/**
 * Top-screen half of the dual-screen feature: keeps the shared store fed from native events, starts
 * the keep-alive foreground service on the way out of the foreground (P2-17), and renders nothing.
 * Mounted from `src/dual-build-mount.tsx`, so it only exists in a dual-screen build.
 */
export function ThorDualHost() {
  useEffect(() => connectDualScreenState(), []);
  useEffect(() => connectKeepAlive(), []);
  return null;
}
