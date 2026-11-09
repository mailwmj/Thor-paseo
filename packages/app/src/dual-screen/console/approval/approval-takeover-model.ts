import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import type { WorkspaceTabTarget } from "@/workspace-tabs/model";
import type { PendingPermission } from "@/types/shared";
import type { ConsoleTabId } from "../console-tab-store";

export interface ApprovalQueueItem {
  key: string;
  serverId: string;
  agentId: string;
  workspaceId?: string;
  permission: PendingPermission;
  projectName: string;
  agentName: string;
  title: string;
}

export interface ApprovalTakeoverBaseline {
  bottomTab: ConsoleTabId;
  topSelection: ActiveWorkspaceSelection | null;
  topReady?: boolean;
  topTarget: WorkspaceTabTarget | null;
  topTabId: string | null;
  topPaneId: string | null;
  userNavigationRevision: number;
  navigationStartSelection: ActiveWorkspaceSelection | null;
  navigationStartTabId: string | null;
  navigationStartPaneId: string | null;
  expectedServerId: string;
  expectedAgentId: string;
  expectedWorkspaceId: string | null;
  /** The upper screen was observed on the agent we navigated to. */
  sawExpectedTop: boolean;
  userChangedBottomTab: boolean;
  userMovedTop: boolean;
}

export interface ApprovalTakeoverState {
  /** Permission keys in arrival order. The current key is the first unhandled one. */
  queue: string[];
  currentKey: string | null;
  baseline: ApprovalTakeoverBaseline | null;
}

export function createApprovalTakeoverState(): ApprovalTakeoverState {
  return { queue: [], currentKey: null, baseline: null };
}

export interface ApprovalTakeoverSyncInput {
  items: ReadonlyMap<string, ApprovalQueueItem>;
  userNavigationRevision?: number;
  bottomTab: ConsoleTabId;
  topSelection: ActiveWorkspaceSelection | null;
  topReady?: boolean;
  restoreTimedOut?: boolean;
  topTarget: WorkspaceTabTarget | null;
  topTabId: string | null;
  topPaneId?: string | null;
}

export interface ApprovalTakeoverNavigateTarget {
  serverId: string;
  agentId: string;
  workspaceId?: string;
}

export interface ApprovalTakeoverEffects {
  navigateToAgent?: ApprovalTakeoverNavigateTarget;
  restoreBottomTab?: ConsoleTabId;
  restoreTop?: {
    selection: ActiveWorkspaceSelection;
    target: WorkspaceTabTarget | null;
    tabId: string | null;
    paneId: string | null;
  };
}

export interface ApprovalTakeoverSyncResult {
  state: ApprovalTakeoverState;
  effects: ApprovalTakeoverEffects;
}

/**
 * Advances the takeover queue without ever displacing the request the user is currently looking at.
 *
 * THOR(approval-takeover): the bottom screen keeps its tab; the approval card is an overlay, so a
 * finished takeover restores the previous tab by disappearing. `restoreBottomTab` only matters when
 * the surrounding shell has changed tabs on its own, which is why a user-selected tab is respected.
 */
export function syncApprovalTakeover(
  previous: ApprovalTakeoverState,
  input: ApprovalTakeoverSyncInput,
): ApprovalTakeoverSyncResult {
  const effects: ApprovalTakeoverEffects = {};
  const queue = mergeArrivalQueue(previous.queue, input.items);
  let currentKey = previous.currentKey;
  let baseline = previous.baseline ? { ...previous.baseline } : null;

  if (baseline) observeNavigation(baseline, input);

  if (queue.length === 0) {
    return finishTakeover(baseline, currentKey, input);
  }

  if (currentKey === null && !baseline) {
    const nextKey = queue[0]!;
    const item = input.items.get(nextKey)!;
    currentKey = nextKey;
    baseline = createBaseline(input, item);
    effects.navigateToAgent = navigateTargetFor(item);
    return { state: { queue, currentKey, baseline }, effects };
  }

  if (currentKey !== null && input.items.has(currentKey)) {
    return { state: { queue, currentKey, baseline }, effects };
  }

  // Advance the queue or resume a takeover whose restore is waiting for the route to be ready.
  const nextKey = queue[0]!;
  const item = input.items.get(nextKey)!;
  if (baseline) {
    baseline = {
      ...baseline,
      navigationStartSelection: input.topSelection,
      navigationStartTabId: input.topTabId,
      navigationStartPaneId: input.topPaneId ?? null,
      expectedServerId: item.serverId,
      expectedAgentId: item.agentId,
      expectedWorkspaceId: item.workspaceId ?? null,
      sawExpectedTop: false,
    };
    if (!baseline.userMovedTop) {
      effects.navigateToAgent = navigateTargetFor(item);
    }
  } else {
    baseline = createBaseline(input, item);
    effects.navigateToAgent = navigateTargetFor(item);
  }
  currentKey = nextKey;
  return { state: { queue, currentKey, baseline }, effects };
}

