import { describe, expect, it, vi } from "vitest";
import { shallow } from "zustand/shallow";
import type { SessionState } from "@/stores/session-store";
import { selectApprovalFields } from "./approval-takeover-selector";
import type { Agent, WorkspaceDescriptor } from "@/stores/session-store";
import type { PendingPermission } from "@/types/shared";
import { permissionIdentity } from "@/agent-stream/permission-request-controller";
import { createApprovalArrivalOrder } from "./approval-arrival-order";
import type { ConsoleConversation } from "../console-tab-store";
import {
  applyApprovalTakeoverEffects,
  createApprovalTakeoverState,
  syncApprovalTakeover,
  type ApprovalQueueItem,
  type ApprovalTakeoverState,
} from "./approval-takeover-model";

function createPermission(
  key: string,
  agentId: string,
  kind: "tool" | "question" = "tool",
): PendingPermission {
  return {
    key,
    agentId,
    request:
      kind === "question"
        ? {
            id: `req-${key}`,
            provider: "claude",
            name: "AskUserQuestion",
            kind: "question",
            input: {
              questions: [
                { question: "Pick one", header: "Pick", options: [{ label: "A" }, { label: "B" }] },
              ],
            },
          }
        : {
            id: `req-${key}`,
            provider: "claude",
            kind: "tool",
            name: "bash",
            title: "Run command",
            description: "Run adb shell",
            actions: [
              { id: "deny", label: "Deny", behavior: "deny" },
              { id: "allow", label: "Allow", behavior: "allow" },
            ],
          },
  };
}

function createItem(key: string, agentId: string, workspaceId = "ws-1"): ApprovalQueueItem {
  const permission = createPermission(key, agentId);
  return {
    key,
    serverId: "srv-1",
    agentId,
    workspaceId,
    permission,
    projectName: "ThorProject",
    agentName: `Agent ${agentId}`,
    title: `ThorProject · Agent ${agentId}`,
  };
}

