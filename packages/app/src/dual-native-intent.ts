import { THOR_DUAL_ENABLED } from "./dual-build-flag";

export interface ThorSystemPathEvent {
  path: string;
  initial: boolean;
}

// THOR(pair-deep-link): keep pairing deep-link redirection behind the dual-screen build flag so
// ordinary single-screen builds never evaluate `src/dual-screen/` and return every path unchanged.
const resolveSystemPath: typeof import("./dual-screen/native-intent").resolveThorSystemPath | null =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (require("./dual-screen/native-intent") as typeof import("./dual-screen/native-intent"))
        .resolveThorSystemPath
    : null;

export function redirectThorSystemPath(event: ThorSystemPathEvent): string {
  if (!resolveSystemPath) {
    return event.path;
  }
  return resolveSystemPath({
    path: event.path,
    isDualEnabled: THOR_DUAL_ENABLED,
  });
}
