import type { TFunction } from "i18next";
import type { ConsoleConversation } from "../console/console-tab-store";
import { consoleStatusWord } from "../console/agent-status-word";
import type { ConsoleReminder, ConsoleReminderBucket } from "../console/reminders-model";

/**
 * The three things the user is told about while the app is away (P2-18): an agent finished, an
 * agent wants an answer or an approval, an agent failed. One notification per agent, so the second
 * event about the same agent updates the first instead of stacking another one.
 */
export type ThorNotificationReason = "permission" | "error" | "finished";

export interface ThorNotificationContent {
  /** Stable per agent: Android replaces the notification that carries the same tag. */
  identifier: string;
  title: string;
  body: string;
  data: {
    serverId: string;
    workspaceId?: string;
    agentId: string;
    reason: ThorNotificationReason;
  };
}

export function thorNotificationIdentifier(serverId: string, agentId: string): string {
  return `thor-agent:${serverId}:${agentId}`;
}

/**
 * One posted notification, as opposed to the per-agent slot `thorNotificationIdentifier` names.
 *
 * The identifier repeats for every update of the same agent (that is what makes Android replace the
 * earlier notification), but `@/notification-open` dedupes taps by it — so without a fresh id per
 * post, the second tap on an agent looks like a replay of the first and is dropped.
 */
export function thorNotificationDeliveryId(now: number, sequence: number): string {
  return `thor-delivery:${now}:${sequence}`;
}

export function reminderKey(reminder: ConsoleReminder): string {
  return `${reminder.serverId}:${reminder.agentId}`;
}

export function thorNotificationReason(bucket: ConsoleReminderBucket): ThorNotificationReason {
  if (bucket === "needs_input") return "permission";
  if (bucket === "failed") return "error";
  return "finished";
}

/**
 * What counts as "the same situation" for one agent. Which card is waiting is part of it: a
 * question answered by an approval request is a new thing to tell the user about.
 */
export function reminderSignature(reminder: ConsoleReminder): string {
  return `${reminder.bucket}:${reminder.needsInputKind ?? ""}`;
}

export function snapshotReminderSignatures(
  reminders: readonly ConsoleReminder[],
): ReadonlyMap<string, string> {
  return new Map(reminders.map((reminder) => [reminderKey(reminder), reminderSignature(reminder)]));
}

/**
 * Whether a notification should be posted at all.
 *
 * Only a user who is looking suppresses it: the app has to be in the foreground *and* one of the
 * screens must be showing this agent. The upper screen's focused agent answers for the top, the
 * lower screen's conversation page for the bottom — a page the user has walked away from is not
 * showing anything, so the caller passes null for it.
 */
export function shouldPostThorNotification(input: {
  appActive: boolean;
  upperAgentId: string | null;
  bottomAgentId: string | null;
  agentId: string;
}): boolean {
  if (!input.appActive) return true;
  return input.upperAgentId !== input.agentId && input.bottomAgentId !== input.agentId;
}

/** "Project · agent" over one status word: the wording the app already uses for the same state. */
export function buildThorNotificationContent(
  reminder: ConsoleReminder,
  t: TFunction,
): ThorNotificationContent {
  const title = reminder.projectName
    ? `${reminder.projectName} · ${reminder.agentName}`
    : reminder.agentName;
  return {
    identifier: thorNotificationIdentifier(reminder.serverId, reminder.agentId),
    title,
    body: consoleStatusWord(reminder.bucket, reminder.needsInputKind, t).label,
    data: {
      serverId: reminder.serverId,
      workspaceId: reminder.workspaceId,
      agentId: reminder.agentId,
      reason: thorNotificationReason(reminder.bucket),
    },
  };
}

export interface ThorNotificationPlanInput {
  /** The signatures seen last time, per agent. Empty on the first pass. */
  previous: ReadonlyMap<string, string>;
  reminders: readonly ConsoleReminder[];
  /** Servers whose agent list has been hydrated in the store. */
  hydratedServers: readonly string[];
  /** Servers whose current reminders were already adopted as the baseline. */
  primedServers: ReadonlySet<string>;
  t: TFunction;
}

export interface ThorNotificationPlan {
  /** What to post now, one per agent that changed into a state worth telling about. */
  contents: readonly ThorNotificationContent[];
  /** What the next pass compares against. */
  signatures: ReadonlyMap<string, string>;
  primedServers: ReadonlySet<string>;
}

/**
 * The whole event-to-notification decision, without React, timers or the store.
 *
 * A server's first hydrated pass is a baseline, not a burst: the store fills agents in after the
 * connection comes up, and every one of them would otherwise look like a fresh event. The same
 * applies to a session the app has not seen before. Nothing is emitted for a server that has not
 * hydrated yet, because its reminders are still arriving.
 */
export function planThorNotifications(input: ThorNotificationPlanInput): ThorNotificationPlan {
  const primedServers = new Set(input.primedServers);
  const freshServers = new Set<string>();
  for (const serverId of input.hydratedServers) {
    if (primedServers.has(serverId)) continue;
    primedServers.add(serverId);
    freshServers.add(serverId);
  }

  const signatures = new Map<string, string>();
  const contents: ThorNotificationContent[] = [];
  for (const reminder of input.reminders) {
    const key = reminderKey(reminder);
    const signature = reminderSignature(reminder);
    signatures.set(key, signature);
    // A server that has not hydrated yet has not told us what it had before.
    if (!primedServers.has(reminder.serverId)) continue;
    if (freshServers.has(reminder.serverId)) continue;
    if (input.previous.get(key) === signature) continue;
    contents.push(buildThorNotificationContent(reminder, input.t));
  }

  return { contents, signatures, primedServers };
}

/**
 * The lower-screen page a tap opens. The workspace is resolved from the store, not from the
 * notification: an agent can move after the notification was posted (docs/notifications.md).
 */
export function planThorNotificationOpen(input: {
  serverId: string;
  agentId: string;
  workspaceId: string | null;
}): ConsoleConversation | null {
  if (!input.workspaceId) return null;
  return {
    serverId: input.serverId,
    workspaceId: input.workspaceId,
    agentId: input.agentId,
  };
}
