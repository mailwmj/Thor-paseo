import { useCallback, useState } from "react";
import { StyleSheet } from "react-native-unistyles";
import { SidebarWorkspaceMenu } from "@/components/sidebar/sidebar-workspace-menu";
import { WorkspaceRenameModal } from "@/components/workspace-rename-modal";
import { useToast } from "@/contexts/toast-context";
import { toWorktreeArchiveRisk } from "@/git/worktree-archive-warning";
import type { SidebarWorkspaceEntry } from "@/hooks/sidebar-workspaces-view-model";
import { useWorkspaceClipboardActions } from "@/hooks/use-workspace-clipboard-actions";
import { useWorkspaceReadState } from "@/hooks/use-workspace-read-state";
import { redirectIfArchivingActiveWorkspace } from "@/utils/sidebar-workspace-archive-redirect";
import { useWorkspaceArchive } from "@/workspace/use-workspace-archive";
import { THOR_BOTTOM } from "../shared/thor-ui";

/**
 * The kebab a lower-screen workspace row carries (UX-v2 cards S-02, S-03).
 *
 * The actions are the sidebar's own: a row here stands for the same workspace, so copying its
 * path, renaming it, marking it read and archiving it must behave the same, and the menu comes
 * from one place rather than being rebuilt on the lower screen. Only the trigger differs — a
 * square `minTarget` target instead of the sidebar's trigger, which is offset against a title
 * rail this layout does not have.
 */
export function ConsoleWorkspaceMenuButton({
  workspace,
  selected,
  testID,
}: {
  workspace: SidebarWorkspaceEntry;
  selected: boolean;
  testID?: string;
}) {
  const toast = useToast();
  const clipboard = useWorkspaceClipboardActions();
  const [renameOpen, setRenameOpen] = useState(false);
  const readState = useWorkspaceReadState({
    serverId: workspace.serverId,
    workspaceId: workspace.workspaceId,
  });

  const redirectAfterArchive = useCallback(() => {
    redirectIfArchivingActiveWorkspace({
      serverId: workspace.serverId,
      workspaceId: workspace.workspaceId,
      activeWorkspaceSelection: selected
        ? { serverId: workspace.serverId, workspaceId: workspace.workspaceId }
        : null,
    });
  }, [selected, workspace.serverId, workspace.workspaceId]);

  const archiveController = useWorkspaceArchive({
    serverId: workspace.serverId,
    workspaceId: workspace.workspaceId,
    workspaceKind: workspace.workspaceKind,
    name: workspace.name,
    ...toWorktreeArchiveRisk(workspace),
    onArchiveStarted: redirectAfterArchive,
  });

  const handleMarkAsRead = useCallback(() => {
    void readState.clearAttention().catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : String(error));
    });
  }, [readState, toast]);

  const handleMarkAsUnread = useCallback(() => {
    void readState.markUnread().catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : String(error));
    });
  }, [readState, toast]);

  const handleCloseRename = useCallback(() => setRenameOpen(false), []);
  const handleOpenRename = useCallback(() => setRenameOpen(true), []);
  const handleCopyPath = useCallback(() => clipboard.copyPath(workspace), [clipboard, workspace]);
  const handleCopyBranchName = useCallback(
    () => clipboard.copyBranchName(workspace),
    [clipboard, workspace],
  );

  return (
    <>
      <SidebarWorkspaceMenu
        workspaceKey={workspace.workspaceKey}
        serverId={workspace.serverId}
        workspaceId={workspace.workspaceId}
        workspaceLabels={workspace.labels}
        onCopyPath={handleCopyPath}
        onCopyBranchName={workspace.projectKind === "git" ? handleCopyBranchName : undefined}
        onRename={handleOpenRename}
        onMarkAsRead={readState.hasClearableAttention ? handleMarkAsRead : undefined}
        onMarkAsUnread={readState.canMarkUnread ? handleMarkAsUnread : undefined}
        onArchive={archiveController.archive}
        openInFileManagerPath={workspace.workspaceDirectory}
        triggerStyle={styles.menuTrigger}
        triggerTestID={testID}
      />
      <WorkspaceRenameModal
        visible={renameOpen}
        workspace={workspace}
        onClose={handleCloseRename}
      />
    </>
  );
}

const styles = StyleSheet.create(() => ({
  menuTrigger: {
    width: THOR_BOTTOM.minTarget,
    height: THOR_BOTTOM.minTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    marginLeft: 0,
    marginTop: 0,
    marginRight: 0,
  },
}));
