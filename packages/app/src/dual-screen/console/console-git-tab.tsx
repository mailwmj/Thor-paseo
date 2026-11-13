import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { GitCommitHorizontal } from "lucide-react-native";
import { BranchSwitcher } from "@/components/branch-switcher";
import { Button } from "@/components/ui/button";
import { queryClient } from "@/data/query-client";
import { GIT_ACTION_ICONS } from "@/git/action-icons";
import { ControlledChangesSurface } from "@/git/diff-pane";
import type { GitAction } from "@/git/policy";
import { invalidateCheckoutGitQueriesForClient } from "@/git/query-keys";
import { useCheckoutDiffQuery } from "@/git/use-diff-query";
import { useCheckoutStatusQuery } from "@/git/use-status-query";
import { useGitActionRunner, useGitActionsController } from "@/git/use-actions";
import { defaultChangesState, type ChangesState } from "@/panels/changes/state";
import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import type { Theme } from "@/styles/theme";
import { useWorkspaceDirectory } from "@/stores/session-store-hooks";
import { useSessionStore } from "@/stores/session-store";
import { selectWorkspaceDirectory } from "@/stores/session-store-hooks/selectors";
import { confirmBottomDialog } from "../overlays/bottom-confirm-dialog";
import { useThorFocusable } from "../focus/thor-focus-scope";
import { useVisibleWorkspace, visibleWorkspaceStore } from "../shared/visible-workspace";
import { THOR_BOTTOM } from "../shared/thor-ui";
import { ConsolePageHeader } from "./console-page-header";
import {
  CONSOLE_GIT_ACTION_BAR_ORDER,
  buildGitConfirmInput,
  findGitAction,
  resolveCommitsAhead,
  resolveRemoteLabel,
  resolveRepoName,
  runConfirmedGitAction,
  type ConsoleGitActionId,
  type GitActionScope,
} from "./console-git-model";

/** The cursor id of one action-bar button; the page's first stop is "提交"'s (card S-12). */
export function gitActionFocusId(id: ConsoleGitActionId): string {
  return `console-git-action-focus-${id}`;
}

/** `theme.borderRadius.md`; a stylesheet value cannot be read outside one. For a non-pill. */
const GIT_ACTION_RADIUS = 8;
/**
 * 卡 R2-03：32dp 按钮的命中区上下各 6dp 撑满 44dp 的条高，左右各 8dp（与按钮间距一致）。
 */
const ACTION_HIT_SLOP = {
  top: THOR_BOTTOM.actionHitSlopVertical,
  bottom: THOR_BOTTOM.actionHitSlopVertical,
  left: THOR_BOTTOM.actionHitSlopHorizontal,
  right: THOR_BOTTOM.actionHitSlopHorizontal,
} as const;

const ThemedGitCommitHorizontal = withUnistyles(GitCommitHorizontal);
const accentForegroundMapping = (theme: Theme) => ({ color: theme.colors.accentForeground });

/**
 * UX-v2 card R1-11: the action bar's icons are the policy's, already tinted `foregroundMuted` — a
 * grey glyph on the accent-filled "提交" is nearly invisible. The commit button alone is filled, so
 * it alone takes an icon in the colour of its own label.
 */
const CONSOLE_GIT_ACTION_ICONS = {
  ...GIT_ACTION_ICONS,
  commit: <ThemedGitCommitHorizontal size={16} uniProps={accentForegroundMapping} />,
};

/** The header's cursor stops (card S-12); module-level so the header's props stay stable. */
const GIT_HEADER_FOCUS = { page: "git" } as const;
// The branch pill's own corners: half of its 32dp height.
const GIT_HEADER_FOCUS_WITH_PILL = {
  page: "git",
  trailingRadius: 16,
  trailingShape: "pill",
} as const;

/**
 * The lower screen's Git tab. The workspace comes from the upper screen's published selection;
 * the lower root has no Router, so nothing here reads a route.
 */
