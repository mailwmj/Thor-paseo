import { describe, expect, it } from "vitest";
import type { TFunction } from "i18next";
import {
  useSessionStore,
  type Agent,
  type SessionState,
  type WorkspaceDescriptor,
} from "@/stores/session-store";
import {
  countConsoleReminders,
  nextConsoleReminder,
  selectConsoleReminders,
  consoleAlertTone,
  type ConsoleReminder,
} from "./reminders-model";

const mockT = ((key: string) => {
  const table: Record<string, string> = {
    "agentList.fallbackTitle": "新会话",
    "sidebar.statusBucket.needsInput": "需要输入",
    "sidebar.statusBucket.failed": "失败",
    "sidebar.statusBucket.readyToReview": "待查看",
  };
  return table[key] ?? key;
}) as unknown as TFunction;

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

function createMockSession(
  serverId: string,
  agents: Agent[],
  workspaces: WorkspaceDescriptor[] = [],
): SessionState {
  const agentMap = new Map<string, Agent>();
  for (const ag of agents) {
    agentMap.set(ag.id, ag);
  }
  const wsMap = new Map<string, WorkspaceDescriptor>();
  for (const ws of workspaces) {
    wsMap.set(ws.id, ws);
  }

  return {
    serverId,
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
    pendingPermissions: new Map(
      agents.flatMap((agent) =>
        agent.pendingPermissions.map((request) => {
          const key = `${agent.id}:${request.id}`;
          return [key, { key, agentId: agent.id, request }] as const;
        }),
      ),
    ),
    fileExplorer: new Map(),
    queuedMessages: new Map(),
  };
}

