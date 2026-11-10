import type {
  TerminalSurfaceKeyInput,
  TerminalSurfaceTarget,
} from "@/terminal/runtime/terminal-surface-input";
import type { ThorKeyIntent, ThorFocusDirection } from "./key-table";

/**
 * THOR(gamepad-keys): what each intent does, expressed as the side effects it asks for.
 *
 * The intents themselves are decided in `key-table.ts`; this file only says which handler an
 * intent reaches, so a key's behaviour can be asserted without mounting either screen.
 */
export interface ThorKeyHandlers {
  /** Previous / next tab of the upper workspace. */
  topTab(delta: 1 | -1): void;
  /** Previous / next workspace, in the order the lower "projects" tab lists them. */
  workspace(delta: 1 | -1): void;
  /** Back to the last other upper tab the user was looking at. */
  previousTopTab(): void;
  /** The same draft tab the lower "+" opens. */
  newAgent(): void;
  /** Focuses the lower composer, which raises the keyboard. */
  focusInput(): void;
  /** Lower screen back to "input", closing its conversation page and subpage. */
  backToInput(): void;
  dismissKeyboard(): void;
  dismissOverlay(): void;
  closeConversation(): void;
  closeMoreSubpage(): void;
  /** THOR(browser): the upper browser tab goes back one page in its own history. */
  browserBack(): void;
  approvalAllow(): void;
  approvalDeny(): void;
  /** The lower screen's focus cursor, one step in a direction (UX-v2 card T-04). */
  focusMove(direction: ThorFocusDirection): void;
  /** A on a focused element: run that element's own action. */
  focusActivate(): void;
  /** A key the upper terminal owns, at that terminal. */
  terminalKey(target: TerminalSurfaceTarget, input: TerminalSurfaceKeyInput): void;
  /** L3: hand the pad to the terminal, or take it back. */
  toggleTerminalPassThrough(): void;
}

export function applyThorKeyIntent(intent: ThorKeyIntent, handlers: ThorKeyHandlers): void {
  switch (intent.kind) {
    case "none":
      return;
    case "top-tab":
      handlers.topTab(intent.delta);
      return;
    case "workspace":
      handlers.workspace(intent.delta);
      return;
    case "previous-top-tab":
      handlers.previousTopTab();
      return;
    case "new-agent":
      handlers.newAgent();
      return;
    case "focus-input":
      handlers.focusInput();
      return;
    case "back-to-input":
      handlers.backToInput();
      return;
    case "dismiss-keyboard":
      handlers.dismissKeyboard();
      return;
    case "dismiss-overlay":
      handlers.dismissOverlay();
      return;
    case "close-conversation":
      handlers.closeConversation();
      return;
    case "close-more-subpage":
      handlers.closeMoreSubpage();
      return;
    case "browser-back":
      handlers.browserBack();
      return;
    case "approval-allow":
      handlers.approvalAllow();
      return;
    case "approval-deny":
      handlers.approvalDeny();
      return;
    case "focus-move":
      handlers.focusMove(intent.direction);
      return;
    case "focus-activate":
      handlers.focusActivate();
      return;
    case "terminal-key":
      handlers.terminalKey(intent.target, intent.input);
      return;
    case "toggle-terminal-pass-through":
      handlers.toggleTerminalPassThrough();
      return;
  }
}
