import type { SidebarProjectEntry } from "@/hooks/use-sidebar-workspaces-list";
import type { SidebarProjectHostTarget } from "@/utils/sidebar-project-row-model";
import { sidebarRowFocusId } from "@/components/sidebar/sidebar-row-focus";
import { openBottomNewWorkspace } from "./console-tab-store";

/** The shared sidebar gives the lower page the whole project's host placements. */
export function openBottomWorkspaceFromProject(
  project: SidebarProjectEntry,
  target: SidebarProjectHostTarget,
): void {
  openBottomNewWorkspace({
    serverId: target.serverId,
    project: {
      viewKey: project.viewKey,
      projectKey: null,
      projectName: project.projectName,
      projectKind: project.projectKind,
      iconWorkingDir: project.iconWorkingDir,
      hosts: project.hosts,
      workspaceKeys: project.workspaces.map((workspace) => workspace.workspaceKey),
    },
    source: "projects",
    sourceFocusId: `console-projects:${sidebarRowFocusId.projectRow(project.viewKey)}`,
  });
}
