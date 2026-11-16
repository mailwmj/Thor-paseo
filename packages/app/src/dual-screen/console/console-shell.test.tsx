/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigateToAgentMock = vi.fn();
const retainedTabRenders = vi.hoisted(() => ({ status: 0, usage: 0, more: 0 }));
const retainedTabMounts = vi.hoisted(() => ({ status: 0, usage: 0, more: 0 }));
vi.mock("@/utils/navigate-to-agent", () => ({
  navigateToAgent: (args: unknown) => navigateToAgentMock(args),
}));

// The "+" button opens an upper-screen draft tab through the routing layer; the store and the
// visible-workspace snapshot are the seams this suite drives.
const navigateToWorkspaceMock = vi.fn();
vi.mock("@/stores/navigation-active-workspace-store", () => ({
  navigateToWorkspace: (input: unknown) => navigateToWorkspaceMock(input),
}));

// The tab content the shell mounts is each tab's own suite. The real tabs pull the upstream
// screens (and the packages their comboboxes need) into the shell's module graph, which this
// environment cannot parse; these mocks stand in for them by name.
vi.mock("@/dual-screen/console/tabs/status-tab", () => ({
  ConsoleStatusTab: () => {
    retainedTabRenders.status += 1;
    React.useEffect(() => {
      retainedTabMounts.status += 1;
    }, []);
    return "status-tab";
  },
}));
vi.mock("@/dual-screen/console/tabs/usage-tab", () => ({
  ConsoleUsageTab: () => {
    retainedTabRenders.usage += 1;
    React.useEffect(() => {
      retainedTabMounts.usage += 1;
    }, []);
    return "usage-tab";
  },
}));
vi.mock("@/dual-screen/console/tabs/more-tab", () => ({
  ConsoleMoreTab: () => {
    retainedTabRenders.more += 1;
    React.useEffect(() => {
      retainedTabMounts.more += 1;
    }, []);
    return "more-tab";
  },
}));
vi.mock("@/dual-screen/console/new-workspace-page", () => ({
  BottomNewWorkspacePage: () => <div data-testid="bottom-new-workspace-page" />,
}));

// The conversation page's timeline is its own suite; the shell only decides when it is shown.
vi.mock("@/dual-screen/console/conversation/bottom-conversation", () => ({
  BottomConversationPage: ({ conversation }: { conversation: { agentId: string } }) => (
    <div data-testid="console-conversation">conversation:{conversation.agentId}</div>
  ),
}));

// The picker's rows are the sidebar's own workspace rows and its own suite; the shell only decides
// when it stands in for the tab content and where the answer goes. The probe hands its callbacks
// back so a test can answer for the user.
const pickerMock = vi.hoisted(() => ({
  onSelect: null as null | ((selection: { serverId: string; workspaceId: string }) => void),
  onClose: null as null | (() => void),
}));

vi.mock("@/dual-screen/console/new-agent-picker", () => ({
  ConsoleNewAgentPicker: ({
    onSelect,
    onClose,
  }: {
    onSelect: (selection: { serverId: string; workspaceId: string }) => void;
    onClose: () => void;
  }) => {
    pickerMock.onSelect = onSelect;
    pickerMock.onClose = onClose;
    return <div data-testid="console-new-agent-picker" />;
  },
}));

// The URL page's own suite is the page; the shell only decides when it stands in for the tab
// content. The probe hands its close callback back so a test can answer for the user.
const urlPromptMock = vi.hoisted(() => ({
  onClose: null as null | (() => void),
}));

vi.mock("@/dual-screen/console/open-url-prompt", () => ({
  OpenUrlPrompt: ({ onClose }: { onClose: () => void }) => {
    urlPromptMock.onClose = onClose;
    return <div data-testid="console-open-url" />;
  },
}));

// THOR(ux-11 C): a reminder row now carries its workspace's menu button, which reads the toast host
// the real lower screen provides. The button's own behavior is that menu's suite.
vi.mock("@/contexts/toast-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn(), copied: vi.fn() }),
}));

vi.mock("@/contexts/toast-api-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn(), copied: vi.fn() }),
}));

vi.mock("@/components/workspace-rename-modal", () => ({
  WorkspaceRenameModal: () => null,
}));

