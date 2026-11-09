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
 */

/** The two bands the cursor moves between: the tab bar above, the page below. */
export type ThorFocusGroup = "tabbar" | "content";

interface ThorFocusRegistration {
  id: string;
  group: ThorFocusGroup;
  /** The nearest enclosing `trap` scope, or `null`. Movement never leaves this set. */
  trapId: string | null;
  radius: number;
  rect: ThorFocusRect | null;
  onActivate: (() => void) | undefined;
  /** Runs when the cursor lands here; a tab segment uses it to switch tabs. */
  onFocus: (() => void) | undefined;
  /** Brings the element into view when the cursor lands here (`ScrollView` hosts). */
  scrollIntoView: (() => void) | undefined;
}

export interface ThorFocusSnapshot {
  /** The element holding the cursor, showing or hidden. */
  focusedId: string | null;
  /** Whether the ring is drawn. A touch hides it without forgetting where it was. */
  visible: boolean;
  /** Surface-relative geometry of the focused element, for the ring. */
  ring: { rect: ThorFocusRect; radius: number } | null;
}

const EMPTY: ThorFocusSnapshot = { focusedId: null, visible: false, ring: null };

export function createThorFocusStore() {
  /** Insertion order is the tie-breaker, so it is a Map and never sorted. */
  const registrations = new Map<string, ThorFocusRegistration>();
  const initialIdByGroup: Record<ThorFocusGroup, string | null> = { tabbar: null, content: null };
  const listeners = new Set<() => void>();
  let snapshot: ThorFocusSnapshot = EMPTY;
  /**
   * Set when the cursor's band emptied out because its page went away: the next element that band
   * registers becomes the cursor, which is what makes a page switch start at the new page's first
   * stop instead of leaving the ring nowhere.
   */
  let pendingRestart: ThorFocusGroup | null = null;
  /**
   * Whether the cursor should be showing, independent of whether the element has been measured yet.
   * A row that mounts before its first layout pass would otherwise show up only after the next
   * press, because "unmeasured" and "hidden by a touch" would look the same.
   */
  let showing = false;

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
    return { rect: registration.rect, radius: registration.radius };
  }

  function publishFocus(id: string | null, visible: boolean) {
    showing = visible;
    publish({ focusedId: id, visible: visible && ringFor(id) !== null, ring: ringFor(id) });
  }

  /** The next group's first button, used when the cursor falls back to a band. */
  function firstInGroup(group: ThorFocusGroup): string | null {
    const declared = initialIdByGroup[group];
    if (declared && registrations.has(declared)) return declared;
    for (const registration of registrations.values()) {
      if (registration.group === group) return registration.id;
    }
    return null;
  }

  /** The first element inside any trap — the card that is holding the lower screen. */
  function firstTrapped(): string | null {
    for (const registration of registrations.values()) {
      if (registration.trapId !== null) return registration.id;
    }
    return null;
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
      if (!registration.rect) continue;
      candidates.push({ key: registration.id, rect: registration.rect });
    }
    return pickInDirection(from.rect, candidates, direction);
  }

  function focus(id: string, visible = true) {
    const registration = registrations.get(id);
    if (!registration) return;
    publishFocus(id, visible);
    registration.scrollIntoView?.();
    registration.onFocus?.();
  }

  return {
    getSnapshot: () => snapshot,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** An element joined a page. Registering does not move the cursor, except after a page switch. */
    register(id: string, registration: Omit<ThorFocusRegistration, "id" | "rect">) {
      registrations.set(id, { ...registration, id, rect: null });
      if (pendingRestart !== registration.group) return;
      pendingRestart = null;
      // Its rect arrives with the first layout pass, so the ring shows once it is measured.
      publishFocus(id, true);
    },

    /**
     * An element left. Losing the focused element (a page switch) drops the cursor back to the
     * new page's first button — but never yanks it out of the tab bar, which is what keeps the
     * cursor on the segment that caused the switch.
     */
    unregister(id: string) {
      const registration = registrations.get(id);
      if (!registration) return;
      registrations.delete(id);
      if (snapshot.focusedId !== id) return;
      const fallback = firstInGroup(registration.group);
      if (!fallback) pendingRestart = registration.group;
      publishFocus(fallback, snapshot.visible && fallback !== null);
    },

    setRect(id: string, rect: ThorFocusRect | null) {
      const registration = registrations.get(id);
      if (!registration || registration.rect === rect) return;
      registration.rect = rect;
      if (snapshot.focusedId === id) publishFocus(id, snapshot.visible);
    },

    /** The page's declared first button for a band; the first registered one is the fallback. */
    declareInitial(group: ThorFocusGroup, id: string | null) {
      initialIdByGroup[group] = id;
    },

    /** The cross. The first press shows the cursor where the page says it starts. */
    move(direction: ThorFocusDirection) {
      const current = snapshot.focusedId ? registrations.get(snapshot.focusedId) : undefined;
      if (!current) {
        const start = firstInGroup("content") ?? firstInGroup("tabbar");
        if (start) focus(start);
        return;
      }
      // Hidden after a touch: show where the user left it rather than skipping a row.
      if (!snapshot.visible) {
        focus(current.id);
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
          : [...registrations.values()].find((entry) => entry.trapId === trapId)?.id;
      if (target) focus(target);
    },

    /** A. Runs the focused element's own action; a segment's action selects its tab. */
    activate() {
      const current = snapshot.focusedId ? registrations.get(snapshot.focusedId) : undefined;
      current?.onActivate?.();
    },

    /** Any touch: the ring goes away, the position stays. */
    hide() {
      if (!showing) return;
      publishFocus(snapshot.focusedId, false);
    },

    reset() {
      registrations.clear();
      pendingRestart = null;
      showing = false;
      initialIdByGroup.tabbar = null;
      initialIdByGroup.content = null;
      publish(EMPTY);
    },
  };
}

export type ThorFocusStore = ReturnType<typeof createThorFocusStore>;

export const thorFocus = createThorFocusStore();
