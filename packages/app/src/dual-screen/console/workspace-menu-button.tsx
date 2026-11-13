import { useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native-unistyles";
import { SidebarWorkspaceMenu } from "@/components/sidebar/sidebar-workspace-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { WorkspaceRenameModal } from "@/components/workspace-rename-modal";
import { useToast } from "@/contexts/toast-context";
import { toWorktreeArchiveRisk } from "@/git/worktree-archive-warning";
import type { SidebarWorkspaceEntry } from "@/hooks/sidebar-workspaces-view-model";
import { useWorkspaceClipboardActions } from "@/hooks/use-workspace-clipboard-actions";
import { useWorkspaceReadState } from "@/hooks/use-workspace-read-state";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { redirectIfArchivingActiveWorkspace } from "@/utils/sidebar-workspace-archive-redirect";
import { useWorkspaceArchive } from "@/workspace/use-workspace-archive";
import { THOR_BOTTOM } from "../shared/thor-ui";

/**
 * THOR(ux-11 C): the one item the lower screen adds to the workspace's own menu.
 *
 * The upper screen already shows the row's agent — that is what the whole product is — so "open on
 * top" is an action only this screen has. It sits in the same menu as the workspace's own actions
 * rather than in a menu of its own.
 */
export function ConsoleOpenOnTopMenuItem({
  serverId,
  agentId,
  workspaceId,
  testID,
}: {
  serverId: string;
  agentId: string;
  workspaceId: string | undefined;
  testID: string;
}) {
  const { t } = useTranslation();
  const handleSelect = useCallback(() => {
    navigateToAgent({ serverId, agentId, workspaceId });
  }, [agentId, serverId, workspaceId]);
  return (
    <DropdownMenuItem onSelect={handleSelect} testID={testID}>
      {t("console.conversation.openOnTop")}
    </DropdownMenuItem>
  );
}

/**
 * The kebab a lower-screen workspace row carries (UX-v2 cards S-02, S-03).
 *
 * The actions are the sidebar's own: a row here stands for the same workspace, so copying its
 * path, renaming it, marking it read and archiving it must behave the same, and the menu comes
 * from one place rather than being rebuilt on the lower screen. Only the trigger differs — a
 * square `minTarget` target instead of the sidebar's trigger, which is offset against a title
 * rail this layout does not have.
 *
 * THOR(ux-11 C): `open`/`onOpenChange` let the row's own long press (and the pad's A hold) open
 * this same menu, so a row has one menu reached two ways rather than a second menu built for touch.
 */
export function ConsoleWorkspaceMenuButton({
  workspace,
  selected,
  testID,
  open,
  onOpenChange,
  extraItems,
}: {
  workspace: SidebarWorkspaceEntry;
  selected: boolean;
  testID?: string;
  /** Lifted when the row opens the menu from a long press; the kebab works without it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  extraItems?: ReactNode;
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
        open={open}
        onOpenChange={onOpenChange}
        extraItems={extraItems}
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