// The package resolves to its untranspiled `src` entry in this test environment; the console
// workspaces tab only needs the nestable container to render its rows.
vi.mock("react-native-draggable-flatlist", () => ({
  NestableScrollContainer: ({ children }: { children?: React.ReactNode }) => children,
  NestableDraggableFlatList: () => null,
  ScaleDecorator: ({ children }: { children?: React.ReactNode }) => children,
  OpacityDecorator: ({ children }: { children?: React.ReactNode }) => children,
  ShadowDecorator: ({ children }: { children?: React.ReactNode }) => children,
  useDraggableFlatListContext: () => ({ activeKey: null }),
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string, options?: { count?: number }) => {
        const table: Record<string, string> = {
          "console.tabs.input": "输入",
          "console.tabs.projects": "项目",
          "console.tabs.status": "状态",
          "console.tabs.usage": "用量",
          "console.tabs.more": "更多",
          "console.tabs.newAgent": "新建 agent",
          "agentList.fallbackTitle": "新会话",
          "sidebar.statusBucket.needsInput": "需要输入",
          "sidebar.statusBucket.failed": "失败",
          "sidebar.statusBucket.readyToReview": "待查看",
          "sidebar.statusBucket.working": "运行中",
          "sidebar.statusBucket.done": "已完成",
          "console.reminder.needsAnswer": "等你回答",
          "console.reminder.needsApproval": "等你审批",
          "console.reminder.failed": "失败",
          "console.reminder.readyToReview": "待查看",
          "console.reminder.more": "还有 {{count}} 条",
          "console.time.now": "刚刚",
          "console.time.minutesAgo": "{{count}} 分钟前",
          "console.time.hoursAgo": "{{count}} 小时前",
          "console.time.daysAgo": "{{count}} 天前",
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

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import { THOR_BOTTOM } from "../shared/thor-ui";
import { thorFocus } from "../focus/focus-store";
import { ThorFocusScope } from "../focus/thor-focus-scope";
import { ConsoleTabBar } from "./console-tabbar";
import { HomeReminderRow } from "./home-reminder-row";
import { ConsoleShell } from "./console-shell";
import { createThorKeyHandlers } from "../keys/thor-key-handlers";
import { hostProjectFromRoute } from "@/projects/host-project-model";
import { useConsoleTabStore } from "./console-tab-store";
import type { ConsoleReminder } from "./reminders-model";
import { visibleWorkspaceStore } from "../shared/visible-workspace";
import {
  useSessionStore,
  type Agent,
  type SessionState,
  type WorkspaceDescriptor,
} from "@/stores/session-store";

const TEST_REMINDER_INPUT: ConsoleReminder = {
  id: "srv-1:ag-1",
  serverId: "srv-1",
  agentId: "ag-1",
  workspaceId: "ws-1",
  bucket: "needs_input",
  projectName: "PaseoCore",
  agentName: "Fixer",
  needsInputKind: "approval",
  timestamp: new Date("2026-11-08T10:00:00Z"),
};

const TEST_REMINDER_FAILED: ConsoleReminder = {
  id: "srv-1:ag-1",
  serverId: "srv-1",
  agentId: "ag-1",
  workspaceId: "ws-1",
  bucket: "failed",
  projectName: "PaseoCore",
  agentName: "Fixer",
  needsInputKind: null,
  timestamp: new Date("2026-11-08T10:00:00Z"),
};

const TEST_REMINDER_QUESTION: ConsoleReminder = {
  ...TEST_REMINDER_INPUT,
  needsInputKind: "question",
};

function createMockAgent(overrides: Partial<Agent>): Agent {
  return {
    serverId: "srv-1",
    id: "agent-1",
    provider: "claude",
    status: "idle",
    turn: { phase: "idle", cancellationRequestId: null },
    createdAt: new Date("2026-11-08T00:00:00Z"),
    updatedAt: new Date("2026-11-08T10:00:00Z"),
    lastUserMessageAt: null,
    lastActivityAt: new Date("2026-11-08T10:00:00Z"),
    capabilities: {
      supportsStreaming: true,
      supportsSessionPersistence: true,
      supportsDynamicModes: false,
      supportsMcpServers: false,
      supportsReasoningStream: false,
      supportsToolInvocations: false,
    },
    currentModeId: null,
    availableModes: [],
    pendingPermissions: [],
    persistence: null,
    model: null,
    title: "Test Agent",
    cwd: "/workspace",
    labels: {},
    parentAgentId: null,
    ...overrides,
  };
}

function createMockWorkspace(overrides: Partial<WorkspaceDescriptor>): WorkspaceDescriptor {
  return {
    id: "ws-1",
    projectId: "proj-1",
    projectDisplayName: "ThorProject",
    projectRootPath: "/workspace",
    workspaceDirectory: "/workspace",
    projectKind: "git",
    workspaceKind: "worktree",
    name: "main",
    status: "done",
    statusEnteredAt: null,
    archivingAt: null,
    diffStat: null,
    scripts: [],
    createdAt: null,
    lastUserMessageAt: null,
    ...overrides,
  };
}

function setSessionStoreState(agents: Agent[], workspaces: WorkspaceDescriptor[]) {
  const agentMap = new Map<string, Agent>();
  for (const ag of agents) agentMap.set(ag.id, ag);
  const wsMap = new Map<string, WorkspaceDescriptor>();
  for (const ws of workspaces) wsMap.set(ws.id, ws);

  const mockSession: SessionState = {
    serverId: "srv-1",
    client: null,
    clientGeneration: 1,
    viewedTimelineSync: null,
    serverInfo: null,
    hasHydratedAgents: true,
    hasHydratedWorkspaces: true,
    hasWorkspaceDirectorySnapshot: true,
    isPlayingAudio: false,
    focusedAgentId: null,
    focusedTerminalId: null,
    agentStreamTail: new Map(),
    agentTimelineUnsettledTurn: new Map(),
    agentStreamHead: new Map(),
    agentTasks: new Map(),
    messageSubmissions: new Map(),
    agentTimelineCursor: new Map(),
    agentTimelineHasOlder: new Map(),
    agentTimelineHasNewer: new Map(),
    agentTimelineOlderFetchInFlight: new Map(),
    historySyncGeneration: 1,
    agentHistorySyncGeneration: new Map(),
    agentAuthoritativeHistoryApplied: new Map(),
    initializingAgents: new Map(),
    agents: agentMap,
    workspaceAgentActivity: new Map(),
    agentDetails: agentMap,
    workspaces: wsMap,
    projects: new Map(),
    restoringWorkspaces: new Map(),
    pendingPermissions: new Map(),
    fileExplorer: new Map(),
    queuedMessages: new Map(),
  };

  useSessionStore.setState({
    sessions: { "srv-1": mockSession },
    agentLastActivity: new Map(),
  });
}

describe("ConsoleTabBar", () => {
  let root: Root | null = null;
  let container: HTMLElement | null = null;
  let releaseVisibleWorkspace: (() => void) | null = null;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    useConsoleTabStore.getState().reset();
    retainedTabRenders.status = 0;
    retainedTabRenders.usage = 0;
    retainedTabRenders.more = 0;
    retainedTabMounts.status = 0;
    retainedTabMounts.usage = 0;
    retainedTabMounts.more = 0;
    navigateToWorkspaceMock.mockClear();
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
    }
    root = null;
    container?.remove();
    container = null;
    releaseVisibleWorkspace?.();
    releaseVisibleWorkspace = null;
  });

  it("shows the new workspace page and restores the source row after closing it", () => {
    thorFocus.reset();
    const project = hostProjectFromRoute({
      serverId: "host",
      projectId: "project",
      sourceDirectory: "/repo",
    })!;
    act(() => {
      useConsoleTabStore.getState().setActiveTab("projects");
      root?.render(<ConsoleShell />);
      useConsoleTabStore.getState().openBottomNewWorkspace({
        serverId: "host",
        project,
        source: "projects",
        sourceFocusId: "project-row",
      });
    });
    expect(container?.querySelector('[data-testid="bottom-new-workspace-page"]')).not.toBeNull();
    expect(useConsoleTabStore.getState().activeTab).toBe("projects");
    act(() => createThorKeyHandlers().closeConversation());
    act(() => {
      thorFocus.register("project-row", {
        group: "content",
        trapId: null,
        radius: 6,
        onActivate: undefined,
        onFocus: undefined,
        scrollIntoView: undefined,
      });
      thorFocus.setRect("project-row", { x: 0, y: 0, width: 100, height: 40 });
    });
    expect(thorFocus.getSnapshot()).toMatchObject({ focusedId: "project-row", visible: true });
    thorFocus.unregister("project-row");
  });

  it("renders 5 tabs: 输入, 项目, 状态, 用量, 更多", () => {
    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });

    expect(container?.textContent).toContain("输入");
    expect(container?.textContent).toContain("项目");
    expect(container?.textContent).toContain("状态");
    expect(container?.textContent).toContain("用量");
    expect(container?.textContent).toContain("更多");
    expect(container?.querySelector('[data-testid="console-tab-input"]')).not.toBeNull();
    expect(container?.querySelector('[data-testid="console-tab-projects"]')).not.toBeNull();
    expect(container?.querySelector('[data-testid="console-tab-status"]')).not.toBeNull();
    expect(container?.querySelector('[data-testid="console-tab-usage"]')).not.toBeNull();
    expect(container?.querySelector('[data-testid="console-tab-more"]')).not.toBeNull();
  });

  it("stands tabBarHeight tall with the baseline inside it", () => {
    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });

    // UX-v2 card T-02: the tab bar used to size itself from the control (57dp); the cards measure
    // the baseline at 120px, which is this constant and nothing else.
    const bar = container?.querySelector<HTMLElement>('[data-testid="console-tabbar-container"]');
    expect(parseFloat(bar!.style.height)).toBe(THOR_BOTTOM.tabBarHeight);
  });

  it("shows StatusBadge on 输入 when alertCount > 0, hides when 0", () => {
    act(() => {
      root?.render(<ConsoleTabBar alertCount={3} />);
    });
    const inputTab = container?.querySelector('[data-testid="console-tab-input"]');
    expect(inputTab).not.toBeNull();
    expect(inputTab?.textContent).toContain("3");

    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });
    const updatedInputTab = container?.querySelector('[data-testid="console-tab-input"]');
    expect(updatedInputTab?.textContent).toBe("输入");
  });

  it("switches active tab on click", () => {
    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });

    const moreTab = container?.querySelector('[data-testid="console-tab-more"]');
    expect(moreTab).not.toBeNull();

    act(() => {
      moreTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(useConsoleTabStore.getState().activeTab).toBe("more");
  });

  it("pressing 更多 again on a subpage returns to the entry list", () => {
    useConsoleTabStore.getState().openMoreSubpage("git");

    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });
    expect(useConsoleTabStore.getState().moreSubpage).toBe("git");

    const moreTab = container?.querySelector('[data-testid="console-tab-more"]');
    act(() => {
      moreTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
    // Still the same tab: only the subpage was dropped.
    expect(useConsoleTabStore.getState().activeTab).toBe("more");
  });

  it("pressing 更多 again on the entry list leaves the tab bar alone", () => {
    useConsoleTabStore.getState().setActiveTab("more");
    const before = useConsoleTabStore.getState();

    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });

    const moreTab = container?.querySelector('[data-testid="console-tab-more"]');
    act(() => {
      moreTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const after = useConsoleTabStore.getState();
    expect(after.moreSubpage).toBeNull();
    // No new state object: the store is not written when there is nothing to clear.
    expect(after).toBe(before);
  });

  it("opens a new agent draft for the visible workspace and returns to 输入", () => {
    releaseVisibleWorkspace = visibleWorkspaceStore.publish({
      selection: { serverId: "srv-1", workspaceId: "ws-1" },
      ready: true,
    });
    useConsoleTabStore.getState().setActiveTab("more");

    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });

    const addButton = container?.querySelector('[data-testid="console-tab-new-agent"]');
    expect(addButton).not.toBeNull();

    act(() => {
      addButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    // A fresh draft per press: the "new" placeholder is allocated upstream.
    expect(navigateToWorkspaceMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      workspaceId: "ws-1",
      target: { kind: "draft", draftId: "new" },
    });
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
  });

  it("asks for a workspace when the upper screen shows none", () => {
    useConsoleTabStore.getState().setActiveTab("projects");

    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });

    const addButton = container?.querySelector('[data-testid="console-tab-new-agent"]');
    expect(addButton).not.toBeNull();

    act(() => {
      addButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    // Nowhere to put the draft yet, so the lower screen asks which workspace first (card step 1).
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(true);
    expect(useConsoleTabStore.getState().activeTab).toBe("projects");
    expect(navigateToWorkspaceMock).not.toHaveBeenCalled();
  });

  it("closes the conversation page before opening the draft", () => {
    releaseVisibleWorkspace = visibleWorkspaceStore.publish({
      selection: { serverId: "srv-1", workspaceId: "ws-1" },
      ready: true,
    });
    useConsoleTabStore.getState().openConversation({
      serverId: "srv-1",
      workspaceId: "ws-1",
      agentId: "ag-1",
    });

    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });

    const addButton = container?.querySelector('[data-testid="console-tab-new-agent"]');
    act(() => {
      addButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    // P2-UX §3c: the conversation page steps aside, and the editor stops talking to its agent.
    expect(useConsoleTabStore.getState().conversation).toBeNull();
    expect(navigateToWorkspaceMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      workspaceId: "ws-1",
      target: { kind: "draft", draftId: "new" },
    });
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
  });

  it("closes the conversation page before asking for a workspace", () => {
    useConsoleTabStore.getState().openConversation({
      serverId: "srv-1",
      workspaceId: "ws-1",
      agentId: "ag-1",
    });

    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });

    const addButton = container?.querySelector('[data-testid="console-tab-new-agent"]');
    act(() => {
      addButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(useConsoleTabStore.getState().conversation).toBeNull();
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(true);
  });

  it("keeps 44dp touch targets while rendering a shorter 32dp surface3 pill for the selected tab", () => {
    act(() => {
      root?.render(<ConsoleTabBar alertCount={19} />);
    });

    const inputTouch = container?.querySelector<HTMLElement>('[data-testid="console-tab-input"]');
    const inputPill = container?.querySelector<HTMLElement>(
      '[data-testid="console-tab-input-pill"]',
    );
    const projectsTouch = container?.querySelector<HTMLElement>(
      '[data-testid="console-tab-projects"]',
    );
    const projectsPill = container?.querySelector<HTMLElement>(
      '[data-testid="console-tab-projects-pill"]',
    );
    expect(inputTouch).not.toBeNull();
    expect(inputPill).not.toBeNull();
    expect(projectsTouch).not.toBeNull();
    expect(projectsPill).not.toBeNull();

    // Outer touch targets stay at 44dp without a bright fill.
    expect(parseFloat(inputTouch!.style.height)).toBe(THOR_BOTTOM.tabSegmentHeight);
    expect(parseFloat(projectsTouch!.style.height)).toBe(THOR_BOTTOM.tabSegmentHeight);
    expect(inputTouch!.style.backgroundColor).toBe("");
    expect(projectsTouch!.style.backgroundColor).toBe("");

    // Inner pill shrinks to 32dp high and 8dp horizontal padding, filled with surface3 + foreground
    // while keeping the "19" alert badge centered inside the 32dp height.
    expect(parseFloat(inputPill!.style.height)).toBe(THOR_BOTTOM.tabSelectedHeight);
    expect(parseFloat(inputPill!.style.paddingLeft)).toBe(THOR_BOTTOM.tabSelectedPaddingHorizontal);
    expect(parseFloat(inputPill!.style.paddingRight)).toBe(
      THOR_BOTTOM.tabSelectedPaddingHorizontal,
    );
    expect(inputPill!.style.borderTopLeftRadius).toBe("9999px");
    expect(inputPill!.style.alignItems).toBe("center");
    expect(inputPill!.textContent).toContain("19");
    expect(inputPill!.style.backgroundColor).toBe("rgb(228, 228, 231)");

    // Label colors match Upstream SegmentedControl tokens (`foreground` vs `foregroundMuted`), never accent.
    const selectedLabel = Array.from(inputPill!.querySelectorAll<HTMLElement>("*")).find(
      (el) => el.textContent === "输入",
    );
    const unselectedLabel = Array.from(projectsPill!.querySelectorAll<HTMLElement>("*")).find(
      (el) => el.textContent === "项目",
    );
    expect(selectedLabel?.style.color).toBe("rgb(17, 17, 17)");
    expect(unselectedLabel?.style.color).toBe("rgb(102, 102, 102)");
    expect(projectsPill!.style.backgroundColor).toBe("");
    expect(parseFloat(projectsPill!.style.height)).toBe(THOR_BOTTOM.tabSelectedHeight);
  });

  it("targets focus measurement and thin highlight-free ring on the 32dp inner pill", async () => {
    const observed: { target: Element; callback: ResizeObserverCallback }[] = [];
    let active = true;
    const originalResizeObserver = globalThis.ResizeObserver;
    class MockResizeObserver implements ResizeObserver {
      private callback: ResizeObserverCallback;
      constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
      }
      observe(target: Element) {
        if (active) observed.push({ target, callback: this.callback });
      }
      unobserve() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = MockResizeObserver;
    thorFocus.reset();

    try {
      await act(async () => {
        root?.render(
          <ThorFocusScope root>
            <ThorFocusScope group="tabbar">
              <ConsoleTabBar alertCount={19} />
            </ThorFocusScope>
          </ThorFocusScope>,
        );
      });

      const inputTouch = container?.querySelector<HTMLElement>('[data-testid="console-tab-input"]');
      const inputPill = container?.querySelector<HTMLElement>(
        '[data-testid="console-tab-input-pill"]',
      );
      expect(inputTouch).not.toBeNull();
      expect(inputPill).not.toBeNull();

      // Only the visible inner pill registers a layout observer for focus measurement, not the 44dp touch box.
      const observedTargets = observed.map((entry) => entry.target);
      expect(observedTargets).toContain(inputPill);
      expect(observedTargets).not.toContain(inputTouch);

      inputPill!.getBoundingClientRect = () =>
        ({
          x: 12,
          y: 10,
          left: 12,
          top: 10,
          width: 72,
          height: THOR_BOTTOM.tabSelectedHeight,
          right: 84,
          bottom: 10 + THOR_BOTTOM.tabSelectedHeight,
          toJSON: () => ({}),
        }) as DOMRect;
      inputTouch!.getBoundingClientRect = () =>
        ({
          x: 12,
          y: 4,
          left: 12,
          top: 4,
          width: 72,
          height: THOR_BOTTOM.tabSegmentHeight,
          right: 84,
          bottom: 4 + THOR_BOTTOM.tabSegmentHeight,
          toJSON: () => ({}),
        }) as DOMRect;

      const pillObserver = observed.find((entry) => entry.target === inputPill)!;
      await act(async () => {
        pillObserver.callback(
          [{ target: inputPill! } as unknown as ResizeObserverEntry],
          pillObserver as unknown as ResizeObserver,
        );
      });

      // Moving focus onto the tabbar shows a thin stroke following the 32dp pill without an extra highlight layer.
      await act(async () => {
        thorFocus.move("down");
        // Let `ThorFocusRingLayer`'s `measureRectUntilSettled` RAF settle inside act.
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      const snapshot = thorFocus.getSnapshot();
      expect(snapshot.focusedId).toBe("console-tab-focus-input");
      expect(snapshot.ring?.rect.height).toBe(THOR_BOTTOM.tabSelectedHeight);
      expect(snapshot.ring?.radius).toBe(THOR_BOTTOM.tabSelectedHeight / 2);
      expect(snapshot.ring?.shape).toBe("pill");
      expect(snapshot.ring?.highlight).toBe(false);
      expect(snapshot.ring?.ringWidth).toBe(THOR_BOTTOM.tabFocusRingWidth);

      const ring = container?.querySelector<HTMLElement>('[data-testid="thor-focus-ring"]');
      expect(ring).not.toBeNull();
      expect(container?.querySelector('[data-testid="thor-focus-ring-highlight"]')).toBeNull();
      expect(parseFloat(ring!.style.height)).toBe(
        THOR_BOTTOM.tabSelectedHeight + THOR_BOTTOM.focusRingOffset * 2,
      );
      expect(parseFloat(ring!.style.width)).toBe(72 + THOR_BOTTOM.focusRingOffset * 2);
      expect(ring!.style.getPropertyValue("border-top-width")).toBe(
        `${THOR_BOTTOM.tabFocusRingWidth}px`,
      );
      expect(ring!.style.borderTopLeftRadius).toBe("9999px");
    } finally {
      active = false;
      observed.length = 0;
      thorFocus.reset();
      globalThis.ResizeObserver = originalResizeObserver;
    }
  });
});

