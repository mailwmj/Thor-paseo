/**
 * Form factor to hand the overlay primitives (`Combobox`, `MenuRoot`, `AdaptiveModalSheet`).
 *
 * On the lower screen this is fixed `true`, not measured. A `Modal` opened here presents on the
 * activity's display — the upper screen — and P2-01 O3 records a crash risk on that path, so an
 * overlay falling through to the wide branch is a correctness fault, not a layout choice. A lower
 * surface can genuinely measure wide (P2-02 saw its density jump mid-open, which puts the width
 * past 600dp), so "it is a phone" is not something this can rely on.
 *
 * The composer's own layout keeps the measured value (`useBottomSurfaceMetrics`), which is a
 * separate decision: labels, density and control sizes still follow the real width. Pass `false`
 * for the upper surface and single-screen mode, where the window breakpoint is the right answer.
 */
export function resolveOverlayCompactLayout(isBottomSurface: boolean): true | undefined {
  return isBottomSurface ? true : undefined;
}
