import { useEffect } from "react";
import { PocBadge } from "./poc-badge";
import { getDisplays, subscribeDisplays, subscribeGamepadKey } from "./native";
import { THOR_DUAL_ENABLED } from "../dual-build-flag";
import { useThorPocStore } from "./poc-store";

/**
 * Top-screen half of the PoC: keeps the shared store fed from native events and shows the floating
 * counter. Renders nothing at all when the build-time switch is off.
 */
export function ThorPocHost() {
  useEffect(() => {
    if (!THOR_DUAL_ENABLED) return;
    const store = useThorPocStore.getState();
    // The native side reports displays once on enable, which happens before React mounts.
    store.setDisplays(getDisplays());
    const unsubscribeDisplays = subscribeDisplays(store.setDisplays);
    const unsubscribeKeys = subscribeGamepadKey(store.addKey);
    return () => {
      unsubscribeDisplays();
      unsubscribeKeys();
    };
  }, []);

  if (!THOR_DUAL_ENABLED) return null;
  return <PocBadge />;
}
