import { describe, expect, it } from "vitest";
import type { Agent, SessionState, WorkspaceDescriptor } from "@/stores/session-store";
import { selectConsoleReminders } from "./reminders-model";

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

    const result = selectConsoleReminders({ "srv-1": session });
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
    const result = selectConsoleReminders({ "srv-1": session });

    expect(result.reminders.map((r) => r.bucket)).toEqual(["needs_input", "failed", "attention"]);
    expect(result.reminders.map((r) => r.agentId)).toEqual(["ag-input", "ag-failed", "ag-attn"]);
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
    const result = selectConsoleReminders({ "srv-1": session });

    expect(result.totalCount).toBe(5);
    expect(result.displayReminders.length).toBe(3);
    expect(result.remainingCount).toBe(2);
  });

  it("formats 'Project · Agent' title and summary line", () => {
    const agent = createMockAgent({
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

    const session = createMockSession("srv-1", [agent], [ws]);
    const result = selectConsoleReminders({ "srv-1": session });

    expect(result.reminders[0]?.title).toBe("PaseoCore · Worker 1");
    expect(result.reminders[0]?.summary).toBe("Run deployment script");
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
    expect(selectConsoleReminders({ "srv-1": sessionActive }).totalCount).toBe(1);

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
    expect(selectConsoleReminders({ "srv-1": sessionResolved }).totalCount).toBe(0);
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
    const result = selectConsoleReminders({ "srv-1": session });
    expect(result.totalCount).toBe(0);
  });

  it("handles empty session state gracefully", () => {
    const result = selectConsoleReminders({});
    expect(result.totalCount).toBe(0);
    expect(result.displayReminders).toEqual([]);
    expect(result.remainingCount).toBe(0);
  });
});
