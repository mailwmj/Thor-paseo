import { ComposerDockBackground } from "./internal/background";
export { ComposerDockBackground } from "./internal/background";
export { ComposerFullscreenBody, ComposerFullscreenFooter } from "./internal/fullscreen";
import { ScrollView } from "@/components/ui/scroll-view";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsCompactFormFactor } from "@/constants/layout";
import { HEADER_INNER_HEIGHT } from "@/constants/layout";
import { resolveContentMaxWidth, useAppSettings } from "@/hooks/use-settings";
import { KeyboardTranslateView } from "@/keyboard/shift";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { View, type LayoutChangeEvent, type ViewProps, StyleSheet } from "react-native";
import { StyleSheet as ThemedStyleSheet } from "react-native-unistyles";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  useAnimatedReaction,
  type SharedValue,
} from "react-native-reanimated";
import { useKeyboardShift } from "@/keyboard/shift";
import {
  resolveCenteredClearance,
  resolveComposerBottomPlacement,
  resolveComposerSlotCapacity,
  updateComposerCapacity,
  type ComposerCapacity,
} from "./internal/capacity";
import { SPACING } from "@/styles/theme";

const ViewportSizing = createContext<SharedValue<ComposerCapacity | undefined> | null>(null);

interface ComposerViewportProps extends ViewProps {
  bottomInset?: number;
  keyboardGap?: number;
  centered?: boolean;
  /** Epoch of the window this viewport belongs to; a rebuild starts the measurements over. */
  surfaceGeneration?: number;
  /** See `ComposerGeometry.retainKeyboardReserve`. */
  retainKeyboardReserve?: boolean;
}

/** Measure the stationary space below the header, outside keyboard translation. */
function ComposerViewport({
  children,
  onLayout,
  bottomInset = 0,
  keyboardGap = 0,
  centered = false,
  surfaceGeneration = 0,
  retainKeyboardReserve,
  ...props
}: ComposerViewportProps) {
  const measuredHeight = useSharedValue(0);
  const sizing = useSharedValue<ComposerCapacity | undefined>(undefined);
  const { layoutShift, bottomInset: safeAreaBottom } = useKeyboardShift();
  useAnimatedReaction(
    () => ({
      height: measuredHeight.value,
      bottomInset,
      safeAreaBottom: safeAreaBottom.value,
      keyboardShift: layoutShift.value,
      keyboardGap,
      centered,
      generation: surfaceGeneration,
      retainKeyboardReserve,
    }),
    (geometry) => {
      if (geometry.height <= 0) return;
      sizing.value = updateComposerCapacity(sizing.value, geometry);
    },
    [],
  );
  const measureViewport = useCallback(
    (event: LayoutChangeEvent) => {
      measuredHeight.value = event.nativeEvent.layout.height;
      onLayout?.(event);
    },
    [measuredHeight, onLayout],
  );

  return (
    <View testID="composer-viewport" {...props} onLayout={measureViewport} collapsable={false}>
      <ViewportSizing.Provider value={sizing}>{children}</ViewportSizing.Provider>
    </View>
  );
}

/** Bound the complete composer (including its controls), not just the text input. */
function ComposerViewportContent({
  style,
  fullscreen = false,
  compactLayout,
  capacityFraction,
  ...props
}: ViewProps & { fullscreen?: boolean; compactLayout?: boolean; capacityFraction?: number }) {
  const windowCompact = useIsCompactFormFactor();
  const compact = compactLayout ?? windowCompact;
  const sizing = useContext(ViewportSizing);
  if (!sizing) throw new Error("ComposerViewportContent requires ComposerViewport");
  const constraint = useAnimatedStyle(() => ({
    // Only viewport changes and keyboard start/end events trigger layout. Motion
    // stays in KeyboardTranslateView and never changes this constraint per frame.
    maxHeight: resolveComposerSlotCapacity(sizing.value, {
      compact,
      fullscreen,
      fraction: capacityFraction,
    }),
  }));

  return (
    <Animated.View testID="composer-viewport-content" {...props} style={[style, constraint]} />
  );
}

/** The keyboard only needs to move a centered form once it reaches the form's resting bottom. */
function useCenteredClearance(safeAreaBottom: number) {
  const [viewportHeight, setViewportHeight] = useState(0);
  const [formBottom, setFormBottom] = useState(0);
  const measureViewport = useCallback((event: LayoutChangeEvent) => {
    setViewportHeight(event.nativeEvent.layout.height);
  }, []);
  const measureForm = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    setFormBottom(y + height);
  }, []);
  return {
    value: resolveCenteredClearance({ viewportHeight, safeAreaBottom, formBottom }),
    measureViewport,
    measureForm,
  };
}

interface ComposerDockProps {
  children: [ReactNode, ReactNode, ReactNode?];
  centered?: boolean;
  /**
   * Fullscreen is a layout mode of the same mounted composer: the slot fills the
   * stationary viewport over the content and lays out the keyboard itself, so the
   * surface stops translating. The screen that owns the chrome hides it.
   */
  fullscreen?: boolean;
  // THOR(bottom-composer): Dock capacity follows the window containing the editor.
  compactLayout?: boolean;
  /**
   * THOR(terminal-composer): the share of the dock capacity this slot may take. The upper-screen
   * terminal's key bar plus line editor is fixed-height chrome with no conversation above it to
   * keep room for, so a terminal target takes the whole capacity instead of the compact 60%.
   */
  capacityFraction?: number;
  /**
   * THOR(ux-v2) R1-07: the distance from the composer's frame to the screen's bottom edge, which
   * is also the gap it keeps above the keyboard. The lower screen asks for 8dp; the upper window
   * leaves it to the upstream spacing.
   */
  bottomSpacing?: number;
  /**
   * THOR(ux-v2 R2-01): epoch of the window this dock lives in. A rebuilt lower surface measures its
   * viewport and keyboard reserve again instead of reusing the previous one's numbers.
   */
  surfaceGeneration?: number;
  /**
   * THOR(ux-v2 R2-01): whether a closed keyboard keeps its reserve. The lower screen must not: see
   * `ComposerGeometry.retainKeyboardReserve`. Defaults to the upstream behaviour.
   */
  retainKeyboardReserve?: boolean;
}

