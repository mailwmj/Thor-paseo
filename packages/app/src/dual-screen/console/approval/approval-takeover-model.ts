import type { PendingPermission } from "@/types/shared";
import type { ConsoleConversation } from "../console-tab-store";

export interface ApprovalQueueItem {
  key: string;
  serverId: string;
  agentId: string;
  /** Known for every queued request: the lower card needs the agent's conversation page. */
  workspaceId: string;
  permission: PendingPermission;
  projectName: string;
  agentName: string;
  title: string;
}

/**
 * What the lower screen showed when the first request arrived. Only the conversation page needs
 * remembering: opening one leaves the tab underneath untouched (P2-27), so there is nothing else
 * to put back.
 */
export interface ApprovalTakeoverBaseline {
  conversation: ConsoleConversation | null;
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
  /** The conversation page the lower screen shows right now, if any. */
  conversation: ConsoleConversation | null;
}

export interface ApprovalTakeoverEffects {
  /** Put this conversation page on the lower screen; the card lives in it. */
  openConversation?: ConsoleConversation;
  /** Nothing is left to answer: show what the lower screen showed on arrival. */
  restore?: ApprovalTakeoverBaseline;
}

export interface ApprovalTakeoverSyncResult {
  state: ApprovalTakeoverState;
  effects: ApprovalTakeoverEffects;
  /**
   * A request the queue did not hold before. Every arrival closes whatever the lower screen has
   * open over the page, not only the first one (`approval-preemption`).
   */
  arrived: boolean;
}

/**
 * Advances the takeover queue without displacing the request the user is answering.
 *
 * THOR(approval-takeover): the card sits in the request's own conversation page, so that page being
 * on screen is a precondition for the card, not a convenience — every sync that finds the lower
 * screen elsewhere asks for it again. Nothing here reads or moves the upper screen: the takeover
 * never navigates it.
 */
export function syncApprovalTakeover(
  previous: ApprovalTakeoverState,
  input: ApprovalTakeoverSyncInput,
): ApprovalTakeoverSyncResult {
  const effects: ApprovalTakeoverEffects = {};
  const queue = mergeArrivalQueue(previous.queue, input.items);
  const arrived = queue.some((key) => !previous.queue.includes(key));

  if (queue.length === 0) {
    if (previous.baseline) effects.restore = previous.baseline;
    return { state: { queue, currentKey: null, baseline: null }, effects, arrived };
  }

  const currentKey =
    previous.currentKey !== null && input.items.has(previous.currentKey)
      ? previous.currentKey
      : queue[0]!;
  const baseline = previous.baseline ?? { conversation: input.conversation };
  const target = conversationFor(input.items.get(currentKey)!);
  if (!sameConversation(input.conversation, target)) effects.openConversation = target;

  return { state: { queue, currentKey, baseline }, effects, arrived };
}

export interface ApprovalTakeoverEffectDeps {
  openConversation: (conversation: ConsoleConversation) => void;
  closeConversation: () => void;
}

export function applyApprovalTakeoverEffects(
  effects: ApprovalTakeoverEffects,
  deps: ApprovalTakeoverEffectDeps,
): void {
  if (effects.openConversation) {
    deps.openConversation(effects.openConversation);
  }
  if (effects.restore) {
    const { conversation } = effects.restore;
    if (conversation) deps.openConversation(conversation);
    else deps.closeConversation();
  }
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

function conversationFor(item: ApprovalQueueItem): ConsoleConversation {
  return { serverId: item.serverId, workspaceId: item.workspaceId, agentId: item.agentId };
}

function sameConversation(left: ConsoleConversation | null, right: ConsoleConversation): boolean {
  return (
    left?.serverId === right.serverId &&
    left?.workspaceId === right.workspaceId &&
    left?.agentId === right.agentId
  );
}
