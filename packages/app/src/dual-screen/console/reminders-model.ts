import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "@/i18n/i18next";
import type { TFunction } from "i18next";
import type { PendingPermission } from "@/types/shared";
import { useShallow } from "zustand/shallow";
import { useSessionStore, type Agent, type WorkspaceDescriptor } from "@/stores/session-store";
import {
  STATUS_BUCKET_ORDER,
  deriveSidebarStateBucket,
  type SidebarStateBucket,
} from "@/utils/sidebar-agent-state";
import {
  createSidebarWorkspaceEntry,
  projectNameForWorkspace,
  type SidebarWorkspaceEntry,
} from "@/hooks/sidebar-workspaces-view-model";
import { consoleNeedsInputKind, type ConsoleNeedsInputKind } from "./agent-status-word";

export type ConsoleReminderBucket = "needs_input" | "failed" | "attention";

export interface ConsoleReminder {
  id: string;
  serverId: string;
  agentId: string;
  workspaceId?: string;
  /**
   * THOR(ux-11 C): the agent's workspace in the shape the sidebar's own row takes, so this row can
   * open the sidebar's workspace menu instead of a second menu written for the lower screen. Absent
   * when the agent is in no workspace this host knows, which is also when there is nothing to open.
   */
  workspaceEntry?: SidebarWorkspaceEntry | null;
  bucket: ConsoleReminderBucket;
  projectName: string;
  agentName: string;
  /**
   * Which card the row opens: a question or a tool approval (UX-v2 card S-01). Only ever set for
   * `needs_input`; the other buckets have nothing to answer.
   */
  needsInputKind: ConsoleNeedsInputKind | null;
  /**
   * When the current status began, which is what the row's relative time means. Falls back through
   * the agent's own timestamps for snapshots that do not carry an attention stamp.
   */
  timestamp: Date | null;
}

export interface ConsoleRemindersResult {
  reminders: ConsoleReminder[];
  displayReminders: ConsoleReminder[];
  totalCount: number;
  remainingCount: number;
}

export interface ConsoleRemindersBySliceInput {
  agents: Record<string, Map<string, Agent> | undefined>;
  workspaces: Record<string, Map<string, WorkspaceDescriptor> | undefined>;
  pendingPermissions?: Record<string, Map<string, PendingPermission> | undefined>;
}

export interface ConsoleRemindersServerEntry {
  agents?: Map<string, Agent>;
  workspaces?: Map<string, WorkspaceDescriptor>;
  pendingPermissions?: Map<string, PendingPermission>;
}

export type ConsoleRemindersInput =
  | ConsoleRemindersBySliceInput
  | Record<string, ConsoleRemindersServerEntry | undefined>;

/**
 * Tone of the tab bar's "input" count badge (UX-v2 card T-02).
 *
 * Amber means something is waiting on the user — a question to answer or an approval to give — or
 * that an agent failed. A finished agent asking to be looked at is a notification, so a page of
 * nothing but those keeps the neutral badge.
 */
export function consoleAlertTone(reminders: readonly ConsoleReminder[]): "warning" | "muted" {
  const urgent = reminders.some(
    (reminder) => reminder.bucket === "needs_input" || reminder.bucket === "failed",
  );
  return urgent ? "warning" : "muted";
}

function isReminderBucket(bucket: SidebarStateBucket): bucket is ConsoleReminderBucket {
  return bucket === "needs_input" || bucket === "failed" || bucket === "attention";
}

function createConsoleReminder(
  serverId: string,
  workspaces: Map<string, WorkspaceDescriptor> | undefined,
  agent: Agent,
  t: TFunction,
  pendingPermissions?: Map<string, PendingPermission>,
): ConsoleReminder | null {
  const requestCount = pendingRequestCount(agent, pendingPermissions);
  const bucket = reminderBucketFor(agent, requestCount, pendingPermissions);
  if (!bucket) return null;

  const requests =
    pendingPermissions === undefined
      ? agent.pendingPermissions
      : [...pendingPermissions.values()]
          .filter((entry) => entry.agentId === agent.id)
          .map((entry) => entry.request);
  const workspace = agent.workspaceId ? workspaces?.get(agent.workspaceId) : undefined;
  const projectName = workspace ? projectNameForWorkspace(workspace) : "";
  const agentName = agent.title?.trim() || t("agentList.fallbackTitle");
  const needsInputKind = bucket === "needs_input" ? consoleNeedsInputKind(requests) : null;
  const timestamp = agent.attentionTimestamp ?? agent.lastActivityAt ?? agent.updatedAt ?? null;

  return {
    id: `${serverId}:${agent.id}`,
    serverId,
    agentId: agent.id,
    workspaceId: agent.workspaceId,
    workspaceEntry: workspace ? createSidebarWorkspaceEntry({ serverId, workspace }) : null,
    bucket,
    projectName,
    agentName,
    needsInputKind,
    timestamp,
  };
}

