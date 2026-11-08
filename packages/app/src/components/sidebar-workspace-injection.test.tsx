/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { cleanup, render } from "@testing-library/react";

vi.hoisted(() => {
  (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
});

const hookActiveSelection = vi.hoisted(() => ({
  serverId: "server-hook",
  workspaceId: "ws-hook",
}));

const usePathnameMock = vi.hoisted(() => vi.fn(() => "/h/server-hook/workspace/ws-hook"));
const useActiveWorkspaceSelectionMock = vi.hoisted(() => vi.fn(() => hookActiveSelection));

const mockUseLimitedSidebarGroup = vi.hoisted(() =>
  vi.fn((input: { items: readonly unknown[]; selection: unknown }) => ({
    leadingItem: null,
    visibleItems: input.items,
    expanded: true,
    canToggle: false,
    toggleExpanded: vi.fn(),
    effectiveSelection: input.selection,
  })),
);

vi.mock("expo-router", () => ({
  router: { dismissTo: vi.fn() },
  useLocalSearchParams: () => ({}),
  usePathname: usePathnameMock,
}));

vi.mock("@/stores/navigation-active-workspace-store", () => ({
  useActiveWorkspaceSelection: useActiveWorkspaceSelectionMock,
  navigateToWorkspace: vi.fn(),
  parseHostWorkspaceRouteFromPathname: () => ({ serverId: "server-hook", workspaceId: "ws-hook" }),
}));

vi.mock("react-native-draggable-flatlist", () => ({
  NestableScrollContainer: ({ children }: { children?: React.ReactNode }) =>
    children as React.ReactElement,
  NestableDraggableFlatList: ({ children }: { children?: React.ReactNode }) =>
    children as React.ReactElement,
}));

vi.mock("./draggable-list", () => ({
  DraggableList: () => null,
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    useTranslation: () => ({ t: (k: string) => k }),
  };
});

vi.mock("@/components/sidebar/use-limited-sidebar-group", () => ({
  useLimitedSidebarGroup: mockUseLimitedSidebarGroup,
}));

import {
  SidebarStatusWorkspaceList,
  SidebarStatusWorkspaceListContent,
} from "@/components/sidebar/sidebar-status-list";
import {
  SidebarWorkspaceList,
  SidebarWorkspaceListContent,
} from "@/components/sidebar-workspace-list";
import { ToastProvider } from "@/contexts/toast-context";
import { KeyboardActionDispatcherProvider } from "@/keyboard/keyboard-action-dispatcher-context";
import { createKeyboardActionDispatcher } from "@/keyboard/keyboard-action-dispatcher";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SidebarWorkspaceEntry } from "@/hooks/use-sidebar-workspaces-list";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
const dispatcher = createKeyboardActionDispatcher();

function createMockEntry(serverId: string, workspaceId: string): SidebarWorkspaceEntry {
  return {
    workspaceKey: `${serverId}:${workspaceId}`,
    serverId,
    workspaceId,
    projectViewKey: "p1",
    projectName: "Project",
    projectKind: "git",
    workspaceKind: "local_checkout",
    name: workspaceId,
    statusBucket: "done",
    statusEnteredAt: null,
    workspaceDirectory: `/repo/${workspaceId}`,
    workspaceDirectoryLabel: workspaceId,
    title: null,
    currentBranch: "main",
    archivingAt: null,
    diffStat: null,
    prHint: null,
    archiveHasUncommittedChanges: null,
    archiveUnpushedCommitCount: null,
    scripts: [],
    hasRunningScripts: false,
  };
}

const wsHook = createMockEntry("server-hook", "ws-hook");
const wsInjected = createMockEntry("server-injected", "ws-injected");
const injectedSelection = { serverId: "server-injected", workspaceId: "ws-injected" };

const baseStatusProps = {
  groups: [
    {
      key: "done",
      label: "Done",
      leading: { kind: "status" as const, bucket: "done" as const },
      rows: [wsHook, wsInjected],
    },
  ],
  pinnedWorkspaces: [],
  projectIconByProjectViewKey: new Map(),
  shortcutIndexByWorkspaceKey: new Map(),
  showShortcutBadges: false,
  hostBadgeByServerId: new Map(),
  supportsPinningByServerId: new Map(),
  onToggleWorkspacePin: vi.fn(),
  onPinnedWorkspaceReorder: vi.fn(),
};

