import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useRetainedPanelActive } from "@/components/retained-panel";

import type { ThorFocusRect } from "./focus-geometry";
import { measureRectUntilSettled } from "./measure-settled";
import { thorFocus, type ThorFocusGroup, type ThorFocusShape } from "./focus-store";
import { ThorFocusRingLayer } from "./thor-focus-ring";

/**
 * THOR(ux-v2): the cross's visible cursor (card T-04).
 *
 * `ThorFocusScope` splits the lower screen into the two bands the cross moves between — the tab bar
 * and the page — and `root` marks the scope that draws the ring. `useThorFocusable` registers one
 * element and hands back the props to attach to it.
 *
 * The ring is drawn by the root scope's overlay layer, positioned from the element's own measured
 * rect, so a rounded card or a clipped list cannot cut it off. Movement itself lives in
 * `focus-store.ts`; the key table only decides when to call it.
 */

interface ThorFocusScopeValue {
  group: ThorFocusGroup;
  /** Nearest enclosing `trap` scope; movement never leaves it. `null` outside every trap. */
  trapId: string | null;
}

const ThorFocusScopeContext = createContext<ThorFocusScopeValue | null>(null);

export interface ThorFocusableOptions {
  /** Stable across renders; this is what the cursor remembers. */
  id: string;
  onActivate?: () => void;
  /**
   * The row's own "open on top" (P2-30). Y runs it while the cursor is on this element; without one,
   * the stop has no such action and Y does nothing there.
   */
  onOpenOnTop?: () => void;
  /** Runs when the cursor lands here. A tab segment selects its tab with it. */
  onFocus?: () => void;
  /** The element's own corner radius; the ring grows it by 4. */
  radius?: number;
  /** `pill` for a control drawn as a pill: the ring takes the same full corners (card R1-04). */
  shape?: ThorFocusShape;
  /** Whether the ring also paints the translucent `interactionHighlight` fill (defaults to `true`). */
  highlight?: boolean;
  /** Optional ring border width override; omitted uses `THOR_BOTTOM.focusRingWidth`. */
  ringWidth?: number;
  /**
   * The band's first stop (UX-v2 card S-12): where the cross lands when it enters the band or when
   * its page comes back. Only one element per band should set it.
   */
  initial?: boolean;
  /**
   * Wins a tie in a move (card R1-03): the question card's Ⓐ action sits beside Ⓑ, so ↓ from the
   * last option is the same distance from both.
   */
  preferred?: boolean;
  /** Not a cursor stop at all — a disabled button — so the cross skips it and A never presses it. */
  disabled?: boolean;
  /**
   * The ring layer that draws this element's ring, for an element inside a region that clips (card
   * R1-03). `null`/absent: the root layer.
   */
  ringLayer?: string | null;
  /** Brings a scrolling host's element into view; `ScrollView` pages pass one. */
  scrollIntoView?: (rect: ThorFocusRect) => void;
  /**
   * Whether this element is a cursor stop at all (P2-30). A row's "+" and "⋮" are touch targets
   * only once the cross stops walking sideways onto them; a disabled stop would still be measured
   * on every press, which is what made ↑ ↓ on that page crawl.
   */
  enabled?: boolean;
  /** Also runs on every layout pass, for a host that measures its own rows. */
  onLayout?: (event: LayoutChangeEvent) => void;
}

export interface ThorFocusableProps {
  ref: React.RefObject<View | null>;
  onLayout: (event: LayoutChangeEvent) => void;
  focused: boolean;
}

/**
 * Registers one element with the cursor without owning a view, for hosts whose children draw
 * themselves (the tab bar's segments are upstream's `Pressable`s). The caller supplies the rect.
 */
