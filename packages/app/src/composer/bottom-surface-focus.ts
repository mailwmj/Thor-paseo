/**
 * THOR(bottom-keys): the lower composer, reachable from outside the React tree (P2-UX §4, X).
 *
 * The lower screen is a second root, so the gamepad key host cannot hold a ref into it. The one
 * composer that is actually on the lower surface registers its focus entry point here; a second
 * registration (another tab, a draft) replaces the first, and the unmounting owner only clears its
 * own entry.
 */
export function createBottomSurfaceFocus() {
  let focus: (() => void) | null = null;
  let owner: symbol | null = null;

  return {
    register(next: () => void): () => void {
      const token = Symbol("bottom-surface-focus");
      owner = token;
      focus = next;
      return () => {
        if (owner !== token) return;
        owner = null;
        focus = null;
      };
    },
    focus(): boolean {
      if (!focus) return false;
      focus();
      return true;
    },
  };
}

export const bottomSurfaceFocus = createBottomSurfaceFocus();
