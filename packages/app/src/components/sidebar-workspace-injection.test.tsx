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
  usePathname: () => "/h/server-hook/workspace/ws-hook",
}));

vi.mock("@/stores/navigation-active-workspace-store", () => ({
  useActiveWorkspaceSelection: () => hookActiveSelection,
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
  const actual = await importOriginal<typeof import("react-i18next")>();
  return {
    ...actual,
    useTranslation: () => ({ t: (k: string) => k }),
  };
});

vi.mock("@/components/sidebar/use-limited-sidebar-group", () => ({
  useLimitedSidebarGroup: mockUseLimitedSidebarGroup,
}));

import { SidebarStatusWorkspaceList } from "@/components/sidebar/sidebar-status-list";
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

const baseProps = {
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

describe("sidebar workspace selection injection", () => {
  beforeEach(() => {
    mockUseLimitedSidebarGroup.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("uses hook selection when activeWorkspaceSelection prop is omitted (upstream caller behavior unchanged)", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <KeyboardActionDispatcherProvider dispatcher={dispatcher}>
          <ToastProvider>
            <SidebarStatusWorkspaceList {...baseProps} />
          </ToastProvider>
        </KeyboardActionDispatcherProvider>
      </QueryClientProvider>,
    );

    expect(mockUseLimitedSidebarGroup).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: hookActiveSelection,
      }),
    );
  });

  it("uses injected selection when activeWorkspaceSelection prop is provided", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <KeyboardActionDispatcherProvider dispatcher={dispatcher}>
          <ToastProvider>
            <SidebarStatusWorkspaceList
              {...baseProps}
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
  });
});
