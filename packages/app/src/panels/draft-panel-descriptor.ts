import type { ComponentType } from "react";
import { i18n } from "@/i18n/i18next";
import { projectNameForWorkspace } from "@/hooks/sidebar-workspaces-view-model";
import type { PanelDescriptor, PanelIconProps } from "@/panels/panel-registry";
import type { WorkspaceDescriptor } from "@/stores/session-store";

export function buildDraftPanelDescriptor(input: {
  isCreating: boolean;
  pendingPrompt?: string | null;
  icon: ComponentType<PanelIconProps>;
  /**
   * THOR(new-agent-draft): `project/workspace` the draft will become an agent in, when the caller
   * knows it. P2-UX D3 makes the workspace part of the draft's name, so the upper screen says what
   * the "+" is about to create; absent means the upstream label, unchanged.
   */
  workspaceIdentity?: string | null;
}): PanelDescriptor {
  const { icon, isCreating, pendingPrompt } = input;
  const newAgentLabel = draftTitle(input.workspaceIdentity);
  const creatingLabel = pendingPrompt?.trim() || newAgentLabel;
  if (isCreating) {
    return {
      label: creatingLabel,
      subtitle: i18n.t("panels.draft.creatingAgent"),
      tooltip: creatingLabel,
      titleState: "ready",
      icon,
      statusBucket: "running",
    };
  }

  return {
    label: newAgentLabel,
    subtitle: newAgentLabel,
    tooltip: newAgentLabel,
    titleState: "ready",
    icon,
    statusBucket: null,
  };
}

/**
 * THOR(new-agent-draft): the `project/workspace` a draft names, from the same fields the sidebar
 * labels a workspace with. P2-UX D3: the "+" says where it is creating the agent.
 */
export function formatDraftWorkspaceIdentity(workspace: WorkspaceDescriptor): string {
  return `${projectNameForWorkspace(workspace)}/${workspace.name}`;
}

/** "New agent", or "New agent @ project/workspace" when there is a workspace to name. */
function draftTitle(workspaceIdentity: string | null | undefined): string {
  const newAgentLabel = i18n.t("panels.draft.newAgent");
  const identity = workspaceIdentity?.trim();
  return identity ? `${newAgentLabel} @ ${identity}` : newAgentLabel;
}
