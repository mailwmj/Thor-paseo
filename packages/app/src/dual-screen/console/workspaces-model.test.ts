import { describe, expect, it } from "vitest";
import type { TFunction } from "i18next";
import { parentAddressLabels } from "@getpaseo/protocol/agent-labels";
import type { Agent, WorkspaceDescriptor } from "@/stores/session-store";
import { TURN_LIVENESS_IDLE } from "@/timeline/turn-liveness";
import { DRAFT_CAPABILITIES } from "@/composer/draft/timeline";
import {
  selectConsoleWorkspacesModel,
  deriveConsoleFocusedTarget,
  isSubagentRowFocused,
  type ConsoleWorkspacesInput,
} from "./workspaces-model";

// Status group labels are not rendered here; the model only needs a callable `t`.
const t = ((key: string) => key) as TFunction;

function createMockAgent(overrides: Partial<Agent> & { id: string }): Agent {
  return {
    serverId: "server-1",
    workspaceId: "ws-1",
    provider: "claude",
    title: `Agent ${overrides.id}`,
    status: "idle",
    turn: TURN_LIVENESS_IDLE,
    archivedAt: null,
    background: false,
    requiresAttention: false,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    lastUserMessageAt: null,
    lastActivityAt: new Date("2026-01-01T00:00:00Z"),
    capabilities: DRAFT_CAPABILITIES,
    currentModeId: null,
    availableModes: [],
    cwd: overrides.cwd ?? "/repo/ws/1",
    model: overrides.model ?? null,
    parentAgentId: overrides.parentAgentId ?? null,
    labels: overrides.labels ?? {},
    pendingPermissions: overrides.pendingPermissions ?? [],
    persistence: overrides.persistence ?? null,
    ...overrides,
  };
}

function createMockWorkspace(
  overrides: Partial<WorkspaceDescriptor> & { id: string },
): WorkspaceDescriptor {
  return {
    name: overrides.id,
    projectId: "project-1",
    projectDisplayName: "Project Alpha",
    projectRootPath: `/repo/project-1`,
    workspaceDirectory: `/repo/ws/${overrides.id}`,
    projectKind: "git",
    workspaceKind: "local_checkout",
    status: "done",
    statusEnteredAt: null,
    archivingAt: null,
    diffStat: null,
    scripts: [],
    createdAt: overrides.createdAt ?? null,
    lastUserMessageAt: overrides.lastUserMessageAt ?? null,
    ...overrides,
  };
}

