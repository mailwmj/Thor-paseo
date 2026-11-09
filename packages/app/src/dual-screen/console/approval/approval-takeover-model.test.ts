import { describe, expect, it } from "vitest";
import { shallow } from "zustand/shallow";
import type { SessionState } from "@/stores/session-store";
import { selectApprovalFields } from "./approval-takeover-selector";
import type { Agent, WorkspaceDescriptor } from "@/stores/session-store";
import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import type { WorkspaceTabTarget } from "@/workspace-tabs/model";
import type { PendingPermission } from "@/types/shared";
import { permissionIdentity } from "@/agent-stream/permission-request-controller";
import { createApprovalArrivalOrder } from "./approval-arrival-order";
import {
  createApprovalTakeoverState,
  syncApprovalTakeover,
  type ApprovalQueueItem,
  type ApprovalTakeoverState,
  type ApprovalTakeoverSyncInput,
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

const TOP_SELECTION: ActiveWorkspaceSelection = { serverId: "srv-1", workspaceId: "ws-1" };
const TOP_SELECTION_B: ActiveWorkspaceSelection = { serverId: "srv-1", workspaceId: "ws-2" };
const INITIAL_TARGET: WorkspaceTabTarget = { kind: "agent", agentId: "agent-initial" };
const INITIAL_TAB_ID = "tab-initial";

function sync(
  state: ApprovalTakeoverState,
  items: Map<string, ApprovalQueueItem>,
  overrides: Partial<ApprovalTakeoverSyncInput> = {},
) {
  return syncApprovalTakeover(state, {
    items,
    bottomTab: "input",
    topSelection: TOP_SELECTION,
    topTarget: INITIAL_TARGET,
    topTabId: INITIAL_TAB_ID,
    ...overrides,
  });
}

function onAgent(agentId: string, workspaceId = "ws-1") {
  return {
    topSelection: { serverId: "srv-1", workspaceId } as ActiveWorkspaceSelection,
    topTarget: { kind: "agent", agentId } as WorkspaceTabTarget,
    topTabId: `tab-${agentId}`,
  };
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
        ["other", createAgent({ id: "other", title: "Old" })],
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
            createAgent({ id: "other", title: "Updated" }),
          ),
        },
      },
    });
    expect(shallow(before, after)).toBe(true);
  });
});

