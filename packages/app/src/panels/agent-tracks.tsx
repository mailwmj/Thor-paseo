import type { AgentAddress } from "@getpaseo/protocol/addresses";
import { memo, useCallback, useMemo, type ReactElement, type ReactNode } from "react";
import { BackgroundWorkTrack, createHostBackgroundWorkModel } from "@/background-work";
import { WorkspaceDiffStatPill } from "@/composer/diff-stat-pill";
import { AgentTaskList } from "@/composer/task-list";
import { ComposerTrackBar } from "@/composer/tracks";
import { useIsCompactFormFactor } from "@/constants/layout";
import { usePaneContext } from "@/panels/pane-context";
import { useSettings } from "@/hooks/use-settings";
import { PluginComposerPills } from "@/plugins";
import { useSessionStore } from "@/stores/session-store";
import {
  useArchiveFinishedSubagents,
  useArchiveSubagent,
  useDetachSubagent,
  useSubagentSheetTab,
  useSubagentsForParent,
} from "@/subagents";
import { ParentAgentPill } from "@/subagents/parent";
import { BottomSubagentsTrack, SubagentsTrack } from "@/subagents/track";
import type { TodoEntry } from "@/types/stream";
import { navigateToAgent } from "@/utils/navigate-to-agent";
// THOR(bottom-overlays): confirmations raised by the lower surface stay on the lower screen (O4).
// The switch-off build gets `undefined` here and keeps the upstream `confirmDialog`.
import { confirmBottomDialog, recordBottomUserNavigation, showBottomGitTab } from "@/dual-overlays";
import { buildWorkspaceTabPersistenceKey, type WorkspaceTabTarget } from "@/workspace-tabs/model";
import { openPreferredWorkspaceTarget } from "@/workspace-tabs/open-beside";
import { openComposerChanges } from "@/workspace-tabs/open-supporting-view";

/**
 * The pane's ambient context — workspace changes, subagents, and tasks — as a row of pills above
 * the composer.
 *
 * The row shares the composer's keyboard transform and owns the space between itself and the
 * transcript. Each pill owns its action while tab placement stays behind the workspace boundary.
 */