export function ConsoleGitTab({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const visible = useVisibleWorkspace();
  const selection = visible.ready ? visible.selection : null;
  const cwd = useWorkspaceDirectory(selection?.serverId ?? null, selection?.workspaceId ?? null);
  if (!selection || !cwd) {
    return (
      <View style={styles.container} testID="console-tab-content-git">
        <ConsolePageHeader
          title={t("console.tabs.git")}
          onBack={onBack}
          backTestID="console-more-back-git"
          focus={GIT_HEADER_FOCUS}
        />
      </View>
    );
  }
  return (
    <GitConsole
      key={`${selection.serverId}:${selection.workspaceId}:${cwd}`}
      selection={selection}
      cwd={cwd}
      onBack={onBack}
    />
  );
}

// Folder and file taps stay inert: this tab lists names and counts, it does not open a diff.
const noopSelectFile = () => {};

/** Reads what the upper screen shows now, for the post-confirmation drift check. */
function currentScope(): GitActionScope | null {
  const snapshot = visibleWorkspaceStore.getSnapshot();
  if (!snapshot.ready || !snapshot.selection) return null;
  const { serverId, workspaceId } = snapshot.selection;
  const cwd = selectWorkspaceDirectory(useSessionStore.getState(), serverId, workspaceId);
  return cwd ? { serverId, workspaceId, cwd } : null;
}

function GitConsole({
  selection,
  cwd,
  onBack,
}: {
  selection: ActiveWorkspaceSelection;
  cwd: string;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const { serverId, workspaceId } = selection;
  const runAction = useGitActionRunner();
  const { gitActions, branchLabel, isGit } = useGitActionsController({
    serverId,
    cwd,
    icons: CONSOLE_GIT_ACTION_ICONS,
    activeWorkspaceSelection: selection,
  });
  const { status } = useCheckoutStatusQuery({ serverId, cwd });
  const { files, isLoading: isDiffLoading } = useCheckoutDiffQuery({
    serverId,
    cwd,
    mode: "uncommitted",
    ignoreWhitespace: false,
    enabled: isGit,
  });
  const [changesState, setChangesState] = useState<ChangesState>(defaultChangesState);
  const fileCount = isDiffLoading ? null : files.length;

  // THOR(console-git-refresh): the checkout status is push-driven (`staleTime: Infinity`, and
  // `refetchOnMount` only refetches after an explicit invalidation), while the changed-file list is
  // subscription-fed. A repository changed by another client therefore shows fresh files next to an
  // action row built from a stale status: a stale "clean" status leaves the policy without a commit
  // action, `findGitAction` returns null, the console renders a disabled button with no handler, and
  // the tap silently does nothing (gate A, fix3). Refresh on mount — every time the tab opens — so
  // the three buttons act on what the tab shows.
  useEffect(() => {
    void invalidateCheckoutGitQueriesForClient(queryClient, { serverId, cwd });
  }, [cwd, serverId]);

  // The same mismatch can appear while the tab stays open: the change list is subscription-fed, so a
  // change made elsewhere shows up at once while the action row keeps the old status. When the tab
  // lists changes that its status calls clean, ask for the status once more. One request per change
  // list size, so a status that keeps answering "clean" cannot loop.
  const dirtyMismatchAsked = useRef<number | null>(null);
  useEffect(() => {
    if (fileCount === null || fileCount === 0) {
      dirtyMismatchAsked.current = null;
      return;
    }
    if (!status?.isGit || status.isDirty !== false) {
      if (status?.isDirty) dirtyMismatchAsked.current = null;
      return;
    }
    if (dirtyMismatchAsked.current === fileCount) return;
    dirtyMismatchAsked.current = fileCount;
    void invalidateCheckoutGitQueriesForClient(queryClient, { serverId, cwd });
  }, [cwd, fileCount, serverId, status]);

  const latest = useRef({ gitActions, status, branchLabel, fileCount });
  useEffect(() => {
    latest.current = { gitActions, status, branchLabel, fileCount };
  }, [gitActions, status, branchLabel, fileCount]);
  const guard = useRef(false);

  const handleRun = useCallback(
    (id: ConsoleGitActionId) => {
      const scope: GitActionScope = { serverId, workspaceId, cwd };
      const current = latest.current;
      const action = findGitAction(current.gitActions, id);
      const target = {
        repoName: resolveRepoName(current.status?.repoRoot, cwd),
        branch: current.branchLabel,
        remote: resolveRemoteLabel(current.status?.upstreamRef),
        fileCount: current.fileCount,
        commitsAhead: resolveCommitsAhead(current.status),
      };
      return runConfirmedGitAction({
        scope,
        action,
        getCurrentScope: currentScope,
        getAction: () => findGitAction(latest.current.gitActions, id),
        guard,
        run: runAction,
        confirm: () =>
          confirmBottomDialog(
            buildGitConfirmInput({
              actionId: id,
              actionLabel: action?.label ?? id,
              target,
              labels: {
                filesChanged: (count) => t("console.git.filesChanged", { count }),
                commitMessageAuto: t("console.git.commitMessageAuto"),
                commitsToPush: (count) => t("console.git.commitsToPush", { count }),
              },
            }),
          ),
      });
    },
    [cwd, runAction, serverId, t, workspaceId],
  );

  // UX-v2 card S-12: the page's first stop is "提交", and "拉取" when there is nothing to commit.
  const initialActionId: ConsoleGitActionId = useMemo(() => {
    const commit = findGitAction(gitActions, "commit");
    return commit && !commit.disabled ? "commit" : "pull";
  }, [gitActions]);

  // UX-v2 card R1-11: the policy keeps push enabled when there is nothing to send — its "没有可推送
  // 的提交" case is an `unavailableMessage`, a toast on tap, not a disabled action. The lower
  // screen's button is a big, obvious target, so it says so up front instead.
  const nothingToPush = resolveCommitsAhead(status) === 0;

  // The branch row the surface used to draw on its own header, now the page header's trailing pill
  // (card S-06). Same switcher, so the branch list, its loading state and its errors are unchanged.
  const branchPill = useMemo(
    () => (
      <View style={styles.branchPill}>
        <BranchSwitcher
          currentBranchName={branchLabel}
          serverId={serverId}
          workspaceId={workspaceId ?? cwd}
          workspaceDirectory={cwd}
          isGitCheckout={isGit}
          testID="console-git-branch"
        />
      </View>
    ),
    [branchLabel, cwd, isGit, serverId, workspaceId],
  );

  return (
    <View style={styles.container} testID="console-tab-content-git">
      <ConsolePageHeader
        title={t("console.tabs.git")}
        onBack={onBack}
        backTestID="console-more-back-git"
        trailing={branchPill}
        // The pill is a stop too, but the top of the page already carries its own button and the
        // upstream switcher has no way to be opened from outside: the pad can reach it, a tap is
        // still what opens the branch list (summarised in the card's result notes).
        focus={GIT_HEADER_FOCUS_WITH_PILL}
      />
      <View style={styles.surface}>
        <ControlledChangesSurface
          serverId={serverId}
          workspaceId={workspaceId}
          cwd={cwd}
          presentation="tree"
          onSelectDiffFile={noopSelectFile}
          state={changesState}
          onStateChange={setChangesState}
          activeWorkspaceSelection={selection}
          hideGitActions
          hideRepositoryRow
          allowOpenDiff={false}
          showCommits={false}
          allowOpenPullRequest={false}
        />
      </View>
      <View style={styles.actionBar} testID="console-git-action-bar">
        {CONSOLE_GIT_ACTION_BAR_ORDER.map((id) => (
          <GitActionButton
            key={id}
            id={id}
            action={findGitAction(gitActions, id)}
            blocked={id === "push" && nothingToPush}
            onRun={handleRun}
            initial={id === initialActionId}
          />
        ))}
      </View>
    </View>
  );
}

function resolveActionLabel(action: GitAction): string {
  if (action.status === "pending") return action.pendingLabel;
  if (action.status === "success") return action.successLabel;
  return action.label;
}

function GitActionButton({
  id,
  action,
  blocked,
  onRun,
  initial,
}: {
  id: ConsoleGitActionId;
  action: GitAction | null;
  /** True when this page knows the action has nothing to do, whatever the policy allows. */
  blocked: boolean;
  onRun: (id: ConsoleGitActionId) => void;
  /** The page's first stop: "提交", or "拉取" when there is nothing to commit. */
  initial: boolean;
}) {
  const { t } = useTranslation();
  const handlePress = useCallback(() => onRun(id), [id, onRun]);
  const label = action ? resolveActionLabel(action) : t(`workspace.git.actions.${id}.label`);
  const disabled = !action || action.disabled || blocked;
  const focusable = useThorFocusable({
    id: gitActionFocusId(id),
    onActivate: disabled ? undefined : handlePress,
    radius: GIT_ACTION_RADIUS,
    // The button itself is drawn as a pill, so the ring must be one too (card R1-04).
    shape: "pill",
    initial,
  });
  return (
    <View ref={focusable.ref} onLayout={focusable.onLayout} style={styles.actionButton}>
      <Button
        testID={`console-git-${id}`}
        variant={id === "commit" ? "default" : "secondary"}
        style={styles.actionButtonInner}
        hitSlop={ACTION_HIT_SLOP}
        leftIcon={action?.icon}
        loading={action?.status === "pending"}
        disabled={disabled}
        onPress={handlePress}
      >
        {label}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    minHeight: 0,
  },
  // UX-v2 card S-06: the actions sit under the change list, not above it, so the list keeps the
  // height and the buttons land under the player's thumb. The bar is 44dp tall with 32dp buttons
  // hung on its right end.
  actionBar: {
    height: THOR_BOTTOM.actionBarHeight,
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: theme.spacing[2],
    paddingHorizontal: THOR_BOTTOM.gutter,
    borderTopWidth: theme.borderWidth[1],
    borderTopColor: theme.colors.border,
  },
  // The cursor's wrapper is the button's own size, so the ring hugs it.
  actionButton: {
    height: THOR_BOTTOM.actionButtonHeight,
  },
  // As wide as its label (12dp either side of it), never narrower than 72dp.
  actionButtonInner: {
    height: THOR_BOTTOM.actionButtonHeight,
    minHeight: THOR_BOTTOM.actionButtonHeight,
    minWidth: 72,
    paddingHorizontal: THOR_BOTTOM.gutter,
  },
  // The pill around the upstream branch trigger: 32dp tall, the page header's one trailing control.
  branchPill: {
    height: 32,
    maxWidth: 180,
    justifyContent: "center",
    paddingHorizontal: theme.spacing[1],
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surface2,
  },
  surface: {
    flex: 1,
    minHeight: 0,
  },
}));
