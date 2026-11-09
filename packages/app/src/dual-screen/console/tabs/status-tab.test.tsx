/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigateToWorkspaceMock = vi.fn();
vi.mock("@/stores/navigation-active-workspace-store", () => ({
  navigateToWorkspace: (args: unknown) => navigateToWorkspaceMock(args),
  useActiveWorkspaceSelection: () => {
    throw new Error("the console status tab must not read the route-backed selection");
  },
}));

vi.mock("@/contexts/toast-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn(), copied: vi.fn() }),
}));

vi.mock("@/contexts/toast-api-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn(), copied: vi.fn() }),
}));

vi.mock("@/hooks/use-shortcut-keys", () => ({
  useShortcutKeys: () => ({}),
}));

vi.mock("@/hooks/use-keyboard-shortcut-overrides", () => ({
  useKeyboardShortcutOverrides: () => ({ overrides: {} }),
}));

vi.mock("@/hooks/use-keyboard-action-handler", () => ({
  useKeyboardActionHandler: () => {},
}));

vi.mock("@/keyboard/keyboard-action-dispatcher-context", () => ({
  useKeyboardActionDispatcher: () => ({ dispatch: vi.fn() }),
}));

vi.mock("@/hooks/use-settings", () => ({
  useSettings: (selector?: (settings: Record<string, unknown>) => unknown) => {
    const settings = { openInSidePane: { explorerChanges: false } };
    return selector ? selector(settings) : settings;
  },
  useAppSettings: () => ({
    settings: {},
    isPending: false,
    error: null,
  }),
}));

vi.mock("@/components/sidebar/workspace-trailing", () => ({
  SidebarWorkspaceTrailingContent: () => null,
  hasSidebarWorkspaceTrailing: () => false,
  useSidebarWorkspaceTrailing: () => ({
    renderAction: () => null,
    renderBadge: () => null,
  }),
}));

vi.mock("@/components/workspace-rename-modal", () => ({
  WorkspaceRenameModal: () => null,
}));

vi.mock("react-native-draggable-flatlist", () => ({
  NestableScrollContainer: ({ children }: { children: React.ReactNode }) => children,
  NestableDraggableFlatList: () => null,
  ScaleDecorator: ({ children }: { children: React.ReactNode }) => children,
  OpacityDecorator: ({ children }: { children: React.ReactNode }) => children,
  ShadowDecorator: ({ children }: { children: React.ReactNode }) => children,
  useDraggableFlatListContext: () => ({ activeKey: null }),
}));

// The real trigger paints selection through unistyles, which the jsdom theme leaves empty. This
// stub keeps the row's behaviour (press) and exposes what the row decided about selection.
vi.mock("@/components/sidebar/sidebar-workspace-menu", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/components/sidebar/sidebar-workspace-menu")>();
  return {
    ...actual,
    SidebarWorkspaceContextMenu: ({
      testID,
      accessibilityState,
      onPress,
      children,
    }: {
      testID?: string;
      accessibilityState?: { selected?: boolean };
      onPress?: () => void;
      children?: React.ReactNode;
    }) => (
      <button
        type="button"
        data-testid={testID}
        data-selected={String(accessibilityState?.selected ?? false)}
        onClick={onPress}
      >
        {children}
      </button>
    ),
  };
});

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string, defaultValue?: string) =>
        ({
          "sidebar.statusBucket.needsInput": "需要输入",
          "sidebar.statusBucket.failed": "失败",
          "sidebar.statusBucket.readyToReview": "待查看",
          "sidebar.statusBucket.working": "运行中",
          "sidebar.statusBucket.done": "已完成",
          "sidebar.pinned.title": "置顶",
        })[key] ??
        defaultValue ??
        key,
    }),
  };
});

// The provider itself is part of the sidebar's route-free data layer; the tab's own model is what
// this suite pins down, so the model hook is injected below. The provider's props are recorded so a
// tab that stopped asking for the status projection would fail rather than silently follow the
// sidebar's own grouping preference.
const providerProps = vi.hoisted(() => ({
  current: null as { groupModeOverride?: string } | null,
}));