export const AgentTracks = memo(function AgentTracks({
  serverId,
  workspaceId,
  agentId,
  parentAgentId,
  trailingContent,
  isBottomSurface = false,
  compactLayout,
  overlayCompactLayout,
}: {
  serverId: string;
  workspaceId: string;
  agentId: string;
  parentAgentId: string | null;
  // THOR(bottom-composer): Send feedback shares the existing pill rail.
  trailingContent?: ReactNode;
  isBottomSurface?: boolean;
  /**
   * Layout form factor of this surface: the lower screen passes its composer's measured width, so
   * the plugin pills are laid out for the window they are actually in. Omitted (the upper screen
   * and single-screen mode) keeps the window breakpoint.
   */
  compactLayout?: boolean;
  /**
   * Overlay form factor for this surface's panels, from `resolveOverlayCompactLayout`. Every panel
   * on this rail takes it; omitted (the upper screen) keeps the window breakpoint.
   */
  overlayCompactLayout?: boolean;
}): ReactElement {
  const subagentRows = useSubagentsForParent({ serverId, parentAgentId: agentId });
  const tasks = useSessionStore((state): TodoEntry[] | undefined =>
    state.sessions[serverId]?.agentTasks.get(agentId),
  );
  const archiveFinishedSubagents = useArchiveFinishedSubagents({
    serverId,
    parentAgentId: agentId,
    rows: subagentRows,
  });
  const { tabId } = usePaneContext();
  const backgroundWorkCount = useSessionStore((state) => {
    const session = state.sessions[serverId];
    const agent = session?.agents.get(agentId) ?? session?.agentDetails.get(agentId);
    return agent?.backgroundWork?.count ?? 0;
  });
  const backgroundModel = useMemo(
    () => createHostBackgroundWorkModel(serverId, agentId),
    [serverId, agentId],
  );
  const windowCompact = useIsCompactFormFactor();
  // Which layout the pills and the changes view use. The lower screen's window is not the shared
  // one, so its composer hands over the width it measured.
  const isCompact = compactLayout ?? windowCompact;
  const openInSidePane = useSettings((settings) => settings.openInSidePane);
  const workspaceKey = buildWorkspaceTabPersistenceKey({ serverId, workspaceId });
  const canDetachSubagents = useSessionStore(
    (state) => state.sessions[serverId]?.serverInfo?.features?.agentDetach === true,
  );
  const confirm = isBottomSurface ? confirmBottomDialog : undefined;
  const archiveSubagent = useArchiveSubagent(confirm);
  const detachSubagent = useDetachSubagent(confirm);
  const openSubagentTarget = useCallback(
    (target: WorkspaceTabTarget) => {
      // THOR(approval-takeover): user navigation takes precedence over restoration.
      if (isBottomSurface) recordBottomUserNavigation();
      openPreferredWorkspaceTarget({
        workspaceKey,
        target,
        source: "subagents",
        preferences: openInSidePane,
        parentTabId: tabId,
      });
    },
    [isBottomSurface, openInSidePane, tabId, workspaceKey],
  );
  const handleOpenSubagent = useCallback(
    ({ serverId: targetServerId, agentId: subagentId }: AgentAddress) => {
      const session = useSessionStore.getState().sessions[targetServerId];
      const agent = session?.agents.get(subagentId) ?? session?.agentDetails.get(subagentId);
      // A subagent in another workspace lives in that workspace's tabs.
      if (
        targetServerId !== serverId ||
        (agent?.workspaceId && agent.workspaceId !== workspaceId)
      ) {
        if (isBottomSurface) recordBottomUserNavigation();
        navigateToAgent({ serverId: targetServerId, agentId: subagentId });
        return;
      }
      openSubagentTarget({ kind: "agent", agentId: subagentId });
    },
    [isBottomSurface, openSubagentTarget, serverId, workspaceId],
  );
  const handleOpenProviderSubagent = useCallback(
    (ownerAgentId: string, subagentId: string) => {
      openSubagentTarget({
        kind: "provider_subagent",
        parentAgentId: ownerAgentId,
        subagentId,
      });
    },
    [openSubagentTarget],
  );
  const sheetTabFor = useSubagentSheetTab(workspaceKey, tabId);
  const handleOpenChanges = useCallback(() => {
    if (!workspaceKey) {
      return;
    }
    // THOR(approval-takeover): a user opening Changes overrides the captured target.
    if (isBottomSurface) recordBottomUserNavigation();
    // THOR(git-console): the lower pill shows the changes on the lower Git tab.
    if (isBottomSurface) {
      showBottomGitTab();
      return;
    }
    openComposerChanges({
      isCompact,
      workspaceKey,
      preferences: openInSidePane,
    });
  }, [isBottomSurface, isCompact, openInSidePane, workspaceKey]);

  // THOR(bottom-composer): Keep the pill while deferring lower sheet pages to P2-07.
  const TrackComponent = isBottomSurface ? BottomSubagentsTrack : SubagentsTrack;
  return (
    <ComposerTrackBar>
      <BackgroundWorkTrack
        model={backgroundModel}
        count={backgroundWorkCount}
        overlayCompactLayout={overlayCompactLayout}
      />
      {parentAgentId ? (
        <ParentAgentPill
          serverId={serverId}
          parentAgentId={parentAgentId}
          onNavigate={isBottomSurface ? recordBottomUserNavigation : undefined}
        />
      ) : null}
      <AgentTaskList tasks={tasks} overlayCompactLayout={overlayCompactLayout} />
      <TrackComponent
        serverId={serverId}
        rows={subagentRows}
        onOpenSubagent={handleOpenSubagent}
        onOpenProviderSubagent={handleOpenProviderSubagent}
        sheetTabFor={sheetTabFor}
        onArchiveSubagent={archiveSubagent}
        onArchiveFinished={archiveFinishedSubagents.archiveFinished}
        archiveFinishedStatus={archiveFinishedSubagents.status}
        onDetachSubagent={canDetachSubagents ? detachSubagent : undefined}
        overlayCompactLayout={overlayCompactLayout}
      />
      <PluginComposerPills
        serverId={serverId}
        workspaceId={workspaceId}
        agentId={agentId}
        compact={isCompact}
        overlayCompactLayout={overlayCompactLayout}
      />
      <WorkspaceDiffStatPill
        serverId={serverId}
        workspaceId={workspaceId}
        onPress={handleOpenChanges}
      />
      {trailingContent}
    </ComposerTrackBar>
  );
});
