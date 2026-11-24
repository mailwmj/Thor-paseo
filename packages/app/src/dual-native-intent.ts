import { THOR_DUAL_ENABLED } from "./dual-build-flag";

export interface ThorSystemPathEvent {
  path: string;
  initial: boolean;
}

// THOR(pair-deep-link): export `undefined` when the dual-screen build flag is off so expo-router
// skips `await redirectSystemPath(...)` in `link/linking.js` and keeps single-screen deep-link
// delivery synchronous without evaluating `src/dual-screen/`.
function createThorSystemPathRedirect(): ((event: ThorSystemPathEvent) => string) | undefined {
  if (!THOR_DUAL_ENABLED) {
    return undefined;
  }
  // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
  const { resolveThorSystemPath } =
    require("./dual-screen/native-intent.ts") as typeof import("./dual-screen/native-intent");
  return function redirectPairDeepLink(event: ThorSystemPathEvent): string {
    return resolveThorSystemPath(event.path);
  };
}

export const redirectThorSystemPath = createThorSystemPathRedirect();
