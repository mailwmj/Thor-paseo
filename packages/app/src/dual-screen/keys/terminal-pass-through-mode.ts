/**
 * THOR(gamepad-keys): L3's switch for the terminal pass-through (P2-UX §4, P2-13b).
 *
 * While the upper screen shows a terminal the pad types into it, which makes the face buttons and
 * the cross unavailable to the lower screen. L3 mutes that, and the next L3 brings it back. The
 * switch has no meaning outside a terminal, and arriving at another terminal — or at none — starts
 * from the default again, so the mode is `reset` whenever the terminal the editor types into
 * changes.
 */
export interface TerminalPassThroughMode {
  /** True by default: a press the terminal owns goes to the terminal. */
  getEnabled(): boolean;
  toggle(): void;
  /** Back to the default, for when the upper screen stops showing the terminal being typed into. */
  reset(): void;
}

export function createTerminalPassThroughMode(): TerminalPassThroughMode {
  let enabled = true;
  return {
    getEnabled: () => enabled,
    toggle: () => {
      enabled = !enabled;
    },
    reset: () => {
      enabled = true;
    },
  };
}

export const terminalPassThroughMode = createTerminalPassThroughMode();
