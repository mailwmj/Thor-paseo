import { enableDualDisplay } from "./native";

/**
 * Build-time switch for the Thor dual-screen PoC. `EXPO_PUBLIC_THOR_POC=1` is inlined into the
 * bundle, so an ordinary build never reaches any PoC code path.
 */
export const THOR_POC_ENABLED = process.env.EXPO_PUBLIC_THOR_POC === "1";

export function startThorPoc(): void {
  if (!THOR_POC_ENABLED) return;
  enableDualDisplay();
}
