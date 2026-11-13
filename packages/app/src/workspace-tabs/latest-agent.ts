// THOR(preview-binding): which agent a preview opened without a focused agent talks to.
import { useSessionStore } from "@/stores/session-store";

/**
 * The workspace's most recently active top-level agent. A preview tab opened while the upper screen
 * shows a terminal has no focused agent to bind to (P2-UX D2), so it takes this one; a workspace
 * with no agent at all leaves the lower editor disabled.
 */
export function latestTopLevelAgentId(workspaceKey: string | null | undefined): string | null {
  const separator = workspaceKey ? workspaceKey.indexOf(":") : -1;
  if (!workspaceKey || separator <= 0) return null;
  const serverId = workspaceKey.slice(0, separator);
  const workspaceId = workspaceKey.slice(separator + 1);
  if (!workspaceId) return null;

  const state = useSessionStore.getState();
  const agents = state.sessions[serverId]?.agents;
  if (!agents) return null;

  let latest: { agentId: string; at: number } | null = null;
  for (const agent of agents.values()) {
    if (agent.parentAgentId !== null || agent.archivedAt || agent.background) continue;
    if (agent.workspaceId !== workspaceId) continue;
    const activity = state.agentLastActivity.get(agent.id) ?? agent.lastActivityAt;
    const at = activity ? activity.getTime() : Number.NaN;
    if (!Number.isFinite(at)) continue;
    if (!latest || at > latest.at) {
      latest = { agentId: agent.id, at };
    }
  }
  return latest?.agentId ?? null;
}
