/**
 * THOR(bottom-keys): the lower composer, reachable from outside the React tree (P2-UX §4, X).
 *
 * The lower screen is a second root, so the gamepad key host cannot hold a ref into it. The one
 * composer that is actually on the lower surface registers its focus entry point here; a second
 * registration (another tab, a draft) replaces the first, and the unmounting owner only clears its
 * own entry.
 *
 * THOR(smallfix-1): a registration also says whether its editor holds focus. A caller that has to
 * ask the IME a second time needs to tell "the editor is focused but the keyboard never came up"
 * apart from "the press reached nothing", so the answer has to come from the editor itself.
 */
export function createBottomSurfaceFocus() {
  let focus: (() => void) | null = null;
  let focused: (() => boolean) | null = null;
  let owner: symbol | null = null;

  return {
    register(next: () => void, isFocused?: () => boolean): () => void {
      const token = Symbol("bottom-surface-focus");
      owner = token;
      focus = next;
      focused = isFocused ?? null;
      return () => {
        if (owner !== token) return;
        owner = null;
        focus = null;
        focused = null;
      };
    },
    focus(): boolean {
      if (!focus) return false;
      focus();
      return true;
    },
    /** Whether the registered editor holds focus; false when nothing is registered. */
    holdsFocus(): boolean {
      return focused?.() ?? false;
    },
  };
}

export const bottomSurfaceFocus = createBottomSurfaceFocus();