describe("syncApprovalTakeover", () => {
  it("does not displace the current request while later requests arrive", () => {
    const itemA = createItem("perm-A", "agent-A");
    const itemB = createItem("perm-B", "agent-B");
    let state = createApprovalTakeoverState();

    const entered = sync(state, new Map([["perm-A", itemA]]));
    state = entered.state;
    expect(entered.effects.navigateToAgent).toEqual({
      serverId: "srv-1",
      agentId: "agent-A",
      workspaceId: "ws-1",
    });
    expect(state.currentKey).toBe("perm-A");

    const second = sync(
      state,
      new Map([
        ["perm-A", itemA],
        ["perm-B", itemB],
      ]),
      onAgent("agent-A"),
    );
    state = second.state;
    expect(second.effects.navigateToAgent).toBeUndefined();
    expect(state.currentKey).toBe("perm-A");
    expect(state.queue).toEqual(["perm-A", "perm-B"]);

    // A resolves; the next request in arrival order takes over.
    const advanced = sync(state, new Map([["perm-B", itemB]]), onAgent("agent-A"));
    state = advanced.state;
    expect(advanced.effects.navigateToAgent).toEqual({
      serverId: "srv-1",
      agentId: "agent-B",
      workspaceId: "ws-1",
    });
    expect(state.currentKey).toBe("perm-B");
    expect(state.queue).toEqual(["perm-B"]);
  });

  it("restores the original selection after consecutive requests", () => {
    const first = createItem("first", "agent-first");
    const second = createItem("second", "agent-second");
    const entered = sync(
      createApprovalTakeoverState(),
      new Map([
        [first.key, first],
        [second.key, second],
      ]),
    );
    const landed = sync(
      entered.state,
      new Map([
        [first.key, first],
        [second.key, second],
      ]),
      onAgent("agent-first"),
    );
    const advanced = sync(landed.state, new Map([[second.key, second]]), onAgent("agent-first"));
    const nextLanded = sync(
      advanced.state,
      new Map([[second.key, second]]),
      onAgent("agent-second"),
    );
    const finished = sync(nextLanded.state, new Map(), onAgent("agent-second"));
    expect(finished.effects.restoreTop).toEqual({
      selection: TOP_SELECTION,
      target: INITIAL_TARGET,
      tabId: INITIAL_TAB_ID,
      paneId: null,
    });
  });

  it("restores the previous bottom tab and upper tab after the last request", () => {
    const item = createItem("perm-1", "agent-target");
    let state = createApprovalTakeoverState();

    const entered = sync(state, new Map([["perm-1", item]]), { bottomTab: "usage" });
    state = entered.state;
    expect(entered.effects.navigateToAgent?.agentId).toBe("agent-target");

    const landed = sync(state, new Map([["perm-1", item]]), {
      bottomTab: "usage",
      ...onAgent("agent-target"),
    });
    state = landed.state;
    expect(landed.effects.navigateToAgent).toBeUndefined();

    const finished = sync(state, new Map(), {
      bottomTab: "usage",
      ...onAgent("agent-target"),
    });
    expect(finished.effects.restoreBottomTab).toBe("usage");
    expect(finished.effects.restoreTop).toEqual({
      selection: TOP_SELECTION,
      target: INITIAL_TARGET,
      tabId: INITIAL_TAB_ID,
      paneId: null,
    });
    expect(finished.state.currentKey).toBeNull();
    expect(finished.state.baseline).toBeNull();
  });

  it("does not restore the bottom tab after the user switches it during preemption", () => {
    const item = createItem("perm-1", "agent-target");
    const entered = sync(createApprovalTakeoverState(), new Map([["perm-1", item]]));
    const switched = sync(entered.state, new Map([["perm-1", item]]), {
      bottomTab: "more",
      ...onAgent("agent-target"),
    });
    const finished = sync(switched.state, new Map(), {
      bottomTab: "more",
      ...onAgent("agent-target"),
    });

    expect(finished.effects.restoreBottomTab).toBeUndefined();
    expect(finished.effects.restoreTop).toEqual({
      selection: TOP_SELECTION,
      target: INITIAL_TARGET,
      tabId: INITIAL_TAB_ID,
      paneId: null,
    });
  });

  it("records a user selection before its tab state is observed", () => {
    const item = createItem("perm-1", "agent-target");
    const entered = sync(createApprovalTakeoverState(), new Map([["perm-1", item]]));
    const clicked = sync(entered.state, new Map([["perm-1", item]]), { userNavigationRevision: 1 });
    const finished = sync(clicked.state, new Map(), { userNavigationRevision: 1 });
    expect(finished.effects.restoreTop).toBeUndefined();
  });

  it("does not restore when the user changes tabs before navigation lands", () => {
    const item = createItem("perm-1", "agent-target");
    const entered = sync(createApprovalTakeoverState(), new Map([["perm-1", item]]));
    const moved = sync(entered.state, new Map([["perm-1", item]]), {
      ...onAgent("agent-other"),
      userNavigationRevision: 1,
    });
    const finished = sync(moved.state, new Map(), {
      ...onAgent("agent-other"),
      userNavigationRevision: 1,
    });
    expect(finished.effects.restoreTop).toBeUndefined();
  });

  it.each([
    { topSelection: null, topReady: false, topTarget: null, topTabId: null },
    {
      topSelection: { serverId: "srv-1", workspaceId: "ws-1" },
      topReady: false,
      topTarget: null,
      topTabId: "old",
    },
    {
      topSelection: { serverId: "srv-1", workspaceId: "ws-1" },
      topReady: true,
      topTarget: null,
      topTabId: "old",
    },
  ])("restores after a programmatic navigation gap %#", (gap) => {
    const item = createItem("perm-1", "agent-target");
    const items = new Map([["perm-1", item]]);
    const entered = sync(createApprovalTakeoverState(), items);
    const waiting = sync(entered.state, items, gap);
    const landed = sync(waiting.state, items, onAgent("agent-target"));
    expect(sync(landed.state, new Map(), onAgent("agent-target")).effects.restoreTop).toBeDefined();
  });

  it.each([
    { ...onAgent("agent-other"), topReady: true },
    { ...onAgent("agent-target"), topTarget: null, topTabId: null, topReady: true },
  ])("restores after a programmatic change following navigation landing %#", (gap) => {
    const item = createItem("perm-1", "agent-target");
    const items = new Map([["perm-1", item]]);
    const entered = sync(createApprovalTakeoverState(), items);
    const landed = sync(entered.state, items, { ...onAgent("agent-target"), topReady: true });
    const waiting = sync(landed.state, items, gap);
    const returned = sync(waiting.state, items, { ...onAgent("agent-target"), topReady: true });
    expect(sync(returned.state, new Map(), onAgent("agent-target")).effects.restoreTop).toEqual({
      selection: TOP_SELECTION,
      target: INITIAL_TARGET,
      tabId: INITIAL_TAB_ID,
      paneId: null,
    });
  });

  it("does not restore the upper tab after the user moves it during preemption", () => {
    const item = createItem("perm-1", "agent-target");
    const entered = sync(createApprovalTakeoverState(), new Map([["perm-1", item]]));
    const landed = sync(entered.state, new Map([["perm-1", item]]), onAgent("agent-target"));
    const moved = sync(landed.state, new Map([["perm-1", item]]), {
      ...onAgent("agent-other"),
      userNavigationRevision: 1,
    });
    const finished = sync(moved.state, new Map(), {
      ...onAgent("agent-other"),
      userNavigationRevision: 1,
    });

    expect(finished.effects.restoreTop).toBeUndefined();
    expect(finished.effects.restoreBottomTab).toBe("input");
  });

  it("does not yank the upper screen to the next request after the user moved it", () => {
    const itemA = createItem("perm-A", "agent-A");
    const itemB = createItem("perm-B", "agent-B");
    const entered = sync(createApprovalTakeoverState(), new Map([["perm-A", itemA]]));
    const landed = sync(entered.state, new Map([["perm-A", itemA]]), onAgent("agent-A"));
    const moved = sync(landed.state, new Map([["perm-A", itemA]]), {
      ...onAgent("agent-other"),
      userNavigationRevision: 1,
    });

    const advanced = sync(
      moved.state,
      new Map([
        ["perm-A", itemA],
        ["perm-B", itemB],
      ]),
      { ...onAgent("agent-other"), userNavigationRevision: 1 },
    );
    expect(advanced.effects.navigateToAgent).toBeUndefined();

    const next = sync(advanced.state, new Map([["perm-B", itemB]]), {
      ...onAgent("agent-other"),
      userNavigationRevision: 1,
    });
    expect(next.effects.navigateToAgent).toBeUndefined();
    expect(next.state.currentKey).toBe("perm-B");
  });

  it("advances when the current request is resolved elsewhere", () => {
    const itemA = createItem("perm-A", "agent-A");
    const itemB = createItem("perm-B", "agent-B");
    const entered = sync(
      createApprovalTakeoverState(),
      new Map([
        ["perm-A", itemA],
        ["perm-B", itemB],
      ]),
    );
    expect(entered.state.currentKey).toBe("perm-A");

    const advanced = sync(entered.state, new Map([["perm-B", itemB]]), onAgent("agent-A"));
    expect(advanced.state.currentKey).toBe("perm-B");
    expect(advanced.state.queue).toEqual(["perm-B"]);
    expect(advanced.effects.navigateToAgent?.agentId).toBe("agent-B");
  });

  it("restores across a workspace change", () => {
    const item = createItem("perm-1", "agent-target", "ws-2");
    const entered = sync(createApprovalTakeoverState(), new Map([["perm-1", item]]));
    expect(entered.effects.navigateToAgent?.workspaceId).toBe("ws-2");
    const landed = sync(entered.state, new Map([["perm-1", item]]), {
      ...onAgent("agent-target", "ws-2"),
      topSelection: TOP_SELECTION_B,
    });
    const finished = sync(landed.state, new Map(), {
      ...onAgent("agent-target", "ws-2"),
      topSelection: TOP_SELECTION_B,
    });
    expect(finished.effects.restoreTop).toEqual({
      selection: TOP_SELECTION,
      target: INITIAL_TARGET,
      tabId: INITIAL_TAB_ID,
      paneId: null,
    });
  });
  it("waits for readiness, then restores only if the last approval target is still focused", () => {
    const item = createItem("p", "agent-target", "ws-2");
    const entered = sync(createApprovalTakeoverState(), new Map([[item.key, item]]));
    const waiting = sync(entered.state, new Map(), {
      topReady: false,
      topSelection: null,
      topTarget: null,
      topTabId: null,
    });
    expect(waiting.effects.restoreTop).toBeUndefined();
    expect(waiting.state.baseline).not.toBeNull();
    const landed = sync(waiting.state, new Map(), {
      ...onAgent("agent-target", "ws-2"),
      topReady: true,
    });
    expect(landed.effects.restoreTop?.selection).toEqual(TOP_SELECTION);
    const other = sync(waiting.state, new Map(), {
      ...onAgent("agent-other", "ws-2"),
      topReady: true,
    });
    expect(other.effects.restoreTop).toBeUndefined();
    expect(other.state.baseline).toBeNull();
    const timeout = sync(waiting.state, new Map(), { topReady: false, restoreTimedOut: true });
    expect(timeout.effects.restoreTop).toBeUndefined();
    expect(timeout.state.baseline).toBeNull();
  });
  it("preserves the original baseline when a new approval arrives while restore waits for readiness", () => {
    const first = createItem("first", "agent-first", "ws-2");
    const second = createItem("second", "agent-second", "ws-3");
    const initial = sync(createApprovalTakeoverState(), new Map([[first.key, first]]));
    const gap = { topReady: false, topSelection: TOP_SELECTION_B, topTarget: null, topTabId: null };
    const waiting = sync(initial.state, new Map(), gap);
    const resumed = sync(waiting.state, new Map([[second.key, second]]), {
      ...gap,
      bottomTab: "usage",
    });
    expect(resumed.state.baseline?.topSelection).toEqual(TOP_SELECTION);
    expect(resumed.state.baseline?.userChangedBottomTab).toBe(true);
    expect(resumed.state.baseline?.expectedAgentId).toBe("agent-second");
    expect(resumed.effects.navigateToAgent?.agentId).toBe("agent-second");
    const waitingAgain = sync(resumed.state, new Map(), { ...gap, bottomTab: "usage" });
    const done = sync(waitingAgain.state, new Map(), {
      ...onAgent("agent-second", "ws-3"),
      topReady: true,
      bottomTab: "usage",
    });
    expect(done.effects.restoreTop?.selection).toEqual(TOP_SELECTION);
    expect(done.effects.restoreBottomTab).toBeUndefined();
    const userMoved = sync(waiting.state, new Map([[second.key, second]]), {
      ...gap,
      bottomTab: "usage",
      userNavigationRevision: 1,
    });
    expect(userMoved.state.baseline?.userMovedTop).toBe(true);
    expect(userMoved.state.baseline?.userChangedBottomTab).toBe(true);
    expect(userMoved.effects.navigateToAgent).toBeUndefined();
  });
});
