// THOR(files-dual): Dual-screen file targets land in the upper main pane, never in the hidden
// Explorer pane. The lower screen's file tree and the inline file links both come through here.
import {
  collectAllPanes,
  collectAllTabs,
  DEFAULT_PANE_ID,
  findPaneContainingTab,
  type WorkspaceLayout,
  type WorkspaceTabPlacement,
} from "@/stores/workspace-layout-actions";
import { workspaceTabTargetsEqual } from "@/workspace-tabs/identity";
import type { WorkspaceTabTarget } from "@/workspace-tabs/model";

/**
 * The pane that is the upper screen's main area. The Explorer is docked outside the tab row, so
 * every other visible pane is main; a hidden pane never qualifies.
 */
export function resolveDualMainPaneId(input: {
  layout: WorkspaceLayout;
  explorerSidebarPaneId: string | null;
}): string | null {
  const panes = collectAllPanes(input.layout.root).filter(
    (pane) => pane.id !== input.explorerSidebarPaneId && pane.hidden !== true,
  );
  return (
    panes.find((pane) => pane.id === input.layout.focusedPaneId)?.id ??
    panes.find((pane) => pane.id === DEFAULT_PANE_ID)?.id ??
    panes[0]?.id ??
    null
  );
}

/**
 * Placement for a file target opened while the lower screen drives the upper screen, or null when
 * the caller's own placement still applies.
 *
 * A preview already sitting in the Explorer pane is moved out of it: the dual-screen top never
 * draws that pane, so reusing it would open the file nowhere. Everything else keeps its pane and
 * only new previews prefer main.
 */
export function resolveDualFileTargetPlacement(input: {
  isDualActive: boolean;
  layout: WorkspaceLayout | undefined;
  target: WorkspaceTabTarget;
  explorerSidebarPaneId: string | null;
}): WorkspaceTabPlacement | null {
  if (!input.isDualActive || input.target.kind !== "file" || !input.layout) return null;
  const mainPaneId = resolveDualMainPaneId({
    layout: input.layout,
    explorerSidebarPaneId: input.explorerSidebarPaneId,
  });
  if (!mainPaneId) return null;

  const existing = collectAllTabs(input.layout.root).find((tab) =>
    workspaceTabTargetsEqual(tab.target, input.target),
  );
  const existingPane = existing ? findPaneContainingTab(input.layout.root, existing.tabId) : null;
  if (existingPane?.id === input.explorerSidebarPaneId) {
    return { mode: "pane", paneId: mainPaneId };
  }
  return { mode: "prefer", paneId: mainPaneId };
}
