/**
 * THOR(ux-v2 F-05): the attachment "+" belongs to every surface except the lower one.
 *
 * On the lower screen the input opens its attach menu as a sheet — `overlayCompactLayout` is
 * pinned to `true` there — and that sheet never paints in the lower window: the press flips the
 * menu's state (the keyboard is dismissed), yet no surface appears, so the button reads as dead.
 * `S-05`/`S-06` will need the same answer before their menus can hang off the lower page headers.
 *
 * Hidden rather than left dead: the upload targets are reachable from the upper composer, and the
 * card that owns the surface (F-05) prefers an absent control over one that does nothing.
 */
export function resolveShowsAttachButton(input: {
  showAttachments: boolean;
  isBottomSurface: boolean;
}): boolean {
  return input.showAttachments && !input.isBottomSurface;
}
