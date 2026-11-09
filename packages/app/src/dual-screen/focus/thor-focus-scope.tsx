import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  Animated,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useReducedMotion } from "react-native-reanimated";

import { THOR_BOTTOM } from "../shared/thor-ui";
import type { ThorFocusRect } from "./focus-geometry";
import { thorFocus, type ThorFocusGroup } from "./focus-store";

/**
 * THOR(ux-v2): the cross's visible cursor (card T-04).
 *
 * `ThorFocusScope` splits the lower screen into the two bands the cross moves between — the tab bar
 * and the page — and `root` marks the scope that draws the ring. `useThorFocusable` registers one
 * element and hands back the props to attach to it.
 *
 * The ring is drawn by the root scope's overlay, positioned from the element's own measured rect, so
 * a rounded card or a clipped list cannot cut it off. Movement itself lives in `focus-store.ts`; the
 * key table only decides when to call it.
 */

const ZERO_ORIGIN: ThorFocusRect = { x: 0, y: 0, width: 0, height: 0 };

/** How far the ring's box sits outside the element, and how much room its stroke needs. */
const RING_INSET = THOR_BOTTOM.focusRingOffset;
const RING_RADIUS_GROWTH = 4;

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
  /** Runs when the cursor lands here. A tab segment selects its tab with it. */
  onFocus?: () => void;
  /** The element's own corner radius; the ring grows it by 4. */
  radius?: number;
  /** Brings a scrolling host's element into view; `ScrollView` pages pass one. */
  scrollIntoView?: () => void;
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
  const { id, radius = 0 } = options;
  const scope = useContext(ThorFocusScopeContext);
  const callbacksRef = useRef(options);
  callbacksRef.current = options;
  const group = scope?.group ?? null;
  const trapId = scope?.trapId ?? null;

  useEffect(() => {
    // Outside every scope there is no band to belong to. A component that is reused elsewhere
    // (a tab bar drawn on its own) simply registers nothing instead of throwing.
    if (group === null) return;
    thorFocus.register(id, {
      group,
      trapId,
      radius,
      onActivate: () => callbacksRef.current.onActivate?.(),
      onFocus: () => callbacksRef.current.onFocus?.(),
      scrollIntoView: () => callbacksRef.current.scrollIntoView?.(),
    });
    return () => thorFocus.unregister(id);
  }, [group, id, radius, trapId]);

  const setRect = useCallback(
    (rect: ThorFocusRect | null) => {
      if (group === null) return;
      thorFocus.setRect(id, rect);
    },
    [group, id],
  );

  const snapshot = useSyncExternalStore(
    thorFocus.subscribe,
    thorFocus.getSnapshot,
    thorFocus.getSnapshot,
  );

  return { setRect, focused: group !== null && snapshot.visible && snapshot.focusedId === id };
}

/** Registers one element with the cursor and keeps its measured rect current. */
export function useThorFocusable(options: ThorFocusableOptions): ThorFocusableProps {
  const { setRect, focused } = useThorFocusRegistration(options);
  const viewRef = useRef<View | null>(null);

  const onLayout = useCallback(() => {
    viewRef.current?.measureInWindow((x, y, width, height) => {
      setRect({ x, y, width, height });
    });
  }, [setRect]);

  return { ref: viewRef, onLayout, focused };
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
  const parent = useContext(ThorFocusScopeContext);
  const trapId = trap ? scopeId : (parent?.trapId ?? null);
  const value = useMemo<ThorFocusScopeValue>(() => ({ group, trapId }), [group, trapId]);

  useEffect(() => {
    thorFocus.declareInitial(group, initialFocusId);
  }, [group, initialFocusId]);

  // A card takes the cursor with it: effects run bottom-up, so the card's own elements have
  // registered by the time this runs. Nothing happens while the cursor is hidden by a touch.
  useEffect(() => {
    if (!trap) return;
    thorFocus.enterTrap(trapId ?? scopeId, initialFocusId);
  }, [initialFocusId, scopeId, trap, trapId]);

  const [origin, setOrigin] = useState<ThorFocusRect>(ZERO_ORIGIN);
  const originRef = useRef<View | null>(null);
  const handleLayout = useCallback(() => {
    originRef.current?.measureInWindow((x, y, width, height) => {
      setOrigin({ x, y, width, height });
    });
  }, []);

  return (
    <ThorFocusScopeContext.Provider value={value}>
      <View
        style={[styles.scope, style]}
        ref={root ? originRef : undefined}
        onLayout={root ? handleLayout : undefined}
        // Capture phase, so a press a row claims still hides the ring, and never steals the touch.
        onStartShouldSetResponderCapture={hideRingOnTouch}
        testID={root ? "thor-focus-root" : undefined}
      >
        {children}
        {root ? <ThorFocusRing origin={origin} /> : null}
      </View>
    </ThorFocusScopeContext.Provider>
  );
}

function hideRingOnTouch(): boolean {
  thorFocus.hide();
  return false;
}

function ThorFocusRing({ origin }: { origin: ThorFocusRect }) {
  const snapshot = useSyncExternalStore(
    thorFocus.subscribe,
    thorFocus.getSnapshot,
    thorFocus.getSnapshot,
  );
  const reduceMotion = useReducedMotion();
  const appeared = useRef(false);
  const opacity = useRef(new Animated.Value(0)).current;
  const ring = snapshot.visible ? snapshot.ring : null;

  useEffect(() => {
    if (!ring) {
      appeared.current = false;
      opacity.setValue(0);
      return;
    }
    if (appeared.current) return;
    appeared.current = true;
    if (reduceMotion) {
      opacity.setValue(1);
      return;
    }
    // Only the first appearance fades: a cursor that animated on every press would lag the pad.
    Animated.timing(opacity, { toValue: 1, duration: 80, useNativeDriver: true }).start();
  }, [opacity, reduceMotion, ring]);

  if (!ring) return null;
  const { rect, radius } = ring;
  const left = rect.x - origin.x;
  const top = rect.y - origin.y;
  return (
    <View pointerEvents="none" style={styles.overlay} testID="thor-focus-ring">
      <Animated.View style={[styles.overlay, { opacity }]}>
        <View
          style={[
            styles.highlight,
            { left, top, width: rect.width, height: rect.height, borderRadius: radius },
          ]}
        />
        <View
          style={[
            styles.ring,
            {
              left: left - RING_INSET,
              top: top - RING_INSET,
              width: rect.width + RING_INSET * 2,
              height: rect.height + RING_INSET * 2,
              borderRadius: radius + RING_RADIUS_GROWTH,
            },
          ]}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  // Written as the three longhands rather than `flex: 1`: a scope that overrides its own sizing
  // (`ConsoleShell`'s non-stretching tab band) has to be able to win, and the `flex` shorthand is
  // applied by Yoga after the longhands, silently resetting a `flexBasis: "auto"` back to 0.
  scope: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  overlay: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 },
  highlight: { position: "absolute", backgroundColor: theme.colors.interactionHighlight },
  ring: {
    position: "absolute",
    borderWidth: THOR_BOTTOM.focusRingWidth,
    borderColor: theme.colors.foreground,
  },
}));
