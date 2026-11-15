import { useCallback, useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Composer } from "@/composer";
import { useComposerEditingSession, useComposerFullscreen } from "@/composer/editing-session";
import { useAgentInputDraft } from "@/composer/draft/input-draft";
import type { MessagePayload } from "@/composer/types";
import { buildNewWorkspaceDraftKey } from "@/stores/draft-keys";
import { useFormPreferences } from "@/hooks/use-form-preferences";
import { useHostFeature } from "@/runtime/host-features";
import { getHostRuntimeStore } from "@/runtime/host-runtime";
import { getWorktreeSupportForHostProject } from "@/projects/host-project-model";
import { useNewWorkspaceSetupState } from "@/screens/new-workspace/setup-model";
import {
  createWorkspaceWithAgent,
  prepareFirstWorkspaceAgent,
} from "@/screens/new-workspace/create-workspace-with-agent";
import { normalizeAgentSnapshot } from "@/utils/agent-snapshots";
import { applyLegacyDaemonWorkspaceOwnership } from "@/workspace/legacy-daemon-workspaces";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { openBottomConversation } from "../console/conversation/open-conversation";
import { useConsoleTabStore, type BottomNewWorkspace } from "../console/console-tab-store";

const noopClear = () => {};

export function NewWorkspaceComposer({
  entry,
  compact,
  surfaceHeight,
  onFullscreenChange,
}: {
  entry: BottomNewWorkspace;
  compact: boolean;
  surfaceHeight?: number;
  onFullscreenChange: (fullscreen: boolean) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const editingSession = useComposerEditingSession("chat");
  const fullscreen = useComposerFullscreen(editingSession);
  useEffect(() => {
    onFullscreenChange(fullscreen);
    return () => onFullscreenChange(false);
  }, [fullscreen, onFullscreenChange]);
  const { preferences } = useFormPreferences();
  const supportsMultiplicity = useHostFeature(entry.serverId, "workspaceMultiplicity");
  const supportsForgeSearch = useHostFeature(entry.serverId, "forgeSearch");
  const state = useNewWorkspaceSetupState(entry.setup);
  const cwd =
    entry.project.hosts.find((host) => host.serverId === entry.serverId)?.iconWorkingDir ?? "";
  const canCreateWorktree =
    supportsMultiplicity &&
    getWorktreeSupportForHostProject({ project: entry.project, serverId: entry.serverId }) !==
      "unsupported";
  const isolation =
    (state.manualIsolation ?? preferences.isolation) === "worktree" && canCreateWorktree
      ? "worktree"
      : "local";
  const draftKey = buildNewWorkspaceDraftKey(entry.draftId);
  const draft = useAgentInputDraft({
    draftKey,
    composer: {
      initialServerId: entry.serverId,
      context: "new-workspace",
      isVisible: true,
      lockedWorkingDir: cwd,
    },
  });
  const composerState = draft.composerState;
  const controls = useMemo(
    () => (composerState ? { ...composerState.agentControls, disabled: entry.pending } : undefined),
    [composerState, entry.pending],
  );
  const submit = useCallback(
    async (payload: MessagePayload) => {
      const current = useConsoleTabStore.getState().newWorkspace;
      if (!current || current.draftId !== entry.draftId || current.pending) return;
      useConsoleTabStore.getState().setNewWorkspaceSubmission(true, null);
      try {
        if (!composerState) throw new Error(t("newWorkspace.errors.composerStateRequired"));
        const provider = composerState.selectedProvider;
        if (!provider) throw new Error(t("newWorkspace.errors.selectModel"));
        await composerState.persistFormPreferences();
        const { agent, workspaceNamingAttachments } = await prepareFirstWorkspaceAgent({
          payload,
          composerState,
          provider,
          draftId: entry.draftId,
          supportsForgeSearch,
        });
        const result = await createWorkspaceWithAgent({
          serverId: entry.serverId,
          project: entry.project,
          sourceDirectory: cwd,
          isolation,
          supportsWorkspaceMultiplicity: supportsMultiplicity,
          selectedItem: state.pickerSelection.selectedItem,
          branchName: state.branch,
          metadata: state.metadata,
          idempotencyKey: entry.draftId,
          worktreeSlug: entry.worktreeSlug,
          queryClient,
          resolveClient: () => {
            const client = getHostRuntimeStore().getClient(entry.serverId);
            if (!client?.isConnected) throw new Error(t("newWorkspace.errors.hostDisconnected"));
            return client;
          },
          mergeWorkspaces: (serverId, workspaces) =>
            getHostRuntimeStore().acceptWorkspaceSnapshots(serverId, workspaces),
          createFailedMessage: t("newWorkspace.errors.createWorktreeFailed"),
          prompt: payload.text,
          attachments: workspaceNamingAttachments,
          agent,
        });
        getHostRuntimeStore().acceptAgentSnapshot(
          entry.serverId,
          applyLegacyDaemonWorkspaceOwnership({
            serverId: entry.serverId,
            agent: normalizeAgentSnapshot(result.agent, entry.serverId),
          }),
        );
        draft.clear("sent");
        if (useConsoleTabStore.getState().newWorkspace?.draftId !== entry.draftId) return;
        navigateToAgent({
          serverId: entry.serverId,
          workspaceId: result.workspaceId,
          agentId: result.agentId,
          asTab: true,
        });
        openBottomConversation({
          serverId: entry.serverId,
          workspaceId: result.workspaceId,
          agentId: result.agentId,
          source: "projects",
          sourceFocusId: entry.sourceFocusId,
        });
      } catch (error) {
        if (useConsoleTabStore.getState().newWorkspace?.draftId === entry.draftId)
          useConsoleTabStore
            .getState()
            .setNewWorkspaceSubmission(false, t("newWorkspace.errors.createWorkspaceFailed"));
        throw error;
      }
    },
    [
      composerState,
      cwd,
      draft,
      entry,
      isolation,
      queryClient,
      state,
      supportsForgeSearch,
      supportsMultiplicity,
      t,
    ],
  );
  return (
    <Composer
      agentId={draftKey}
      serverId={entry.serverId}
      isPaneFocused
      isBottomSurface
      isCompactLayout={compact}
      surfaceHeight={surfaceHeight}
      placeholder={t("newWorkspace.title")}
      onSubmitMessage={submit}
      hideSubmitError
      isSubmitLoading={entry.pending}
      submitBehavior="preserve-and-lock"
      blurOnSubmit
      textSource={draft.textSource}
      onChangeText={draft.editText}
      textReplacement={draft.textReplacement}
      attachments={draft.attachments}
      onChangeAttachments={draft.setAttachments}
      cwd={cwd}
      clearDraft={noopClear}
      editingSession={editingSession}
      commandDraft={composerState?.commandDraft}
      agentControls={controls}
    />
  );
}
