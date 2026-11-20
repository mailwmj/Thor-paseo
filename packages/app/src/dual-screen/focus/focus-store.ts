import type { FocusScrollViewport } from "@/components/ui/focus-scroll";
import {
  pickInDirection,
  type ThorFocusCandidate,
  type ThorFocusDirection,
  type ThorFocusRect,
} from "./focus-geometry";

/**
 * THOR(ux-v2): the lower screen's focus cursor (card T-04).
 *
 * The cross used to be handed to the system on a free lower screen, and system focus draws nothing
 * on a React Native view, so the gamepad's main input had no visible result. This holds one cursor:
 * which element has it, whether it is showing, and what a press moves it to.
 *
 * A module singleton, like the other lower-screen stores: the key table is read from the *upper*
 * root (native publishes presses from whichever screen has focus) while the elements are registered
 * by the lower screen's tree, so both need the same instance without a React boundary.
 *
 * Nothing here measures. Elements hand in surface-relative rects from `onLayout` + `measureInWindow`;
 * an element that has not been measured yet is not a candidate.
 *
 * The remembered position belongs to one page (UX-v2 card R1-01): the host names what the lower
 * screen is showing with `setPage`, and a change forgets where the cursor was. Without that, a
 * cursor left on the old page would jump back to it on the next press — a tab segment would even
 * pull the page back with it.
 */

/** The two bands the cursor moves between: the tab bar above, the page below. */
export type ThorFocusGroup = "tabbar" | "content";

/**
 * What the ring takes its corners from (UX-v2 card R1-04): the element's own radius, or a full
 * pill for the controls that are drawn as pills (a `Button`, a tab segment, the branch capsule).
 */
export type ThorFocusShape = "rect" | "pill";

interface ThorFocusRegistration {
  id: string;
  group: ThorFocusGroup;
  /** The nearest enclosing `trap` scope, or `null`. Movement never leaves this set. */
  trapId: string | null;
  /**
   * This element is where its band starts (UX-v2 card S-12): a page's first row, a card's first
   * option, the Ⓐ button. It wins over plain registration order, which keeps "the first stop" from
   * being whichever sibling happened to mount first.
   */
  initial?: boolean;
  radius: number;
  shape: ThorFocusShape;
  /** Whether `ThorFocusRing` also paints the translucent `interactionHighlight` fill. */
  highlight: boolean;
  /** Optional ring stroke width override; defaults to `THOR_BOTTOM.focusRingWidth`. */
  ringWidth?: number;
  /**
   * This element wins a tie in a move (card R1-03): the card's Ⓐ action shares its row with Ⓑ, so
   * geometry alone would always send ↓ to whichever registered first.
   */
  preferred?: boolean;
  /**
   * The ring layer that draws this element's ring, for an element inside a region that clips
   * (card R1-03). `null`/absent: the root layer, over the whole screen.
   */
  ringLayer?: string | null;
  /**
   * A button the pad cannot press right now (card R1-03): the cross skips it, and A never reaches
   * it. It stays registered, so a button that becomes pressable again keeps its measured rect.
   */
  disabled?: boolean;
  rect: ThorFocusRect | null;
  onActivate: (() => void) | undefined;
  /**
   * The row's own "open on top" (P2-30): the action its menu carries as one item. It is always
   * wrapped by the element, so whether the stop has one is [hasOpenOnTop], not this being absent —
   * a status row mounts before the agent that gives it the action exists.
   */
  onOpenOnTop: (() => void) | undefined;
  /** Whether that action exists right now; Y reads it at press time. */
  hasOpenOnTop: boolean;
  /** Runs when the cursor lands here; a tab segment uses it to switch tabs. */
  onFocus: (() => void) | undefined;
  /**
   * Brings the element into view when the cursor lands here (`ScrollView` hosts). It receives the
   * element's own rect, so the host can reveal the whole thing rather than align a stored offset
   * (card R1-03).
   */
  scrollIntoView: ((rect: ThorFocusRect) => void) | undefined;
}

/** A registration without the fields the store owns; `shape` falls back to the element's rect. */
type ThorFocusRegistrationInput = Omit<
  ThorFocusRegistration,
  "id" | "rect" | "shape" | "highlight" | "onOpenOnTop" | "hasOpenOnTop"
