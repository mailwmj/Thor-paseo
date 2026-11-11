// THOR(p2-31): the one place an entry pointed at "open a URL" sends the user (P2-15, relocated to
// the upper screen by user decision 11-11). It opens a blank browser tab in the upper workspace and
// asks that tab's address bar to take the address; the tab's panel is the native WebView in
// `@/desktop/browser/pane`, which loads whatever the bar is given.
import { BLANK_BROWSER_URL } from "@/dual-top-pages";
import { i18n } from "@/i18n/i18next";
import { createWorkspaceBrowser, useBrowserStore } from "@/desktop/browser/store";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { visibleWorkspaceStore } from "../shared/visible-workspace";
import { requestBrowserAddressEdit } from "../top/browser-address-edit";

export interface BrowserTargetSelection {
  serverId: string;
  workspaceId: string;
}

export interface OpenBrowserTargetResult {
  /** False when the upper screen has no workspace to open a tab in. */
  opened: boolean;
  /** The tab's id, when one was opened. */
  browserId: string | null;
}

/**
 * Opens a blank browser tab on the upper screen and focuses its address bar (user decision 11-11:
 * the address belongs on the upper screen, so the lower screen no longer asks for one).
 *
 * The tab is opened through the layout store, so the dual-screen binding rule applies to it
 * unchanged (P2-UX D2): the agent focused at opening time, or else the workspace's latest top-level
 * agent, is who the lower editor replies to under the browser tab.
 */
export function openUpperBrowserAddressTarget(
  selection?: BrowserTargetSelection,
): OpenBrowserTargetResult {
  return openBrowserTab(BLANK_BROWSER_URL, selection);
}

/**
 * Opens `address` in a new upper-screen browser tab. THOR(p2-31): the service rows under
 * "More → Files" know the address they want, so their tab loads it; the two "open a URL" entries
 * call `openUpperBrowserAddressTarget`, which starts blank and takes the address from the bar.
 */
export function openUpperBrowserUrl(
  address: string,
  selection?: BrowserTargetSelection,
): OpenBrowserTargetResult {
  return openBrowserTab(address, selection);
}

function openBrowserTab(
  initialUrl: string,
  selection: BrowserTargetSelection | undefined,
): OpenBrowserTargetResult {
  const target = selection ?? readVisibleSelection();
  const workspaceKey = target ? buildWorkspaceTabPersistenceKey(target) : null;
  if (!workspaceKey) return { opened: false, browserId: null };

  const { browserId } = createWorkspaceBrowser({ initialUrl });
  if (initialUrl === BLANK_BROWSER_URL) {
    // The tab strip names the tab before it has loaded anything; the pane reports the page's own
    // title the moment one arrives.
    useBrowserStore.getState().updateBrowser(browserId, {
      title: i18n.t("console.browser.openUrl"),
    });
    requestBrowserAddressEdit(browserId);
  }
  useWorkspaceLayoutStore.getState().openTab({
    workspaceKey,
    target: { kind: "browser", browserId },
    intent: "reveal",
  });
  return { opened: true, browserId };
}

function readVisibleSelection(): BrowserTargetSelection | null {
  const visible = visibleWorkspaceStore.getSnapshot();
  if (!visible.ready || !visible.selection) return null;
  return { serverId: visible.selection.serverId, workspaceId: visible.selection.workspaceId };
}