describe("HomeReminderRow", () => {
  let root: Root | null = null;
  let container: HTMLElement | null = null;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    navigateToAgentMock.mockClear();
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
    }
    root = null;
    container?.remove();
    container = null;
  });

  it("renders the status disc, the agent title, and the project · status · time line", () => {
    act(() => {
      root?.render(<HomeReminderRow reminder={TEST_REMINDER_INPUT} />);
    });

    expect(container?.querySelector('[data-testid="reminder-title-srv-1:ag-1"]')?.textContent).toBe(
      "Fixer",
    );
    const meta = container?.querySelector('[data-testid="reminder-meta-srv-1:ag-1"]')?.textContent;
    expect(meta).toContain("PaseoCore");
    expect(meta).toContain("等你审批");
    expect(meta).toContain("·");
    expect(container?.querySelector('[data-testid="reminder-disc-needs_input"]')).not.toBeNull();
  });

  it("reads a question and a failed run differently", () => {
    act(() => {
      root?.render(<HomeReminderRow reminder={TEST_REMINDER_QUESTION} />);
    });
    expect(
      container?.querySelector('[data-testid="reminder-meta-srv-1:ag-1"]')?.textContent,
    ).toContain("等你回答");

    act(() => {
      root?.render(<HomeReminderRow reminder={TEST_REMINDER_FAILED} />);
    });
    expect(
      container?.querySelector('[data-testid="reminder-meta-srv-1:ag-1"]')?.textContent,
    ).toContain("失败");
    expect(container?.querySelector('[data-testid="reminder-disc-failed"]')).not.toBeNull();
  });

  it("invokes navigateToAgent on press", () => {
    act(() => {
      root?.render(<HomeReminderRow reminder={TEST_REMINDER_FAILED} />);
    });

    const row = container?.querySelector('[data-testid="home-reminder-row-srv-1:ag-1"]');
    act(() => {
      row?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(navigateToAgentMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      agentId: "ag-1",
    });
  });

  it("calls the given onPress instead of navigating", () => {
    const onPress = vi.fn();
    act(() => {
      root?.render(<HomeReminderRow reminder={TEST_REMINDER_FAILED} onPress={onPress} />);
    });

    const row = container?.querySelector('[data-testid="home-reminder-row-srv-1:ag-1"]');
    act(() => {
      row?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onPress).toHaveBeenCalledWith(TEST_REMINDER_FAILED);
    expect(navigateToAgentMock).not.toHaveBeenCalled();
  });
});

