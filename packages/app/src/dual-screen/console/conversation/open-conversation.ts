import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { useSessionStore } from "@/stores/session-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { resolveBottomComposerTarget } from "@/workspace-tabs/bottom-composer-target";
import { visibleWorkspaceStore } from "../../shared/visible-workspace";
import { useConsoleTabStore } from "../console-tab-store";
import { requestTopTabFlash } from "./flash";
import { dualLog } from "../../dual-screen-connection";

export interface BottomConversationEntry {
  serverId: string;
  agentId: string;
  /** Known at every entry that starts from a row; reminders may omit it. */
  workspaceId?: string | null;
  source?: "projects";
  sourceFocusId?: string | null;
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
 * screen and leaves the upper screen alone.
 *
 * THOR(smallfix-1): two of the three outcomes leave this screen unchanged — the flash is drawn on
 * the other one — so a press that opens nothing used to be indistinguishable from a press that
 * never arrived. One line per outcome is what a device log needs to tell them apart.
 *
 * THOR(p2-29): an agent the upper screen already shows used to be declined here (only its upper tab
 * flashed), which left this screen exactly as it was — the report "项目页点行打不开". A press is the
 * user asking for this agent's conversation *on this screen*, so it opens either way; the flash
 * stays as the signal on the other screen.
 */
export function openBottomConversation(entry: BottomConversationEntry): void {
  const workspaceId = entry.workspaceId ?? readAgentWorkspaceId(entry.serverId, entry.agentId);
  if (!workspaceId) {
    dualLog(
      `conversation declined: workspace unknown server=${entry.serverId} agent=${entry.agentId}`,
    );
    return;
  }
  const shownOnTop = isAgentShownOnTop(entry);
  if (shownOnTop) {
    requestTopTabFlash({ serverId: entry.serverId, agentId: entry.agentId });
  }
  dualLog(
    `conversation open server=${entry.serverId} workspace=${workspaceId} agent=${entry.agentId}` +
      (shownOnTop ? " upper=flash" : ""),
  );
  useConsoleTabStore.getState().openConversation({
    serverId: entry.serverId,
    workspaceId,
    agentId: entry.agentId,
    ...(entry.source ? { source: entry.source, sourceFocusId: entry.sourceFocusId ?? null } : {}),
  });
}
