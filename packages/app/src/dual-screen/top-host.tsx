import { useEffect } from "react";
import { connectDualScreenState } from "./dual-screen-connection";
import { ThorKeyHost } from "./keys/thor-key-host";

/**
 * Top-screen half of the dual-screen feature: keeps the shared store fed from native events and
 * renders nothing. Mounted from `src/dual-build-mount.tsx`, so it only exists in a dual-screen build.
 */
export function ThorDualHost() {
  useEffect(() => connectDualScreenState(), []);
  return <ThorKeyHost />;
}
