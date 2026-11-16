import { useCallback, useMemo, useRef, type ReactNode } from "react";
import {
  Platform,
  ScrollView,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StyleSheet } from "react-native-unistyles";
import { BackHeader } from "@/components/headers/back-header";
import { MenuHeader } from "@/components/headers/menu-header";
// THOR(pad-bindings): focus-scroll helpers allow dual-mode GamepadSettings to scroll focused rows into view.
import {
  clampScrollOffset,
  revealOffset,
  type FocusScrollRow,
  type FocusScrollViewport,
} from "@/components/ui/focus-scroll";
import { usePublishFocusScrollRegion } from "@/components/ui/focus-scroll-region";
import { useIsCompactFormFactor } from "@/constants/layout";
import { SPACING } from "@/styles/theme";

const PageScrollView = Platform.OS === "android" ? KeyboardAwareScrollView : ScrollView;

// THOR(pad-bindings): handle for driving PageScrollView scroll offsets when a focus-scroll region is published.
interface ScrollTarget {
  scrollTo: (options: { y?: number; animated?: boolean }) => void;
}

interface PageLayoutProps {
  title?: string;
  /** Compact back button. Defaults to navigating back. */
  onBack?: () => void;
  testID?: string;
  titleTestID?: string;
  /** Controls for the whole page: right of the title on desktop, in the back header on compact. */
  actions?: ReactNode;
  children: ReactNode;
}

/**
 * A full-width page with a centered content column. On desktop the title is a
 * document heading inside the page and the header only keeps the titlebar drag
 * region and window controls; on compact the title moves into a back header.
 */
export function PageLayout({
  title,
  onBack,
  testID,
  titleTestID,
  actions,
  children,
}: PageLayoutProps) {
  const isCompact = useIsCompactFormFactor();
  const insets = useSafeAreaInsets();
  const scrollContentStyle = useMemo(() => ({ paddingBottom: insets.bottom }), [insets.bottom]);
  const showTitle = !isCompact && title !== undefined;

  // THOR(pad-bindings): publish scroll reveal/step region when hosted inside Thor gamepad settings focus scope.
  const scrollRef = useRef<ScrollTarget | null>(null);
  const contentRef = useRef<View | null>(null);
  const scrollMetrics = useRef<{
    viewportHeight: number;
    contentHeight: number;
    offset: number;
    top: number | null;
  }>({
    viewportHeight: 0,
    contentHeight: 0,
    offset: 0,
    top: null,
  });

  const handleScrollLayout = useCallback((event: LayoutChangeEvent) => {
    scrollMetrics.current.viewportHeight = event.nativeEvent.layout.height;
    contentRef.current?.measureInWindow((_x, y) => {
      scrollMetrics.current.top = y + scrollMetrics.current.offset;
    });
  }, []);

  const handleScrollOffset = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollMetrics.current.offset = event.nativeEvent.contentOffset.y;
  }, []);

  const handleContentSizeChange = useCallback((_width: number, height: number) => {
    scrollMetrics.current.contentHeight = height;
  }, []);

  const reveal = useCallback((row: FocusScrollRow) => {
    contentRef.current?.measureInWindow((_x, y) => {
      const offset = scrollMetrics.current.offset;
      const next = revealOffset(row, {
        top: y + offset,
        height: scrollMetrics.current.viewportHeight,
        offset,
      });
      if (next === null) return;
      scrollMetrics.current.offset = next;
      scrollRef.current?.scrollTo({ y: next, animated: false });
    });
  }, []);

  const scrollBy = useCallback((deltaDp: number) => {
    const next = clampScrollOffset(
      scrollMetrics.current.offset + deltaDp,
      scrollMetrics.current.contentHeight,
      scrollMetrics.current.viewportHeight,
    );
    scrollMetrics.current.offset = next;
    scrollRef.current?.scrollTo({ y: next, animated: false });
  }, []);

  const viewport = useCallback((): FocusScrollViewport | null => {
    if (scrollMetrics.current.top === null) return null;
    return {
      top: scrollMetrics.current.top,
      height: scrollMetrics.current.viewportHeight,
      offset: scrollMetrics.current.offset,
    };
  }, []);

  const focusScrollRegion = useMemo(
    () => ({ reveal, scrollBy, viewport }),
    [reveal, scrollBy, viewport],
  );
  const revealActive = usePublishFocusScrollRegion(focusScrollRegion);

  const pageBody = (
    <View style={styles.content}>
      {showTitle ? (
        <View style={styles.titleRow} testID={titleTestID}>
          <Text style={styles.title} testID="page-title">
            {title}
          </Text>
          {actions}
        </View>
      ) : null}
      {children}
    </View>
  );

  return (
    <View style={styles.container}>
      {isCompact ? (
        <BackHeader title={title} onBack={onBack} rightContent={actions} />
      ) : (
        <MenuHeader borderless />
      )}
      {/* THOR(pad-bindings): attach scroll tracking and measurement container only when a focus-scroll consumer is active. */}
      <PageScrollView
        ref={revealActive ? (scrollRef as never) : undefined}
        // Leave room for field borders and padding around the focused native input.
        {...(Platform.OS === "android" ? { bottomOffset: SPACING[4] } : {})}
        style={styles.scroll}
        contentContainerStyle={scrollContentStyle}
        onLayout={revealActive ? handleScrollLayout : undefined}
        onScroll={revealActive ? handleScrollOffset : undefined}
        onContentSizeChange={revealActive ? handleContentSizeChange : undefined}
        testID={testID}
      >
        {revealActive ? (
          <View ref={contentRef} collapsable={false} testID="page-layout-scroll-content">
            {pageBody}
          </View>
        ) : (
          pageBody
        )}
      </PageScrollView>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surface0,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: theme.spacing[4],
    paddingTop: theme.spacing[6],
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing[4],
    marginBottom: theme.spacing[6],
  },
  title: {
    // Line up with the section titles, which sit inset from their cards.
    marginLeft: theme.spacing[1],
    fontSize: theme.fontSize["4xl"],
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.foreground,
  },
}));