const baseWorkspaceListProps = {
  workspaceGroups: [],
  projectIconTargets: [],
  pinnedGroups: { pinnedChats: [], unpinnedProjects: [] },
  projects: [
    {
      viewKey: "p1",
      projectName: "Project",
      projectKind: "git" as const,
      iconWorkingDir: "/repo",
      hosts: [
        {
          serverId: "server-hook",
          projectId: "p1",
          iconWorkingDir: "/repo",
          worktreeSupport: "supported" as const,
        },
      ],
      workspaces: [
        {
          workspaceKey: "server-hook:ws-hook",
          serverId: "server-hook",
          workspaceId: "ws-hook",
          projectViewKey: "p1",
          projectName: "Project",
          projectKind: "git" as const,
          workspaceKind: "local_checkout" as const,
          name: "ws-hook",
        },
      ],
    },
  ],
  hasProjectsBeforeFilter: true,
  hasActiveProjectFilter: false,
  workspaceEntriesByKey: new Map([
    ["server-hook:ws-hook", wsHook],
    ["server-injected:ws-injected", wsInjected],
  ]),
  collapsedProjectKeys: new Set<string>(),
  onToggleProjectCollapsed: vi.fn(),
  shortcutIndexByWorkspaceKey: new Map(),
  groupMode: "project" as const,
};

describe("sidebar workspace selection injection and route decoupling", () => {
  beforeEach(() => {
    mockUseLimitedSidebarGroup.mockClear();
    usePathnameMock.mockClear();
    useActiveWorkspaceSelectionMock.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("SidebarStatusWorkspaceList uses hook selection when activeWorkspaceSelection prop is omitted (upstream caller behavior unchanged)", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <KeyboardActionDispatcherProvider dispatcher={dispatcher}>
          <ToastProvider>
            <SidebarStatusWorkspaceList {...baseStatusProps} />
          </ToastProvider>
        </KeyboardActionDispatcherProvider>
      </QueryClientProvider>,
    );

    expect(mockUseLimitedSidebarGroup).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: hookActiveSelection,
      }),
    );
    expect(useActiveWorkspaceSelectionMock).toHaveBeenCalled();
  });

  it("SidebarStatusWorkspaceListContent uses injected selection without invoking route hooks", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <KeyboardActionDispatcherProvider dispatcher={dispatcher}>
          <ToastProvider>
            <SidebarStatusWorkspaceListContent
              {...baseStatusProps}
              activeWorkspaceSelection={injectedSelection}
            />
          </ToastProvider>
        </KeyboardActionDispatcherProvider>
      </QueryClientProvider>,
    );

    expect(mockUseLimitedSidebarGroup).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: injectedSelection,
      }),
    );
    expect(useActiveWorkspaceSelectionMock).not.toHaveBeenCalled();
  });

  it("SidebarWorkspaceList wrapper forwards hook selection and pathname to content by default", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <KeyboardActionDispatcherProvider dispatcher={dispatcher}>
          <ToastProvider>
            <SidebarWorkspaceList {...baseWorkspaceListProps} />
          </ToastProvider>
        </KeyboardActionDispatcherProvider>
      </QueryClientProvider>,
    );

    expect(mockUseLimitedSidebarGroup).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: hookActiveSelection,
      }),
    );
    expect(usePathnameMock).toHaveBeenCalled();
    expect(useActiveWorkspaceSelectionMock).toHaveBeenCalled();
  });

  it("SidebarWorkspaceListContent accepts injected activeWorkspaceSelection without calling route hooks", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <KeyboardActionDispatcherProvider dispatcher={dispatcher}>
          <ToastProvider>
            <SidebarWorkspaceListContent
              {...baseWorkspaceListProps}
              activeWorkspaceSelection={injectedSelection}
              pathname="/custom-injected-path"
            />
          </ToastProvider>
        </KeyboardActionDispatcherProvider>
      </QueryClientProvider>,
    );

    expect(mockUseLimitedSidebarGroup).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: injectedSelection,
      }),
    );
    expect(usePathnameMock).not.toHaveBeenCalled();
    expect(useActiveWorkspaceSelectionMock).not.toHaveBeenCalled();
  });

  it("SidebarWorkspaceListContent status grouping composes the status content layer, not the route wrapper", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <KeyboardActionDispatcherProvider dispatcher={dispatcher}>
          <ToastProvider>
            <SidebarWorkspaceListContent
              {...baseWorkspaceListProps}
              groupMode="status"
              activeWorkspaceSelection={injectedSelection}
              pathname="/custom-injected-path"
            />
          </ToastProvider>
        </KeyboardActionDispatcherProvider>
      </QueryClientProvider>,
    );

    expect(mockUseLimitedSidebarGroup).toHaveBeenCalledWith(
      expect.objectContaining({ selection: injectedSelection }),
    );
    expect(useActiveWorkspaceSelectionMock).not.toHaveBeenCalled();
  });
});
