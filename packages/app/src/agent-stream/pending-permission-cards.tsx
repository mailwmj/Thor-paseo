import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type { PendingPermission } from "@/types/shared";
import { useIsThorDualActive } from "@/dual-top-clean";
import { useApprovalTakeoverSelection } from "./approval-takeover-selection";
import { permissionIdentity } from "./permission-request-controller";
import { PermissionRequestCard } from "./permission-request-card";

// THOR(approval-takeover): the displayed bottom request alone is read-only in the timeline.
export function PendingPermissionCards({
  permissions,
  client,
  serverId,
}: {
  permissions: PendingPermission[];
  client: DaemonClient | null;
  serverId: string;
}) {
  const active = useIsThorDualActive();
  const identity = useApprovalTakeoverSelection((state) => state.identity);
  return permissions.map((permission) => (
    <PermissionRequestCard
      key={permission.key}
      permission={permission}
      client={client}
      serverId={serverId}
      readOnly={active && identity === permissionIdentity(serverId, permission.key)}
    />
  ));
}
