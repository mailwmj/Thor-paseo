import type { SessionState } from "@/stores/session-store";
import type { PendingPermission } from "@/types/shared";
import { projectNameForWorkspace } from "@/hooks/sidebar-workspaces-view-model";
import { permissionIdentity } from "@/agent-stream/permission-request-controller";
import type { ApprovalQueueItem } from "./approval-takeover-model";
import { approvalArrivalOrder } from "./approval-arrival-order";

type Field = string | PendingPermission;

// THOR(approval-takeover): flat values allow useShallow to ignore unrelated agent updates.
export function selectApprovalFields(state: { sessions: Record<string, SessionState> }): Field[] {
  const fields: Field[] = [];
  for (const serverId of Object.keys(state.sessions).sort()) {
    const session = state.sessions[serverId];
    for (const permission of session.pendingPermissions.values()) {
      const agent =
        session.agents.get(permission.agentId) ?? session.agentDetails.get(permission.agentId);
      if (agent?.archivedAt || agent?.background) continue;
      // P2-28: the card lives in the agent's own conversation page, and that page belongs to a
      // workspace. A request whose agent has no workspace yet stays answerable on the upper screen.
      const workspaceId = agent?.workspaceId;
      if (!workspaceId) continue;
      const workspace = session.workspaces.get(workspaceId);
      fields.push(
        serverId,
        permission,
        agent?.title?.trim() ?? "",
        workspaceId,
        workspace ? projectNameForWorkspace(workspace) : "",
      );
    }
  }
  return fields;
}
export function approvalItemsFromFields(
  fields: Field[],
  fallbackAgentTitle: string,
): Map<string, ApprovalQueueItem> {
  const items: ApprovalQueueItem[] = [];
  for (let i = 0; i < fields.length; i += 5) {
    const serverId = fields[i] as string;
    const permission = fields[i + 1] as PendingPermission;
    const agentName = (fields[i + 2] as string) || fallbackAgentTitle;
    const workspaceId = fields[i + 3] as string;
    const projectName = fields[i + 4] as string;
    items.push({
      key: permissionIdentity(serverId, permission.key),
      serverId,
      agentId: permission.agentId,
      workspaceId,
      permission,
      projectName,
      agentName,
      title: projectName ? `${projectName} · ${agentName}` : agentName,
    });
  }
  items.sort(
    (left, right) =>
      (approvalArrivalOrder.get(left.key) ?? Infinity) -
      (approvalArrivalOrder.get(right.key) ?? Infinity),
  );
  return new Map(items.map((item) => [item.key, item]));
}
