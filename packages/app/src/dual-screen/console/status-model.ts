import { useMemo } from "react";
import { useSidebarModel } from "@/components/sidebar/sidebar-model";
import {
  useSidebarRowInputs,
  type SidebarRowInputs,
} from "@/components/sidebar/use-sidebar-row-inputs";
import type { SidebarWorkspaceGroup } from "@/components/sidebar/sidebar-labels";
import type { SidebarWorkspaceEntry } from "@/hooks/use-sidebar-workspaces-list";

/**
 * Everything the console's status tab hands to the sidebar's status list.
 *
 * The grouping, the pinned rows and the row inputs all come from the sidebar: the groups are the
 * projection's status-mode groups, the pinned rows are the projection's flattened entries, and the
 * row inputs are the same `useSidebarRowInputs` the sidebar itself uses. Nothing here re-derives a
 * status bucket, an ordering or an icon map.
 */
export interface ConsoleStatusModel extends SidebarRowInputs {
  groups: SidebarWorkspaceGroup[];
  pinnedWorkspaces: SidebarWorkspaceEntry[];
  /** No project at all: the tab has nothing to group. */
  isEmpty: boolean;
  /** Projects exist, the sidebar's filters hide them all — same empty state the sidebar shows. */
  filterEmpty: boolean;
}

export function useConsoleStatusModel(): ConsoleStatusModel {
  const model = useSidebarModel();
  const rowInputs = useSidebarRowInputs({
    projects: model.projects,
    projectIconTargets: model.projectIconTargets,
  });

  return useMemo(
    () => ({
      ...rowInputs,
      groups: model.workspaceGroups,
      pinnedWorkspaces: model.pinnedWorkspaceEntries,
      isEmpty: !model.hasProjectsBeforeFilter,
      filterEmpty: model.hasProjectsBeforeFilter && model.projects.length === 0,
    }),
    [
      model.hasProjectsBeforeFilter,
      model.pinnedWorkspaceEntries,
      model.projects.length,
      model.workspaceGroups,
      rowInputs,
    ],
  );
}
