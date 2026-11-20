import { useEffect, useRef } from "react";
import { THOR_DUAL_ENABLED } from "./dual-build-flag";
import { usePanelStore, type LeftSidebarPresentation } from "@/stores/panel-store";

export const THOR_SETTINGS_SIDEBAR_WIDTH = 200;

/**
 * Hook returning whether Thor dual-screen mode is currently active.
 *
 * An ordinary build has `EXPO_PUBLIC_THOR_DUAL` inlined as false, so the dynamic require
 * never executes and nothing in `src/dual-screen/` is evaluated.
 */
let testDualActiveOverride: boolean | null = null;

/**
 * Test helper to simulate dual-screen active state in unit tests without native events.
 */
export function __setThorDualActiveForTest(value: boolean | null): void {
  testDualActiveOverride = value;
}

const useDualActiveImpl: () => boolean = THOR_DUAL_ENABLED
  ? // oxlint-disable-next-line import/no-commonjs -- Conditional require enforces build-time tree shaking.
    (require("./dual-screen/dual-screen-store") as typeof import("./dual-screen/dual-screen-store"))
      .useDualActive
  : () => false;

export function useIsThorDualActive(): boolean {
  const dualActive = useDualActiveImpl();
  if (testDualActiveOverride !== null) {
    return testDualActiveOverride;
  }
  return dualActive;
}

/**
 * Imperatively reads whether Thor dual-screen mode is currently active.
 *
 * Used at non-React action call-sites (such as `openExplorerSidebarView`, `showExplorerSidebar`,
 * and `toggleExplorerSidebar`) to prevent writing to the layout store during dual-screen mode.
 *
 * When `THOR_DUAL_ENABLED` is false, returns false statically without evaluating `src/dual-screen/`.
 */
export function getIsThorDualActive(): boolean {
  if (testDualActiveOverride !== null) {
    return testDualActiveOverride;
  }
  if (!THOR_DUAL_ENABLED) {
    return false;
  }
  // oxlint-disable-next-line import/no-commonjs -- Conditional require enforces build-time tree shaking.
  const storeModule =
    require("./dual-screen/dual-screen-store") as typeof import("./dual-screen/dual-screen-store");
  return storeModule.computeDualActive(storeModule.useDualScreenStore.getState().dual);
}

/**
 * THOR(ux-v2): R-03 — whether a dual-screen session that just ended should collapse the left
 * sidebar. Dual-screen mode hides the sidebar without touching the user's open/dock preference, so
 * without this the sidebar pops back open the moment the bottom screen goes away. The collapse is
 * one store write at the end of the session; afterwards the ordinary single-screen controls own the
 * sidebar again, so the user can open it and it stays open.
 */
export function resolveThorCleanSidebarCollapseOnDualExit(input: {
  isDualActive: boolean;
  wasDualActive: boolean;
}): boolean {
  return input.wasDualActive && !input.isDualActive;
}

/**
 * THOR(ux-v2): R-03 — collapses the top screen's left sidebar when the bottom screen switches off.
 *
 * Only runs on the dual-active to single-screen edge, which an ordinary build never reaches
 * (`useIsThorDualActive()` is statically false there), so single-screen users keep upstream
 * behavior. Re-entering dual-screen mode is not a transition this hook acts on: the sidebar is
 * already hidden for as long as dual-screen mode lasts, whatever the collapse left behind.
 */
export function useThorCleanSidebarCollapseOnDualExit(input: {
  isDualActive: boolean;
  isCompact: boolean;
}): void {
  const wasDualActiveRef = useRef(input.isDualActive);
  useEffect(() => {
    const wasDualActive = wasDualActiveRef.current;
    wasDualActiveRef.current = input.isDualActive;
    if (
      !resolveThorCleanSidebarCollapseOnDualExit({
        isDualActive: input.isDualActive,
        wasDualActive,
      })
    ) {
      return;
    }
    usePanelStore.getState().closeAgentListForLayout({ isCompact: input.isCompact });
  }, [input.isCompact, input.isDualActive]);
}

/**
 * Resolves left sidebar presentation with Thor top-screen clean override.
 * In dual-screen mode, the left sidebar is always hidden on the top screen.
 * In single-screen mode (or when dual-screen is inactive), standard presentation is preserved.
 */