describe("workspaces-model", () => {
  it("groups all projects -> workspaces -> agents", () => {
    const ws1 = createMockWorkspace({
      id: "ws-1",
      name: "main",
      projectId: "p1",
      projectDisplayName: "Paseo",
      status: "running",
    });
    const ws2 = createMockWorkspace({
      id: "ws-2",
      name: "feature",
      projectId: "p1",
      projectDisplayName: "Paseo",
      status: "done",
    });
    const ws3 = createMockWorkspace({
      id: "ws-3",
      name: "main",
      projectId: "p2",
      projectDisplayName: "Backend",
      status: "failed",
    });

    const agent1 = createMockAgent({ id: "ag-1", workspaceId: "ws-1", status: "running" });
    const agent2 = createMockAgent({ id: "ag-2", workspaceId: "ws-2", status: "idle" });
    const agent3 = createMockAgent({
      id: "ag-3",
      workspaceId: "ws-3",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
    });

    const input: ConsoleWorkspacesInput = {
      agents: {
        "server-1": new Map([
          ["ag-1", agent1],
          ["ag-2", agent2],
          ["ag-3", agent3],
        ]),
      },
      workspaces: {
        "server-1": new Map([
          ["ws-1", ws1],
          ["ws-2", ws2],
          ["ws-3", ws3],
        ]),
      },
      visibleSelection: { serverId: "server-1", workspaceId: "ws-1" },
      focusedTarget: {
        kind: "agent",
        serverId: "server-1",
        workspaceId: "ws-1",
        agentId: "ag-1",
      },
      t,
    };

    const model = selectConsoleWorkspacesModel(input);

    expect(model.projects.length).toBe(2);
    // Backend has failed workspace -> needs handling first!
    expect(model.projects[0].displayName).toBe("Backend");
    expect(model.projects[1].displayName).toBe("Paseo");

    const paseo = model.projects[1];
    expect(paseo.workspaces.length).toBe(2);
    // ws-1 has running status -> ranks before idle ws-2
    expect(paseo.workspaces[0].workspaceId).toBe("ws-1");
    expect(paseo.workspaces[0].isSelected).toBe(true);
    expect(paseo.workspaces[0].agents[0].isActive).toBe(true);
  });

  it("respects custom project name priority over default display name", () => {
    const wsCustom = createMockWorkspace({
      id: "ws-custom",
      projectId: "p-custom",
      projectCustomName: "My Custom Project",
      projectDisplayName: "Default Alpha",
    });

    const input: ConsoleWorkspacesInput = {
      agents: { "server-1": new Map() },
      workspaces: { "server-1": new Map([["ws-custom", wsCustom]]) },
      visibleSelection: null,
      focusedTarget: null,
      t,
    };

    const model = selectConsoleWorkspacesModel(input);
    expect(model.projects[0].displayName).toBe("My Custom Project");
  });

  it("sorts agents by STATUS_BUCKET_ORDER: needs_input -> failed -> attention -> running -> done", () => {
    const ws = createMockWorkspace({ id: "ws-1", projectId: "p1" });

    const agDone = createMockAgent({ id: "done-1", workspaceId: "ws-1", status: "idle" });
    const agRunning = createMockAgent({ id: "run-1", workspaceId: "ws-1", status: "running" });
    const agAttention = createMockAgent({
      id: "att-1",
      workspaceId: "ws-1",
      status: "idle",
      requiresAttention: true,
      attentionReason: "finished",
    });
    const agFailed = createMockAgent({
      id: "fail-1",
      workspaceId: "ws-1",
      status: "error",
      requiresAttention: true,
      attentionReason: "error",
    });
    const agNeedsInput = createMockAgent({
      id: "input-1",
      workspaceId: "ws-1",
      status: "idle",
      pendingPermissions: [
        { id: "perm-1", provider: "claude", name: "perm-1", kind: "tool", title: "Allow terminal" },
      ],
    });

    const input: ConsoleWorkspacesInput = {
      agents: {
        "server-1": new Map([
          ["done-1", agDone],
          ["run-1", agRunning],
          ["att-1", agAttention],
          ["fail-1", agFailed],
          ["input-1", agNeedsInput],
        ]),
      },
      workspaces: {
        "server-1": new Map([["ws-1", ws]]),
      },
      visibleSelection: null,
      focusedTarget: null,
      t,
    };

    const model = selectConsoleWorkspacesModel(input);
    const agents = model.projects[0].workspaces[0].agents;

    expect(agents.map((a) => a.agent.id)).toEqual([
      "input-1",
      "fail-1",
      "att-1",
      "run-1",
      "done-1",
    ]);
  });

  it("excludes archived and background agents from workspace agent list", () => {
    const ws = createMockWorkspace({ id: "ws-1", projectId: "p1" });
    const normal = createMockAgent({ id: "ag-normal", workspaceId: "ws-1" });
    const archived = createMockAgent({
      id: "ag-archived",
      workspaceId: "ws-1",
      archivedAt: new Date("2026-01-01T00:00:00Z"),
    });
    const bg = createMockAgent({ id: "ag-bg", workspaceId: "ws-1", background: true });

    const input: ConsoleWorkspacesInput = {
      agents: {
        "server-1": new Map([
          ["ag-normal", normal],
          ["ag-archived", archived],
          ["ag-bg", bg],
        ]),
      },
      workspaces: {
        "server-1": new Map([["ws-1", ws]]),
      },
      visibleSelection: null,
      focusedTarget: null,
      t,
    };

    const model = selectConsoleWorkspacesModel(input);
    const agentIds = model.projects[0].workspaces[0].agents.map((a) => a.agent.id);
    expect(agentIds).toEqual(["ag-normal"]);
  });

  it("derives upper screen visible workspace and active agent highlighting", () => {
    const ws1 = createMockWorkspace({ id: "ws-1", projectId: "p1" });
    const ws2 = createMockWorkspace({ id: "ws-2", projectId: "p1" });
    const ag1 = createMockAgent({ id: "ag-1", workspaceId: "ws-1" });
    const ag2 = createMockAgent({ id: "ag-2", workspaceId: "ws-1" });

    const input: ConsoleWorkspacesInput = {
      agents: {
        "server-1": new Map([
          ["ag-1", ag1],
          ["ag-2", ag2],
        ]),
      },
      workspaces: {
        "server-1": new Map([
          ["ws-1", ws1],
          ["ws-2", ws2],
        ]),
      },
      visibleSelection: { serverId: "server-1", workspaceId: "ws-1" },
      focusedTarget: {
        kind: "agent",
        serverId: "server-1",
        workspaceId: "ws-1",
        agentId: "ag-2",
      },
      t,
    };

    const model = selectConsoleWorkspacesModel(input);
    const wsEntries = model.projects[0].workspaces;

    const w1 = wsEntries.find((w) => w.workspaceId === "ws-1")!;
    const w2 = wsEntries.find((w) => w.workspaceId === "ws-2")!;

    expect(w1.isSelected).toBe(true);
    expect(w2.isSelected).toBe(false);

    expect(w1.agents.find((a) => a.agent.id === "ag-1")!.isActive).toBe(false);
    expect(w1.agents.find((a) => a.agent.id === "ag-2")!.isActive).toBe(true);
  });

  it("identifies subagents and attaches them to parent agent via selectSubagentsForParent", () => {
    const ws = createMockWorkspace({ id: "ws-1", projectId: "p1" });
    const parentAgent = createMockAgent({ id: "parent-1", workspaceId: "ws-1" });
    const childAgent = createMockAgent({
      id: "child-1",
      workspaceId: "ws-1",
      createdAt: new Date("2026-01-01T01:00:00Z"),
      labels: parentAddressLabels({ serverId: "server-1", agentId: "parent-1" }),
    });

    const input: ConsoleWorkspacesInput = {
      agents: {
        "server-1": new Map([
          ["parent-1", parentAgent],
          ["child-1", childAgent],
        ]),
      },
      workspaces: {
        "server-1": new Map([["ws-1", ws]]),
      },
      visibleSelection: null,
      focusedTarget: null,
      t,
      providerSubagents: {
        descriptors: new Map([
          [
            "server-1\0parent-1\0prov-sub-1",
            {
              id: "prov-sub-1",
              parentAgentId: "parent-1",
              toolCallId: "tool-1",
              provider: "claude",
              status: "running",
              title: "Code Search",
              description: "Searching files",
              createdAt: "2026-01-01T02:00:00Z",
              updatedAt: "2026-01-01T02:00:00Z",
            },
          ],
        ]),
        hiddenFromTrack: new Set<string>(),
      },
    };

    const model = selectConsoleWorkspacesModel(input);
    const topAgents = model.projects[0].workspaces[0].agents;

    // Only parent is a top-level agent row
    expect(topAgents.length).toBe(1);
    expect(topAgents[0].agent.id).toBe("parent-1");

    // Children are attached
    expect(topAgents[0].subagents.length).toBe(2);
    expect(topAgents[0].subagents[0].id).toBe("child-1");
    expect(topAgents[0].subagents[0].kind).toBe("paseo");

    expect(topAgents[0].subagents[1].id).toBe("prov-sub-1");
    expect(topAgents[0].subagents[1].kind).toBe("provider");
  });

  it("derives the focused target identity from the visible workspace and focused tab", () => {
    const selection = { serverId: "server-1", workspaceId: "ws-1" };

    expect(
      deriveConsoleFocusedTarget({
        selection,
        target: { kind: "agent", agentId: "ag-1" },
      }),
    ).toEqual({ kind: "agent", serverId: "server-1", workspaceId: "ws-1", agentId: "ag-1" });

    expect(
      deriveConsoleFocusedTarget({
        selection,
        target: { kind: "provider_subagent", parentAgentId: "ag-1", subagentId: "prov-1" },
      }),
    ).toEqual({
      kind: "provider_subagent",
      serverId: "server-1",
      workspaceId: "ws-1",
      parentAgentId: "ag-1",
      subagentId: "prov-1",
    });

    expect(
      deriveConsoleFocusedTarget({ selection: null, target: { kind: "agent", agentId: "ag-1" } }),
    ).toBeNull();
    expect(deriveConsoleFocusedTarget({ selection, target: { kind: "files" } })).toBeNull();
  });

  it("highlights only the provider subagent whose parent and id both match, when ids repeat across parents", () => {
    const focusedTarget = {
      kind: "provider_subagent" as const,
      serverId: "server-1",
      workspaceId: "ws-1",
      parentAgentId: "parent-2",
      subagentId: "prov-dup",
    };
    const shared = {
      id: "prov-dup",
      provider: "claude" as const,
      title: "Search",
      description: null,
      subtitle: null,
      status: "running" as const,
      requiresAttention: false,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    };
    const underParent1 = { ...shared, kind: "provider" as const, parentAgentId: "parent-1" };
    const underParent2 = { ...shared, kind: "provider" as const, parentAgentId: "parent-2" };

    const focused = [underParent1, underParent2].filter((row) =>
      isSubagentRowFocused({ row, serverId: "server-1", workspaceId: "ws-1", focusedTarget }),
    );

    expect(focused).toEqual([underParent2]);
  });

  it("matches managed subagents by address, so the same id on another server stays unhighlighted", () => {
    const row = {
      kind: "paseo" as const,
      address: { serverId: "server-1", agentId: "child-1" },
      id: "child-1",
      provider: "claude" as const,
      title: "Child",
      description: null,
      subtitle: null,
      status: "running" as const,
      turn: TURN_LIVENESS_IDLE,
      requiresAttention: false,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    };

    expect(
      isSubagentRowFocused({
        row,
        serverId: "server-1",
        workspaceId: "ws-1",
        focusedTarget: {
          kind: "agent",
          serverId: "server-1",
          workspaceId: "ws-1",
          agentId: "child-1",
        },
      }),
    ).toBe(true);
    expect(
      isSubagentRowFocused({
        row,
        serverId: "server-1",
        workspaceId: "ws-1",
        focusedTarget: {
          kind: "agent",
          serverId: "server-2",
          workspaceId: "ws-1",
          agentId: "child-1",
        },
      }),
    ).toBe(false);
  });
});
