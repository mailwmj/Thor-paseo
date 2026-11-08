import type { Agent, WorkspaceDescriptor } from "@/stores/session-store";
import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import type { WorkspaceTabTarget } from "@/workspace-tabs/model";
import type { PendingPermission } from "@/types/shared";
import { projectNameForWorkspace } from "@/hooks/sidebar-workspaces-view-model";
import { permissionIdentity } from "@/agent-stream/permission-request-controller";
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

export interface ApprovalQueueSources {
  pendingPermissionsByServer: Record<string, Map<string, PendingPermission> | undefined>;
  agentsByServer: Record<string, Map<string, Agent> | undefined>;
  agentDetailsByServer?: Record<string, Map<string, Agent> | undefined>;
  workspacesByServer: Record<string, Map<string, WorkspaceDescriptor> | undefined>;
  fallbackAgentTitle: string;
}

/**
 * Reads only the pending-permission maps and the labels the takeover card needs. A permission for
 * an archived or background agent never preempts the bottom screen.
 */
export function collectApprovalQueueItems(
  sources: ApprovalQueueSources,
): Map<string, ApprovalQueueItem> {
  const items = new Map<string, ApprovalQueueItem>();
  for (const serverId of Object.keys(sources.pendingPermissionsByServer).sort()) {
    const permissions = sources.pendingPermissionsByServer[serverId];
    if (!permissions) continue;
    const agents = sources.agentsByServer[serverId];
    const agentDetails = sources.agentDetailsByServer?.[serverId];
    const workspaces = sources.workspacesByServer[serverId];
    for (const permission of permissions.values()) {
      const agent = agents?.get(permission.agentId) ?? agentDetails?.get(permission.agentId);
      if (agent?.archivedAt || agent?.background) continue;
      items.set(
        permissionIdentity(serverId, permission.key),
        createApprovalQueueItem({
          serverId,
          permission,
          agent,
          workspaces,
          fallbackAgentTitle: sources.fallbackAgentTitle,
        }),
      );
    }
  }
  return items;
}

function createApprovalQueueItem(input: {
  serverId: string;
  permission: PendingPermission;
  agent: Agent | undefined;
  workspaces: Map<string, WorkspaceDescriptor> | undefined;
  fallbackAgentTitle: string;
}): ApprovalQueueItem {
  const workspaceId = input.agent?.workspaceId;
  const workspace = workspaceId ? input.workspaces?.get(workspaceId) : undefined;
  const projectName = workspace ? projectNameForWorkspace(workspace) : "";
  const agentName = input.agent?.title?.trim() || input.fallbackAgentTitle;
  return {
    key: permissionIdentity(input.serverId, input.permission.key),
    serverId: input.serverId,
    agentId: input.permission.agentId,
    workspaceId,
    permission: input.permission,
    projectName,
    agentName,
    title: projectName ? `${projectName} · ${agentName}` : agentName,
  };
}

export interface ApprovalTakeoverBaseline {
  bottomTab: ConsoleTabId;
  topSelection: ActiveWorkspaceSelection | null;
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
    if (currentKey !== null) {
      if (baseline) {
        if (!baseline.userChangedBottomTab) {
          effects.restoreBottomTab = baseline.bottomTab;
        }
        if (!baseline.userMovedTop && baseline.topSelection) {
          effects.restoreTop = {
            selection: baseline.topSelection,
            target: baseline.topTarget,
            tabId: baseline.topTabId,
            paneId: baseline.topPaneId,
          };
        }
      }
      currentKey = null;
      baseline = null;
    }
    return { state: { queue, currentKey, baseline }, effects };
  }

  if (currentKey === null) {
    const nextKey = queue[0]!;
    const item = input.items.get(nextKey)!;
    currentKey = nextKey;
    baseline = createBaseline(input, item);
    effects.navigateToAgent = navigateTargetFor(item);
    return { state: { queue, currentKey, baseline }, effects };
  }

  if (input.items.has(currentKey)) {
    return { state: { queue, currentKey, baseline }, effects };
  }

  // The current request was handled elsewhere or resolved; show the next request in arrival order.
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

function observeNavigation(
  baseline: ApprovalTakeoverBaseline,
  input: ApprovalTakeoverSyncInput,
): void {
  if ((input.userNavigationRevision ?? 0) !== baseline.userNavigationRevision)
    baseline.userMovedTop = true;
  if (input.bottomTab !== baseline.bottomTab) baseline.userChangedBottomTab = true;
  if (isOnExpectedTop(input, baseline)) baseline.sawExpectedTop = true;
  else if (baseline.sawExpectedTop || !isOnBaselineTop(input, baseline))
    baseline.userMovedTop = true;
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

function isOnBaselineTop(
  input: ApprovalTakeoverSyncInput,
  baseline: ApprovalTakeoverBaseline,
): boolean {
  return (
    input.topSelection?.serverId === baseline.navigationStartSelection?.serverId &&
    input.topSelection?.workspaceId === baseline.navigationStartSelection?.workspaceId &&
    input.topTabId === baseline.navigationStartTabId &&
    (input.topPaneId ?? null) === baseline.navigationStartPaneId
  );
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
  if (target.kind === "provider_subagent") {
    return target.subagentId === agentId || target.parentAgentId === agentId;
  }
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
