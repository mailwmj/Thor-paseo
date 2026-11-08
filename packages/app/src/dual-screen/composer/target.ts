import {
  collectAllTabs,
  findPaneById,
  type WorkspaceLayout,
} from "@/stores/workspace-layout-actions";
import type { WorkspaceDraftTabSetup } from "@/workspace-tabs/model";

export type BottomComposerTarget =
  | { kind: "agent"; tabId: string; agentId: string }
  | {
      kind: "draft";
      tabId: string;
      target: { kind: "draft"; draftId: string; setup?: WorkspaceDraftTabSetup };
    };

/** Resolve only the focused tab. Supporting views carry their binding from opening time. */
export function resolveBottomComposerTarget(
  layout: WorkspaceLayout | undefined,
): BottomComposerTarget | null {
  if (!layout) return null;
  const pane = findPaneById(layout.root, layout.focusedPaneId);
  const tab = collectAllTabs(layout.root).find((item) => item.tabId === pane?.focusedTabId);
  if (!tab) return null;
  if (tab.target.kind === "agent")
    return { kind: "agent", tabId: tab.tabId, agentId: tab.target.agentId };
  if (tab.target.kind === "draft") return { kind: "draft", tabId: tab.tabId, target: tab.target };
  if (
    (tab.target.kind === "file" || tab.target.kind === "browser") &&
    tab.state &&
    typeof tab.state === "object" &&
    !Array.isArray(tab.state) &&
    typeof tab.state.bottomComposerAgentId === "string"
  ) {
    return { kind: "agent", tabId: tab.tabId, agentId: tab.state.bottomComposerAgentId };
  }
  return null;
}
