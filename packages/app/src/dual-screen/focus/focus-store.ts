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
  /**
   * This element is where its band starts (UX-v2 card S-12): a page's first row, a card's first
   * option, the Ⓐ button. It wins over plain registration order, which keeps "the first stop" from
   * being whichever sibling happened to mount first.
   */
  initial?: boolean;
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
   * The traps on screen. Movement stays inside one of them, and the key table has to know a card or
   * a sheet is holding the cross (S-12 opens the limit T-04 left here).
   */
  const traps = new Set<string>();
  /**
   * Whether the cursor is where the store put it rather than where the user moved it. A declared
   * first stop that mounts after its siblings therefore still takes the cursor.
   */
  let autoPicked = false;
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

  /** The first element that declares itself the start of `matches`, else the first registered. */
  function firstMatching(matches: (registration: ThorFocusRegistration) => boolean): string | null {
    let fallback: string | null = null;
    for (const registration of registrations.values()) {
      if (!matches(registration)) continue;
      if (registration.initial) return registration.id;
      fallback ??= registration.id;
    }
    return fallback;
  }

  function groupOf(id: string | null): ThorFocusGroup | null {
    return id ? (registrations.get(id)?.group ?? null) : null;
  }

  function hasInitialInGroup(group: ThorFocusGroup): boolean {
    for (const registration of registrations.values()) {
      if (registration.group === group && registration.initial) return true;
    }
    return false;
  }

  /** The next group's first button, used when the cursor falls back to a band. */
  function firstInGroup(group: ThorFocusGroup): string | null {
    const declared = initialIdByGroup[group];
    if (declared && registrations.has(declared)) return declared;
    return firstMatching((registration) => registration.group === group);
  }

  /** The first element inside any trap — the card that is holding the lower screen. */
  function firstTrapped(): string | null {
    return firstMatching((registration) => registration.trapId !== null);
  }

  /** The first element of one trap, which is the stop a card's cursor arrives on. */
  function firstInTrap(trapId: string): string | null {
    return firstMatching((registration) => registration.trapId === trapId);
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
      // A page's declared first stop may mount after the siblings it starts ahead of, so it takes
      // a cursor the store placed itself; a cursor the user has moved is never pulled away.
      if (
        registration.initial &&
        autoPicked &&
        groupOf(snapshot.focusedId) === registration.group
      ) {
        publishFocus(id, true);
        return;
      }
      if (pendingRestart !== registration.group) return;
      if (!registration.initial && hasInitialInGroup(registration.group)) return;
      pendingRestart = null;
      autoPicked = true;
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
        if (start) {
          autoPicked = true;
          focus(start);
        }
        return;
      }
      // Hidden after a touch: show where the user left it rather than skipping a row.
      if (!snapshot.visible) {
        autoPicked = false;
        focus(current.id);
        return;
      }
      // A card or a sheet is on screen while the cursor sits on the page under it: the card owns
      // the lower screen now, so the press goes into the card.
      if (current.trapId === null && traps.size > 0) {
        const trapped = firstTrapped();
        if (trapped) {
          autoPicked = true;
          focus(trapped);
        }
        return;
      }
      autoPicked = false;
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
      if (target) {
        autoPicked = true;
        focus(target);
      }
    },

    /** A trap scope mounted; `move` reads it, and so does the key table. */
    openTrap(trapId: string) {
      traps.add(trapId);
    },

    /** The trap scope unmounted, so the cross may leave the card again. */
    closeTrap(trapId: string) {
      traps.delete(trapId);
    },

    /** Whether a card or a sheet holds the cross right now. Read at press time, never from a render. */
    hasTrap: () => traps.size > 0,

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
      traps.clear();
      pendingRestart = null;
      showing = false;
      autoPicked = false;
      initialIdByGroup.tabbar = null;
      initialIdByGroup.content = null;
      publish(EMPTY);
    },
  };
}

export type ThorFocusStore = ReturnType<typeof createThorFocusStore>;

export const thorFocus = createThorFocusStore();