function finishTakeover(
  baseline: ApprovalTakeoverBaseline | null,
  currentKey: string | null,
  input: ApprovalTakeoverSyncInput,
): ApprovalTakeoverSyncResult {
  const effects: ApprovalTakeoverEffects = {};
  if (baseline && currentKey !== null && !baseline.userChangedBottomTab) {
    effects.restoreBottomTab = baseline.bottomTab;
  }
  if (baseline && !baseline.userMovedTop && baseline.topSelection) {
    // Keep the baseline only until the new route is ready or the host's deadline expires.
    if (input.topReady === false && !input.restoreTimedOut) {
      return { state: { queue: [], currentKey: null, baseline }, effects };
    }
    if (input.topReady !== false && !input.restoreTimedOut && isOnExpectedTop(input, baseline)) {
      effects.restoreTop = {
        selection: baseline.topSelection,
        target: baseline.topTarget,
        tabId: baseline.topTabId,
        paneId: baseline.topPaneId,
      };
    }
  }
  return { state: { queue: [], currentKey: null, baseline: null }, effects };
}

function observeNavigation(
  baseline: ApprovalTakeoverBaseline,
  input: ApprovalTakeoverSyncInput,
): void {
  if ((input.userNavigationRevision ?? 0) !== baseline.userNavigationRevision)
    baseline.userMovedTop = true;
  if (input.bottomTab !== baseline.bottomTab) baseline.userChangedBottomTab = true;
  if (input.topReady !== false && isOnExpectedTop(input, baseline)) baseline.sawExpectedTop = true;
}

function mergeArrivalQueue(
  previous: readonly string[],
  items: ReadonlyMap<string, ApprovalQueueItem>,
): string[] {
  const queue = previous.filter((key) => items.has(key));
  for (const key of items.keys()) {
    if (!queue.includes(key)) queue.push(key);
  }
  return queue;
}

function createBaseline(
  input: ApprovalTakeoverSyncInput,
  item: ApprovalQueueItem,
): ApprovalTakeoverBaseline {
  return {
    bottomTab: input.bottomTab,
    topSelection: input.topSelection,
    topTarget: input.topTarget,
    topTabId: input.topTabId,
    topPaneId: input.topPaneId ?? null,
    userNavigationRevision: input.userNavigationRevision ?? 0,
    navigationStartSelection: input.topSelection,
    navigationStartTabId: input.topTabId,
    navigationStartPaneId: input.topPaneId ?? null,
    expectedServerId: item.serverId,
    expectedAgentId: item.agentId,
    expectedWorkspaceId: item.workspaceId ?? null,
    sawExpectedTop: false,
    userChangedBottomTab: false,
    userMovedTop: false,
  };
}

function navigateTargetFor(item: ApprovalQueueItem): ApprovalTakeoverNavigateTarget {
  return { serverId: item.serverId, agentId: item.agentId, workspaceId: item.workspaceId };
}

function isOnExpectedTop(
  input: ApprovalTakeoverSyncInput,
  baseline: ApprovalTakeoverBaseline,
): boolean {
  if (!input.topSelection || input.topSelection.serverId !== baseline.expectedServerId) {
    return false;
  }
  if (
    baseline.expectedWorkspaceId &&
    input.topSelection.workspaceId !== baseline.expectedWorkspaceId
  ) {
    return false;
  }
  return targetMatchesAgent(input.topTarget, baseline.expectedAgentId);
}

function targetMatchesAgent(target: WorkspaceTabTarget | null, agentId: string): boolean {
  if (!target) return false;
  if (target.kind === "agent") return target.agentId === agentId;
  return false;
}

export interface ApprovalTakeoverEffectDeps {
  navigateToAgent: (target: ApprovalTakeoverNavigateTarget) => void;
  navigateToWorkspace: (input: {
    serverId: string;
    workspaceId: string;
    target?: WorkspaceTabTarget;
  }) => void;
  setBottomTab: (tab: ConsoleTabId) => void;
  restoreTab: (
    selection: ActiveWorkspaceSelection,
    tabId: string | null,
    paneId: string | null,
  ) => void;
}

export function applyApprovalTakeoverEffects(
  effects: ApprovalTakeoverEffects,
  deps: ApprovalTakeoverEffectDeps,
): void {
  if (effects.restoreBottomTab) {
    deps.setBottomTab(effects.restoreBottomTab);
  }
  if (effects.restoreTop) {
    deps.navigateToWorkspace(effects.restoreTop.selection);
    deps.restoreTab(
      effects.restoreTop.selection,
      effects.restoreTop.tabId,
      effects.restoreTop.paneId,
    );
  }
  if (effects.navigateToAgent) {
    deps.navigateToAgent(effects.navigateToAgent);
  }
}