export function useThorFocusRegistration(options: ThorFocusableOptions): {
  setRect: (rect: ThorFocusRect | null) => void;
  focused: boolean;
} {
  const retainedPanelActive = useRetainedPanelActive();
  const {
    id,
    radius = 0,
    initial = false,
    disabled = false,
    enabled = options.enabled !== false && retainedPanelActive,
  } = options;
  const shape = options.shape ?? "rect";
  const highlight = options.highlight !== false;
  const ringWidth = options.ringWidth;
  const preferred = options.preferred === true;
  const ringLayer = options.ringLayer ?? null;
  /** Whether the element has its own "open on top" as of this render (P2-30). */
  const hasOpenOnTop = options.onOpenOnTop !== undefined;
  const scope = useContext(ThorFocusScopeContext);
  const callbacksRef = useRef(options);
  callbacksRef.current = options;
  const group = scope?.group ?? null;
  const trapId = scope?.trapId ?? null;

  useEffect(() => {
    // Outside every scope there is no band to belong to. A component that is reused elsewhere
    // (a tab bar drawn on its own) simply registers nothing instead of throwing.
    if (group === null || !enabled) return;
    thorFocus.register(id, {
      group,
      trapId,
      initial,
      radius,
      shape,
      highlight,
      ringWidth,
      preferred,
      ringLayer,
      // Card R1-03: a disabled button is registered, so it keeps its geometry, but the cursor
      // skips it — the card's Ⓐ action has nothing to submit until its question is answered. Read
      // through the ref: a button that starts or stops being pressable is the same element, and
      // re-registering it would forget the rect it measured (the effect below carries the change).
      disabled: callbacksRef.current.disabled === true,
      onActivate: () => callbacksRef.current.onActivate?.(),
      // P2-30: the wrapper goes in whether or not the row has an action yet — the same shape as
      // `onActivate`. Whether it has one is the flag below, which a press re-reads, because a
      // status row mounts before the agent that gives it an "open on top" action.
      onOpenOnTop: () => callbacksRef.current.onOpenOnTop?.(),
      hasOpenOnTop: callbacksRef.current.onOpenOnTop !== undefined,
      onFocus: () => callbacksRef.current.onFocus?.(),
      scrollIntoView: (rect) => callbacksRef.current.scrollIntoView?.(rect),
    });
    return () => thorFocus.unregister(id);
  }, [
    enabled,
    group,
    highlight,
    id,
    initial,
    preferred,
    radius,
    ringLayer,
    ringWidth,
    shape,
    trapId,
  ]);

  // A button that starts or stops being pressable is the same element: only its flag changes, so a
  // re-registration (which forgets the measured rect) is not what happens here.
  useEffect(() => {
    if (group === null || !enabled) return;
    thorFocus.setDisabled(id, disabled);
  }, [disabled, enabled, group, id]);

  // P2-30: "does this stop have an open-on-top action" is a fact about now, not about the render
  // that registered it. Pushed like `disabled`, so the answer changes without a re-registration
  // (which would forget the measured rect).
  useEffect(() => {
    if (group === null || !enabled) return;
    thorFocus.setHasOpenOnTop(id, hasOpenOnTop);
  }, [enabled, group, hasOpenOnTop, id]);

  const setRect = useCallback(
    (rect: ThorFocusRect | null) => {
      if (group === null || !enabled) return;
      thorFocus.setRect(id, rect);
    },
    [enabled, group, id],
  );

  // THOR(p2-30): a boolean, not the snapshot. Every stop used to subscribe to the whole snapshot,
  // so one press re-rendered every row on the page — a list of twenty rows and one of three rows
  // felt nothing alike, which is what "the projects page stutters, the input page does not" was.
  // `useSyncExternalStore` re-renders a subscriber only when its own answer changes.
  const readFocused = useCallback(() => {
    if (group === null || !enabled) return false;
    const snapshot = thorFocus.getSnapshot();
    return snapshot.visible && snapshot.focusedId === id;
  }, [enabled, group, id]);
  const focused = useSyncExternalStore(thorFocus.subscribe, readFocused, readFocused);

  return { setRect, focused };
}

