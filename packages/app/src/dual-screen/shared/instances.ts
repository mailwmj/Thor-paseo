import { createCommandCenterRegistry } from "@/command-center/registry";
import { ComposerEditingSessions } from "@/composer/editing-session";
import { createKeyboardActionDispatcher } from "@/keyboard/keyboard-action-dispatcher";
import { createAddHostFlow } from "@/hosts/add-host/internal/model";

// Both RN roots run in one JS runtime. Providers borrow these objects; only the upper
// workspace supplies all tabIds to WorkspaceComposerEditingSessionsProvider for retention.
export const sharedRootInstances = {
  dispatcher: createKeyboardActionDispatcher(),
  registry: createCommandCenterRegistry(),
  sessions: new ComposerEditingSessions(),
  // The add-host flow owns its modals, and only the upper root renders `AddHostFlowHost`.
  // The lower screen borrows this instance so `useAddHost` there is the same flow, not a second
  // one whose host nobody draws.
  addHost: createAddHostFlow(),
};
