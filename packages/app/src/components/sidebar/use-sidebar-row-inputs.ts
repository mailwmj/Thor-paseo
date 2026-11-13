import { useCallback, useMemo } from "react";
import { useSidebarRowItems } from "@/components/sidebar/display-preferences/model";
import type { HostBadgeModel } from "@/hosts/appearance";
import { useHostBadges } from "@/hosts/use-host-badges";
import {
  shouldShowSidebarHostLabels,
  type SidebarProjectEntry,
} from "@/hooks/use-sidebar-workspaces-list";
import {
  useSidebarWorkspacePinController,
  type ToggleSidebarWorkspacePin,
} from "@/hooks/use-sidebar-workspace-pin";
import { useProjectIcons } from "@/projects/icons";
import { useHostFeatureMap } from "@/runtime/host-features";
import { useHosts } from "@/runtime/host-runtime";
import { useSidebarOrderStore } from "@/stores/sidebar-order-store";
import type { SidebarProjectIconTarget } from "@/utils/sidebar-project-row-model";
import { hasVisibleOrderChanged, mergeWithRemainder } from "@/utils/sidebar-reorder";

/** A reordered set of rows, as far as the pinned order cares: only the keys matter. */
type ReorderedRows = readonly { workspaceKey: string }[];

export interface SidebarRowInputs {
  serverIds: string[];
  hostBadgeByServerId: ReadonlyMap<string, HostBadgeModel>;
  supportsMultiplicityByServerId: ReadonlyMap<string, boolean>;
  supportsPinningByServerId: ReadonlyMap<string, boolean>;
  onToggleWorkspacePin: ToggleSidebarWorkspacePin;
  onPinnedWorkspaceReorder: (workspaces: ReorderedRows) => void;
  projectIconByProjectViewKey: ReadonlyMap<string, string | null>;
}

// THOR(status-tab): 侧边栏的行级输入（主机徽章、主机能力、置顶开关、置顶重排、项目图标）原本写在
// `SidebarWorkspaceList` 里；下屏“状态”标签用的是同一套行，所以抽成一份共用，不再各写一遍。
export function useSidebarRowInputs(input: {
  projects: SidebarProjectEntry[];
  projectIconTargets: SidebarProjectIconTarget[];
}): SidebarRowInputs {
  const { projects, projectIconTargets } = input;
  const hosts = useHosts();
  const rowItems = useSidebarRowItems();
  // Host badge visibility is a lattice, not three competing switches: this gate is the global
  // "off", `shouldShowSidebarHostLabels` is the automatic "there is only one host so it says
  // nothing", and each host's own `badgeDisplay` decides name vs icon vs hidden. Turning the
  // item off here removes the badge everywhere; leaving it on defers to the per-host setting.
  const hostBadgeByServerId = useHostBadges({
    enabled: rowItems.host && shouldShowSidebarHostLabels(projects),
  });
  const serverIds = useMemo(() => hosts.map((host) => host.serverId), [hosts]);
  const supportsMultiplicityByServerId = useHostFeatureMap(serverIds, "workspaceMultiplicity");
  const supportsPinningByServerId = useHostFeatureMap(serverIds, "workspacePinning");
  const onToggleWorkspacePin = useSidebarWorkspacePinController();
  const getPinnedWorkspaceOrder = useSidebarOrderStore((state) => state.getPinnedWorkspaceOrder);
  const setPinnedWorkspaceOrder = useSidebarOrderStore((state) => state.setPinnedWorkspaceOrder);
  const onPinnedWorkspaceReorder = useCallback(
    (reorderedWorkspaces: ReorderedRows) => {
      const reorderedWorkspaceKeys = reorderedWorkspaces.map((workspace) => workspace.workspaceKey);
      const currentOrder = getPinnedWorkspaceOrder();
      if (!hasVisibleOrderChanged({ currentOrder, reorderedVisibleKeys: reorderedWorkspaceKeys })) {
        return;
      }
      setPinnedWorkspaceOrder(
        mergeWithRemainder({ currentOrder, reorderedVisibleKeys: reorderedWorkspaceKeys }),
      );
    },
    [getPinnedWorkspaceOrder, setPinnedWorkspaceOrder],
  );
  // One fetch, one map, every mode — project mode paints icons on its headers and status mode
  // paints them on each row, all keyed by `projectViewKey`. The targets come from the projection
  // that produced the rows, so the question "what is on screen" is answered once.
  const projectIconByProjectViewKey = useProjectIcons({ projects: projectIconTargets });

  return {
    serverIds,
    hostBadgeByServerId,
    supportsMultiplicityByServerId,
    supportsPinningByServerId,
    onToggleWorkspacePin,
    onPinnedWorkspaceReorder,
    projectIconByProjectViewKey,
  };
}
