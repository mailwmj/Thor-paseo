import { describe, expect, it } from "vitest";
import type { SidebarProjectEntry } from "@/hooks/use-sidebar-workspaces-list";
import { beginProjectWorkspace } from "./new-workspace-entry";

describe("project new workspace entry", () => {
  it("routes upper and single-screen entries, and sends lower entries to the lower page", () => {
    const routes: string[] = [];
    const lower: unknown[] = [];
    const project = { viewKey: "project" } as SidebarProjectEntry;
    const target = { serverId: "host", projectId: "project", iconWorkingDir: "/repo" };
    const navigate = (href: string) => routes.push(href);
    const openLower = (p: SidebarProjectEntry, t: typeof target) => lower.push({ p, t });
    beginProjectWorkspace({
      isLowerSurface: true,
      project,
      target,
      displayName: "Project",
      openLower,
      navigate,
    });
    expect(lower).toEqual([{ p: project, t: target }]);
    expect(routes).toEqual([]);
    beginProjectWorkspace({
      isLowerSurface: false,
      project,
      target,
      displayName: "Project",
      openLower,
      navigate,
    });
    beginProjectWorkspace({
      isLowerSurface: true,
      project,
      target,
      displayName: "Project",
      openLower: undefined,
      navigate,
    });
    expect(routes).toEqual([
      "/new?serverId=host&dir=%2Frepo&name=Project&projectId=project",
      "/new?serverId=host&dir=%2Frepo&name=Project&projectId=project",
    ]);
    expect(lower).toHaveLength(1);
  });
});
