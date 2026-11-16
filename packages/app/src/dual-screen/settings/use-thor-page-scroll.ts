import { useCallback, useMemo } from "react";
import type { ScrollView, ScrollViewProps } from "react-native";
import type { KeyboardAwareScrollViewRef } from "react-native-keyboard-controller";
import { useFocusScroll } from "@/components/ui/focus-scroll";
import { usePublishFocusScrollRegion } from "@/components/ui/focus-scroll-region";
import { useIsThorDualActive } from "@/dual-top-clean";

export type ThorPageScrollTarget = KeyboardAwareScrollViewRef | ScrollView;

export interface ThorPageScrollBinding {
  ref: (node: ThorPageScrollTarget | null) => void;
  scrollProps: Pick<ScrollViewProps, "onLayout" | "onScroll" | "onContentSizeChange">;
}

interface ScrollNodeLike {
  getNativeScrollRef?: unknown;
  scrollTo?: unknown;
  measureInWindow?: unknown;
}

/**
 * Adapts `PageScrollView`'s ref (`KeyboardAwareScrollView` on Android, `ScrollView` elsewhere)
 * for `useFocusScroll()`.
 *
 * `KeyboardAwareScrollView`'s `useImperativeHandle` fallback (`index.tsx:554-558`) returns an
 * object with only `assureFocusedInputVisible` when its inner `scrollViewRef.current` is null,
 * which would throw on `useFocusScroll`'s unguarded `.getNativeScrollRef()` call.
 */
export function adaptThorPageScrollTarget(node: ThorPageScrollTarget | null): ScrollView | null {
  if (node === null) return null;
  const candidate = node as unknown as ScrollNodeLike;
  if (typeof candidate.scrollTo !== "function") {
    return null;
  }
  if (typeof candidate.getNativeScrollRef === "function") {
    return node as ScrollView;
  }
  if (typeof candidate.measureInWindow === "function") {
    const scrollTo = candidate.scrollTo as ScrollView["scrollTo"];
    return {
      scrollTo: scrollTo.bind(candidate),
      getNativeScrollRef: () => candidate,
    } as unknown as ScrollView;
  }
  return null;
}

/**
 * Connects `PageLayout`'s scroll container to `useFocusScroll()` and publishes the focus-scroll
 * region only when active inside Thor dual-screen gamepad settings.
 */
export function useThorPageScroll(): ThorPageScrollBinding | null {
  const isDual = useIsThorDualActive();
  const { scrollRef, scrollProps, reveal, scrollBy, viewport } = useFocusScroll();
  const published = usePublishFocusScrollRegion({ reveal, scrollBy, viewport });

  const ref = useCallback(
    (node: ThorPageScrollTarget | null) => {
      scrollRef.current = adaptThorPageScrollTarget(node);
    },
    [scrollRef],
  );

  const stableScrollProps = useMemo(
    () => ({
      onLayout: scrollProps.onLayout,
      onScroll: scrollProps.onScroll,
      onContentSizeChange: scrollProps.onContentSizeChange,
    }),
    [scrollProps.onContentSizeChange, scrollProps.onLayout, scrollProps.onScroll],
  );

  return useMemo(
    () => (isDual && published ? { ref, scrollProps: stableScrollProps } : null),
    [isDual, published, ref, stableScrollProps],
  );
}
