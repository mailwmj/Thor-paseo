import { i18n } from "@/i18n/i18next";
import { useSessionStore, type SessionState } from "@/stores/session-store";
import { getIsAppActivelyVisible } from "@/utils/app-visibility";
import { useConsoleTabStore } from "../console/console-tab-store";
import { selectConsoleReminders } from "../console/reminders-model";
import { dualLog } from "../dual-screen-connection";
import { useDualScreenStore } from "../dual-screen-store";
import { postThorNotification } from "./local";
import { planThorNotifications, shouldPostThorNotification } from "./model";

/**
 * Agent-state notifications (P2-18): finished, needs an answer or an approval, failed.
 *
 * The store subscription, not a React effect, is what reacts: React Native pauses JS timers when
 * the host goes to the background (P2-17), and every notification this feature owes is raised
 * exactly then. Store writes arrive on the JS thread as daemon messages, which keep coming while
 * the app is away.
 */

/**
 * Everything the plan reads, in one string, so the expensive pass only runs when an agent's state
 * actually moved — the session store also fires for stream content, which changes every frame.
 */
export function sessionsSignature(sessions: Record<string, SessionState | undefined>): string {
  const parts: string[] = [];
  for (const serverId of Object.keys(sessions).sort()) {
    const session = sessions[serverId];
    if (!session) continue;
    const permissions = [...session.pendingPermissions.keys()].sort().join(",");
    parts.push(`${serverId}|${session.hasHydratedAgents ? 1 : 0}|${permissions}`);
    for (const agent of session.agents.values()) {
      parts.push(
        `${agent.id}:${agent.status}:${agent.pendingPermissions.length}:` +
          `${agent.requiresAttention ? 1 : 0}:${agent.attentionReason ?? ""}:` +
          `${agent.backgroundWork?.count ?? 0}:${agent.archivedAt ? 1 : 0}:` +
          `${agent.background ? 1 : 0}`,
      );
    }
  }
  return parts.join(";");
}

function bottomShowingAgent(serverId: string): string | null {
  const dual = useDualScreenStore.getState().dual;
  if (!dual.surfaceVisible || !dual.displayOn) return null;
  const conversation = useConsoleTabStore.getState().conversation;
  return conversation && conversation.serverId === serverId ? conversation.agentId : null;
}

export function connectAgentNotifications(): () => void {
  let signatures: ReadonlyMap<string, string> = new Map();
  let primedServers: ReadonlySet<string> = new Set();

  const evaluate = () => {
    const sessions = useSessionStore.getState().sessions;
    const reminders = selectConsoleReminders(sessions, i18n.t).reminders;
    const plan = planThorNotifications({
      previous: signatures,
      reminders,
      hydratedServers: Object.keys(sessions).filter(
        (serverId) => sessions[serverId]?.hasHydratedAgents === true,
      ),
      primedServers,
      t: i18n.t,
    });
    signatures = plan.signatures;
    primedServers = plan.primedServers;
    if (plan.contents.length === 0) return;

    const appActive = getIsAppActivelyVisible();
    for (const content of plan.contents) {
      const serverId = content.data.serverId;
      const upperAgentId = useSessionStore.getState().sessions[serverId]?.focusedAgentId ?? null;
      const shouldPost = shouldPostThorNotification({
        appActive,
        upperAgentId,
        bottomAgentId: appActive ? bottomShowingAgent(serverId) : null,
        agentId: content.data.agentId,
      });
      if (!shouldPost) {
        dualLog(`notify skip reason=${content.data.reason} agent=${content.data.agentId} watching`);
        continue;
      }
      void postThorNotification(content);
    }
  };

  const unsubscribe = useSessionStore.subscribe(
    (state) => sessionsSignature(state.sessions),
    () => evaluate(),
  );
  // The first pass primes the baseline for the sessions that are already hydrated.
  evaluate();
  return unsubscribe;
}