vi.mock("@/components/sidebar/sidebar-model", () => ({
  SidebarModelProvider: (props: { children: React.ReactNode; groupModeOverride?: string }) => {
    providerProps.current = props;
    return props.children;
  },
  useSidebarModel: () => {
    throw new Error("the tab reads the model through useConsoleStatusModel");
  },
}));

interface MockStatusModel {
  groups: {
    key: string;
    label: string;
    rows: ReturnType<typeof createSidebarWorkspaceEntry>[];
    leading: { kind: "status"; bucket: "failed" | "running" | "done" };
  }[];
  pinnedWorkspaces: ReturnType<typeof createSidebarWorkspaceEntry>[];
  projectIconByProjectViewKey: ReadonlyMap<string, string | null>;
  hostBadgeByServerId: ReadonlyMap<string, HostBadgeModel>;
  supportsPinningByServerId: ReadonlyMap<string, boolean>;
  serverIds: string[];
  supportsMultiplicityByServerId: ReadonlyMap<string, boolean>;
  onToggleWorkspacePin: () => void;
  onPinnedWorkspaceReorder: () => void;
  isEmpty: boolean;
  filterEmpty: boolean;
}

const mockModel = vi.hoisted(() => ({
  current: null as unknown as MockStatusModel,
}));

vi.mock("../status-model", () => ({
  useConsoleStatusModel: () => mockModel.current,
}));

// P2-27: the row opens the lower conversation; where that lands is that module's suite.
const openBottomConversationMock = vi.fn();
vi.mock("@/dual-screen/console/conversation/open-conversation", () => ({
  openBottomConversation: (args: unknown) => openBottomConversationMock(args),
}));

const mockVisibleWorkspace = vi.hoisted(() => ({
  current: { ready: true, selection: null as { serverId: string; workspaceId: string } | null },
}));

vi.mock("../../shared/visible-workspace", () => ({
  useVisibleWorkspace: () => mockVisibleWorkspace.current,
}));

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

if (typeof Element !== "undefined" && !Element.prototype.animate) {
  Element.prototype.animate = () => ({ startTime: 0, cancel: () => {} }) as unknown as Animation;
}

import type { HostBadgeModel } from "@/hosts/appearance";
import type { WorkspaceDescriptor } from "@/stores/session-store";
import { useSessionStore } from "@/stores/session-store";
import {
  createAgentFixture,
  createSessionFixture,
  createWorkspaceFixture,
} from "../conversation/conversation-test-fixtures";
import { createSidebarWorkspaceEntry } from "@/hooks/sidebar-workspaces-view-model";
import { ConsoleStatusTab } from "./status-tab";

function mockWorkspace(id: string, name: string, status: "failed" | "running" | "done") {
  const descriptor: WorkspaceDescriptor = {
    id,
    name,
    projectId: "proj-1",
    projectDisplayName: "PaseoCore",
    projectRootPath: "/repo/p1",
    workspaceDirectory: `/repo/ws/${id}`,
    projectKind: "git",
    workspaceKind: "local_checkout",
    status,
    statusEnteredAt: null,
    archivingAt: null,
    diffStat: null,
    scripts: [],
    createdAt: null,
    lastUserMessageAt: null,
  };
  return createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: descriptor });
}

function baseModel(overrides: Partial<MockStatusModel> = {}): MockStatusModel {
  return {
    groups: [],
    pinnedWorkspaces: [],
    projectIconByProjectViewKey: new Map(),
    hostBadgeByServerId: new Map(),
    supportsPinningByServerId: new Map(),
    serverIds: [],
    supportsMultiplicityByServerId: new Map(),
    onToggleWorkspacePin: () => {},
    onPinnedWorkspaceReorder: () => {},
    isEmpty: false,
    filterEmpty: false,
    ...overrides,
  };
}