/** Registers one element with the cursor and keeps its measured rect current. */
export function useThorFocusable(options: ThorFocusableOptions): ThorFocusableProps {
  const { setRect, focused } = useThorFocusRegistration(options);
  const enabled = options.enabled !== false;
  const callbacksRef = useRef(options);
  callbacksRef.current = options;
  const viewRef = useRef<View | null>(null);

  const measure = useCallback(() => {
    viewRef.current?.measureInWindow((x, y, width, height) => {
      setRect({ x, y, width, height });
    });
  }, [setRect]);

  const measureUntilSettled = useCallback(
    () =>
      measureRectUntilSettled(
        (report) =>
          viewRef.current?.measureInWindow((x, y, width, height) =>
            report({ x, y, width, height }),
          ),
        setRect,
      ),
    [setRect],
  );

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      measure();
      callbacksRef.current.onLayout?.(event);
    },
    [measure],
  );

  // Card R1-03: a scroll moves this element without a layout pass, so the store asks every stop to
  // measure again after it has scrolled one into view. The next frame is when the scroll has landed.
  useEffect(() => {
    if (!enabled) return undefined;
    let frame: number | null = null;
    const unsubscribe = thorFocus.subscribeRemeasure(() => {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        measure();
      });
    });
    return () => {
      unsubscribe();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [enabled, measure]);

  // Card R2-03: the cursor lands on this element while the panel presenting it is still rising, so
  // one read keeps the position of a panel that has not arrived. Read until it stops moving; the
  // ring is then drawn from the coordinates the element actually has.
  useEffect(() => {
    if (!focused) return undefined;
    return measureUntilSettled();
  }, [focused, measureUntilSettled]);

  return { ref: viewRef, onLayout, focused };
}

/**
 * A card that holds the cross, for hosts whose view tree is presented elsewhere (a sheet). It
 * registers the trap and provides it to the elements inside, but renders no view of its own: a
 * sheet's own stack owns its layout, so an extra box here would sit over the screen unchanged.
 */
export function ThorFocusTrap({
  children,
  initialFocusId = null,
}: {
  children: ReactNode;
  /** The stop the cursor arrives on; without one the trap's own first stop is used. */
  initialFocusId?: string | null;
}) {
  const { trapId, value } = useTrapScope(true, null);
  useTrapLifecycle(trapId, initialFocusId);
  return <ThorFocusScopeContext.Provider value={value}>{children}</ThorFocusScopeContext.Provider>;
}

/**
 * The same trap for a sheet's content, which is teleported out of this subtree (card R2-03).
 *
 * `@gorhom/portal` is not a React portal: it stores the element and lets a host elsewhere in the
 * tree render it, so a context resolves at the *host's* position, not here. `ThorFocusTrap` around
 * an `AdaptiveModalSheet` therefore reached nothing inside it — the sheet's two buttons registered
 * with no band, the trap had no stops at all, and the cross fell through to the page's own "提交"
 * button behind the panel: the ring drew over the sheet at that button's coordinates while ←→↑↓
 * and A did nothing (screenshot 27e).
 *
 * The sheet's `contextBridge` is the only way across, so the trap hands one out: it re-provides the
 * scope wherever the sheet renders it. The sheet draws its footer outside that bridge, so the
 * caller wraps the footer with the same function.
 *
 * `active` is what keeps the trap alive for the panel and not for the host: the caller holds this
 * hook for the whole screen, and a trap that stayed open would own every press (B would stop
 * walking back a page, A would stop reaching the page's own buttons).
 */
export function useThorFocusTrapBridge(
  active: boolean,
): ((node: ReactNode) => ReactNode) & { trapId: string | null } {
  const { trapId, value } = useTrapScope(true, null);
  useTrapLifecycle(active ? trapId : null, null);
  return useMemo(
    () =>
      Object.assign(
        (node: ReactNode) => (
          <ThorFocusScopeContext.Provider value={value}>{node}</ThorFocusScopeContext.Provider>
        ),
        { trapId },
      ),
    [value, trapId],
  );
}

