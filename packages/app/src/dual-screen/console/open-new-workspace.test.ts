import { describe, expect, it } from "vitest";
import type { SidebarProjectEntry } from "@/hooks/use-sidebar-workspaces-list";
import { openBottomWorkspaceFromProject } from "./open-new-workspace";
import { useConsoleTabStore } from "./console-tab-store";

describe("lower project workspace entry", () => {
  it("preserves project placements and the project row as return focus", () => {
    useConsoleTabStore.getState().reset();
    useConsoleTabStore.getState().setActiveTab("projects");
    const project: SidebarProjectEntry = {
      viewKey: "project",
      projectName: "Project",
      projectKind: "git",
      iconWorkingDir: "/repo",
      hosts: [
        {
          serverId: "host",
          projectId: "project",
          iconWorkingDir: "/repo",
          worktreeSupport: "supported",
        },
      ],
      workspaces: [],
    };
    openBottomWorkspaceFromProject(project, project.hosts[0]);
    expect(useConsoleTabStore.getState()).toMatchObject({
      activeTab: "projects",
      newWorkspace: {
        serverId: "host",
        source: "projects",
        sourceFocusId: "console-projects:project-row:project",
        project: { viewKey: "project", hosts: project.hosts },
      },
    });
    useConsoleTabStore.getState().reset();
  });
});
