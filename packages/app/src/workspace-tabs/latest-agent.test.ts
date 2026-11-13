import { beforeEach, describe, expect, it } from "vitest";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { useSessionStore, type Agent } from "@/stores/session-store";
import { latestTopLevelAgentId } from "./latest-agent";

const SERVER_ID = "host";
const WORKSPACE_ID = "ws-1";

function agent(
  id: string,
  overrides: Partial<Pick<Agent, "workspaceId" | "parentAgentId" | "archivedAt" | "background">> &
    Pick<Agent, "lastActivityAt">,
): [string, Agent] {
  const timestamp = overrides.lastActivityAt;
  return [
    id,
    {
      serverId: SERVER_ID,
      id,
      provider: "codex",
      status: "idle",
      turn: { phase: "idle", cancellationRequestId: null },
      createdAt: timestamp,
      updatedAt: timestamp,
      lastUserMessageAt: null,
      lastActivityAt: timestamp,
      capabilities: {
        supportsStreaming: true,
        supportsSessionPersistence: true,
        supportsDynamicModes: true,
        supportsMcpServers: true,
        supportsReasoningStream: true,
        supportsToolInvocations: true,
      },
      currentModeId: null,
      availableModes: [],
      pendingPermissions: [],
      persistence: null,
      runtimeInfo: undefined,
      lastUsage: undefined,
      lastError: null,
      title: id,
      cwd: "/repo",
      model: null,
      features: undefined,
      thinkingOptionId: null,
      requiresAttention: false,
      attentionReason: null,
      attentionTimestamp: null,
      archivedAt: overrides.archivedAt ?? null,
      background: overrides.background,
      workspaceId: overrides.workspaceId ?? WORKSPACE_ID,
      parentAgentId: overrides.parentAgentId ?? null,
      labels: {},
    } as Agent,
  ];
}

function seed(entries: Array<[string, Agent]>): void {
  useSessionStore.getState().initializeSession(SERVER_ID, null as unknown as DaemonClient);
  useSessionStore.getState().setAgents(SERVER_ID, new Map(entries));
}

describe("latestTopLevelAgentId", () => {
  beforeEach(() => {
    useSessionStore.setState({ agentLastActivity: new Map() });
  });

  it("picks the workspace's most recently active top-level agent", () => {
    seed([
      agent("older", { lastActivityAt: new Date("2026-04-21T10:00:00.000Z") }),
      agent("newest", { lastActivityAt: new Date("2026-04-21T12:00:00.000Z") }),
      agent("middle", { lastActivityAt: new Date("2026-04-21T11:00:00.000Z") }),
    ]);

    expect(latestTopLevelAgentId(`${SERVER_ID}:${WORKSPACE_ID}`)).toBe("newest");
  });

  it("ignores other workspaces, child agents, archived and background agents", () => {
    seed([
      agent("wanted", { lastActivityAt: new Date("2026-04-21T10:00:00.000Z") }),
      agent("elsewhere", {
        workspaceId: "ws-2",
        lastActivityAt: new Date("2026-04-21T13:00:00.000Z"),
      }),
      agent("child", {
        parentAgentId: "wanted",
        lastActivityAt: new Date("2026-04-21T14:00:00.000Z"),
      }),
      agent("archived", {
        archivedAt: new Date("2026-04-21T09:00:00.000Z"),
        lastActivityAt: new Date("2026-04-21T15:00:00.000Z"),
      }),
      agent("background", {
        background: true,
        lastActivityAt: new Date("2026-04-21T16:00:00.000Z"),
      }),
    ]);

    expect(latestTopLevelAgentId(`${SERVER_ID}:${WORKSPACE_ID}`)).toBe("wanted");
  });

  it("stays null without an agent to bind, so the lower editor stays disabled", () => {
    seed([]);
    expect(latestTopLevelAgentId(`${SERVER_ID}:${WORKSPACE_ID}`)).toBeNull();
    expect(latestTopLevelAgentId("host")).toBeNull();
    expect(latestTopLevelAgentId(null)).toBeNull();
  });
});
