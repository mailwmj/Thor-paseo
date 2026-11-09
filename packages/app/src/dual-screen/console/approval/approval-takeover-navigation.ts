import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import { findPaneById, useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";

/** A closed or moved tab falls back to the workspace's current selection. */
export function restoreApprovalTab(
  selection: ActiveWorkspaceSelection,
  tabId: string | null,
  paneId: string | null,
): void {
  if (!tabId || !paneId) return;
  const workspaceKey = buildWorkspaceTabPersistenceKey(selection);
  if (!workspaceKey) return;
  const store = useWorkspaceLayoutStore.getState();
  const layout = store.layoutByWorkspace[workspaceKey];
  const pane = layout ? findPaneById(layout.root, paneId) : null;
  if (pane?.tabIds.includes(tabId)) store.focusTab(workspaceKey, tabId);
}
