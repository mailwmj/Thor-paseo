/**
 * @vitest-environment jsdom
 */
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const mockModel = vi.hoisted(() => ({ current: null as unknown as Record<string, unknown> }));
vi.mock("@/components/sidebar/sidebar-model", () => ({
  SidebarModelProvider: ({ children }: { children: unknown }) => children,
  useSidebarModel: () => mockModel.current,
}));

const rowInputsRequest = vi.hoisted(() => ({
  current: null as unknown as Record<string, unknown>,
}));
const mockRowInputs = vi.hoisted(() => ({ current: null as unknown as Record<string, unknown> }));
vi.mock("@/components/sidebar/use-sidebar-row-inputs", () => ({
  useSidebarRowInputs: (input: unknown) => {
    rowInputsRequest.current = input as Record<string, unknown>;
    return mockRowInputs.current;
  },
}));

import { useConsoleStatusModel } from "./status-model";

function sidebarModel(overrides: Record<string, unknown> = {}) {
  return {
    workspaceGroups: [],
    pinnedWorkspaceEntries: [],
    projects: [],
    projectIconTargets: [],
    hasProjectsBeforeFilter: true,
    ...overrides,
  };
}

describe("useConsoleStatusModel", () => {
  it("hands the projection's status groups and pinned rows straight to the list", () => {
    const groups = [{ key: "failed", label: "失败", rows: [], leading: {} }];
    const pinnedWorkspaceEntries = [{ workspaceKey: "srv:ws-1" }];
    const projectIconTargets = [{ projectViewKey: "proj-1" }];
    const projects = [{ viewKey: "proj-1" }];
    mockModel.current = sidebarModel({
      workspaceGroups: groups,
      pinnedWorkspaceEntries,
      projectIconTargets,
      projects,
    });

    const { result } = renderHook(() => useConsoleStatusModel());

    expect(result.current.groups).toBe(groups);
    expect(result.current.pinnedWorkspaces).toBe(pinnedWorkspaceEntries);
  });

  it("asks the shared row-input hook for the sidebar's projects and icon targets", () => {
    const projectIconTargets = [{ projectViewKey: "proj-1" }];
    const projects = [{ viewKey: "proj-1" }];
    mockModel.current = sidebarModel({ projectIconTargets, projects });

    renderHook(() => useConsoleStatusModel());

    expect(rowInputsRequest.current).toEqual({ projects, projectIconTargets });
  });

  it("passes the shared row inputs through unchanged", () => {
    const rowInputs = {
      serverIds: ["srv-1"],
      hostBadgeByServerId: new Map(),
      supportsMultiplicityByServerId: new Map(),
      supportsPinningByServerId: new Map(),
      onToggleWorkspacePin: () => {},
      onPinnedWorkspaceReorder: () => {},
      projectIconByProjectViewKey: new Map(),
    };
    mockRowInputs.current = rowInputs;
    mockModel.current = sidebarModel();

    const { result } = renderHook(() => useConsoleStatusModel());

    expect(result.current.serverIds).toBe(rowInputs.serverIds);
    expect(result.current.hostBadgeByServerId).toBe(rowInputs.hostBadgeByServerId);
    expect(result.current.supportsPinningByServerId).toBe(rowInputs.supportsPinningByServerId);
    expect(result.current.onToggleWorkspacePin).toBe(rowInputs.onToggleWorkspacePin);
    expect(result.current.onPinnedWorkspaceReorder).toBe(rowInputs.onPinnedWorkspaceReorder);
    expect(result.current.projectIconByProjectViewKey).toBe(rowInputs.projectIconByProjectViewKey);
  });

  it("is empty only when there is no project at all, and filter-empty when filters hide them", () => {
    mockModel.current = sidebarModel({ hasProjectsBeforeFilter: false });
    expect(renderHook(() => useConsoleStatusModel()).result.current.isEmpty).toBe(true);
    expect(renderHook(() => useConsoleStatusModel()).result.current.filterEmpty).toBe(false);

    mockModel.current = sidebarModel({ hasProjectsBeforeFilter: true, projects: [] });
    expect(renderHook(() => useConsoleStatusModel()).result.current.isEmpty).toBe(false);
    expect(renderHook(() => useConsoleStatusModel()).result.current.filterEmpty).toBe(true);

    mockModel.current = sidebarModel({
      hasProjectsBeforeFilter: true,
      projects: [{ viewKey: "p" }],
    });
    expect(renderHook(() => useConsoleStatusModel()).result.current.isEmpty).toBe(false);
    expect(renderHook(() => useConsoleStatusModel()).result.current.filterEmpty).toBe(false);
  });
});
