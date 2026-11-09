import type { Agent, SessionState, WorkspaceDescriptor } from "@/stores/session-store";

/** Test fixtures for the lower conversation: the store shapes it reads, nothing else. */

export function createAgentFixture(overrides: Partial<Agent> = {}): Agent {
  return {
    serverId: "srv-1",
    id: "ag-1",
    provider: "claude",
    status: "idle",
    turn: { phase: "idle", cancellationRequestId: null },
    createdAt: new Date("2026-11-09T00:00:00Z"),
    updatedAt: new Date("2026-11-09T10:00:00Z"),
    lastUserMessageAt: null,
    lastActivityAt: new Date("2026-11-09T10:00:00Z"),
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
    title: "Fixer",
    cwd: "/workspace",
    workspaceId: "ws-1",
    labels: {},
    parentAgentId: null,
    ...overrides,
  };
}

export function createWorkspaceFixture(
  overrides: Partial<WorkspaceDescriptor> = {},
): WorkspaceDescriptor {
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

export function createSessionFixture(
  input: {
    agents?: Agent[];
    workspaces?: WorkspaceDescriptor[];
    streamTail?: SessionState["agentStreamTail"];
  } = {},
): SessionState {
  const agents = input.agents ?? [createAgentFixture()];
  const workspaces = input.workspaces ?? [createWorkspaceFixture()];
  const agentMap = new Map(agents.map((agent) => [agent.id, agent]));
  const workspaceMap = new Map(workspaces.map((workspace) => [workspace.id, workspace]));

  return {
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
    agentStreamTail: input.streamTail ?? new Map(),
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
    workspaceAgentActivity: buildWorkspaceActivityFixture(agents),
    agentDetails: agentMap,
    workspaces: workspaceMap,
    projects: new Map(),
    restoringWorkspaces: new Map(),
    pendingPermissions: new Map(),
    fileExplorer: new Map(),
    queuedMessages: new Map(),
  } as SessionState;
}

/** The sidebar's own workspace → agent index, for the first top-level agent of each workspace. */
function buildWorkspaceActivityFixture(agents: Agent[]): SessionState["workspaceAgentActivity"] {
  const activity: SessionState["workspaceAgentActivity"] = new Map();
  for (const agent of agents) {
    if (!agent.workspaceId || activity.has(agent.workspaceId)) continue;
    activity.set(agent.workspaceId, { agentId: agent.id, status: "done", enteredAt: null });
  }
  return activity;
}

export function streamMessages(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    kind: "assistant_message" as const,
    id: `m-${index}`,
    text: `message ${index}`,
    timestamp: new Date("2026-11-09T10:00:00Z"),
  }));
}
