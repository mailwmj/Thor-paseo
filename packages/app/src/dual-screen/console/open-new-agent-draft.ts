import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";

/**
 * `prepareWorkspaceTab` turns the "new" placeholder into a fresh draft id, so every press gets its
 * own draft instead of revealing the previous one.
 */
const NEW_DRAFT_PLACEHOLDER = "new";

/**
 * The lower screen's "+" : the upstream "new agent" action (`workspace.agent.new`) opens a draft
 * tab in the upper workspace. Going through `navigateToWorkspace` is what the routing layer already
 * does for that action, so the upper screen switches to the workspace and reveals the draft.
 */
export function openNewAgentDraft(selection: ActiveWorkspaceSelection): void {
  navigateToWorkspace({
    serverId: selection.serverId,
    workspaceId: selection.workspaceId,
    target: { kind: "draft", draftId: NEW_DRAFT_PLACEHOLDER },
  });
}
