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
    settings: { workspaceTitleSource: "name" },
    isPending: false,
    error: null,
  }),
}));

vi.mock("@/components/workspace-rename-modal", () => ({
  WorkspaceRenameModal: () => null,
}));

// THOR(ux-11 C): the row's menu is the sidebar's workspace menu, whose items are upstream's own
// suite. This stand-in reports the two facts this page is responsible for: that the row hands the
// menu the open state the pad's hold sets, and the one item this screen adds to its head.
vi.mock("@/components/sidebar/sidebar-workspace-menu", async () => {
  const { MenuRoot } = await import("@/components/ui/menu");
  const { useCallback } = await import("react");
  function SidebarWorkspaceMenu({
    open,
    onOpenChange,
    extraItems,
    triggerTestID,
  }: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    extraItems?: React.ReactNode;
    triggerTestID?: string;
  }) {
    const handleClick = useCallback(() => onOpenChange?.(true), [onOpenChange]);
    return (
      <div
        data-testid={triggerTestID}
        aria-expanded={open ? "true" : "false"}
        onClick={handleClick}
      >
        {open ? (
          <div data-testid="stub-workspace-menu">
            <MenuRoot>{extraItems}</MenuRoot>
          </div>
        ) : null}
      </div>
    );
  }
  return { SidebarWorkspaceMenu };
});

vi.mock("react-native-draggable-flatlist", () => ({
  NestableScrollContainer: ({ children }: { children: React.ReactNode }) => children,
  NestableDraggableFlatList: () => null,
  ScaleDecorator: ({ children }: { children: React.ReactNode }) => children,
  OpacityDecorator: ({ children }: { children: React.ReactNode }) => children,
  ShadowDecorator: ({ children }: { children: React.ReactNode }) => children,
  useDraggableFlatListContext: () => ({ activeKey: null }),
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string, options?: { count?: number }) => {
        const table: Record<string, string> = {
          "sidebar.statusBucket.needsInput": "需要输入",
          "sidebar.statusBucket.failed": "失败",
          "sidebar.statusBucket.readyToReview": "待查看",
          "sidebar.statusBucket.working": "运行中",
          "sidebar.statusBucket.done": "已完成",
          "sidebar.pinned.title": "置顶",
          "console.time.now": "刚刚",
          "console.time.minutesAgo": "{{count}} 分钟前",
          "console.time.hoursAgo": "{{count}} 小时前",
          "console.time.daysAgo": "{{count}} 天前",
          "sidebar.workspace.actions.menu": "工作区操作",
        };
        const text = table[key] ?? key;
        return options?.count === undefined
          ? text
          : text.replace("{{count}}", String(options.count));
      },
      i18n: { language: "zh-CN" },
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
    leading: {
      kind: "status";
      bucket: "failed" | "running" | "done" | "needs_input" | "attention";
    };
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
  current: {
    ready: true,
    selection: null as { serverId: string; workspaceId: string } | null,
  },
}));

vi.mock("../../shared/visible-workspace", () => ({
  useVisibleWorkspace: () => mockVisibleWorkspace.current,
}));

// R1-14: the row's second line names the host only when more than one is connected. The real hooks
// read the host runtime's store, which has no hosts under jsdom; this test drives them instead.
const mockHosts = vi.hoisted(() => ({
  hosts: [] as { serverId: string; label: string }[],
  statuses: new Map<string, string>(),
}));

vi.mock("@/runtime/host-runtime", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    useHosts: () => mockHosts.hosts,
    useHostRuntimeConnectionStatuses: (serverIds: readonly string[]) =>
      new Map(
        serverIds.map((serverId) => [serverId, mockHosts.statuses.get(serverId) ?? "connecting"]),
      ),
  };
});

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
import { ConsoleStatusTab, statusRowFocusId } from "./status-tab";
import { openThorRowMenu } from "../row-menu";