/** The requests this agent is waiting on, taken from whichever source is fresher. */
function pendingRequestCount(
  agent: Agent,
  pendingPermissions?: Map<string, PendingPermission>,
): number {
  if (pendingPermissions === undefined) return agent.pendingPermissions.length;
  return [...pendingPermissions.values()].filter((entry) => entry.agentId === agent.id).length;
}

/**
 * The bucket that puts this agent in the reminder list, or null when it needs nobody.
 *
 * Shared by the list and by [countConsoleReminders], so the pad's triggers cannot step through a
 * different set of agents than the page draws.
 */
function reminderBucketFor(
  agent: Agent,
  requestCount: number,
  pendingPermissions?: Map<string, PendingPermission>,
): ConsoleReminderBucket | null {
  if (agent.archivedAt || agent.background) return null;

  const stalePermissionAttention =
    pendingPermissions !== undefined &&
    requestCount === 0 &&
    agent.attentionReason === "permission";
  const bucket = deriveSidebarStateBucket({
    status: agent.status,
    pendingPermissionCount: requestCount,
    requiresAttention: stalePermissionAttention ? false : agent.requiresAttention,
    attentionReason: stalePermissionAttention ? null : agent.attentionReason,
    backgroundWork: agent.backgroundWork,
  });

  return isReminderBucket(bucket) ? bucket : null;
}

function compareConsoleReminders(a: ConsoleReminder, b: ConsoleReminder): number {
  const rankDiff = STATUS_BUCKET_ORDER.indexOf(a.bucket) - STATUS_BUCKET_ORDER.indexOf(b.bucket);
  if (rankDiff !== 0) return rankDiff;

  const timeA = a.timestamp?.getTime() ?? 0;
  const timeB = b.timestamp?.getTime() ?? 0;
  if (timeA !== timeB) return timeB - timeA;

  return a.agentName.localeCompare(b.agentName);
}

function isBySliceInput(input: ConsoleRemindersInput): input is ConsoleRemindersBySliceInput {
  return (
    typeof input === "object" &&
    input !== null &&
    "agents" in input &&
    "workspaces" in input &&
    Boolean((input as ConsoleRemindersBySliceInput).agents) &&
    Boolean((input as ConsoleRemindersBySliceInput).workspaces)
  );
}

function normalizeRemindersInput(input: ConsoleRemindersInput): {
  serverId: string;
  agents?: Map<string, Agent>;
  workspaces?: Map<string, WorkspaceDescriptor>;
  pendingPermissions?: Map<string, PendingPermission>;
}[] {
  if (isBySliceInput(input)) {
    const serverIds = new Set([...Object.keys(input.agents), ...Object.keys(input.workspaces)]);
    return Array.from(serverIds).map((serverId) => ({
      serverId,
      agents: input.agents[serverId],
      workspaces: input.workspaces[serverId],
      pendingPermissions: input.pendingPermissions?.[serverId],
    }));
  }

  const sessions = input as Record<string, ConsoleRemindersServerEntry | undefined>;
  return Object.entries(sessions).map(([serverId, entry]) => ({
    serverId,
    agents: entry?.agents,
    workspaces: entry?.workspaces,
    pendingPermissions: entry?.pendingPermissions,
  }));
}

