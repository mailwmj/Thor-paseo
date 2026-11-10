interface ComposerGeometry {
  height: number;
  bottomInset: number;
  /** The keyboard also covers this space below its shift. */
  safeAreaBottom: number;
  keyboardShift: number;
  /** A docked composer rises this much beyond the keyboard shift; see the placement. */
  keyboardGap: number;
  centered: boolean;
  /**
   * Epoch of the window this geometry belongs to, when the caller has one. A rebuilt surface must
   * not inherit the reserve measured against the previous one (UX-v2 card R2-01).
   */
  generation?: number;
  /**
   * THOR(ux-v2 R2-01): keep the last keyboard reserve while the keyboard is closed. Upstream does,
   * so the conversation above a closed keyboard does not grow into the space it will take again.
   * The lower screen turns it off: its own window is 468dp tall and its IME covers 261dp of it, so
   * a reserve kept after the keyboard closes caps the composer's slot below the composer itself and
   * the dock slides off the bottom edge until the app restarts. Defaults to keeping it.
   */
  retainKeyboardReserve?: boolean;
}

export interface ComposerCapacity {
  keyboardReserve: number;
  capacity: number;
  /** The stationary viewport; a fullscreen composer fills it and lays out the keyboard itself. */
  viewportHeight: number;
  /** The window this capacity was measured against; see `ComposerGeometry.generation`. */
  generation?: number;
}

export function resolveComposerCapacity(input: ComposerGeometry): number {
  "worklet";
  // A centered form only translates by the keyboard overlap, so once the keyboard
  // reaches it the form sits on the keyboard and fits above it, not twice over.
  // A bottom-anchored composer pads the safe area inside its own capacity.
  const available = input.centered
    ? Math.min(
        input.height - input.bottomInset,
        input.height - input.safeAreaBottom - input.keyboardShift,
      )
    : input.height -
      input.bottomInset -
      input.keyboardShift -
      Math.min(input.keyboardGap, input.keyboardShift);
  return Math.max(0, available - 5);
}

export interface ComposerBottomPlacement {
  /** The composer's distance from the window bottom with the keyboard closed. */
  restingPadding: number;
  /** How much further than the keyboard's safe-area overlap the composer rises. */
  keyboardGap: number;
}

/**
 * One bottom distance for the docked composer: the safe-area bottom, never closer to
 * the edge than the content spacing. With the keyboard open it keeps the content
 * spacing above the keyboard.
 */
export function resolveComposerBottomPlacement(input: {
  safeAreaBottom: number;
  contentSpacing: number;
}): ComposerBottomPlacement {
  const restingPadding = Math.max(input.safeAreaBottom, input.contentSpacing);
  return {
    restingPadding,
    // THOR(ux-v2 R2-01): an inset below zero (a window that outlives its surface can report one)
    // would come out as a negative gap, which the dock reads as "move down".
    keyboardGap: Math.max(0, input.safeAreaBottom + input.contentSpacing - restingPadding),
  };
}

/** Space below a centered form that the keyboard fills before the form moves. */
export function resolveCenteredClearance(input: {
  viewportHeight: number;
  safeAreaBottom: number;
  formBottom: number;
}): number {
  return Math.max(0, input.viewportHeight - input.safeAreaBottom - input.formBottom);
}

export function updateComposerCapacity(
  previous: ComposerCapacity | undefined,
  input: ComposerGeometry,
): ComposerCapacity {
  "worklet";
  // THOR(ux-v2 R2-01): measurements belong to the window that made them. A different generation is
  // a different window, so its viewport height and keyboard reserve start from nothing.
  const inherited = previous?.generation === input.generation ? previous : undefined;
  if (input.height <= 0 && inherited) return inherited;
  // Closing the keyboard moves the composer; it does not enlarge its editing
  // capacity. A subsequent keyboard opening supplies the next reservation.
  let keyboardReserve = 0;
  if (input.keyboardShift > 0) keyboardReserve = input.keyboardShift;
  else if (inherited !== undefined && input.retainKeyboardReserve !== false)
    keyboardReserve = inherited.keyboardReserve;
  return {
    keyboardReserve,
    capacity: resolveComposerCapacity({ ...input, keyboardShift: keyboardReserve }),
    viewportHeight: input.height,
    generation: input.generation,
  };
}

/** Compact editing leaves conversation space above the complete composer. */
export function resolveInlineComposerCapacity(
  capacity: number | undefined,
  compact: boolean,
): number | undefined {
  "worklet";
  if (capacity === undefined) return undefined;
  return compact ? capacity * 0.6 : capacity;
}

export interface ComposerSlotLayout {
  compact: boolean;
  fullscreen: boolean;
  /**
   * Share of the capacity the slot may take, when the caller knows better than `compact` does.
   * Defaults to the compact/wide split of `resolveInlineComposerCapacity`.
   */
  fraction?: number;
}

/** The bound on the composer slot: inline capacity, or the whole viewport in fullscreen. */
export function resolveComposerSlotCapacity(
  sizing: ComposerCapacity | undefined,
  layout: ComposerSlotLayout,
): number | undefined {
  "worklet";
  if (sizing === undefined) return undefined;
  if (layout.fullscreen) return sizing.viewportHeight;
  if (layout.fraction !== undefined) return sizing.capacity * layout.fraction;
  return resolveInlineComposerCapacity(sizing.capacity, layout.compact);
}
