/**
 * @vitest-environment jsdom
 */
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hosts = vi.hoisted(() => ({ current: [] as { serverId: string }[] }));
vi.mock("@/runtime/host-runtime", () => ({
  useHosts: () => hosts.current,
}));

const featureCalls = vi.hoisted(() => ({ current: [] as string[] }));
vi.mock("@/runtime/host-features", () => ({
  useHostFeatureMap: (serverIds: string[], feature: string) => {
    featureCalls.current.push(feature);
    return new Map(serverIds.map((serverId) => [serverId, true]));
  },
}));

const badgesRequest = vi.hoisted(() => ({ current: null as { enabled: boolean } | null }));
const badges = vi.hoisted(() => ({ current: new Map<string, { label: string }>() }));
vi.mock("@/hosts/use-host-badges", () => ({
  useHostBadges: (input: { enabled: boolean }) => {
    badgesRequest.current = input;
    return badges.current;
  },
}));

const iconsRequest = vi.hoisted(() => ({ current: null as { projects: unknown } | null }));
const icons = vi.hoisted(() => ({ current: new Map<string, string | null>() }));
vi.mock("@/projects/icons", () => ({
  useProjectIcons: (input: { projects: unknown }) => {
    iconsRequest.current = input;
    return icons.current;
  },
}));

const pinController = vi.hoisted(() => ({ current: () => {} }));
vi.mock("@/hooks/use-sidebar-workspace-pin", () => ({
  useSidebarWorkspacePinController: () => pinController.current,
}));

const rowItems = vi.hoisted(() => ({ current: { host: true } }));
vi.mock("@/components/sidebar/display-preferences/model", () => ({
  useSidebarRowItems: () => rowItems.current,
}));

const pinnedOrder = vi.hoisted(() => ({
  current: [] as string[],
  set: vi.fn(),
}));
vi.mock("@/stores/sidebar-order-store", () => ({
  useSidebarOrderStore: (
    selector: (state: {
      getPinnedWorkspaceOrder: () => string[];
      setPinnedWorkspaceOrder: (order: string[]) => void;
    }) => unknown,
  ) =>
    selector({
      getPinnedWorkspaceOrder: () => pinnedOrder.current,
      setPinnedWorkspaceOrder: pinnedOrder.set,
    }),
}));

import type { SidebarProjectEntry } from "@/hooks/use-sidebar-workspaces-list";
import { useSidebarRowInputs } from "./use-sidebar-row-inputs";

function project(viewKey: string, serverIds: string[]): SidebarProjectEntry {
  return {
    viewKey,
    projectName: viewKey,
    projectKind: "git",
    iconWorkingDir: `/repo/${viewKey}`,
    hosts: serverIds.map((serverId) => ({
      serverId,
      projectId: viewKey,
      iconWorkingDir: `/repo/${viewKey}`,
      worktreeSupport: "supported" as const,
    })),
    workspaces: [],
  };
}

function iconTarget(projectViewKey: string) {
  return {
    projectViewKey,
    serverId: "srv-1",
    projectId: projectViewKey,
    iconWorkingDir: `/repo/${projectViewKey}`,
  };
}

function rows(...keys: string[]) {
  return keys.map((workspaceKey) => ({ workspaceKey }));
}

describe("useSidebarRowInputs", () => {
  beforeEach(() => {
    hosts.current = [{ serverId: "srv-1" }];
    rowItems.current = { host: true };
    pinnedOrder.current = [];
    pinnedOrder.set.mockClear();
    badgesRequest.current = null;
    featureCalls.current = [];
    iconsRequest.current = null;
  });

  it("keeps host badges off for a single host and on once a second host is on screen", () => {
    const single = renderHook(() =>
      useSidebarRowInputs({ projects: [project("p1", ["srv-1"])], projectIconTargets: [] }),
    );
    expect(badgesRequest.current?.enabled).toBe(false);
    expect(single.result.current.hostBadgeByServerId).toBe(badges.current);

    hosts.current = [{ serverId: "srv-1" }, { serverId: "srv-2" }];
    renderHook(() =>
      useSidebarRowInputs({
        projects: [project("p1", ["srv-1"]), project("p2", ["srv-2"])],
        projectIconTargets: [],
      }),
    );
    expect(badgesRequest.current?.enabled).toBe(true);
  });

  it("keeps host badges off when the sidebar's row items do not ask for them", () => {
    rowItems.current = { host: false };
    hosts.current = [{ serverId: "srv-1" }, { serverId: "srv-2" }];

    renderHook(() =>
      useSidebarRowInputs({
        projects: [project("p1", ["srv-1"]), project("p2", ["srv-2"])],
        projectIconTargets: [],
      }),
    );

    expect(badgesRequest.current?.enabled).toBe(false);
  });

  it("passes the pin controller, feature maps and icon map through", () => {
    const { result } = renderHook(() =>
      useSidebarRowInputs({
        projects: [project("p1", ["srv-1"])],
        projectIconTargets: [iconTarget("p1")],
      }),
    );

    expect(result.current.serverIds).toEqual(["srv-1"]);
    expect(result.current.onToggleWorkspacePin).toBe(pinController.current);
    expect(result.current.supportsPinningByServerId.get("srv-1")).toBe(true);
    expect(result.current.supportsMultiplicityByServerId.get("srv-1")).toBe(true);
    expect(result.current.projectIconByProjectViewKey).toBe(icons.current);
    expect(iconsRequest.current?.projects).toEqual([iconTarget("p1")]);
  });

  it("writes the pinned order only when the visible order actually changed", () => {
    pinnedOrder.current = ["a", "b", "c"];
    const { result } = renderHook(() =>
      useSidebarRowInputs({ projects: [], projectIconTargets: [] }),
    );

    result.current.onPinnedWorkspaceReorder(rows("a", "b"));
    expect(pinnedOrder.set).not.toHaveBeenCalled();

    result.current.onPinnedWorkspaceReorder(rows("b", "a"));
    expect(pinnedOrder.set).toHaveBeenCalledWith(["b", "a", "c"]);
  });
});
