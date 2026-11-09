import type { GitAction, GitActions } from "@/git/policy";
import type { ConfirmDialogInput } from "@/utils/confirm-dialog";

export const CONSOLE_GIT_ACTION_IDS = ["commit", "push", "pull"] as const;
export type ConsoleGitActionId = (typeof CONSOLE_GIT_ACTION_IDS)[number];

/**
 * UX-v2 card S-06: the lower screen's action bar reads left to right as the work flows — what comes
 * in, what goes out, then the record of it — which puts the accent-filled commit on the right.
 */
export const CONSOLE_GIT_ACTION_BAR_ORDER: readonly ConsoleGitActionId[] = [
  "pull",
  "push",
  "commit",
];

/** The policy lists an action once, as primary or secondary, depending on repository state. */
export function findGitAction(gitActions: GitActions, id: ConsoleGitActionId): GitAction | null {
  const candidates = [gitActions.primary, ...gitActions.secondary, ...gitActions.menu];
  return candidates.find((action) => action?.id === id) ?? null;
}

/**
 * Commits a push would send: how far the branch is ahead of its upstream, or — when the status has
 * no upstream to compare with — how far it is ahead of the base branch. Null when the status says
 * neither, which is "unknown", not "none".
 *
 * UX-v2 card R1-11: the lower screen's push button follows this number, because the policy's
 * "nothing to push" case only supplies an `unavailableMessage` (a toast on tap) and leaves the
 * action enabled.
 */
export function resolveCommitsAhead(
  status:
    | {
        aheadOfOrigin?: number | null;
        aheadBehind?: { ahead?: number | null } | null;
      }
    | null
    | undefined,
): number | null {
  if (!status) return null;
  const { aheadOfOrigin, aheadBehind } = status;
  if (typeof aheadOfOrigin === "number") return aheadOfOrigin;
  if (typeof aheadBehind?.ahead === "number") return aheadBehind.ahead;
  return null;
}

export interface GitConfirmTarget {
  repoName: string;
  branch: string;
  /** Upstream the action talks to, such as `origin/main`. */
  remote: string | null;
  /** Null while the diff is still loading. */
  fileCount: number | null;
  /** Commits the push would send; null when the status does not say. */
  commitsAhead: number | null;
}

interface GitConfirmLabels {
  filesChanged: (count: number) => string;
  commitMessageAuto: string;
  commitsToPush: (count: number) => string;
}

/** The confirmation a Git action asks for: the shared contract, plus rows the lower sheet draws. */
export interface GitConfirmInput extends ConfirmDialogInput {
  bodyLines: string[];
}

/**
 * "repo · branch → remote", then what the action will do: for a commit the file count and how the
 * message is made, for a push how many commits it sends.
 *
 * `message` keeps the upstream one-string contract; `bodyLines` is the same text as rows, so the
 * lower screen's sheet can set the subject line apart without parsing the message (card S-07).
 */
export function buildGitConfirmInput(input: {
  actionId: ConsoleGitActionId;
  actionLabel: string;
  target: GitConfirmTarget;
  labels: GitConfirmLabels;
}): GitConfirmInput {
  const { actionId, actionLabel, target, labels } = input;
  const lines = [
    [`${target.repoName} · ${target.branch}`, target.remote].filter(Boolean).join(" → "),
  ];
  if (actionId === "commit") {
    if (target.fileCount !== null) lines.push(labels.filesChanged(target.fileCount));
    lines.push(labels.commitMessageAuto);
  } else if (actionId === "push" && target.commitsAhead !== null) {
    lines.push(labels.commitsToPush(target.commitsAhead));
  }
  return {
    title: actionLabel,
    message: lines.join("\n"),
    bodyLines: lines,
    confirmLabel: actionLabel,
  };
}

/** Basename of the repository root; the workspace directory when the status has none. */
export function resolveRepoName(repoRoot: string | null | undefined, fallback: string): string {
  const source = repoRoot || fallback;
  return source.replace(/\/+$/, "").split("/").at(-1) || source;
}

/** `refs/remotes/origin/main` becomes `origin/main`. Local-branch upstreams have no remote. */
export function resolveRemoteLabel(upstreamRef: string | null | undefined): string | null {
  if (!upstreamRef || !upstreamRef.startsWith("refs/remotes/")) return null;
  return upstreamRef.slice("refs/remotes/".length);
}

export interface GitActionScope {
  serverId: string;
  workspaceId: string | null;
  cwd: string;
}

export interface ConfirmedGitActionDeps {
  /** Workspace scope captured at click time. */
  scope?: GitActionScope;
  /** Action captured at click time. */
  action?: GitAction | null;
  /** Re-reads the upper screen's scope, so a switch while the question is open cancels. */
  getCurrentScope?: () => GitActionScope | null;
  /** Reads the action as it is now, so a status that changed while asking is honoured. */
  getAction: () => GitAction | null;
  confirm: () => Promise<boolean>;
  /** Runs the policy handler; surfaces the "unavailable" message for an action that cannot run. */
  run: (action: GitAction) => void;
  /** Held while a confirmation is open, so a second tap cannot stack another one. */
  guard: { current: boolean };
}

/**
 * Asks first, writes after. A declined or dismissed confirmation touches nothing; an action that is
 * disabled (pending included) never asks.
 */
export async function runConfirmedGitAction({
  scope,
  action: initialAction,
  getCurrentScope,
  getAction,
  confirm,
  run,
  guard,
}: ConfirmedGitActionDeps): Promise<void> {
  const action = initialAction ?? getAction();
  if (!action || action.disabled || guard.current) return;
  if (action.unavailableMessage) {
    run(action);
    return;
  }
  guard.current = true;
  try {
    if (!(await confirm())) return;
    if (scope && getCurrentScope) {
      const current = getCurrentScope();
      if (
        !current ||
        current.serverId !== scope.serverId ||
        current.workspaceId !== scope.workspaceId ||
        current.cwd !== scope.cwd
      ) {
        return;
      }
    }
    const latest = getAction();
    if (latest && !latest.disabled) run(latest);
  } finally {
    guard.current = false;
  }
}
