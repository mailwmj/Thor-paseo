// THOR(bottom-composer): Focused target and preview binding for the lower editor.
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

/** Attach a supporting tab to the focused agent at creation, leaving existing state intact. */
export function bindPreviewToFocusedAgent(
  layout: WorkspaceLayout | undefined,
  target: import("@/workspace-tabs/model").WorkspaceTabTarget,
  state: import("@getpaseo/protocol/agent-types").JsonValue | undefined,
): import("@getpaseo/protocol/agent-types").JsonValue | undefined {
  if (target.kind !== "file" && target.kind !== "browser") return state;
  const focused = resolveBottomComposerTarget(layout);
  if (focused?.kind !== "agent") return state;
  if (state !== undefined && (state === null || typeof state !== "object" || Array.isArray(state)))
    return state;
  return { ...state, bottomComposerAgentId: focused.agentId };
}

export function preservePreviewBinding(
  tab: import("@/workspace-tabs/model").WorkspaceTab | undefined,
  next: import("@getpaseo/protocol/agent-types").JsonValue | undefined,
): import("@getpaseo/protocol/agent-types").JsonValue | undefined {
  const state = tab?.state;
  if (
    !tab ||
    (tab.target.kind !== "file" && tab.target.kind !== "browser") ||
    !state ||
    typeof state !== "object" ||
    Array.isArray(state) ||
    typeof state.bottomComposerAgentId !== "string"
  )
    return next;
  if (next !== undefined && (next === null || typeof next !== "object" || Array.isArray(next)))
    return next;
  return { ...next, bottomComposerAgentId: state.bottomComposerAgentId };
}

/** Client slash commands operate on the agent's tab, never the supporting preview. */
export function findComposerAgentTab(layout: WorkspaceLayout, agentId: string) {
  return (
    collectAllTabs(layout.root).find(
      (tab) => tab.target.kind === "agent" && tab.target.agentId === agentId,
    ) ?? null
  );
}