function createAgent(overrides: Partial<Agent>): Agent {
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

function createWorkspace(overrides: Partial<WorkspaceDescriptor>): WorkspaceDescriptor {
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

const CONVERSATION_BEFORE_ARRIVAL: ConsoleConversation = {
  serverId: "srv-1",
  workspaceId: "ws-9",
  agentId: "agent-before",
};

function conversationOf(agentId: string, workspaceId = "ws-1"): ConsoleConversation {
  return { serverId: "srv-1", workspaceId, agentId };
}

function sync(
  state: ApprovalTakeoverState,
  items: Map<string, ApprovalQueueItem>,
  conversation: ConsoleConversation | null = null,
) {
  return syncApprovalTakeover(state, { items, conversation });
}

describe("cross-host arrival order", () => {
  it("keeps equal request keys distinct and preserves observed interleaving", () => {
    const tracker = createApprovalArrivalOrder();
    const a = createPermission("same", "a");
    const b = createPermission("same", "b");
    const c = createPermission("later", "c");
    tracker.observe({ z: { pendingPermissions: new Map([[a.key, a]]) } });
    tracker.observe({
      z: { pendingPermissions: new Map([[a.key, a]]) },
      a: { pendingPermissions: new Map([[b.key, b]]) },
    });
    tracker.observe({
      z: {
        pendingPermissions: new Map([
          [a.key, a],
          [c.key, c],
        ]),
      },
      a: { pendingPermissions: new Map([[b.key, b]]) },
    });
    expect([
      tracker.get(permissionIdentity("z", "same")),
      tracker.get(permissionIdentity("a", "same")),
      tracker.get(permissionIdentity("z", "later")),
    ]).toEqual([0, 1, 2]);
  });

  it("breaks ties inside one snapshot by serverId, then by map order", () => {
    const tracker = createApprovalArrivalOrder();
    const shared = createPermission("shared", "a");
    const firstOnHost = createPermission("first", "b");
    const secondOnHost = createPermission("second", "c");
    tracker.observe({
      z: {
        pendingPermissions: new Map([
          [firstOnHost.key, firstOnHost],
          [secondOnHost.key, secondOnHost],
        ]),
      },
      a: { pendingPermissions: new Map([[shared.key, shared]]) },
    });
    expect([
      tracker.get(permissionIdentity("a", "shared")),
      tracker.get(permissionIdentity("z", "first")),
      tracker.get(permissionIdentity("z", "second")),
    ]).toEqual([0, 1, 2]);
  });
});

describe("approval selector", () => {
  it("does not change when an unrelated agent streams an update", () => {
    const permission = createPermission("p", "target");
    const session = {
      pendingPermissions: new Map([[permission.key, permission]]),
      agents: new Map([
        ["target", createAgent({ id: "target", workspaceId: "ws-1" })],
        ["other", createAgent({ id: "other", title: "Old", workspaceId: "ws-1" })],
      ]),
      agentDetails: new Map(),
      workspaces: new Map([["ws-1", createWorkspace({})]]),
    } as unknown as SessionState;
    const before = selectApprovalFields({ sessions: { srv: session } });
    const after = selectApprovalFields({
      sessions: {
        srv: {
          ...session,
          agents: new Map(session.agents).set(
            "other",
            createAgent({ id: "other", title: "Updated", workspaceId: "ws-1" }),
          ),
        },
      },
    });
    expect(shallow(before, after)).toBe(true);
  });

  it("skips a request whose agent has no workspace to show a conversation for", () => {
    const permission = createPermission("p", "homeless");
    const session = {
      pendingPermissions: new Map([[permission.key, permission]]),
      agents: new Map([["homeless", createAgent({ id: "homeless", workspaceId: undefined })]]),
      agentDetails: new Map(),
      workspaces: new Map(),
    } as unknown as SessionState;
    expect(selectApprovalFields({ sessions: { srv: session } })).toEqual([]);
  });
});

describe("syncApprovalTakeover", () => {
  it("opens the requesting agent's conversation page and leaves the rest alone", () => {
    const item = createItem("perm-A", "agent-A");
    const entered = sync(createApprovalTakeoverState(), new Map([[item.key, item]]));

    expect(entered.effects.openConversation).toEqual(conversationOf("agent-A"));
    expect(entered.effects.restore).toBeUndefined();
    expect(entered.state.currentKey).toBe("perm-A");
    expect(entered.state.queue).toEqual(["perm-A"]);
    expect(entered.state.baseline).toEqual({ conversation: null });
  });

  it("keeps the page that is already open when it is the request's own agent", () => {
    const item = createItem("perm-A", "agent-A");
    const entered = sync(
      createApprovalTakeoverState(),
      new Map([[item.key, item]]),
      conversationOf("agent-A"),
    );
    expect(entered.effects.openConversation).toBeUndefined();
    expect(entered.state.currentKey).toBe("perm-A");
  });

  it("returns to the lower page that was open before the first request", () => {
    const item = createItem("perm-A", "agent-A");
    const entered = sync(
      createApprovalTakeoverState(),
      new Map([[item.key, item]]),
      CONVERSATION_BEFORE_ARRIVAL,
    );
    const finished = sync(entered.state, new Map());
    expect(finished.effects.restore).toEqual({ conversation: CONVERSATION_BEFORE_ARRIVAL });
    expect(finished.state).toEqual({ queue: [], currentKey: null, baseline: null });
  });

  it("does not displace the current request when a second one arrives", () => {
    const itemA = createItem("perm-A", "agent-A");
    const itemB = createItem("perm-B", "agent-B");
    const entered = sync(createApprovalTakeoverState(), new Map([[itemA.key, itemA]]));
    const second = sync(
      entered.state,
      new Map([
        [itemA.key, itemA],
        [itemB.key, itemB],
      ]),
      conversationOf("agent-A"),
    );

    expect(second.effects.openConversation).toBeUndefined();
    expect(second.state.currentKey).toBe("perm-A");
    expect(second.state.queue).toEqual(["perm-A", "perm-B"]);
  });

  it("reports every arrival, including one that queues behind an unanswered request", () => {
    const itemA = createItem("perm-A", "agent-A");
    const itemB = createItem("perm-B", "agent-B");
    const first = sync(createApprovalTakeoverState(), new Map([[itemA.key, itemA]]));
    const second = sync(
      first.state,
      new Map([
        [itemA.key, itemA],
        [itemB.key, itemB],
      ]),
      conversationOf("agent-A"),
    );
    const repeat = sync(
      second.state,
      new Map([
        [itemA.key, itemA],
        [itemB.key, itemB],
      ]),
      conversationOf("agent-A"),
    );

    expect(first.arrived).toBe(true);
    // The card on screen does not change, but the second request still just arrived.
    expect(second.arrived).toBe(true);
    expect(second.state.currentKey).toBe(itemA.key);
    expect(repeat.arrived).toBe(false);
  });

  it("does not report an arrival for a request that is being resolved", () => {
    const itemA = createItem("perm-A", "agent-A");
    const entered = sync(createApprovalTakeoverState(), new Map([[itemA.key, itemA]]));
    const answered = sync(entered.state, new Map(), conversationOf("agent-A"));

    expect(answered.arrived).toBe(false);
  });

  it("moves to the next request's page when the current one is answered", () => {
    const itemA = createItem("perm-A", "agent-A");
    const itemB = createItem("perm-B", "agent-B");
    const entered = sync(
      createApprovalTakeoverState(),
      new Map([
        [itemA.key, itemA],
        [itemB.key, itemB],
      ]),
    );
    const advanced = sync(entered.state, new Map([[itemB.key, itemB]]), conversationOf("agent-A"));

    expect(advanced.state.currentKey).toBe("perm-B");
    expect(advanced.state.queue).toEqual(["perm-B"]);
    expect(advanced.effects.openConversation).toEqual(conversationOf("agent-B"));
    expect(advanced.effects.restore).toBeUndefined();
  });

  it("restores the entry page once the last request is answered", () => {
    const itemA = createItem("perm-A", "agent-A");
    const itemB = createItem("perm-B", "agent-B");
    const entered = sync(
      createApprovalTakeoverState(),
      new Map([
        [itemA.key, itemA],
        [itemB.key, itemB],
      ]),
      CONVERSATION_BEFORE_ARRIVAL,
    );
    const advanced = sync(entered.state, new Map([[itemB.key, itemB]]), conversationOf("agent-A"));
    const finished = sync(advanced.state, new Map(), conversationOf("agent-B"));

    expect(finished.effects.openConversation).toBeUndefined();
    expect(finished.effects.restore).toEqual({ conversation: CONVERSATION_BEFORE_ARRIVAL });
    expect(finished.state.baseline).toBeNull();
  });

  it("brings the page back when the lower screen leaves it while the request is pending", () => {
    const item = createItem("perm-A", "agent-A");
    const entered = sync(createApprovalTakeoverState(), new Map([[item.key, item]]));
    const left = sync(entered.state, new Map([[item.key, item]]), null);

    expect(left.effects.openConversation).toEqual(conversationOf("agent-A"));
    expect(left.state.baseline).toEqual({ conversation: null });
  });

  it("advances when the current request is resolved elsewhere", () => {
    const itemA = createItem("perm-A", "agent-A");
    const itemB = createItem("perm-B", "agent-B");
    const entered = sync(
      createApprovalTakeoverState(),
      new Map([
        [itemA.key, itemA],
        [itemB.key, itemB],
      ]),
    );
    const advanced = sync(entered.state, new Map([[itemB.key, itemB]]), conversationOf("agent-A"));

    expect(advanced.state.currentKey).toBe("perm-B");
    expect(advanced.effects.openConversation).toEqual(conversationOf("agent-B"));
  });
});

describe("applyApprovalTakeoverEffects", () => {
  it("opens the request's page and closes it again when nothing is left", () => {
    const openConversation = vi.fn();
    const closeConversation = vi.fn();
    const deps = { openConversation, closeConversation };
    const item = createItem("perm-A", "agent-A");

    const entered = sync(createApprovalTakeoverState(), new Map([[item.key, item]]));
    applyApprovalTakeoverEffects(entered.effects, deps);
    expect(openConversation).toHaveBeenCalledWith(conversationOf("agent-A"));

    const finished = sync(entered.state, new Map());
    applyApprovalTakeoverEffects(finished.effects, deps);
    expect(closeConversation).toHaveBeenCalledTimes(1);
  });

  it("reopens the page that was open before the request arrived", () => {
    const openConversation = vi.fn();
    const closeConversation = vi.fn();
    const item = createItem("perm-A", "agent-A");
    const entered = sync(
      createApprovalTakeoverState(),
      new Map([[item.key, item]]),
      CONVERSATION_BEFORE_ARRIVAL,
    );
    const finished = sync(entered.state, new Map());
    applyApprovalTakeoverEffects(finished.effects, { openConversation, closeConversation });

    expect(openConversation).toHaveBeenCalledWith(CONVERSATION_BEFORE_ARRIVAL);
    expect(closeConversation).not.toHaveBeenCalled();
  });
});
