import type { SidebarProjectEntry } from "@/hooks/use-sidebar-workspaces-list";
import type { SidebarProjectHostTarget } from "@/utils/sidebar-project-row-model";
import { buildNewWorkspaceRoute } from "@/utils/host-routes";

// THOR(bottom-new-workspace): both shared project entry points keep the upper route unless lower is active.
export function beginProjectWorkspace(input: {
  isLowerSurface: boolean;
  project: SidebarProjectEntry;
  target: SidebarProjectHostTarget;
  displayName: string;
  openLower: ((project: SidebarProjectEntry, target: SidebarProjectHostTarget) => void) | undefined;
  onWorkspacePress?: () => void;
  navigate: (href: string) => void;
}): void {
  if (input.isLowerSurface && input.openLower) {
    input.openLower(input.project, input.target);
    return;
  }
  input.onWorkspacePress?.();
  input.navigate(
    buildNewWorkspaceRoute({
      serverId: input.target.serverId,
      sourceDirectory: input.target.iconWorkingDir,
      displayName: input.displayName,
      projectId: input.target.projectId,
    }),
  );
}
