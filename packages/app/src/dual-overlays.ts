import { THOR_DUAL_ENABLED } from "./dual-build-flag";

/**
 * The lower screen's overlay helpers, for upstream files.
 *
 * Upstream code (`composer/index.tsx`, `panels/agent-tracks.tsx`) must not import anything under
 * `src/dual-screen/`: an ordinary build inlines `THOR_DUAL_ENABLED` as false, and nothing in that
 * directory may be evaluated. Everything here is a no-op with the switch off, so the upstream
 * behaviour is exactly what it was before the card.
 *
 * Types come from `typeof import(...)`, which is erased at build time — the grep for upstream
 * `@/dual-screen` imports stays empty.
 */

/**
 * Overlay form factor for a surface. With the switch off there is only one screen, so the caller
 * falls back to the window breakpoint (`undefined`).
 */
export const resolveOverlayCompactLayout: typeof import("./dual-screen/overlays/surface-compact").resolveOverlayCompactLayout =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/overlays/surface-compact") as typeof import("./dual-screen/overlays/surface-compact")
      ).resolveOverlayCompactLayout
    : () => undefined;

type PickerFocusTarget = Parameters<
  typeof import("./dual-screen/overlays/picker-focus").runWithPickerFocus
>[0];

const runWithPickerFocusOff = async <T>(
  _target: PickerFocusTarget,
  run: () => Promise<T>,
): Promise<T> => run();

/** Runs a system picker and returns focus to the lower input. Single-screen: just the picker. */
export const runWithPickerFocus: typeof import("./dual-screen/overlays/picker-focus").runWithPickerFocus =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/overlays/picker-focus") as typeof import("./dual-screen/overlays/picker-focus")
      ).runWithPickerFocus
    : runWithPickerFocusOff;

/**
 * Asks a confirmation on the lower screen. `undefined` with the switch off, where callers fall back
 * to `utils/confirm-dialog.ts` as they always did.
 */
export const confirmBottomDialog:
  | typeof import("./dual-screen/overlays/bottom-confirm-dialog").confirmBottomDialog
  | undefined = THOR_DUAL_ENABLED
  ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
    (
      require("./dual-screen/overlays/bottom-confirm-dialog") as typeof import("./dual-screen/overlays/bottom-confirm-dialog")
    ).confirmBottomDialog
  : undefined;

// THOR(git-console): the lower screen's diff pill opens the lower Git page, not an upper Changes tab.
// THOR(lower-tabs): Git is a subpage of "more" now, so the store remembers which page to open.
export function showBottomGitTab(): void {
  if (!THOR_DUAL_ENABLED) return;
  // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
  (
    require("./dual-screen/console/console-tab-store") as typeof import("./dual-screen/console/console-tab-store")
  ).useConsoleTabStore
    .getState()
    .openMoreSubpage("git");
}

// THOR(bottom-conversation): the lower screen asked an upper tab it already shows to flash.
// With the switch off there is no second screen to ask, so nothing ever flashes.
export const useTopTabFlash: typeof import("./dual-screen/console/conversation/flash").useTopTabFlash =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/console/conversation/flash") as typeof import("./dual-screen/console/conversation/flash")
      ).useTopTabFlash
    : () => false;

/**
 * THOR(ux-v2) U-03: the top tab rail's right end names the focused workspace. `null` with the
 * switch off, where the tab strip is one of several ways to orient and the rail has room to spare.
 */
export const ThorTopWorkspaceIdentity:
  | typeof import("./dual-screen/top/workspace-identity").ThorTopWorkspaceIdentity
  | null = THOR_DUAL_ENABLED
  ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
    (
      require("./dual-screen/top/workspace-identity") as typeof import("./dual-screen/top/workspace-identity")
    ).ThorTopWorkspaceIdentity
  : null;
