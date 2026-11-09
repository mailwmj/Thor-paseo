// THOR(bottom-composer): Focused target and preview binding for the lower editor.
import type { JsonValue } from "@getpaseo/protocol/agent-types";
import {
  collectAllTabs,
  findPaneById,
  focusTabInLayout,
  type WorkspaceLayout,
} from "@/stores/workspace-layout-actions";
import type {
  WorkspaceDraftTabSetup,
  WorkspaceTab,
  WorkspaceTabTarget,
} from "@/workspace-tabs/model";

export type BottomComposerTarget =
  | { kind: "agent"; tabId: string; agentId: string }
  | {
      kind: "draft";
      tabId: string;
      target: { kind: "draft"; draftId: string; setup?: WorkspaceDraftTabSetup };
    }
  // THOR(terminal-pass-through): the upper screen shows a terminal, so the lower editor types into
  // it instead of an agent (P2-UX §3 D4).
  | { kind: "terminal"; tabId: string; terminalId: string };

function previewBinding(target: WorkspaceTabTarget, state: JsonValue | undefined) {
  if (
    (target.kind !== "file" && target.kind !== "browser") ||
    !state ||
    typeof state !== "object" ||
    Array.isArray(state)
  )
    return null;
  const binding = state.__thorBottomComposer;
  if (
    !binding ||
    typeof binding !== "object" ||
    Array.isArray(binding) ||
    typeof binding.agentId !== "string"
  )
    return null;
  return binding;
}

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
  if (tab.target.kind === "terminal")
    return { kind: "terminal", tabId: tab.tabId, terminalId: tab.target.terminalId };
  const binding = previewBinding(tab.target, tab.state);
  return binding ? { kind: "agent", tabId: tab.tabId, agentId: binding.agentId as string } : null;
}

function wrapPreviewState(agentId: string, value: JsonValue | undefined): JsonValue {
  return { __thorBottomComposer: { agentId, ...(value === undefined ? {} : { value }) } };
}

/** Attach a supporting tab to the focused agent at creation, preserving arbitrary panel state. */
export function bindPreviewToFocusedAgent(
  layout: WorkspaceLayout | undefined,
  target: WorkspaceTabTarget,
  state: JsonValue | undefined,
  /** THOR(preview-binding): used when the upper screen has no agent to bind (a focused terminal). */
  fallbackAgentId?: string | null,
): JsonValue | undefined {
  if (target.kind !== "file" && target.kind !== "browser") return state;
  const focused = resolveBottomComposerTarget(layout);
  const agentId = focused?.kind === "agent" ? focused.agentId : (fallbackAgentId ?? null);
  return agentId ? wrapPreviewState(agentId, state) : state;
}

export function preservePreviewBinding(
  tab: WorkspaceTab | undefined,
  next: JsonValue | undefined,
): JsonValue | undefined {
  if (!tab) return next;
  const binding = previewBinding(tab.target, tab.state);
  return binding ? wrapPreviewState(binding.agentId as string, next) : next;
}

/** The panel still receives exactly the value it wrote before Thor added its binding. */
export function unwrapPreviewState(
  target: WorkspaceTabTarget,
  state: JsonValue | undefined,
): JsonValue | undefined {
  const binding = previewBinding(target, state);
  return binding ? binding.value : state;
}

/** Client slash commands operate on the agent's tab, never the supporting preview. */
export function findComposerAgentTab(layout: WorkspaceLayout, agentId: string) {
  return (
    collectAllTabs(layout.root).find(
      (tab) => tab.target.kind === "agent" && tab.target.agentId === agentId,
    ) ?? null
  );
}

/**
 * THOR(draft-close): An empty draft tab is an editor for an agent that does not exist yet, and every
 * draft carries the same label and the same placeholder. Closing the focused one therefore handed
 * the focus to the neighbouring draft, which read as the closed draft coming back — and the lower
 * editor then created another agent. Land on the nearest tab the lower editor can address (an agent
 * or a terminal), or failing that the nearest tab that is not a draft; the lower editor follows the
 * focused tab, so it returns to real content (P2-UX D5).
 */
export function focusNearestNonDraftTab(layout: WorkspaceLayout): WorkspaceLayout {
  const pane = findPaneById(layout.root, layout.focusedPaneId);
  if (!pane) return layout;
  const focusedIndex = pane.tabIds.indexOf(pane.focusedTabId ?? "");
  if (focusedIndex < 0) return layout;
  const tabById = new Map(collectAllTabs(layout.root).map((tab) => [tab.tabId, tab]));
  if (tabById.get(pane.focusedTabId ?? "")?.target.kind !== "draft") return layout;

  let fallback: WorkspaceTab | null = null;
  for (let offset = 1; offset < pane.tabIds.length; offset += 1) {
    for (const candidateIndex of [focusedIndex + offset, focusedIndex - offset]) {
      const candidateId = pane.tabIds[candidateIndex];
      const candidate = candidateId ? tabById.get(candidateId) : undefined;
      if (!candidate || candidate.target.kind === "draft") continue;
      if (candidate.target.kind === "agent" || candidate.target.kind === "terminal") {
        return focusTabInLayout({ layout, tabId: candidate.tabId }) ?? layout;
      }
      fallback ??= candidate;
    }
  }
  return fallback ? (focusTabInLayout({ layout, tabId: fallback.tabId }) ?? layout) : layout;
}