describe("ConsoleShell", () => {
  let root: Root | null = null;
  let container: HTMLElement | null = null;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    useConsoleTabStore.getState().reset();
    retainedTabRenders.status = 0;
    retainedTabRenders.usage = 0;
    retainedTabRenders.more = 0;
    retainedTabMounts.status = 0;
    retainedTabMounts.usage = 0;
    retainedTabMounts.more = 0;
    navigateToAgentMock.mockClear();
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
    }
    root = null;
    container?.remove();
    container = null;
  });

  it("defaults to the input tab and renders reminders up to 3 with a 'N more' row", () => {
    const ws = createMockWorkspace({ id: "ws-1", projectDisplayName: "PaseoCore" });
    const agents: Agent[] = [];
    for (let i = 1; i <= 4; i++) {
      agents.push(
        createMockAgent({
          id: `ag-${i}`,
          title: `Agent ${i}`,
          workspaceId: "ws-1",
          status: "idle",
          requiresAttention: true,
          attentionReason: "finished",
          updatedAt: new Date(`2026-11-08T10:0${i}:00Z`),
        }),
      );
    }
    setSessionStoreState(agents, [ws]);

    act(() => {
      root?.render(<ConsoleShell />);
    });

    expect(container?.querySelector('[data-testid="console-input-content"]')).not.toBeNull();
    expect(container?.textContent).toContain("Agent 1");
    expect(container?.textContent).toContain("Agent 2");
    expect(container?.textContent).toContain("Agent 3");
    // 4th agent is beyond max 3, so remainingCount is 1 -> the row counts it
    expect(container?.textContent).not.toContain("Agent 4");
    const moreRow = container?.querySelector('[data-testid="more-reminders-row"]');
    expect(moreRow).not.toBeNull();
    expect(moreRow?.textContent).toContain("还有 1 条");
  });

  it("sends the 'N more' row to the status tab", () => {
    const ws = createMockWorkspace({ id: "ws-1", projectDisplayName: "PaseoCore" });
    const agents: Agent[] = [];
    for (let i = 1; i <= 4; i++) {
      agents.push(
        createMockAgent({
          id: `ag-${i}`,
          title: `Agent ${i}`,
          workspaceId: "ws-1",
          status: "idle",
          requiresAttention: true,
          attentionReason: "finished",
        }),
      );
    }
    setSessionStoreState(agents, [ws]);

    act(() => {
      root?.render(<ConsoleShell />);
    });

    const moreRow = container?.querySelector('[data-testid="more-reminders-row"]');
    act(() => {
      moreRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(useConsoleTabStore.getState().activeTab).toBe("status");
  });

  it("keeps the tab bar's band out of the flexed scope's zero basis", () => {
    setSessionStoreState([], []);

    act(() => {
      root?.render(<ConsoleShell />);
    });

    // UX-v2 card T-04 wrapped the tab bar in a `ThorFocusScope`, whose own style is `flex: 1`.
    // Yoga applies that shorthand after the longhands, so the band has to name `flexBasis: auto`
    // or it resolves to the shorthand's 0 basis: the band collapses to no height and the page
    // draws from the top of the surface, over the tab bar. This asserts the band, not the bar.
    const bar = container?.querySelector<HTMLElement>('[data-testid="console-tabbar-container"]');
    const band = bar?.parentElement;
    expect(band?.style.flexBasis).toBe("auto");
    expect(band?.style.flexGrow).toBe("0");
  });

  it("renders an empty input tab with no placeholder text when no reminders exist", () => {
    setSessionStoreState([], []);

    act(() => {
      root?.render(<ConsoleShell />);
    });

    expect(container?.querySelector('[data-testid="console-input-empty"]')).not.toBeNull();
    // Must NOT contain placeholder text such as "暂无待办提醒" or "No alerts"
    expect(container?.textContent).not.toContain("暂无");
    expect(container?.textContent).not.toContain("No alerts");
    expect(container?.textContent).not.toContain("空");
  });

  it("opens the reminder's conversation on the lower screen when a reminder is pressed", () => {
    const ws = createMockWorkspace({ id: "ws-1", projectDisplayName: "PaseoCore" });
    const agent = createMockAgent({
      id: "ag-1",
      title: "Fixer",
      workspaceId: "ws-1",
      requiresAttention: true,
      attentionReason: "finished",
    });
    setSessionStoreState([agent], [ws]);

    act(() => {
      root?.render(<ConsoleShell />);
    });

    const row = container?.querySelector('[data-testid="home-reminder-row-srv-1:ag-1"]');
    expect(row).not.toBeNull();

    act(() => {
      row?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(useConsoleTabStore.getState().conversation).toEqual({
      serverId: "srv-1",
      workspaceId: "ws-1",
      agentId: "ag-1",
    });
    // The reminder is a pointer at the agent's own conversation; the tab it was pressed from and
    // the upper screen both stay where they were.
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
    expect(container?.textContent).toContain("conversation:ag-1");
    expect(navigateToAgentMock).not.toHaveBeenCalled();
  });

  it("renders the projects tab with the workspace list", () => {
    setSessionStoreState([], []);

    act(() => {
      root?.render(<ConsoleShell />);
    });

    const projectsTab = container?.querySelector('[data-testid="console-tab-projects"]');
    expect(projectsTab).not.toBeNull();
    act(() => {
      projectsTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const projectsContent = container?.querySelector(
      '[data-testid="console-tab-content-workspaces"]',
    );
    expect(projectsContent).not.toBeNull();
    expect(projectsContent?.textContent).toBe("");
  });

  it("mounts the status, usage and more tabs without '开发中' copy", () => {
    setSessionStoreState([], []);

    act(() => {
      root?.render(<ConsoleShell />);
    });

    const expectedMarkers = {
      status: "status-tab",
      usage: "usage-tab",
      more: "more-tab",
    } as const;
    for (const tab of ["status", "usage", "more"] as const) {
      const tabButton = container?.querySelector(`[data-testid="console-tab-${tab}"]`);
      expect(tabButton).not.toBeNull();
      act(() => {
        tabButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });

      const tabPanel = container?.querySelector(`[data-testid="console-retained-${tab}"]`);
      expect(tabPanel).not.toBeNull();
      // Retained panels keep previously visited tabs mounted; only the active panel is visible.
      expect(tabPanel?.textContent).toBe(expectedMarkers[tab]);
      expect((tabPanel as HTMLElement | null)?.style.display).not.toBe("none");
    }
  });

  it("retains visited tab trees without rerendering them on each switch", () => {
    setSessionStoreState([], []);

    act(() => {
      root?.render(<ConsoleShell />);
    });
    const clickTab = (tab: string) => {
      act(() => {
        container
          ?.querySelector(`[data-testid="console-tab-${tab}"]`)
          ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
    };

    clickTab("status");
    clickTab("usage");
    clickTab("status");
    clickTab("more");
    clickTab("usage");

    expect(retainedTabMounts.status).toBe(1);
    expect(retainedTabMounts.usage).toBe(1);
    expect(retainedTabMounts.more).toBe(1);
    expect(retainedTabRenders.status).toBe(1);
    expect(retainedTabRenders.usage).toBe(1);
    expect(retainedTabRenders.more).toBe(1);
  });

  it("persists active tab across ConsoleShell unmount and remount", () => {
    setSessionStoreState([], []);

    // First mount
    act(() => {
      root?.render(<ConsoleShell />);
    });

    // Switch to the more tab
    const moreTab = container?.querySelector('[data-testid="console-tab-more"]');
    act(() => {
      moreTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container?.textContent).toContain("more-tab");

    // Unmount
    act(() => {
      root?.unmount();
    });
    container?.remove();

    // Remount in a new container/root (simulating screen surface close & reopen)
    const newContainer = document.createElement("div");
    document.body.appendChild(newContainer);
    const newRoot = createRoot(newContainer);

    act(() => {
      newRoot.render(<ConsoleShell />);
    });

    // Verify it remounts with the 'more' tab still active
    expect(newContainer.textContent).toContain("more-tab");
    expect(newContainer.querySelector('[data-testid="console-input-empty"]')).toBeNull();

    act(() => {
      newRoot.unmount();
    });
    newContainer.remove();
  });

  it("ends the page at the dock instead of reserving a band of its own (card R2-04)", () => {
    setSessionStoreState([], []);

    act(() => {
      root?.render(<ConsoleShell />);
    });

    // The dock measures the rail and the input frame and lays the page out above them; a strip of
    // its own would be a second reservation the dock knows nothing about.
    expect(container?.querySelector('[data-testid="console-reserved-input-area"]')).toBeNull();
  });

  it("stands the URL page in for the tab content while it is open", () => {
    setSessionStoreState([], []);
    act(() => {
      root?.render(<ConsoleShell />);
    });

    act(() => {
      useConsoleTabStore.getState().openUrlPrompt();
    });

    expect(container?.querySelector('[data-testid="console-open-url"]')).not.toBeNull();
    expect(useConsoleTabStore.getState().activeTab).toBe("input");

    act(() => {
      urlPromptMock.onClose?.();
    });
    expect(useConsoleTabStore.getState().urlPrompt).toBe(false);
  });

  it("stands the workspace picker in for the tab content while it is open", () => {
    setSessionStoreState([], []);
    act(() => {
      root?.render(<ConsoleShell />);
    });

    act(() => {
      useConsoleTabStore.getState().openNewAgentPicker();
    });

    expect(container?.querySelector('[data-testid="console-new-agent-picker"]')).not.toBeNull();
    // The tab it was entered from is untouched; the picker only replaces the content.
    expect(useConsoleTabStore.getState().activeTab).toBe("input");

    // Back leaves the picker without starting anything.
    act(() => {
      pickerMock.onClose?.();
    });
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(false);
    expect(navigateToWorkspaceMock).not.toHaveBeenCalled();
  });

  it("swaps the conversation page for the tab's own page in one commit", () => {
    setSessionStoreState([], []);
    useConsoleTabStore.getState().setActiveTab("more");
    useConsoleTabStore
      .getState()
      .openConversation({ serverId: "srv-1", workspaceId: "ws-1", agentId: "ag-1" });

    act(() => {
      root?.render(<ConsoleShell />);
    });

    const contentText = () =>
      container?.querySelector('[data-testid="console-content-area"]')?.textContent ?? null;
    expect(contentText()).toBe("conversation:ag-1");

    // THOR(smallfix-1): the device flashed black on the press that closed this page. Whatever
    // paints that frame, the content area is not the source: the commit that drops the conversation
    // already holds the tab's own page, and there is no render in between that holds neither.
    act(() => {
      useConsoleTabStore.getState().closeConversation();
    });
    expect(contentText()).toBe("more-tab");
  });

  it("opens the draft in the workspace the picker answers with and lands on 输入", () => {
    setSessionStoreState([], []);
    navigateToWorkspaceMock.mockClear();
    act(() => {
      root?.render(<ConsoleShell />);
    });
    act(() => {
      useConsoleTabStore.getState().openNewAgentPicker();
    });

    act(() => {
      pickerMock.onSelect?.({ serverId: "srv-1", workspaceId: "ws-2" });
    });

    expect(navigateToWorkspaceMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      workspaceId: "ws-2",
      target: { kind: "draft", draftId: "new" },
    });
    // The picker is gone and the editor is on the tab the first instruction is typed into.
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(false);
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
  });
});
