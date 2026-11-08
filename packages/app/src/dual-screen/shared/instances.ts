import { createCommandCenterRegistry } from "@/command-center/registry";
import { ComposerEditingSessions } from "@/composer/editing-session";
import { createKeyboardActionDispatcher } from "@/keyboard/keyboard-action-dispatcher";

// Both RN roots run in one JS runtime. Providers borrow these objects; only the upper
// workspace supplies all tabIds to WorkspaceComposerEditingSessionsProvider for retention.
export const sharedRootInstances = {
  dispatcher: createKeyboardActionDispatcher(),
  registry: createCommandCenterRegistry(),
  sessions: new ComposerEditingSessions(),
};
