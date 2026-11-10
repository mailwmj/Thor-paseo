import { useSessionStore } from "@/stores/session-store";
import { useConsoleTabStore } from "../console/console-tab-store";
import { dualLog } from "../dual-screen-connection";
import { planThorNotificationOpen } from "./model";

/**
 * The lower screen's half of a notification tap (P2-18). The upper screen is already handled by
 * `@/notification-open`: it navigates to the agent before this runs.
 *
 * The workspace comes from the store rather than from the notification payload — the agent can
 * have moved since the notification was posted. An agent the store cannot place is left alone: a
 * conversation page needs its workspace.
 */
export function openThorAgentConversation(target: { serverId: string; agentId: string }): void {
  const agent = useSessionStore.getState().sessions[target.serverId]?.agents.get(target.agentId);
  const conversation = planThorNotificationOpen({
    serverId: target.serverId,
    agentId: target.agentId,
    workspaceId: agent?.workspaceId ?? null,
  });
  if (!conversation) {
    dualLog(`notify open skipped agent=${target.agentId} reason=no-workspace`);
    return;
  }
  useConsoleTabStore.getState().openConversation(conversation);
  dualLog(`notify open agent=${target.agentId}`);
}
