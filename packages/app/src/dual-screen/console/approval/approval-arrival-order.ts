import { useSessionStore } from "@/stores/session-store";
import type { PendingPermission } from "@/types/shared";
import { permissionIdentity } from "@/agent-stream/permission-request-controller";

type Sources = Record<string, { pendingPermissions: Map<string, PendingPermission> } | undefined>;

// THOR(approval-takeover): store notifications observe arrivals even when the bottom root is absent.
export function createApprovalArrivalOrder() {
  let next = 0;
  const order = new Map<string, number>();
  return {
    observe(sessions: Sources) {
      const present = new Set<string>();
      for (const serverId of Object.keys(sessions).sort()) {
        for (const key of sessions[serverId]?.pendingPermissions.keys() ?? []) {
          const identity = permissionIdentity(serverId, key);
          present.add(identity);
          if (!order.has(identity)) order.set(identity, next++);
        }
      }
      for (const key of order.keys()) if (!present.has(key)) order.delete(key);
    },
    get: (identity: string) => order.get(identity),
  };
}

export const approvalArrivalOrder = createApprovalArrivalOrder();
approvalArrivalOrder.observe(useSessionStore.getState().sessions);
useSessionStore.subscribe((state, previous) => {
  const servers = new Set([...Object.keys(state.sessions), ...Object.keys(previous.sessions)]);
  for (const serverId of servers) {
    if (
      state.sessions[serverId]?.pendingPermissions !==
      previous.sessions[serverId]?.pendingPermissions
    ) {
      approvalArrivalOrder.observe(state.sessions);
      return;
    }
  }
});