export function resolveThorCleanSidebarPresentation(input: {
  isDualActive: boolean;
  standardPresentation: LeftSidebarPresentation;
}): LeftSidebarPresentation {
  if (input.isDualActive) {
    return "hidden";
  }
  return input.standardPresentation;
}

/**
 * Resolves whether the desktop sidebar component should be mounted.
 * In dual-screen mode, desktop sidebar mounting is disabled.
 */
export function resolveThorCleanSidebarMount(input: {
  isDualActive: boolean;
  mounted: boolean;
}): boolean {
  return input.isDualActive ? false : input.mounted;
}

/**
 * Resolves whether sidebar controls (such as window chrome toggle buttons) are enabled.
 * In dual-screen mode, sidebar controls on the top screen are disabled.
 */
export function resolveThorCleanSidebarControlsEnabled(input: {
  isDualActive: boolean;
  controlsEnabled: boolean;
}): boolean {
  return input.isDualActive ? false : input.controlsEnabled;
}

/**
 * Resolves whether swipe/edge gestures that open the explorer or sidebar are enabled.
 * In dual-screen mode, gestures on the top screen are disabled.
 */
export function resolveThorCleanGestureEnabled(input: {
  isDualActive: boolean;
  gestureEnabled: boolean;
}): boolean {
  return input.isDualActive ? false : input.gestureEnabled;
}

/**
 * Resolves whether the workspace screen header should be shown.
 * In dual-screen mode, the header is hidden so only tabs and workspace content occupy the top screen.
 */
export function resolveThorCleanShowScreenHeader(input: {
  isDualActive: boolean;
  standardShowHeader: boolean;
}): boolean {
  return input.isDualActive ? false : input.standardShowHeader;
}

/**
 * Resolves the top safe area inset for the top screen tab chrome container.
 * In dual-screen mode, ScreenHeader is hidden, so topInset (status bar height)
 * is preserved above the tab row so the tab bar is positioned below the system status bar.
 * In single-screen mode (or when dual-screen is inactive), returns 0 because ScreenHeader
 * handles the top inset itself.
 */
export function resolveThorCleanTopInset(input: {
  isDualActive: boolean;
  topInset: number;
}): number {
  return input.isDualActive ? Math.max(0, input.topInset) : 0;
}

/**
 * Resolves whether the Explorer dock/frame is open.
 * In dual-screen mode, ExplorerFrame is closed (`isOpen === false`), preserving underlying tabs.
 * In single-screen mode, standard open state is preserved.
 */
export function resolveThorCleanExplorerIsOpen(input: {
  isDualActive: boolean;
  standardIsOpen: boolean;
}): boolean {
  return input.isDualActive ? false : input.standardIsOpen;
}

/**
 * Resolves the focusModeEnabled prop passed to SplitContainer and WorkspaceDesktopTabsRow.
 * In dual-screen mode, always returns false so SplitContainer runs the standard wide-screen branch
 * and WorkspaceDesktopTabsRow suppresses the "Exit focus mode" button.
 * In single-screen mode, user's focusModeEnabled preference is preserved.
 */
export function resolveThorCleanFocusModeEnabled(input: {
  isDualActive: boolean;
  focusModeEnabled: boolean;
}): boolean {
  return input.isDualActive ? false : input.focusModeEnabled;
}

/**
 * Resolves whether the explorer should be considered visible when calculating active agents.
 * In dual-screen mode, the explorer is hidden on the top screen.
 */
export function resolveThorCleanExplorerVisible(input: {
  isDualActive: boolean;
  explorerShowing: boolean;
}): boolean {
  return input.isDualActive ? false : input.explorerShowing;
}

/**
 * Returns true if sidebar toggles (left or right) should be blocked.
 * In dual-screen mode, opening or toggling sidebars from the top screen is disabled.
 */
export function shouldPreventSidebarToggle(isDualActive: boolean): boolean {
  return isDualActive;
}

// THOR(bottom-composer): Fullscreen presentation belongs to the screen containing the editor.
export function resolveTopComposerFullscreen(fullscreen: boolean, dualActive: boolean): boolean {
  return fullscreen && !dualActive;
}
