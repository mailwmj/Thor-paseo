/**
 * U-03: what the top rail's right end says about the workspace it is showing.
 *
 * Two parts, because they truncate differently: the rail ellipsises the project name through the
 * middle and keeps the branch whole — the branch is the part that tells two worktrees of the same
 * project apart, so cutting it loses the answer.
 */
export interface TopWorkspaceIdentity {
  /** Empty when the workspace has no project name yet. */
  projectName: string;
  /** `null` when the workspace is not on a branch (no git, or a detached `HEAD`). */
  branch: string | null;
}

/** `refs`-free, trimmed, and `HEAD` counts as no branch — the same rule the sidebar applies. */
function normalizeBranch(currentBranch: string | null | undefined): string | null {
  const trimmed = currentBranch?.trim() ?? "";
  return trimmed.length === 0 || trimmed === "HEAD" ? null : trimmed;
}

/** `null` when there is nothing to name yet, so the rail renders no slot instead of an empty gap. */
export function resolveTopWorkspaceIdentity(input: {
  projectName?: string | null;
  currentBranch?: string | null;
}): TopWorkspaceIdentity | null {
  const projectName = input.projectName?.trim() ?? "";
  const branch = normalizeBranch(input.currentBranch);
  if (projectName.length === 0 && branch === null) {
    return null;
  }
  return { projectName, branch };
}

/** The one-line form, for the accessibility label. */
export function formatTopWorkspaceIdentity(identity: TopWorkspaceIdentity): string {
  if (identity.projectName.length === 0) {
    return identity.branch ?? "";
  }
  return identity.branch === null
    ? identity.projectName
    : `${identity.projectName} · ${identity.branch}`;
}