> & {
  shape?: ThorFocusShape;
  /** Defaults to `true`. Set `false` when the focused control already paints its own selected fill. */
  highlight?: boolean;
  /** The row's own "open on top"; only a row that has such an action registers one (P2-30). */
  onOpenOnTop?: () => void;
  /** Whether it exists at registration; absent means no, and only a press re-reads it. */
  hasOpenOnTop?: boolean;
};

export interface ThorFocusSnapshot {
  /** The element holding the cursor, showing or hidden. */
  focusedId: string | null;
  /** Whether the ring is drawn. A touch hides it without forgetting where it was. */
  visible: boolean;
  /** Surface-relative geometry of the focused element, for the ring. */
  ring: {
    rect: ThorFocusRect;
    radius: number;
    shape: ThorFocusShape;
    /** Which ring layer draws it (card R1-03); `null` for the root layer. */
    layer: string | null;
    /** Whether `ThorFocusRing` also paints `interactionHighlight` over the element. */
    highlight: boolean;
    /** Optional ring stroke width override; omitted uses `THOR_BOTTOM.focusRingWidth`. */
    ringWidth?: number;
  } | null;
}

const EMPTY: ThorFocusSnapshot = { focusedId: null, visible: false, ring: null };

export function createThorFocusStore() {
  /** Insertion order is the tie-breaker, so it is a Map and never sorted. */
  const registrations = new Map<string, ThorFocusRegistration>();
  const initialIdByGroup: Record<ThorFocusGroup, string | null> = { tabbar: null, content: null };
  const listeners = new Set<() => void>();
  let snapshot: ThorFocusSnapshot = EMPTY;
  /**
   * The page the remembered position belongs to, as the host last named it. `null` until the first
   * page reports itself.
   */
  let pageKey: string | null = null;
  /**
   * The traps on screen. Movement stays inside one of them, and the key table has to know a card or
   * a sheet is holding the cross (S-12 opens the limit T-04 left here).
   */
  const traps = new Set<string>();
  const trapListeners = new Set<() => void>();
  /**
   * Whether the cursor should be showing, independent of whether the element has been measured yet.
   * A row that mounts before its first layout pass would otherwise show up only after the next
   * press, because "unmeasured" and "hidden by a touch" would look the same.
   */
  let showing = false;
  /**
   * Elements re-measure when this fires (card R1-03): a scroll moves every row without a layout
   * pass, so the rects the cursor holds would point at where the rows used to be.
   */
  const remeasureListeners = new Set<() => void>();
  /**
   * THOR(p2-34a): the last valid viewport and scroll delta from the right stick, kept so stops that
   * finish remeasuring asynchronously on the frame after `scrollBy`/`end` can still hand off or
   * reveal focus accurately. Cleared on any press, touch, page switch or trap change; `move()`
   * never reads it.
   */
  let pendingStickScroll: { viewport: FocusScrollViewport; deltaDp: number } | null = null;

  function publish(next: ThorFocusSnapshot) {
    if (
      next.focusedId === snapshot.focusedId &&
      next.visible === snapshot.visible &&
      next.ring === snapshot.ring
    ) {
      return;
    }
    snapshot = next;
    for (const listener of listeners) listener();
  }

  function ringFor(id: string | null): ThorFocusSnapshot["ring"] {
    if (!id) return null;
    const registration = registrations.get(id);
    if (!registration?.rect) return null;
    return {
      rect: registration.rect,
      radius: registration.radius,
      shape: registration.shape,
      layer: registration.ringLayer ?? null,
      highlight: registration.highlight,
      ringWidth: registration.ringWidth,
    };
  }

  function publishFocus(id: string | null, visible: boolean) {
    showing = visible;
    publish({ focusedId: id, visible: visible && ringFor(id) !== null, ring: ringFor(id) });
  }

  /**
   * The first element that declares itself the start of `matches`, else the first registered. A
   * measured element wins over an unmeasured one of the same rank: the ring has to be able to draw
   * where the cursor lands.
   */
  function firstMatching(matches: (registration: ThorFocusRegistration) => boolean): string | null {
    let initialMeasured: string | null = null;
    let anyMeasured: string | null = null;
    let initialUnmeasured: string | null = null;
    let anyUnmeasured: string | null = null;
    for (const registration of registrations.values()) {
      if (registration.disabled) continue;
      if (!matches(registration)) continue;
      const measured = registration.rect !== null;
      if (registration.initial) {
        if (measured) initialMeasured ??= registration.id;
        else initialUnmeasured ??= registration.id;
      } else if (measured) {
        anyMeasured ??= registration.id;
      } else {
        anyUnmeasured ??= registration.id;
      }
    }
    return initialMeasured ?? anyMeasured ?? initialUnmeasured ?? anyUnmeasured;
  }

  /** The next group's first button, used when the cursor falls back to a band. */
  function firstInGroup(group: ThorFocusGroup): string | null {
    const declared = initialIdByGroup[group];
    if (declared && registrations.has(declared)) return declared;
    return firstMatching((registration) => registration.group === group);
  }

  /** The first element inside an open trap — the card or sheet holding the lower screen. */
  function firstTrapped(): string | null {
    return firstMatching(
      (registration) => registration.trapId !== null && traps.has(registration.trapId),
    );
  }

  /** The first element of one trap, which is the stop a card's cursor arrives on. */
  function firstInTrap(trapId: string): string | null {
    return firstMatching((registration) => registration.trapId === trapId);
  }

  /**
   * THOR(p2-34a): a stop is eligible during stick scrolling only when it fits completely inside
   * the viewport. Unlike `revealOffset`, we do not enforce a 16dp margin at the top edge because
   * scrolled-to-top lists (such as input reminders with 8dp top padding) legitimately place their
   * first row closer than 16dp to `viewport.top`.
   */
  function isStopInViewport(rect: ThorFocusRect, viewport: FocusScrollViewport): boolean {
    if (viewport.height <= 0) return false;
    const viewportBottom = viewport.top + viewport.height - (viewport.bottomInset ?? 0);
    if (viewportBottom <= viewport.top) return false;
    return rect.y >= viewport.top && rect.y + rect.height <= viewportBottom;
  }

  function isInStickScope(registration: ThorFocusRegistration): boolean {
    return traps.size > 0
      ? registration.trapId !== null && traps.has(registration.trapId)
      : registration.group === "content";
  }

  function visibleStopsInViewport(viewport: FocusScrollViewport): ThorFocusCandidate<string>[] {
    if (viewport.height <= 0) return [];
    const stops: ThorFocusCandidate<string>[] = [];
    for (const registration of registrations.values()) {
      if (registration.disabled || !registration.rect || !isInStickScope(registration)) continue;
      if (!isStopInViewport(registration.rect, viewport)) continue;
      stops.push({ key: registration.id, rect: registration.rect });
    }
    stops.sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x);
    return stops;
  }

  /**
   * THOR(p2-34a): keep focus on screen on a completely visible stop while the right stick scrolls,
   * so pressing A activates the highlighted stop directly. Hides the ring only when the viewport
   * contains no completely visible stop.
   */
  function applyStickScroll(
    viewport: FocusScrollViewport,
    deltaDp: number,
    updatedRectId?: string,
  ) {
    const stops = visibleStopsInViewport(viewport);
    if (stops.length === 0) {
      if (snapshot.focusedId !== null || showing) publishFocus(null, false);
      return;
    }

    const current = snapshot.focusedId ? registrations.get(snapshot.focusedId) : undefined;
    if (
      current &&
      !current.disabled &&
      current.rect &&
      isInStickScope(current) &&
      isStopInViewport(current.rect, viewport)
    ) {
      if (!showing || snapshot.focusedId !== current.id || updatedRectId === current.id) {
        publishFocus(current.id, true);
      }
      return;
    }

    // Focus was already inside this scrollable scope and left the viewport: land on the edge it
    // exited toward (topmost when scrolling down, bottommost when scrolling up). Entering from the
    // tab bar or empty focus starts at the first completely visible stop in scope.
    const nextStop =
      current && isInStickScope(current) && deltaDp < 0 ? stops[stops.length - 1] : stops[0];
    if (!nextStop) return;
    const changed = snapshot.focusedId !== nextStop.key;
    publishFocus(nextStop.key, true);
    if (changed) registrations.get(nextStop.key)?.onFocus?.();
  }

  function moveWithinGroup(
    from: ThorFocusRegistration,
    direction: ThorFocusDirection,
  ): string | null {
    if (!from.rect) return null;
    const candidates: ThorFocusCandidate<string>[] = [];
    for (const registration of registrations.values()) {
      if (registration.id === from.id) continue;
      if (registration.group !== from.group) continue;
      if (registration.trapId !== from.trapId) continue;
      if (registration.disabled) continue;
      if (!registration.rect) continue;
      candidates.push({
        key: registration.id,
        rect: registration.rect,
        preferred: registration.preferred,
      });
    }
    return pickInDirection(from.rect, candidates, direction);
  }

  let pendingRestoreId: string | null = null;
  let pendingInitialFocusGroup: ThorFocusGroup | null = null;

  function focus(id: string, visible = true, remeasure = true) {
    pendingStickScroll = null;
    const registration = registrations.get(id);
    if (!registration) return;
    publishFocus(id, visible);
    if (registration.rect && registration.scrollIntoView) {
      registration.scrollIntoView(registration.rect);
    }
    // The scroll has moved the rows under the cursor's rects, and a panel presented above the page
    // rises after its stops registered (card R2-03): either way the rects the cursor holds are
    // stale, so every stop re-measures from where it is now (cards R1-03, R2-03).
    if (remeasure) requestRemeasure();
    registration.onFocus?.();
  }

  /**
   * The screen reaches its new position after the press that asked for it returns, so the listeners
   * are told now and measure then: a scroll has moved the rows (card R1-03), and a sheet's panel is
   * still rising (card R2-03).
   */
  function requestRemeasure() {
    if (remeasureListeners.size === 0) return;
    for (const listener of remeasureListeners) listener();
  }

  /**
   * A trap's declared first stop can arrive after the trap itself (card R2-03): a sheet's content
   * commits one render behind the panel that presents it, so `enterTrap` ran with nothing to land
   * on and the cursor kept the page element behind the panel. The trap's first stop is what the
   * cursor belongs on while the panel is up, so it takes it as soon as it exists — but only a
   * cursor that was already showing, exactly like `enterTrap`: a ring hidden by a touch stays
   * where the user left it.
   */
  function adoptLateInitialStop(id: string, registration: ThorFocusRegistrationInput) {
    if (!registration.initial || registration.disabled) return;
    if (registration.trapId === null || !traps.has(registration.trapId)) return;
    if (!showing) return;
    const current = snapshot.focusedId ? registrations.get(snapshot.focusedId) : undefined;
    if (current?.trapId === registration.trapId) return;
    focus(id);
  }

  return {
    getSnapshot: () => snapshot,

    getFocusedGroup(): ThorFocusGroup | null {
      const focusedId = snapshot.focusedId;
      return focusedId ? (registrations.get(focusedId)?.group ?? null) : null;
    },

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /**
     * An element wants to measure again once something scaled or scrolled it (card R1-03). The
     * caller defers: the scroll reaches the screen after the press that asked for it.
     */
    subscribeRemeasure(listener: () => void) {
      remeasureListeners.add(listener);
      return () => {
        remeasureListeners.delete(listener);
      };
    },

    /**
     * THOR(ux-11): something the cursor is standing on moved without a press — a list collapsed
     * under the ring. Every stop measures again from where it is now, which is the same run a press
     * asks for, so the ring cannot stay at the position the row left (the collapse card's
     * "收起项目后焦点环画在头行上方").
     */
    remeasure() {
      requestRemeasure();
    },

    /** Restore a page's previous stop after the page has mounted. */
    restoreWhenRegistered(id: string) {
      const registration = registrations.get(id);
      if (registration && !registration.disabled) focus(id);
      else if (!registration) pendingRestoreId = id;
    },

    /** An element joined a page. Registering never moves the cursor: only a press does. */
    register(id: string, registration: ThorFocusRegistrationInput) {
      registrations.set(id, {
        ...registration,
        id,
        shape: registration.shape ?? "rect",
        highlight: registration.highlight !== false,
        rect: null,
        onOpenOnTop: registration.onOpenOnTop,
        hasOpenOnTop: registration.hasOpenOnTop === true,
      });
      if (pendingRestoreId === id && !registration.disabled) {
        pendingRestoreId = null;
        focus(id);
      } else {
        adoptLateInitialStop(id, registration);
      }
    },

    /**
     * An element left. The element holding the cursor is gone, so its position goes with it: the
     * next press starts at the page's first stop (`move`). Nothing is guessed in between, so the
     * ring never points at an element that is no longer on screen (card R1-01).
     */
    unregister(id: string) {
      if (!registrations.delete(id)) return;
      if (snapshot.focusedId !== id) return;
      publishFocus(null, false);
    },

    setRect(id: string, rect: ThorFocusRect | null) {
      const registration = registrations.get(id);
      if (!registration || registration.rect === rect) return;
      registration.rect = rect;
      // Card R2-06: the cursor can hold an element that has not measured itself yet (it had just
      // mounted when the press landed on it). Its ring could not be drawn then, so it is drawn as
      // soon as the rect arrives — otherwise the cursor kept a position that showed nothing, and the
      // next press looked like it had swallowed the ring.
      if (pendingStickScroll) {
        applyStickScroll(pendingStickScroll.viewport, pendingStickScroll.deltaDp, id);
        return;
      }
      if (snapshot.focusedId === id) publishFocus(id, showing);
    },

    /**
     * A button that stopped being pressable, or started again (card R1-03). The registration stays,
     * so the rect it measured is still there when it is a stop once more.
     */
    setDisabled(id: string, disabled: boolean) {
      const registration = registrations.get(id);
      if (!registration || registration.disabled === disabled) return;
      registration.disabled = disabled;
      // The cursor never stands on a button it cannot press; the next press starts at the page's
      // first stop rather than at a dead one.
      if (disabled && snapshot.focusedId === id) publishFocus(null, false);
    },

    /**
     * A row gained or lost its "open on top" action (P2-30). Like [setDisabled], the registration
     * stays: only the answer changes, and a press reads it when it arrives — a status row mounts
     * before the agent that gives it the action exists.
     */
    setHasOpenOnTop(id: string, hasOpenOnTop: boolean) {
      const registration = registrations.get(id);
      if (!registration || registration.hasOpenOnTop === hasOpenOnTop) return;
      registration.hasOpenOnTop = hasOpenOnTop;
    },

    /** The page's declared first button for a band; the first registered one is the fallback. */
    declareInitial(group: ThorFocusGroup, id: string) {
      initialIdByGroup[group] = id;
    },

    /** The scope that declared the band's first stop is leaving; only its own id is dropped. */
    clearInitial(group: ThorFocusGroup, id: string) {
      if (initialIdByGroup[group] === id) initialIdByGroup[group] = null;
    },

    /** Focuses the first stop of the next page after a D-pad tab switch. */
    focusInitial(group: ThorFocusGroup) {
      pendingInitialFocusGroup = group;
    },

    /**
     * The page changed. The remembered position belonged to the page that left, so it is dropped:
     * the next press starts at the new page's first stop (card R1-01).
     *
     * The exception is the segment that caused the switch — a ring showing on a tab segment is the
     * one cursor that still points at something on screen, and clearing it would kill T-04's
     * "← → switch tabs and the ring follows". A touch-driven switch already hid the ring, so it
     * never reaches this branch.
     */
    setPage(key: string) {
      if (key === pageKey) return;
      pageKey = key;
      pendingRestoreId = null;
      pendingStickScroll = null;
      const current = snapshot.focusedId ? registrations.get(snapshot.focusedId) : undefined;
      const initialGroup = pendingInitialFocusGroup;
      pendingInitialFocusGroup = null;
      if (initialGroup) {
        const initial = firstInGroup(initialGroup);
        if (initial) {
          focus(initial, true, false);
          return;
        }
      }
      if (showing && current?.group === "tabbar") return;
      publishFocus(null, false);
    },

    /**
     * THOR(p2-34a): the right stick scrolled the lower screen. Keep the focus ring visible on a
     * completely visible stop in scope so pressing A activates the highlighted stop instead of doing
     * nothing. Hides the ring only when the viewport cannot hold any stop (null/empty/no stops).
     */
    stickScrolled(viewport: FocusScrollViewport | null, deltaDp: number) {
      if (!viewport || viewport.height <= 0) {
        pendingStickScroll = null;
        if (snapshot.focusedId !== null || showing) publishFocus(null, false);
        return;
      }
      pendingStickScroll = { viewport, deltaDp };
      applyStickScroll(viewport, deltaDp);
    },

    /**
     * The cross. The first press shows the cursor where the page says it starts, a card that has
     * taken the lower screen gets it first, and after a right-stick scroll it moves relative to
     * whichever visible stop the stick highlighted (THOR(p2-34a)).
     */
    move(direction: ThorFocusDirection) {
      pendingRestoreId = null;
      pendingStickScroll = null;
      const current = snapshot.focusedId ? registrations.get(snapshot.focusedId) : undefined;
      if (!current) {
        const start = firstTrapped() ?? firstInGroup("content") ?? firstInGroup("tabbar");
        if (start) focus(start);
        return;
      }
      // Hidden after a touch: show where the user left it rather than skipping a row.
      if (!snapshot.visible) {
        focus(current.id);
        return;
      }
      // A card or a sheet is on screen while the cursor sits on the page under it: the card owns
      // the lower screen now, so the press goes into the card.
      if (current.trapId === null && traps.size > 0) {
        const trapped = firstTrapped();
        if (trapped) focus(trapped);
        return;
      }
      const next = moveWithinGroup(current, direction);
      if (next) {
        focus(next);
        return;
      }
      // A card holds the cursor: the bands beyond it are out of reach until it is answered.
      if (current.trapId !== null) return;
      // Off the top of the page: into the tab bar, on the segment for the tab on screen.
      if (direction === "up" && current.group === "content") {
        const segment = firstInGroup("tabbar");
        if (segment) focus(segment);
        return;
      }
      // Off the bottom of the tab bar: back into the page it now shows, or into the card on it.
      if (direction === "down" && current.group === "tabbar") {
        const first = firstTrapped() ?? firstInGroup("content");
        if (first) focus(first);
      }
    },

    /**
     * A card took the lower screen: the cursor goes inside it and stays there (card T-04's `trap`).
     * Only a cursor that was showing moves — a touch-hidden one stays where the user left it.
     */
    enterTrap(trapId: string, initialId: string | null) {
      if (!showing) return;
      const target =
        initialId && registrations.get(initialId)?.trapId === trapId
          ? initialId
          : firstInTrap(trapId);
      if (target) focus(target);
    },

    /** A trap scope mounted; `move` reads it, and so does the key table. */
    openTrap(trapId: string) {
      pendingStickScroll = null;
      const previousSize = traps.size;
      traps.add(trapId);
      if (traps.size !== previousSize) trapListeners.forEach((listener) => listener());
    },

    /** The trap scope unmounted, so the cross may leave the card again. */
    closeTrap(trapId: string) {
      pendingStickScroll = null;
      const previousSize = traps.size;
      traps.delete(trapId);
      if (traps.size !== previousSize) trapListeners.forEach((listener) => listener());
    },

    subscribeTrap(listener: () => void) {
      trapListeners.add(listener);
      return () => {
        trapListeners.delete(listener);
      };
    },

    /** Whether a card or a sheet holds the cross right now. Read at press time, never from a render. */
    hasTrap: () => traps.size > 0,
    trapCount: () => traps.size,
    activeTrapId: () => [...traps].at(-1) ?? null,

    /** A. Runs the focused element's own action; a segment's action selects its tab. */
    activate() {
      pendingStickScroll = null;
      const current = snapshot.focusedId ? registrations.get(snapshot.focusedId) : undefined;
      current?.onActivate?.();
    },

    /** Whether the focused stop has an "open on top" action; the key table asks before Y acts. */
    hasOpenOnTop(): boolean {
      const current = snapshot.focusedId ? registrations.get(snapshot.focusedId) : undefined;
      return current?.hasOpenOnTop === true;
    },

    /** Y. Runs that action; a stop without one leaves the press doing nothing. */
    openOnTop() {
      pendingStickScroll = null;
      const current = snapshot.focusedId ? registrations.get(snapshot.focusedId) : undefined;
      if (current?.hasOpenOnTop !== true) return;
      current.onOpenOnTop?.();
    },

    /** Any touch: the ring goes away, the position stays. */
    hide() {
      pendingStickScroll = null;
      if (!showing) return;
      publishFocus(snapshot.focusedId, false);
    },

    reset() {
      registrations.clear();
      pendingRestoreId = null;
      pendingInitialFocusGroup = null;
      pendingStickScroll = null;
      const hadTrap = traps.size > 0;
      traps.clear();
      if (hadTrap) trapListeners.forEach((listener) => listener());
      remeasureListeners.clear();
      pageKey = null;
      showing = false;
      initialIdByGroup.tabbar = null;
      initialIdByGroup.content = null;
      publish(EMPTY);
    },
  };
}

export type ThorFocusStore = ReturnType<typeof createThorFocusStore>;

export const thorFocus = createThorFocusStore();
