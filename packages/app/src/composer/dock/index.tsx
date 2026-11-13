export { ComposerDockBackground } from "./internal/background";
export { ComposerFullscreenBody, ComposerFullscreenFooter } from "./internal/fullscreen";
import { ScrollView } from "@/components/ui/scroll-view";
import { useState, useCallback, useMemo, useRef, type ReactNode } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { resolveComposerSlotCapacity, resolveInlineComposerCapacity } from "./internal/capacity";
import { useFullscreenSlotFrame } from "./internal/fullscreen";
import { useIsCompactFormFactor } from "@/constants/layout";
import { HEADER_INNER_HEIGHT } from "@/constants/layout";

interface ComposerDockProps {
  children: [ReactNode, ReactNode, ReactNode?];
  centered?: boolean;
  /** See the native dock: the same mounted composer fills the visible surface. */
  fullscreen?: boolean;
  // THOR(bottom-composer): Use the lower window width for composer capacity.
  compactLayout?: boolean;
  /** See the native dock: a terminal's fixed-height editor takes the whole capacity. */
  capacityFraction?: number;
  /**
   * THOR(ux-v2) R1-07: the distance from the composer's frame to the screen's bottom edge. The
   * lower screen asks for 8dp; the upper window leaves it to the upstream spacing.
   */
  bottomSpacing?: number;
  /** Native-only: epoch of the lower window the dock measures against (no web window to rebuild). */
  surfaceGeneration?: number;
  /** Native-only: whether a closed keyboard keeps its reserve; see the native dock. */
  retainKeyboardReserve?: boolean;
}

export function ComposerDock({
  children: [content, composer, overlay],
  centered = false,
  fullscreen = false,
  compactLayout,
  capacityFraction,
  bottomSpacing,
}: ComposerDockProps) {
  const windowCompact = useIsCompactFormFactor();
  const compact = compactLayout ?? windowCompact;
  const [surfaceSize, setSurfaceSize] = useState<{ width: number; height: number }>();
  const surfaceRef = useRef<View>(null);
  const fullscreenFrame = useFullscreenSlotFrame(fullscreen, surfaceRef, surfaceSize);
  const constraint = useMemo(
    () => ({
      maxHeight:
        capacityFraction === undefined || surfaceSize?.height === undefined
          ? resolveInlineComposerCapacity(surfaceSize?.height, compact)
          : resolveComposerSlotCapacity(
              {
                keyboardReserve: 0,
                capacity: surfaceSize.height,
                viewportHeight: surfaceSize.height,
              },
              { compact, fullscreen: false, fraction: capacityFraction },
            ),
    }),
    [capacityFraction, surfaceSize?.height, compact],
  );
  const measureViewport = useCallback((event: import("react-native").LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (height > 0) setSurfaceSize({ width, height });
  }, []);
  if (centered) {
    return (
      <View ref={surfaceRef} style={styles.centered} onLayout={measureViewport}>
        <View style={styles.form}>
          <ScrollView style={styles.setup} keyboardShouldPersistTaps="handled">
            {content}
          </ScrollView>
          <View
            style={
              fullscreen
                ? [styles.fullscreenComposer, fullscreenFrame]
                : [styles.centeredComposer, constraint]
            }
          >
            {composer}
          </View>
          {overlay}
        </View>
      </View>
    );
  }
  return (
    <View ref={surfaceRef} style={styles.surface} onLayout={measureViewport}>
      <View style={styles.content}>{content}</View>
      <View
        style={
          fullscreen
            ? [styles.fullscreenComposer, fullscreenFrame]
            : [
                styles.composer,
                constraint,
                bottomSpacing === undefined ? null : { paddingBottom: bottomSpacing },
              ]
        }
      >
        {composer}
      </View>
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  surface: { flex: 1, overflow: "hidden" },
  content: { flex: 1, justifyContent: "flex-end" },
  composer: { width: "100%", flexShrink: 1, paddingBottom: theme.spacing[4] },
  // Fixed, not absolute: a touch pan that starts inside an overflow-hidden ancestor
  // never reaches the zoomed visual viewport, while a fixed box chains to the viewport
  // directly. React Native Web renders `fixed`; React Native's style type omits it.
  fullscreenComposer: { position: "fixed" as "absolute" },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: HEADER_INNER_HEIGHT + 24,
  },
  form: { flexShrink: 1, width: "100%", maxWidth: theme.contentMaxWidth },
  centeredComposer: { flexShrink: 0 },
  setup: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
}));
