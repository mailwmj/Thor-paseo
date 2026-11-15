import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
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
import { thorFocus } from "./focus-store";
import { measureRectUntilSettled } from "./measure-settled";

/**
 * THOR(ux-v2): the cursor's ring, drawn from an element's own measured rect (cards T-04, R1-02).
 *
 * A layer is a box the rings are positioned against: it measures itself and every ring inside it
 * is drawn at the focused element's rect minus that origin. The root scope covers the whole lower
 * screen; a sheet presented above that screen draws its own layer, because the root's would land
 * behind the sheet (R1-02).
 *
 * A layer with an `id` draws only the rings of the elements inside a region that clips them (card
 * R1-03 — the question card's scrolling body): the region's own box cuts the ring off at the action
 * bar the rows scroll under, which the root layer cannot do.
 *
 * The layer stays mounted and only its contents appear and disappear: it has to be measured before
 * the first press, or the first ring would show up a frame late.
 */

/** How much the ring's stroke needs around the element, outside the element's own radius. */
const RING_RADIUS_GROWTH = 4;
const RING_INSET = THOR_BOTTOM.focusRingOffset;

const ZERO_ORIGIN: ThorFocusRect = { x: 0, y: 0, width: 0, height: 0 };

export function ThorFocusRingLayer({
  id = null,
  style,
}: {
  /** Draws only the rings tagged with this id; `null` draws the untagged ones. */
  id?: string | null;
  style?: StyleProp<ViewStyle>;
}) {
  const layerRef = useRef<View | null>(null);
  const [origin, setOrigin] = useState<ThorFocusRect>(ZERO_ORIGIN);
  const stopMeasuring = useRef<(() => void) | null>(null);

  // Card R2-03: the layer draws its rings at `rect − origin`, so its own corner has to come from the
  // same instant as the element's rect. A sheet's panel rises after the layer laid out, so both read
  // until they stop moving; a reading run is restarted whenever the store asks the stops to
  // re-measure (every press).
  const measureOrigin = useCallback(() => {
    stopMeasuring.current?.();
    stopMeasuring.current = measureRectUntilSettled(
      (report) =>
        layerRef.current?.measureInWindow((x, y) => report({ x, y, width: 0, height: 0 })),
      (rect) =>
        setOrigin((current) =>
          current.x === rect.x && current.y === rect.y
            ? current
            : { ...current, x: rect.x, y: rect.y },
        ),
    );
  }, []);

  const handleLayout = useCallback(
    (_event: LayoutChangeEvent) => {
      measureOrigin();
    },
    [measureOrigin],
  );

  useEffect(() => {
    const unsubscribe = thorFocus.subscribeRemeasure(measureOrigin);
    return () => {
      unsubscribe();
      stopMeasuring.current?.();
    };
  }, [measureOrigin]);

  return (
    <View
      ref={layerRef}
      onLayout={handleLayout}
      pointerEvents="none"
      style={[styles.layer, style]}
      testID="thor-focus-ring-layer"
    >
      <ThorFocusRing origin={origin} layerId={id} />
    </View>
  );
}

function ThorFocusRing({ origin, layerId }: { origin: ThorFocusRect; layerId: string | null }) {
  const snapshot = useSyncExternalStore(
    thorFocus.subscribe,
    thorFocus.getSnapshot,
    thorFocus.getSnapshot,
  );
  const reduceMotion = useReducedMotion();
  const appeared = useRef(false);
  const opacity = useRef(new Animated.Value(0)).current;
  // A ring belongs to one layer only: the region that clips it draws it, everything else skips it.
  const ring = snapshot.visible && snapshot.ring?.layer === layerId ? snapshot.ring : null;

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
  const { rect, radius, shape, highlight, ringWidth } = ring;
  // A pill keeps its full corners whatever radius the element reported: a `Button` is drawn as a
  // pill, and a ring with the element's row radius leaves the four corners of the highlight
  // showing grey (card R1-04).
  const highlightCorners = shape === "pill" ? styles.pill : { borderRadius: radius };
  const ringCorners =
    shape === "pill" ? styles.pill : { borderRadius: radius + RING_RADIUS_GROWTH };
  return (
    <Animated.View style={[styles.layer, { opacity }]}>
      {highlight ? (
        <View
          style={[
            styles.highlight,
            {
              left: rect.x - origin.x,
              top: rect.y - origin.y,
              width: rect.width,
              height: rect.height,
            },
            highlightCorners,
          ]}
          testID="thor-focus-ring-highlight"
        />
      ) : null}
      <View
        style={[
          styles.ring,
          ringWidth !== undefined && { borderWidth: ringWidth },
          {
            left: rect.x - origin.x - RING_INSET,
            top: rect.y - origin.y - RING_INSET,
            width: rect.width + RING_INSET * 2,
            height: rect.height + RING_INSET * 2,
          },
          ringCorners,
        ]}
        testID="thor-focus-ring"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme) => ({
  layer: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 },
  highlight: { position: "absolute", backgroundColor: theme.colors.interactionHighlight },
  ring: {
    position: "absolute",
    borderWidth: THOR_BOTTOM.focusRingWidth,
    borderColor: theme.colors.foreground,
  },
  // `borderRadius.full`; a pill's corners are half its height, whatever that height is.
  pill: { borderRadius: theme.borderRadius.full },
}));