export function selectConsoleReminders(
  input: ConsoleRemindersInput,
  t: TFunction,
): ConsoleRemindersResult {
  const reminders: ConsoleReminder[] = [];
  const servers = normalizeRemindersInput(input);

  for (const server of servers) {
    if (!server.agents) continue;

    for (const agent of server.agents.values()) {
      const reminder = createConsoleReminder(
        server.serverId,
        server.workspaces,
        agent,
        t,
        server.pendingPermissions,
      );
      if (reminder) {
        reminders.push(reminder);
      }
    }
  }

  reminders.sort(compareConsoleReminders);

  const displayReminders = reminders.slice(0, 3);
  const remainingCount = Math.max(0, reminders.length - 3);

  return {
    reminders,
    displayReminders,
    totalCount: reminders.length,
    remainingCount,
  };
}

/**
 * How many agents are waiting for a person (P2-33).
 *
 * The pad's triggers need the count alone, and they read it at press time and on every frame of a
 * held stick: the list itself is built with a translator for the rows' names, which is work a count
 * does not do. Same bucket rule as [selectConsoleReminders], so the two cannot disagree.
 */
export function countConsoleReminders(input: ConsoleRemindersInput): number {
  let count = 0;
  for (const server of normalizeRemindersInput(input)) {
    if (!server.agents) continue;
    for (const agent of server.agents.values()) {
      const requestCount = pendingRequestCount(agent, server.pendingPermissions);
      if (reminderBucketFor(agent, requestCount, server.pendingPermissions)) count += 1;
    }
  }
  return count;
}

/**
 * The reminder list as it is right now, for a caller outside React — the pad's triggers read it at
 * press time, the way every other gamepad input reads what the lower screen is showing.
 */
export function readConsoleReminders(): ConsoleReminder[] {
  return selectConsoleReminders(useSessionStore.getState().sessions, i18n.t).reminders;
}

/** The reminder a step through the list lands on; the caller names where it is stepping from. */
export interface ConsoleReminderStep {
  /** The agents waiting for a person, in the order the lower screen lists them. */
  reminders: readonly ConsoleReminder[];
  /**
   * The agent the lower conversation page is showing, or null when it shows no conversation. A
   * reminder that is no longer in the list is the same as none: the step starts at the near end.
   */
  current: { serverId: string; agentId: string } | null;
  delta: 1 | -1;
}

/**
 * P2-33: L2/R2 walk the agents that need a person, one reminder per press.
 *
 * The order and the set are the reminder list's own — the same rows the input page draws — so the
 * pad cannot step through an agent that is not waiting or skip one that is. An empty list is null:
 * there is nothing to handle, and the press has nothing to do.
 */
export function nextConsoleReminder(step: ConsoleReminderStep): ConsoleReminder | null {
  const { reminders, current, delta } = step;
  if (reminders.length === 0) return null;

  const nearEnd = reminders[delta > 0 ? 0 : reminders.length - 1] ?? null;
  if (!current) return nearEnd;

  const currentIndex = reminders.findIndex(
    (reminder) => reminder.serverId === current.serverId && reminder.agentId === current.agentId,
  );
  if (currentIndex < 0) return nearEnd;

  const nextIndex = (currentIndex + delta + reminders.length) % reminders.length;
  return reminders[nextIndex] ?? null;
}

export function useConsoleReminders(): ConsoleRemindersResult {
  const { t } = useTranslation();

  const serverAgents = useSessionStore(
    useShallow((state) => {
      const result: Record<string, Map<string, Agent> | undefined> = {};
      for (const [serverId, session] of Object.entries(state.sessions)) {
        result[serverId] = session.agents;
      }
      return result;
    }),
  );

  const serverWorkspaces = useSessionStore(
    useShallow((state) => {
      const result: Record<string, Map<string, WorkspaceDescriptor> | undefined> = {};
      for (const [serverId, session] of Object.entries(state.sessions)) {
        result[serverId] = session.workspaces;
      }
      return result;
    }),
  );

  // THOR(approval-takeover): the resolved-request event updates this map before agent snapshots.
  const pendingPermissions = useSessionStore(
    useShallow((state) => {
      const result: Record<string, Map<string, PendingPermission>> = {};
      for (const [serverId, session] of Object.entries(state.sessions))
        result[serverId] = session.pendingPermissions;
      return result;
    }),
  );
  return useMemo(
    () =>
      selectConsoleReminders(
        { agents: serverAgents, workspaces: serverWorkspaces, pendingPermissions },
        t,
      ),
    [serverAgents, serverWorkspaces, pendingPermissions, t],
  );
}