describe("selectConsoleReminders", () => {
  const ws = createMockWorkspace({ id: "ws-1", projectDisplayName: "PaseoCore" });

  it("filters only needs_input, failed, and attention buckets, ignoring running and done", () => {
    const agentNeedsInput = createMockAgent({
      id: "ag-input",
      workspaceId: "ws-1",
      status: "running",
      pendingPermissions: [
        {
          id: "perm-1",
          name: "bash",
          kind: "tool",
          title: "Run npm test",
          provider: "claude",
        },
      ],
    });

    const agentFailed = createMockAgent({
      id: "ag-failed",
      workspaceId: "ws-1",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
      lastError: "Command timed out",
    });

    const agentAttention = createMockAgent({
      id: "ag-attn",
      workspaceId: "ws-1",
      status: "idle",
      requiresAttention: true,
      attentionReason: "finished",
    });

    const agentRunning = createMockAgent({
      id: "ag-running",
      workspaceId: "ws-1",
      status: "running",
    });

    const agentDone = createMockAgent({
      id: "ag-done",
      workspaceId: "ws-1",
      status: "idle",
      requiresAttention: false,
    });

    const session = createMockSession(
      "srv-1",
      [agentNeedsInput, agentFailed, agentAttention, agentRunning, agentDone],
      [ws],
    );

    const result = selectConsoleReminders({ "srv-1": session }, mockT);
    expect(result.totalCount).toBe(3);
    const agentIds = result.reminders.map((r) => r.agentId);
    expect(agentIds).toContain("ag-input");
    expect(agentIds).toContain("ag-failed");
    expect(agentIds).toContain("ag-attn");
    expect(agentIds).not.toContain("ag-running");
    expect(agentIds).not.toContain("ag-done");
  });

  it("sorts by bucket priority: needs_input -> failed -> attention", () => {
    const agentAttn = createMockAgent({
      id: "ag-attn",
      workspaceId: "ws-1",
      status: "idle",
      requiresAttention: true,
      attentionReason: "finished",
      updatedAt: new Date("2026-11-08T12:00:00Z"),
    });

    const agentFailed = createMockAgent({
      id: "ag-failed",
      workspaceId: "ws-1",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
      lastError: "Build failed",
      updatedAt: new Date("2026-11-08T11:00:00Z"),
    });

    const agentInput = createMockAgent({
      id: "ag-input",
      workspaceId: "ws-1",
      status: "running",
      attentionReason: "permission",
      pendingPermissions: [
        {
          id: "p1",
          name: "write",
          kind: "tool",
          title: "Write file",
          provider: "claude",
        },
      ],
      updatedAt: new Date("2026-11-08T10:00:00Z"),
    });

    const session = createMockSession("srv-1", [agentAttn, agentFailed, agentInput], [ws]);
    const result = selectConsoleReminders({ "srv-1": session }, mockT);

    expect(result.reminders.map((r) => r.bucket)).toEqual(["needs_input", "failed", "attention"]);
    expect(result.reminders.map((r) => r.agentId)).toEqual(["ag-input", "ag-failed", "ag-attn"]);
  });

  it("sorts by timestamp descending within the same bucket", () => {
    const olderFailed = createMockAgent({
      id: "ag-failed-older",
      title: "Older Failure",
      workspaceId: "ws-1",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
      attentionTimestamp: new Date("2026-11-08T10:00:00Z"),
    });

    const newerFailed = createMockAgent({
      id: "ag-failed-newer",
      title: "Newer Failure",
      workspaceId: "ws-1",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
      attentionTimestamp: new Date("2026-11-08T12:00:00Z"),
    });

    const session = createMockSession("srv-1", [olderFailed, newerFailed], [ws]);
    const result = selectConsoleReminders({ "srv-1": session }, mockT);

    expect(result.reminders.map((r) => r.agentId)).toEqual(["ag-failed-newer", "ag-failed-older"]);
  });

  it("aggregates reminders across multiple connected hosts/servers", () => {
    const ws1 = createMockWorkspace({ id: "ws-1", projectDisplayName: "Repo1" });
    const ws2 = createMockWorkspace({ id: "ws-2", projectDisplayName: "Repo2" });

    const agentSrv1 = createMockAgent({
      serverId: "srv-1",
      id: "ag-srv1",
      workspaceId: "ws-1",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
    });

    const agentSrv2 = createMockAgent({
      serverId: "srv-2",
      id: "ag-srv2",
      workspaceId: "ws-2",
      status: "running",
      pendingPermissions: [
        { id: "p1", name: "bash", kind: "tool", title: "Run cmd", provider: "claude" },
      ],
    });

    const session1 = createMockSession("srv-1", [agentSrv1], [ws1]);
    const session2 = createMockSession("srv-2", [agentSrv2], [ws2]);

    const result = selectConsoleReminders({ "srv-1": session1, "srv-2": session2 }, mockT);
    expect(result.totalCount).toBe(2);
    // needs_input on srv2 comes first, then failed on srv1
    expect(result.reminders[0]?.serverId).toBe("srv-2");
    expect(result.reminders[0]?.agentId).toBe("ag-srv2");
    expect(result.reminders[1]?.serverId).toBe("srv-1");
    expect(result.reminders[1]?.agentId).toBe("ag-srv1");
  });

  it("limits displayReminders to max 3 and sets remainingCount for +N", () => {
    const agents: Agent[] = [];
    for (let i = 1; i <= 5; i++) {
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

    const session = createMockSession("srv-1", agents, [ws]);
    const result = selectConsoleReminders({ "srv-1": session }, mockT);

    expect(result.totalCount).toBe(5);
    expect(result.displayReminders.length).toBe(3);
    expect(result.remainingCount).toBe(2);
  });

  it("carries the agent title and the project separately, with fallbackTitle for untitled agents", () => {
    const agentWithTitle = createMockAgent({
      id: "ag-1",
      title: "Worker 1",
      workspaceId: "ws-1",
      status: "running",
      pendingPermissions: [
        {
          id: "p1",
          name: "bash",
          kind: "tool",
          title: "Run deployment script",
          provider: "claude",
        },
      ],
    });

    const agentWithoutTitle = createMockAgent({
      id: "ag-untitled-12345678",
      title: null,
      workspaceId: "ws-1",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
    });

    const session = createMockSession("srv-1", [agentWithTitle, agentWithoutTitle], [ws]);
    const result = selectConsoleReminders({ "srv-1": session }, mockT);

    // The row prints the agent name on its first line and the project on the second, so the two
    // never repeat each other.
    expect(result.reminders[0]?.agentName).toBe("Worker 1");
    expect(result.reminders[0]?.projectName).toBe("PaseoCore");

    // Untitled agent must use fallbackTitle ("新会话"), not UUID slice
    expect(result.reminders[1]?.agentName).toBe("新会话");
    expect(result.reminders[1]?.agentName).not.toContain("ag-untit");
  });

  it("carries the agent's workspace in the sidebar row's own shape, for the row's menu", () => {
    const agent = createMockAgent({
      id: "ag-1",
      workspaceId: "ws-1",
      status: "idle",
      requiresAttention: true,
      attentionReason: "finished",
    });
    const session = createMockSession("srv-1", [agent], [ws]);
    const result = selectConsoleReminders({ "srv-1": session }, mockT);

    // THOR(ux-11 C): the row opens the sidebar's workspace menu, so it needs the same entry the
    // sidebar row is built from — not a second description of the workspace written here.
    expect(result.reminders[0]?.workspaceEntry?.workspaceKey).toBe("srv-1:ws-1");
    expect(result.reminders[0]?.workspaceEntry?.workspaceDirectory).toBe(ws.workspaceDirectory);
  });

  it("has no workspace entry when the host knows no workspace for the agent", () => {
    const agent = createMockAgent({
      id: "ag-1",
      workspaceId: "ws-unknown",
      status: "idle",
      requiresAttention: true,
      attentionReason: "finished",
    });
    const session = createMockSession("srv-1", [agent], [ws]);
    const result = selectConsoleReminders({ "srv-1": session }, mockT);

    expect(result.reminders[0]?.workspaceEntry).toBeNull();
  });

  it("tells a question apart from a tool approval", () => {
    const questionAgent = createMockAgent({
      id: "ag-question",
      workspaceId: "ws-1",
      status: "running",
      pendingPermissions: [
        {
          id: "p1",
          name: "ask_user_question",
          kind: "question",
          title: "Which rounding should I use?",
          provider: "claude",
        },
      ],
    });
    const approvalAgent = createMockAgent({
      id: "ag-approval",
      workspaceId: "ws-1",
      status: "running",
      pendingPermissions: [
        { id: "p2", name: "bash", kind: "tool", title: "Run npm test", provider: "claude" },
      ],
    });

    const session = createMockSession("srv-1", [questionAgent, approvalAgent], [ws]);
    const result = selectConsoleReminders({ "srv-1": session }, mockT);
    const byAgentId = new Map(result.reminders.map((reminder) => [reminder.agentId, reminder]));

    expect(byAgentId.get("ag-question")?.needsInputKind).toBe("question");
    expect(byAgentId.get("ag-approval")?.needsInputKind).toBe("approval");
  });

  it("matches sidebar project name precedence (customName ?? displayName ?? fallback)", () => {
    const wsCustom = createMockWorkspace({
      id: "ws-custom",
      projectId: "/home/user/code/custom-repo",
      projectCustomName: "MyCustomAlias",
      projectDisplayName: "OriginalDisplay",
    });

    const wsDisplayOnly = createMockWorkspace({
      id: "ws-display",
      projectId: "/home/user/code/display-repo",
      projectCustomName: null,
      projectDisplayName: "DisplayRepo",
    });

    const wsFallback = createMockWorkspace({
      id: "ws-fallback",
      projectId: "/home/user/code/my-project",
      projectCustomName: null,
      projectDisplayName: undefined as unknown as string,
    });

    const agent1 = createMockAgent({
      id: "ag-1",
      workspaceId: "ws-custom",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
    });
    const agent2 = createMockAgent({
      id: "ag-2",
      workspaceId: "ws-display",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
    });
    const agent3 = createMockAgent({
      id: "ag-3",
      workspaceId: "ws-fallback",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
    });

    const session = createMockSession(
      "srv-1",
      [agent1, agent2, agent3],
      [wsCustom, wsDisplayOnly, wsFallback],
    );

    const result = selectConsoleReminders({ "srv-1": session }, mockT);
    const projectNames = result.reminders.map((r) => r.projectName);

    expect(projectNames).toContain("MyCustomAlias");
    expect(projectNames).toContain("DisplayRepo");
    expect(projectNames).toContain("my-project");
  });

  it("disappears from reminders when state changes (e.g. permission answered, attention read)", () => {
    const agent = createMockAgent({
      id: "ag-1",
      workspaceId: "ws-1",
      status: "running",
      pendingPermissions: [
        {
          id: "p1",
          name: "bash",
          kind: "tool",
          title: "Run command",
          provider: "claude",
        },
      ],
    });

    const sessionActive = createMockSession("srv-1", [agent], [ws]);
    expect(selectConsoleReminders({ "srv-1": sessionActive }, mockT).totalCount).toBe(1);

    // Permission answered -> pendingPermissions cleared and attentionReason null
    const agentResolved = createMockAgent({
      id: "ag-1",
      workspaceId: "ws-1",
      status: "running",
      pendingPermissions: [],
      requiresAttention: false,
      attentionReason: null,
    });

    const sessionResolved = createMockSession("srv-1", [agentResolved], [ws]);
    expect(selectConsoleReminders({ "srv-1": sessionResolved }, mockT).totalCount).toBe(0);
  });

  it("ignores archived and background agents", () => {
    const archivedAgent = createMockAgent({
      id: "ag-archived",
      workspaceId: "ws-1",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
      archivedAt: new Date("2026-11-08T09:00:00Z"),
    });

    const backgroundAgent = createMockAgent({
      id: "ag-bg",
      workspaceId: "ws-1",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
      background: true,
    });

    const session = createMockSession("srv-1", [archivedAgent, backgroundAgent], [ws]);
    const result = selectConsoleReminders({ "srv-1": session }, mockT);
    expect(result.totalCount).toBe(0);
  });

  it("handles empty session state gracefully", () => {
    const result = selectConsoleReminders({}, mockT);
    expect(result.totalCount).toBe(0);
    expect(result.displayReminders).toEqual([]);
    expect(result.remainingCount).toBe(0);
  });

  it("performance: streaming chunk updates to session do NOT change agents or workspaces identity", () => {
    const agent = createMockAgent({
      id: "ag-1",
      workspaceId: "ws-1",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
    });

    const session = createMockSession("srv-1", [agent], [ws]);
    useSessionStore.setState({
      sessions: {
        "srv-1": session,
      },
    });

    const initialSession = useSessionStore.getState().sessions["srv-1"]!;
    const initialAgents = initialSession.agents;
    const initialWorkspaces = initialSession.workspaces;

    // Simulate streaming chunks arriving via setAgentStreamTail
    useSessionStore.getState().setAgentStreamTail("srv-1", (prev) => {
      const next = new Map(prev);
      next.set("ag-1", []);
      return next;
    });

    const updatedSession = useSessionStore.getState().sessions["srv-1"]!;

    // The session object changed identity because of agentStreamTail...
    expect(updatedSession).not.toBe(initialSession);
    // ...BUT agents and workspaces references remained strictly identical
    expect(updatedSession.agents).toBe(initialAgents);
    expect(updatedSession.workspaces).toBe(initialWorkspaces);
  });
});

describe("consoleAlertTone", () => {
  function reminder(bucket: ConsoleReminder["bucket"]): ConsoleReminder {
    return {
      id: `srv:${bucket}`,
      serverId: "srv",
      agentId: bucket,
      bucket,
      projectName: "ledger-core",
      agentName: "agent",
      needsInputKind: bucket === "needs_input" ? "approval" : null,
      timestamp: null,
    };
  }

  it("stays neutral when nothing is waiting on the user", () => {
    expect(consoleAlertTone([])).toBe("muted");
    expect(consoleAlertTone([reminder("attention"), reminder("attention")])).toBe("muted");
  });

  it("turns amber for a question or an approval", () => {
    expect(consoleAlertTone([reminder("attention"), reminder("needs_input")])).toBe("warning");
  });

  it("turns amber for a failure too", () => {
    expect(consoleAlertTone([reminder("attention"), reminder("failed")])).toBe("warning");
  });
});

describe("stepping through the reminders with L2/R2 (P2-33)", () => {
  function reminder(agentId: string, serverId = "srv-1"): ConsoleReminder {
    return {
      id: `${serverId}:${agentId}`,
      serverId,
      agentId,
      bucket: "needs_input",
      projectName: "ledger-core",
      agentName: agentId,
      needsInputKind: "approval",
      timestamp: null,
    };
  }

  const first = reminder("ag-1");
  const second = reminder("ag-2");
  const third = reminder("ag-3");

  it("has nothing to step to when no agent needs a person", () => {
    expect(nextConsoleReminder({ reminders: [], current: null, delta: 1 })).toBeNull();
    expect(nextConsoleReminder({ reminders: [], current: null, delta: -1 })).toBeNull();
  });

  it("starts at the near end when the page is not showing a reminder", () => {
    expect(nextConsoleReminder({ reminders: [first, second], current: null, delta: 1 })).toBe(
      first,
    );
    expect(nextConsoleReminder({ reminders: [first, second], current: null, delta: -1 })).toBe(
      second,
    );
  });

  it("steps one reminder at a time, wrapping at both ends", () => {
    const reminders = [first, second, third];
    expect(nextConsoleReminder({ reminders, current: first, delta: 1 })).toBe(second);
    expect(nextConsoleReminder({ reminders, current: third, delta: 1 })).toBe(first);
    expect(nextConsoleReminder({ reminders, current: first, delta: -1 })).toBe(third);
    expect(nextConsoleReminder({ reminders, current: second, delta: -1 })).toBe(first);
    // A list of one wraps onto the reminder it started from; the step is still one step.
    expect(nextConsoleReminder({ reminders: [first], current: first, delta: 1 })).toBe(first);
  });

  it("starts from the near end for an agent the list no longer holds", () => {
    // The one it was showing was answered while the pad was idle.
    const gone = reminder("ag-gone");
    expect(nextConsoleReminder({ reminders: [first, second], current: gone, delta: 1 })).toBe(
      first,
    );
    expect(nextConsoleReminder({ reminders: [first, second], current: gone, delta: -1 })).toBe(
      second,
    );
  });

  it("does not mistake the same agent on another server for the current one", () => {
    const otherServer = reminder("ag-1", "srv-2");
    expect(nextConsoleReminder({ reminders: [first, otherServer], current: first, delta: 1 })).toBe(
      otherServer,
    );
  });
});

describe("countConsoleReminders", () => {
  it("counts what selectConsoleReminders lists, without needing a translator", () => {
    const needsInput = createMockAgent({
      id: "ag-input",
      workspaceId: "ws-1",
      status: "running",
      pendingPermissions: [
        { id: "perm-1", name: "bash", kind: "tool", title: "Run npm test", provider: "claude" },
      ],
    });
    const running = createMockAgent({ id: "ag-running", workspaceId: "ws-1", status: "running" });
    const session = createMockSession("srv-1", [needsInput, running]);

    const result = selectConsoleReminders({ "srv-1": session }, mockT);
    expect(result.totalCount).toBe(1);
    expect(countConsoleReminders({ "srv-1": session })).toBe(result.totalCount);
  });

  it("is zero for a server with nothing to handle", () => {
    const session = createMockSession("srv-1", [
      createMockAgent({ id: "ag-running", status: "running" }),
    ]);
    expect(countConsoleReminders({ "srv-1": session })).toBe(0);
    expect(countConsoleReminders({})).toBe(0);
  });
});