describe("ConsoleStatusTab", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    navigateToWorkspaceMock.mockClear();
    openBottomConversationMock.mockClear();
    mockVisibleWorkspace.current = { ready: true, selection: null };
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
  });

  it("renders the empty state when no project exists", () => {
    mockModel.current = baseModel({ isEmpty: true });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    expect(container?.querySelector('[data-testid="console-tab-content-status"]')).not.toBeNull();
  });

  it("renders the pinned section and every status group with its rows", () => {
    const pinned = mockWorkspace("ws-pinned", "hotfix", "running");
    const failed = mockWorkspace("ws-failed", "broken", "failed");
    const running = mockWorkspace("ws-running", "feature", "running");
    const done = mockWorkspace("ws-done", "shipped", "done");

    mockModel.current = baseModel({
      pinnedWorkspaces: [pinned],
      groups: [
        {
          key: "failed",
          label: "失败",
          rows: [failed],
          leading: { kind: "status", bucket: "failed" },
        },
        {
          key: "running",
          label: "运行中",
          rows: [running],
          leading: { kind: "status", bucket: "running" },
        },
        {
          key: "done",
          label: "已完成",
          rows: [done],
          leading: { kind: "status", bucket: "done" },
        },
      ],
    });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    // Pinned rows sit above the status groups, under the sidebar's own pinned header.
    const pinnedSection = container?.querySelector('[data-testid="sidebar-pinned-section"]');
    expect(pinnedSection).not.toBeNull();
    expect(pinnedSection?.textContent).toContain("置顶");
    expect(
      pinnedSection?.querySelector('[data-testid="sidebar-workspace-row-srv-1:ws-pinned"]'),
    ).not.toBeNull();

    const headers = Array.from(
      container?.querySelectorAll('[data-testid^="sidebar-status-group-"]') ?? [],
    ).map((element) => element.getAttribute("data-testid"));
    expect(headers).toEqual([
      "sidebar-status-group-failed",
      "sidebar-status-group-rows-failed",
      "sidebar-status-group-running",
      "sidebar-status-group-rows-running",
      "sidebar-status-group-done",
      "sidebar-status-group-rows-done",
    ]);

    for (const [groupKey, workspaceId] of [
      ["failed", "ws-failed"],
      ["running", "ws-running"],
      ["done", "ws-done"],
    ]) {
      const rows = container?.querySelector(
        `[data-testid="sidebar-status-group-rows-${groupKey}"]`,
      );
      expect(
        rows?.querySelector(`[data-testid="sidebar-workspace-row-srv-1:${workspaceId}"]`),
      ).not.toBeNull();
    }
  });

  it("opens the row's agent conversation on the lower screen when it is pressed", () => {
    const failed = mockWorkspace("ws-failed", "broken", "failed");
    mockModel.current = baseModel({
      groups: [
        {
          key: "failed",
          label: "失败",
          rows: [failed],
          leading: { kind: "status", bucket: "failed" },
        },
      ],
    });
    // The sidebar's own projection already names each workspace's agent.
    useSessionStore.setState({
      sessions: {
        "srv-1": createSessionFixture({
          agents: [createAgentFixture({ id: "ag-failed", workspaceId: "ws-failed" })],
          workspaces: [createWorkspaceFixture({ id: "ws-failed", status: "failed" })],
        }),
      },
    });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    const row = container?.querySelector('[data-testid="sidebar-workspace-row-srv-1:ws-failed"]');
    expect(row).not.toBeNull();

    act(() => {
      row?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(openBottomConversationMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      workspaceId: "ws-failed",
      agentId: "ag-failed",
    });
    expect(navigateToWorkspaceMock).not.toHaveBeenCalled();
  });

  it("falls back to the upper screen for a workspace that has no agent", () => {
    const failed = mockWorkspace("ws-failed", "broken", "failed");
    mockModel.current = baseModel({
      groups: [
        {
          key: "failed",
          label: "失败",
          rows: [failed],
          leading: { kind: "status", bucket: "failed" },
        },
      ],
    });
    useSessionStore.setState({ sessions: {} });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    act(() => {
      container
        ?.querySelector('[data-testid="sidebar-workspace-row-srv-1:ws-failed"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(openBottomConversationMock).not.toHaveBeenCalled();
    expect(navigateToWorkspaceMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      workspaceId: "ws-failed",
    });
  });

  // The selection cannot be read off the DOM: the sidebar's rows paint it through unistyles, which
  // the jsdom theme leaves empty. What the injected selection *does* change observably is the
  // sidebar's own group limit — the open workspace is hoisted above a truncated group so it never
  // scrolls out of view. That is the behaviour asserted here.
  it("keeps the workspace the upper screen shows visible above a truncated group", () => {
    const rows = Array.from({ length: 9 }, (_unused, index) =>
      mockWorkspace(`ws-${index + 1}`, `done-${index + 1}`, "done"),
    );
    mockModel.current = baseModel({
      groups: [{ key: "done", label: "已完成", rows, leading: { kind: "status", bucket: "done" } }],
    });
    mockVisibleWorkspace.current = {
      ready: true,
      selection: { serverId: "srv-1", workspaceId: "ws-9" },
    };

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    const groupRows = container?.querySelector('[data-testid="sidebar-status-group-rows-done"]');
    const renderedRowIds = Array.from(
      groupRows?.querySelectorAll('[data-testid^="sidebar-workspace-row-"]') ?? [],
    ).map((element) => element.getAttribute("data-testid"));

    // The selected row is hoisted to the top; the group stops at the seven-row limit.
    expect(renderedRowIds).toEqual([
      "sidebar-workspace-row-srv-1:ws-9",
      "sidebar-workspace-row-srv-1:ws-1",
      "sidebar-workspace-row-srv-1:ws-2",
      "sidebar-workspace-row-srv-1:ws-3",
      "sidebar-workspace-row-srv-1:ws-4",
      "sidebar-workspace-row-srv-1:ws-5",
      "sidebar-workspace-row-srv-1:ws-6",
      "sidebar-workspace-row-srv-1:ws-7",
    ]);
    expect(
      container?.querySelector('[data-testid="sidebar-status-group-show-more-done"]'),
    ).not.toBeNull();
  });

  it("treats no workspace as open until the upper screen publishes one", () => {
    const rows = Array.from({ length: 9 }, (_unused, index) =>
      mockWorkspace(`ws-${index + 1}`, `done-${index + 1}`, "done"),
    );
    mockModel.current = baseModel({
      groups: [{ key: "done", label: "已完成", rows, leading: { kind: "status", bucket: "done" } }],
    });
    mockVisibleWorkspace.current = {
      ready: false,
      selection: { serverId: "srv-1", workspaceId: "ws-9" },
    };

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    expect(container?.querySelector('[data-testid="sidebar-workspace-row-srv-1:ws-9"]')).toBeNull();
    expect(
      container?.querySelector('[data-testid="sidebar-workspace-row-srv-1:ws-1"]'),
    ).not.toBeNull();
  });

  it("marks exactly the row whose workspace the upper screen shows as selected", () => {
    const running = mockWorkspace("ws-running", "feature", "running");
    const other = mockWorkspace("ws-other", "side-quest", "running");
    mockModel.current = baseModel({
      groups: [
        {
          key: "running",
          label: "运行中",
          rows: [running, other],
          leading: { kind: "status", bucket: "running" },
        },
      ],
    });
    mockVisibleWorkspace.current = {
      ready: true,
      selection: { serverId: "srv-1", workspaceId: "ws-running" },
    };

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    const selectedRowIds = Array.from(
      container?.querySelectorAll('[data-selected="true"]') ?? [],
    ).map((element) => element.getAttribute("data-testid"));
    expect(selectedRowIds).toEqual(["sidebar-workspace-row-srv-1:ws-running"]);
    expect(
      container
        ?.querySelector('[data-testid="sidebar-workspace-row-srv-1:ws-other"]')
        ?.getAttribute("data-selected"),
    ).toBe("false");
  });

  it("projects in status mode whatever the sidebar's own grouping preference is", () => {
    mockModel.current = baseModel();

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    expect(providerProps.current?.groupModeOverride).toBe("status");
  });

  it("shows the sidebar's filter empty state when the sidebar's filters hide every project", () => {
    mockModel.current = baseModel({ filterEmpty: true });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    expect(container?.querySelector('[data-testid="sidebar-filter-empty-state"]')).not.toBeNull();
  });
});
