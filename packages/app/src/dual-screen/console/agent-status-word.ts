import type { TFunction } from "i18next";
import type { AgentPermissionRequest } from "@getpaseo/protocol/agent-types";
import type { Agent } from "@/stores/session-store";
import type { SidebarStateBucket } from "@/utils/sidebar-agent-state";
import { deriveSidebarStateBucket } from "@/utils/sidebar-agent-state";
import { getStatusBucketLabel } from "@/hooks/sidebar-status-view-model";

/**
 * The two things a `needs_input` agent can be waiting for. The bucket itself does not separate
 * them, but the lower screen does: a question and a tool approval are answered in different cards
 * (F-02/F-03), so a row that only said "needs input" would not tell the user which one it opens.
 */
export type ConsoleNeedsInputKind = "question" | "approval";

/** A `theme.colors` key; the lower screen reads status colour from here, never from a literal. */
export type ConsoleStatusColorKey =
  | "statusWarning"
  | "statusDanger"
  | "statusSuccess"
  | "statusDotRunning"
  | "foregroundMuted";

export interface ConsoleStatusWord {
  label: string;
  colorKey: ConsoleStatusColorKey;
}

export function consoleNeedsInputKind(
  requests: readonly AgentPermissionRequest[],
): ConsoleNeedsInputKind {
  return requests.some((request) => request.kind === "question") ? "question" : "approval";
}

/**
 * The status word the lower screen prints next to a project or under a conversation title
 * (UX-v2 cards S-01, S-08).
 *
 * `failed` and `attention` reuse the wording the sidebar already has; the two waiting states get
 * their own, because "needs input" is the sidebar's column heading, not something to read in a
 * sentence about one agent.
 */
export function consoleStatusWord(
  bucket: SidebarStateBucket,
  needsInputKind: ConsoleNeedsInputKind | null,
  t: TFunction,
): ConsoleStatusWord {
  switch (bucket) {
    case "needs_input":
      return needsInputKind === "question"
        ? { label: t("console.reminder.needsAnswer"), colorKey: "statusWarning" }
        : { label: t("console.reminder.needsApproval"), colorKey: "statusWarning" };
    case "failed":
      return { label: t("console.reminder.failed"), colorKey: "statusDanger" };
    case "attention":
      return { label: t("console.reminder.readyToReview"), colorKey: "statusSuccess" };
    case "running":
      return { label: getStatusBucketLabel("running", t), colorKey: "statusDotRunning" };
    case "done":
      return { label: getStatusBucketLabel("done", t), colorKey: "foregroundMuted" };
  }
}

/**
 * The status bucket of one agent, derived exactly as the sidebar derives it so a row and the
 * sidebar never disagree. A background agent never reaches here — the callers filter those out.
 */
export function consoleAgentBucket(agent: Agent): SidebarStateBucket {
  return deriveSidebarStateBucket({
    status: agent.status,
    pendingPermissionCount: agent.pendingPermissions?.length ?? 0,
    requiresAttention: agent.requiresAttention,
    attentionReason: agent.attentionReason,
    backgroundWork: agent.backgroundWork,
  });
}
