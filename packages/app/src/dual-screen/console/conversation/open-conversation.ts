import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { useSessionStore } from "@/stores/session-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { resolveBottomComposerTarget } from "@/workspace-tabs/bottom-composer-target";
import { visibleWorkspaceStore } from "../../shared/visible-workspace";
import { useConsoleTabStore } from "../console-tab-store";
import { requestTopTabFlash } from "./flash";

export interface BottomConversationEntry {
  serverId: string;
  agentId: string;
  /** Known at every entry that starts from a row; reminders may omit it. */
  workspaceId?: string | null;
}

/**
 * Whether the upper screen is already showing this agent. It is the same resolution the lower
 * editor uses for its target, so a preview tab bound to the agent counts as showing it.
 */
export function isAgentShownOnTop(input: { serverId: string; agentId: string }): boolean {
  const visible = visibleWorkspaceStore.getSnapshot();
  if (!visible.ready || !visible.selection) return false;
  if (visible.selection.serverId !== input.serverId) return false;
  const workspaceKey = buildWorkspaceTabPersistenceKey(visible.selection);
  if (!workspaceKey) return false;
  const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[workspaceKey];
  const focused = resolveBottomComposerTarget(layout);
  return focused?.kind === "agent" && focused.agentId === input.agentId;
}

function readAgentWorkspaceId(serverId: string, agentId: string): string | null {
  const session = useSessionStore.getState().sessions[serverId];
  const agent = session?.agents.get(agentId) ?? session?.agentDetails.get(agentId);
  return agent?.workspaceId ?? null;
}

/**
 * P2-UX §3c entry: an agent row on the lower screen opens that agent's conversation on the lower
 * screen and leaves the upper screen alone. The one exception is an agent the upper screen already
 * shows: a second copy would only compete with it, so its tab flashes instead.
 */
export function openBottomConversation(entry: BottomConversationEntry): void {
  if (isAgentShownOnTop(entry)) {
    requestTopTabFlash({ serverId: entry.serverId, agentId: entry.agentId });
    return;
  }
  const workspaceId = entry.workspaceId ?? readAgentWorkspaceId(entry.serverId, entry.agentId);
  if (!workspaceId) return;
  useConsoleTabStore.getState().openConversation({
    serverId: entry.serverId,
    workspaceId,
    agentId: entry.agentId,
  });
}