/** The stationary viewport, translated surface, and bounded composer are one owner. */
export function ComposerDock({
  children: [content, composer, overlay],
  centered = false,
  fullscreen = false,
  compactLayout,
  capacityFraction,
  bottomSpacing,
  surfaceGeneration = 0,
  retainKeyboardReserve,
}: ComposerDockProps) {
  const insets = useSafeAreaInsets();
  const contentMaxWidth = resolveContentMaxWidth(useAppSettings().settings);
  const centeredClearance = useCenteredClearance(insets.bottom);
  const placement = resolveComposerBottomPlacement({
    safeAreaBottom: insets.bottom,
    contentSpacing: bottomSpacing ?? SPACING[4],
  });
  // Preserve the existing centered form's visual balance on tablets.
  const bottomInset = centered && !fullscreen ? HEADER_INNER_HEIGHT + 24 : 0;
  const fullscreenSurface = [
    themedStyles.fullscreenComposer,
    {
      paddingTop: insets.top,
      paddingBottom: insets.bottom,
      paddingLeft: insets.left,
      paddingRight: insets.right,
    },
  ];
  if (centered) {
    // Same tree in both modes. Fullscreen stops centering and translating, hides the
    // setup fields, and lets the composer slot take the whole stationary viewport.
    return (
      <ComposerViewport
        style={
          fullscreen
            ? dockStyles.viewport
            : [dockStyles.centeredViewport, { paddingBottom: bottomInset }]
        }
        bottomInset={bottomInset}
        centered
        surfaceGeneration={surfaceGeneration}
        retainKeyboardReserve={retainKeyboardReserve}
        onLayout={centeredClearance.measureViewport}
      >
        <KeyboardTranslateView
          style={
            fullscreen ? dockStyles.surface : [dockStyles.centered, { maxWidth: contentMaxWidth }]
          }
          enabled={!fullscreen}
          bottomClearance={centeredClearance.value}
          onLayout={centeredClearance.measureForm}
        >
          <ComposerViewportContent
            style={fullscreen ? dockStyles.surface : dockStyles.composer}
            fullscreen={fullscreen}
            compactLayout={compactLayout}
          >
            <ScrollView
              style={fullscreen ? dockStyles.hiddenSetup : dockStyles.setup}
              keyboardShouldPersistTaps="handled"
            >
              {content}
            </ScrollView>
            <ComposerViewportContent
              style={fullscreen ? dockStyles.surface : dockStyles.centeredComposer}
              fullscreen={fullscreen}
              compactLayout={compactLayout}
            >
              <View style={fullscreen ? fullscreenSurface : dockStyles.centeredComposerSurface}>
                {composer}
              </View>
            </ComposerViewportContent>
          </ComposerViewportContent>
        </KeyboardTranslateView>
        {overlay}
      </ComposerViewport>
    );
  }
  return (
    <ComposerViewport
      style={dockStyles.viewport}
      keyboardGap={placement.keyboardGap}
      surfaceGeneration={surfaceGeneration}
      retainKeyboardReserve={retainKeyboardReserve}
    >
      <KeyboardTranslateView
        style={dockStyles.surface}
        enabled={!fullscreen}
        keyboardGap={placement.keyboardGap}
      >
        <View
          testID="composer-dock-content"
          collapsable={false}
          style={dockStyles.content}
          pointerEvents="box-none"
        >
          {/* A responder ancestor intercepts native scroll drags on Android Fabric.
              Only unclaimed background touches may reach this sibling. */}
          <ComposerDockBackground style={StyleSheet.absoluteFill} />
          <View style={dockStyles.content} pointerEvents="box-none">
            {content}
          </View>
        </View>
        <ComposerViewportContent
          style={fullscreen ? dockStyles.fullscreenSlot : dockStyles.composer}
          fullscreen={fullscreen}
          compactLayout={compactLayout}
          capacityFraction={capacityFraction}
        >
          <View
            style={
              fullscreen
                ? fullscreenSurface
                : [dockStyles.composer, { paddingBottom: placement.restingPadding }]
            }
          >
            {composer}
          </View>
        </ComposerViewportContent>
      </KeyboardTranslateView>
      {overlay}
    </ComposerViewport>
  );
}

// Plain React Native styles: these land on Reanimated views, which must not carry
// theme-driven Unistyles (docs/unistyles.md). The content width arrives inline.
const dockStyles = StyleSheet.create({
  viewport: { flex: 1, overflow: "hidden" },
  surface: { flex: 1 },
  content: { flex: 1, justifyContent: "flex-end" },
  composer: { width: "100%", flexShrink: 1 },
  fullscreenSlot: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  centeredViewport: { flex: 1, alignItems: "center", justifyContent: "center" },
  centered: { flexShrink: 1, width: "100%" },
  // Reserve the composer's own capped height before the setup scroll view shrinks.
  centeredComposer: { width: "100%", flexShrink: 0 },
  centeredComposerSurface: { width: "100%", flexShrink: 1 },
  setup: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  hiddenSetup: { display: "none" },
});

// The fullscreen composer paints its own surface, including under the safe areas.
const themedStyles = ThemedStyleSheet.create((theme) => ({
  fullscreenComposer: { flex: 1, backgroundColor: theme.colors.surface1 },
}));