/**
 * The trap's own lifetime: it exists while the panel does, and takes the cursor as it mounts.
 * Effects run after the children's, so the trap's stops are registered by the time it takes the
 * cursor — the same order a card inside the page's tree gets. A stop that arrives later (a sheet's
 * content, one commit behind the panel) takes it through `focus-store`'s late-stop rule.
 */
function useTrapLifecycle(trapId: string | null, initialFocusId: string | null) {
  useEffect(() => {
    if (!trapId) return undefined;
    thorFocus.openTrap(trapId);
    thorFocus.enterTrap(trapId, initialFocusId);
    return () => thorFocus.closeTrap(trapId);
  }, [initialFocusId, trapId]);
}

/**
 * One band of the lower screen. `root` additionally measures the surface and draws the ring; it
 * must wrap everything the cursor can reach, and nothing else draws rings.
 */
export function ThorFocusScope({
  children,
  group = "content",
  trap = false,
  initialFocusId = null,
  root = false,
  style,
}: {
  children: ReactNode;
  group?: ThorFocusGroup;
  /** Cards: the cursor may only move between this scope's own elements. */
  trap?: boolean;
  /** The page's first button for this band, used when the cursor enters or restarts. */
  initialFocusId?: string | null;
  root?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const scopeId = useId();
  const { trapId, value } = useTrapScope(trap, group, scopeId);

  useEffect(() => {
    // A page scope declares the band's first stop; leaving it behind would leave a stale id in
    // place for the next page (`focus-store` ignores ids that are no longer registered).
    if (!initialFocusId) return undefined;
    thorFocus.declareInitial(group, initialFocusId);
    return () => thorFocus.clearInitial(group, initialFocusId);
  }, [group, initialFocusId]);

  // A card takes the cursor with it: effects run bottom-up, so the card's own elements have
  // registered by the time this runs. Nothing happens while the cursor is hidden by a touch.
  const trapped = trap ? (trapId ?? scopeId) : null;
  useEffect(() => {
    if (!trapped) return undefined;
    thorFocus.openTrap(trapped);
    thorFocus.enterTrap(trapped, initialFocusId);
    return () => thorFocus.closeTrap(trapped);
  }, [initialFocusId, trapped]);

  return (
    <ThorFocusScopeContext.Provider value={value}>
      <View
        style={[styles.scope, style]}
        // Capture phase, so a press a row claims still hides the ring, and never steals the touch.
        onStartShouldSetResponderCapture={hideRingOnTouch}
        testID={root ? "thor-focus-root" : undefined}
      >
        {children}
        {root ? <ThorFocusRingLayer /> : null}
      </View>
    </ThorFocusScopeContext.Provider>
  );
}

/** The scope's band and trap, shared by the boxed scope and the view-less trap. */
function useTrapScope(
  trap: boolean,
  group: ThorFocusGroup | null,
  scopeId?: string,
): { trapId: string | null; value: ThorFocusScopeValue } {
  const parent = useContext(ThorFocusScopeContext);
  const generated = useId();
  const ownId = scopeId ?? generated;
  const trapId = trap ? ownId : (parent?.trapId ?? null);
  const value = useMemo<ThorFocusScopeValue>(
    () => ({ group: group ?? parent?.group ?? "content", trapId }),
    [group, parent?.group, trapId],
  );
  return { trapId, value };
}

function hideRingOnTouch(): boolean {
  thorFocus.hide();
  return false;
}

const styles = StyleSheet.create(() => ({
  // Written as the three longhands rather than `flex: 1`: a scope that overrides its own sizing
  // (`ConsoleShell`'s non-stretching tab band) has to be able to win, and the `flex` shorthand is
  // applied by Yoga after the longhands, silently resetting a `flexBasis: "auto"` back to 0.
  scope: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
}));