function mockWorkspace(
  id: string,
  name: string,
  status: "failed" | "running" | "done",
  statusEnteredAt: Date | null = null,
  projectDisplayName = "PaseoCore",
  currentBranch: string | null = null,
) {
  const descriptor: WorkspaceDescriptor = {
    id,
    name,
    projectId: "proj-1",
    projectDisplayName,
    projectRootPath: "/repo/p1",
    workspaceDirectory: `/repo/ws/${id}`,
    projectKind: "git",
    workspaceKind: "local_checkout",
    status,
    statusEnteredAt,
    archivingAt: null,
    diffStat: null,
    scripts: [],
    createdAt: null,
    lastUserMessageAt: null,
    gitRuntime: currentBranch === null ? undefined : { currentBranch },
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

function failedGroup(...rows: ReturnType<typeof mockWorkspace>[]) {
  return {
    key: "failed",
    label: "失败",
    rows,
    leading: { kind: "status" as const, bucket: "failed" as const },
  };
}

describe("ConsoleStatusTab", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    navigateToWorkspaceMock.mockClear();
    openBottomConversationMock.mockClear();
    mockVisibleWorkspace.current = { ready: true, selection: null };
    mockHosts.hosts = [];
    mockHosts.statuses = new Map();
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

  it("prints the row count beside every group name", () => {
    mockModel.current = baseModel({
      groups: [
        failedGroup(mockWorkspace("ws-failed", "broken", "failed")),
        {
          key: "done",
          label: "已完成",
          rows: [
            mockWorkspace("ws-done-1", "shipped", "done"),
            mockWorkspace("ws-done-2", "old", "done"),
          ],
          leading: { kind: "status", bucket: "done" },
        },
      ],
    });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    expect(
      container?.querySelector('[data-testid="console-status-group-count-failed"]')?.textContent,
    ).toBe("1");
    expect(
      container?.querySelector('[data-testid="console-status-group-count-done"]')?.textContent,
    ).toBe("2");
  });

  it("does not render a group that has no rows", () => {
    mockModel.current = baseModel({
      groups: [
        failedGroup(),
        {
          key: "done",
          label: "已完成",
          rows: [mockWorkspace("ws-done", "shipped", "done")],
          leading: { kind: "status", bucket: "done" },
        },
      ],
    });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    expect(
      container?.querySelector('[data-testid="console-status-group-header-failed"]'),
    ).toBeNull();
    expect(container?.textContent).not.toContain("失败");
    expect(
      container?.querySelector('[data-testid="console-status-group-header-done"]'),
    ).not.toBeNull();
  });

  it("titles the row with the project and puts the branch on the second line", () => {
    // R2-07: three rows on the same screen were all titled "main", because the title was the
    // branch. The project is the title now; the branch moved down and is still readable there.
    const entered = new Date(Date.now() - 15 * 60_000);
    mockModel.current = baseModel({
      groups: [
        failedGroup(
          mockWorkspace("ws-failed", "PaseoCore", "failed", entered, "PaseoCore", "main"),
        ),
      ],
    });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    const row = container?.querySelector('[data-testid="console-status-row-srv-1:ws-failed"]');
    expect(row?.textContent).toContain("PaseoCore");
    expect(row?.textContent).toContain("main · 15 分钟前");
  });

  it("tells two workspaces of the same project apart by their branch", () => {
    const entered = new Date(Date.now() - 2 * 60_000);
    mockModel.current = baseModel({
      groups: [
        failedGroup(
          mockWorkspace("ws-main", "beacon-api", "failed", entered, "beacon-api", "main"),
          mockWorkspace(
            "ws-feature",
            "beacon-api",
            "failed",
            entered,
            "beacon-api",
            "feature-login",
          ),
        ),
      ],
    });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    const mainRow = container?.querySelector('[data-testid="console-status-row-srv-1:ws-main"]');
    const featureRow = container?.querySelector(
      '[data-testid="console-status-row-srv-1:ws-feature"]',
    );
    expect(mainRow?.textContent).toContain("beacon-api");
    expect(mainRow?.textContent).toContain("main · 2 分钟前");
    expect(featureRow?.textContent).toContain("beacon-api");
    expect(featureRow?.textContent).toContain("feature-login · 2 分钟前");
  });

  it("does not say the project twice when the row has no branch to show", () => {
    // R1-14/R2-07: the main workspace's name, its project's name and its branch are the same
    // string often enough that the second line has to drop the repeat.
    const entered = new Date(Date.now() - 15 * 60_000);
    mockModel.current = baseModel({
      groups: [failedGroup(mockWorkspace("ws-main", "PaseoCore", "failed", entered, "PaseoCore"))],
    });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    const row = container?.querySelector('[data-testid="console-status-row-srv-1:ws-main"]');
    expect(row?.textContent?.match(/PaseoCore/g)).toHaveLength(1);
    expect(row?.textContent).toContain("15 分钟前");
  });

  it("names the host on the row when two hosts are connected", () => {
    mockHosts.hosts = [
      { serverId: "srv-1", label: "home" },
      { serverId: "srv-2", label: "office" },
    ];
    mockHosts.statuses = new Map([
      ["srv-1", "online"],
      ["srv-2", "online"],
    ]);
    mockModel.current = baseModel({
      groups: [failedGroup(mockWorkspace("ws-failed", "broken", "failed"))],
    });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    const row = container?.querySelector('[data-testid="console-status-row-srv-1:ws-failed"]');
    expect(row?.textContent).toContain("home · broken");

    mockHosts.hosts = [];
    mockHosts.statuses = new Map();
  });

  it("leaves the host off the row when it is the only one connected", () => {
    mockHosts.hosts = [{ serverId: "srv-1", label: "home" }];
    mockHosts.statuses = new Map([["srv-1", "online"]]);
    mockModel.current = baseModel({
      groups: [failedGroup(mockWorkspace("ws-failed", "broken", "failed"))],
    });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    const row = container?.querySelector('[data-testid="console-status-row-srv-1:ws-failed"]');
    expect(row?.textContent).not.toContain("home");

    mockHosts.hosts = [];
    mockHosts.statuses = new Map();
  });

  it("renders the pinned workspaces above the status groups", () => {
    mockModel.current = baseModel({
      pinnedWorkspaces: [mockWorkspace("ws-pinned", "hotfix", "running")],
      groups: [failedGroup(mockWorkspace("ws-failed", "broken", "failed"))],
    });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    const pinned = container?.querySelector('[data-testid="console-status-pinned"]');
    expect(pinned).not.toBeNull();
    expect(pinned?.textContent).toContain("置顶");
    expect(
      pinned?.querySelector('[data-testid="console-status-row-srv-1:ws-pinned"]'),
    ).not.toBeNull();
  });

  it("opens the row's agent conversation on the lower screen when it is pressed", () => {
    const failed = mockWorkspace("ws-failed", "broken", "failed");
    mockModel.current = baseModel({ groups: [failedGroup(failed)] });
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

    const row = container?.querySelector('[data-testid="console-status-row-srv-1:ws-failed"]');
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

  it("opens the same workspace menu from the pad's hold, with open-on-top at its head", () => {
    const failed = mockWorkspace("ws-failed", "broken", "failed");
    mockModel.current = baseModel({ groups: [failedGroup(failed)] });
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

    const trigger = container?.querySelector('[data-testid="console-status-menu-srv-1:ws-failed"]');
    expect(trigger?.getAttribute("aria-expanded")).toBe("false");

    act(() => {
      expect(openThorRowMenu(statusRowFocusId("srv-1:ws-failed"))).toBe(true);
    });

    expect(trigger?.getAttribute("aria-expanded")).toBe("true");
    expect(
      container
        ?.querySelector('[data-testid="stub-workspace-menu"]')
        ?.querySelector('[data-testid="console-status-open-on-top-srv-1:ws-failed"]'),
    ).not.toBeNull();
  });

  it("falls back to the upper screen for a workspace that has no agent", () => {
    const failed = mockWorkspace("ws-failed", "broken", "failed");
    mockModel.current = baseModel({ groups: [failedGroup(failed)] });
    useSessionStore.setState({ sessions: {} });

    act(() => {
      root?.render(<ConsoleStatusTab />);
    });

    act(() => {
      container
        ?.querySelector('[data-testid="console-status-row-srv-1:ws-failed"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(openBottomConversationMock).not.toHaveBeenCalled();
    expect(navigateToWorkspaceMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      workspaceId: "ws-failed",
    });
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

    const selectedRowIds = Array.from(container?.querySelectorAll('[aria-selected="true"]') ?? [])
      .map((element) => element.getAttribute("data-testid"))
      .filter((id): id is string => Boolean(id) && id!.startsWith("console-status-row-"));
    expect(selectedRowIds).toEqual(["console-status-row-srv-1:ws-running"]);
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
