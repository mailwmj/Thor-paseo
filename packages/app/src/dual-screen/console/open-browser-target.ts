// THOR(browser): the one place a lower-screen entry sends an address to (P2-15). It opens a browser
// tab in the upper workspace instead of handing the address to the system browser; the tab's panel
// is the native WebView in `@/desktop/browser/pane`.
import { createWorkspaceBrowser } from "@/desktop/browser/store";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { visibleWorkspaceStore } from "../shared/visible-workspace";
import { normalizeBrowserAddress } from "./browser-address";
import { useRecentAddressStore } from "./browser-recent-store";

export interface BrowserTargetSelection {
  serverId: string;
  workspaceId: string;
}

export interface OpenBrowserTargetResult {
  /** False when the address is not one a browser tab can open, or no upper workspace exists. */
  opened: boolean;
  /** The address the tab loads; null when the input was rejected. */
  url: string | null;
}

/**
 * Opens `address` in a new upper-screen browser tab of `selection` (the visible workspace by
 * default) and remembers it as a recent address.
 *
 * The tab is opened through the layout store, so a dual-screen preview's binding rule applies to it
 * unchanged (P2-UX D2): the agent focused at opening time, or else the workspace's latest top-level
 * agent, is who the lower editor replies to under the browser tab.
 */
export function openBrowserTarget(
  address: string,
  selection?: BrowserTargetSelection,
): OpenBrowserTargetResult {
  const url = normalizeBrowserAddress(address);
  if (!url) return { opened: false, url: null };

  const target = selection ?? readVisibleSelection();
  const workspaceKey = target ? buildWorkspaceTabPersistenceKey(target) : null;
  if (!workspaceKey) return { opened: false, url };

  const { browserId } = createWorkspaceBrowser({ initialUrl: url });
  useRecentAddressStore.getState().remember(url);
  useWorkspaceLayoutStore.getState().openTab({
    workspaceKey,
    target: { kind: "browser", browserId },
    intent: "reveal",
  });
  return { opened: true, url };
}

function readVisibleSelection(): BrowserTargetSelection | null {
  const visible = visibleWorkspaceStore.getSnapshot();
  if (!visible.ready || !visible.selection) return null;
  return { serverId: visible.selection.serverId, workspaceId: visible.selection.workspaceId };
}
