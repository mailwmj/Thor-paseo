/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigateToAgentMock = vi.fn();
vi.mock("@/utils/navigate-to-agent", () => ({
  navigateToAgent: (args: unknown) => navigateToAgentMock(args),
}));

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import { ConsoleTabBar } from "./console-tabbar";
import { HomeReminderRow } from "./home-reminder-row";
import { ConsoleShell } from "./console-shell";
import { useConsoleTabStore } from "./console-tab-store";
import type { ConsoleReminder } from "./reminders-model";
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
  title: "PaseoCore · Fixer",
  summary: "Waiting for npm install approval",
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
  title: "PaseoCore · Fixer",
  summary: "Build failed",
  timestamp: new Date("2026-11-08T10:00:00Z"),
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

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    useConsoleTabStore.getState().reset();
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

  it("renders 5 tabs: 首页, 工作区, 文件, 新建 agent, Git", () => {
    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });

    expect(container?.textContent).toContain("首页");
    expect(container?.textContent).toContain("工作区");
    expect(container?.textContent).toContain("文件");
    expect(container?.textContent).toContain("新建 agent");
    expect(container?.textContent).toContain("Git");
  });

  it("shows badge on 首页 when alertCount > 0, hides when 0", () => {
    act(() => {
      root?.render(<ConsoleTabBar alertCount={3} />);
    });
    expect(container?.querySelector('[data-testid="tab-home-badge"]')).not.toBeNull();
    expect(container?.querySelector('[data-testid="tab-home-badge"]')?.textContent).toBe("3");

    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });
    expect(container?.querySelector('[data-testid="tab-home-badge"]')).toBeNull();
  });

  it("switches active tab on click", () => {
    act(() => {
      root?.render(<ConsoleTabBar alertCount={0} />);
    });

    const gitTab = container?.querySelector('[data-testid="console-tab-git"]');
    expect(gitTab).not.toBeNull();

    act(() => {
      gitTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(useConsoleTabStore.getState().activeTab).toBe("git");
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

  it("renders status dot, title, and summary", () => {
    act(() => {
      root?.render(<HomeReminderRow reminder={TEST_REMINDER_INPUT} />);
    });

    expect(container?.textContent).toContain("PaseoCore · Fixer");
    expect(container?.textContent).toContain("Waiting for npm install approval");
    expect(container?.querySelector('[data-testid="reminder-dot-needs_input"]')).not.toBeNull();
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
});

describe("ConsoleShell", () => {
  let root: Root | null = null;
  let container: HTMLElement | null = null;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    useConsoleTabStore.getState().reset();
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

  it("renders reminders list, limits to 3 and shows +N badge", () => {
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
      root?.render(<ConsoleShell forcedActiveTab="home" />);
    });

    expect(container?.textContent).toContain("PaseoCore · Agent 1");
    expect(container?.textContent).toContain("PaseoCore · Agent 2");
    expect(container?.textContent).toContain("PaseoCore · Agent 3");
    // 4th agent is beyond max 3, so remainingCount is 1 -> badge shows "+1"
    expect(container?.textContent).not.toContain("PaseoCore · Agent 4");
    expect(container?.querySelector('[data-testid="more-reminders-badge"]')).not.toBeNull();
    expect(container?.querySelector('[data-testid="more-reminders-badge"]')?.textContent).toContain(
      "+1",
    );
  });

  it("renders empty view with no placeholder text when no reminders exist", () => {
    setSessionStoreState([], []);

    act(() => {
      root?.render(<ConsoleShell forcedActiveTab="home" />);
    });

    expect(container?.querySelector('[data-testid="home-empty-container"]')).not.toBeNull();
    // Must NOT contain placeholder text such as "暂无待办提醒" or "No alerts"
    expect(container?.textContent).not.toContain("暂无");
    expect(container?.textContent).not.toContain("No alerts");
    expect(container?.textContent).not.toContain("空");
  });

  it("renders empty view without '开发中' copy on non-home tabs", () => {
    setSessionStoreState([], []);

    for (const tab of ["workspaces", "files", "new_agent", "git"] as const) {
      act(() => {
        root?.render(<ConsoleShell forcedActiveTab={tab} />);
      });

      expect(container?.querySelector(`[data-testid="console-tab-content-${tab}"]`)).not.toBeNull();
      expect(container?.textContent).not.toContain("开发中");
      expect(container?.textContent).not.toContain("under development");
      expect(container?.textContent).not.toContain("coming soon");
    }
  });

  it("reserves fixed empty input area at bottom without placeholder text", () => {
    setSessionStoreState([], []);

    act(() => {
      root?.render(<ConsoleShell forcedActiveTab="home" />);
    });

    const reservedArea = container?.querySelector('[data-testid="console-reserved-input-area"]');
    expect(reservedArea).not.toBeNull();
    expect(reservedArea?.textContent).toBe("");
  });
});
