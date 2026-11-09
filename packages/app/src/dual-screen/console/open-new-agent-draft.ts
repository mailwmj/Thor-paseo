import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { useConsoleTabStore } from "./console-tab-store";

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

/**
 * Everything the lower screen does once a workspace is known: the draft tab in the upper screen,
 * and the lower editor parked on the tab that first instruction is typed into (P2-UX D5). Selecting
 * the tab also drops the page that asked for it — the picker or the conversation (P2-UX §3c).
 */
export function startNewAgentDraft(selection: ActiveWorkspaceSelection): void {
  openNewAgentDraft(selection);
  useConsoleTabStore.getState().setActiveTab("input");
}

/**
 * THOR(gamepad-keys): the console's one "new agent" entry, shared by the tab bar's "+" and Start
 * (P2-UX §4). A draft needs an upper workspace: with one the draft tab opens, without one the lower
 * screen asks which workspace first (card step 1). Either way the conversation page steps aside
 * first (P2-UX §3c), which is what Start used to skip.
 */
export function startNewAgentFromConsole(selection: ActiveWorkspaceSelection | null): void {
  const tabs = useConsoleTabStore.getState();
  tabs.closeConversation();
  if (!selection) {
    tabs.openNewAgentPicker();
    return;
  }
  startNewAgentDraft(selection);
}
