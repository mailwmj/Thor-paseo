import { useCallback, useMemo } from "react";
import { useSidebarModel } from "@/components/sidebar/sidebar-model";
import { useSidebarRowItems } from "@/components/sidebar/display-preferences/model";
import type { SidebarWorkspaceGroup } from "@/components/sidebar/sidebar-labels";
import {
  shouldShowSidebarHostLabels,
  type SidebarWorkspaceEntry,
} from "@/hooks/use-sidebar-workspaces-list";
import {
  useSidebarWorkspacePinController,
  type ToggleSidebarWorkspacePin,
} from "@/hooks/use-sidebar-workspace-pin";
import type { HostBadgeModel } from "@/hosts/appearance";
import { useHostBadges } from "@/hosts/use-host-badges";
import { useProjectIcons } from "@/projects/icons";
import { useHostFeatureMap } from "@/runtime/host-features";
import { useHosts } from "@/runtime/host-runtime";
import { useSidebarOrderStore } from "@/stores/sidebar-order-store";
import { hasVisibleOrderChanged, mergeWithRemainder } from "@/utils/sidebar-reorder";

/**
 * Everything the console's status tab hands to the sidebar's status list.
 *
 * The grouping, the pinned section and the rows all come from the sidebar: this hook only reads
 * the sidebar model (already projected in status mode) and wires the same inputs the sidebar's
 * grouped-mode list wires. Nothing here re-derives a status bucket or an ordering.
 */
export interface ConsoleStatusModel {
  groups: SidebarWorkspaceGroup[];
  pinnedWorkspaces: SidebarWorkspaceEntry[];
  projectIconByProjectViewKey: ReadonlyMap<string, string | null>;
  hostBadgeByServerId: ReadonlyMap<string, HostBadgeModel>;
  supportsPinningByServerId: ReadonlyMap<string, boolean>;
  onToggleWorkspacePin: ToggleSidebarWorkspacePin;
  onPinnedWorkspaceReorder: (workspaces: SidebarWorkspaceEntry[]) => void;
  /** No project at all: the tab has nothing to group. */
  isEmpty: boolean;
  /** Projects exist, the sidebar's filters hide them all — same empty state the sidebar shows. */
  filterEmpty: boolean;
}

export function useConsoleStatusModel(): ConsoleStatusModel {
  const model = useSidebarModel();
  const hosts = useHosts();
  const serverIds = useMemo(() => hosts.map((host) => host.serverId), [hosts]);
  const supportsPinningByServerId = useHostFeatureMap(serverIds, "workspacePinning");
  const rowItems = useSidebarRowItems();
  const hostBadgeByServerId = useHostBadges({
    enabled: rowItems.host && shouldShowSidebarHostLabels(model.projects),
  });
  const projectIconByProjectViewKey = useProjectIcons({ projects: model.projectIconTargets });
  const onToggleWorkspacePin = useSidebarWorkspacePinController();

  const getPinnedWorkspaceOrder = useSidebarOrderStore((state) => state.getPinnedWorkspaceOrder);
  const setPinnedWorkspaceOrder = useSidebarOrderStore((state) => state.setPinnedWorkspaceOrder);
  const onPinnedWorkspaceReorder = useCallback(
    (reorderedWorkspaces: SidebarWorkspaceEntry[]) => {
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

  const pinnedWorkspaces = useMemo(
    () =>
      model.pinnedGroups.pinnedChats.flatMap((placement) => {
        const entry = model.workspaceEntriesByKey.get(placement.workspaceKey);
        return entry ? [entry] : [];
      }),
    [model.pinnedGroups, model.workspaceEntriesByKey],
  );

  return useMemo(
    () => ({
      groups: model.workspaceGroups,
      pinnedWorkspaces,
      projectIconByProjectViewKey,
      hostBadgeByServerId,
      supportsPinningByServerId,
      onToggleWorkspacePin,
      onPinnedWorkspaceReorder,
      isEmpty: !model.hasProjectsBeforeFilter,
      filterEmpty: model.hasProjectsBeforeFilter && model.projects.length === 0,
    }),
    [
      hostBadgeByServerId,
      model.hasProjectsBeforeFilter,
      model.projects.length,
      model.workspaceGroups,
      onPinnedWorkspaceReorder,
      onToggleWorkspacePin,
      pinnedWorkspaces,
      projectIconByProjectViewKey,
      supportsPinningByServerId,
    ],
  );
}
