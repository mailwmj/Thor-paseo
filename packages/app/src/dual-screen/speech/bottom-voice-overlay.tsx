/**
 * THOR(speech) P2-36: lower-screen voice overlay card (Scheme A).
 *
 * Renders ONLY visual state cues (top hint row, centered radial glow, 13-bar Skia waveform) in a
 * non-interactive rounded card that almost fills the area above the bottom composer dock with
 * page-consistent outer margins (`CARD_OUTER_GUTTER`). Recognized speech goes directly to the
 * composer input; focus and overlay key traps are never touched.
 */
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type LayoutChangeEvent,
  StyleSheet as RNStyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { Portal } from "@gorhom/portal";
import { useTranslation } from "react-i18next";
import { CircleAlert, Mic } from "lucide-react-native";
import { ICON_SIZE, ICON_STROKE_WIDTH, type Theme } from "@/styles/theme";
import { BOTTOM_SURFACE_PORTAL_HOST } from "@/components/ui/floating-panel-portal";
import { getActiveTalkKey, subscribeActiveTalkKey } from "../keys/active-talk-key";
import type { ThorKeyId } from "../keys/key-table";
import { physicalKeyForAction } from "../keys/pad-bindings";
import { usePadBindings } from "../keys/pad-binding-store";
import { formatPadKeyLabel } from "../shared/pad-key-label";
import { getBottomUpperAreaHeight, subscribeBottomUpperAreaHeight } from "./bottom-speech-layout";
import {
  CARD_OUTER_GUTTER,
  OVERLAY_ENTER_DURATION_MS,
  OVERLAY_ERROR_HOLD_MS,
  OVERLAY_EXIT_DURATION_MS,
  resolveVoiceOverlayContent,
  resolveVoiceOverlayHeight,
  VOICE_CARD_RADIUS,
} from "./bottom-voice-overlay-model";
import {
  clearSpeechOverlayError,
  getSpeechOverlayState,
  registerSpeechOverlay,
  subscribeSpeechOverlay,
  type SpeechOverlayState,
} from "./speech-session";
import { VoiceCardCanvas } from "./voice-card-canvas";

const mutedIconMapping = (theme: Theme) => ({
  color: theme.colors.foregroundMuted,
});

const dangerIconMapping = (theme: Theme) => ({
  color: theme.colors.statusDanger,
});

const canvasThemeMapping = (theme: Theme) => ({
  accent: theme.colors.accent,
  accentBright: theme.colors.accentBright,
  statusDanger: theme.colors.statusDanger,
  colorScheme: theme.colorScheme,
});

const ThemedVoiceCardCanvas = withUnistyles(VoiceCardCanvas, canvasThemeMapping);
const ThemedMic = withUnistyles(Mic);
const ThemedCircleAlert = withUnistyles(CircleAlert);

let cachedVisualState: SpeechOverlayState | null = null;

/**
 * React-subscribed overlay snapshot omitting `text` and `level` so streaming transcripts and 15Hz
 * loudness samples never trigger React tree re-renders.
 */
function getVisualOverlaySnapshot(): SpeechOverlayState {
  const next = getSpeechOverlayState();
  if (
    cachedVisualState &&
    cachedVisualState.phase === next.phase &&
    cachedVisualState.cardVisible === next.cardVisible &&
    cachedVisualState.source === next.source &&
    cachedVisualState.errorCode === next.errorCode
  ) {
    return cachedVisualState;
  }
  cachedVisualState = {
    phase: next.phase,
    cardVisible: next.cardVisible,
    source: next.source,
    errorCode: next.errorCode,
    text: "",
    level: 0,
  };
  return cachedVisualState;
}

function useSpeechVisualState(): SpeechOverlayState {
  return useSyncExternalStore(
    subscribeSpeechOverlay,
    getVisualOverlaySnapshot,
    getVisualOverlaySnapshot,
  );
}

function useBottomVoiceUpperAreaHeight(): number | null {
  return useSyncExternalStore(
    subscribeBottomUpperAreaHeight,
    getBottomUpperAreaHeight,
    getBottomUpperAreaHeight,
  );
}

function useActiveTalkKeyValue(): ThorKeyId | null {
  return useSyncExternalStore(subscribeActiveTalkKey, getActiveTalkKey, getActiveTalkKey);
}

function usePushToTalkKeyLabel(phase: SpeechOverlayState["phase"]): string {
  const bindings = usePadBindings();
  const activeTalkKey = useActiveTalkKeyValue();
  const isRecordingPhase = phase === "provisional" || phase === "listening";
  const resolvedKey =
    (isRecordingPhase ? activeTalkKey : null) ?? physicalKeyForAction(bindings, "push-to-talk");
  return useMemo(() => formatPadKeyLabel(resolvedKey), [resolvedKey]);
}

const IDLE_DISPLAY_STATE: SpeechOverlayState = {
  phase: "idle",
  cardVisible: false,
  source: null,
  errorCode: null,
  text: "",
  level: 0,
};

export function BottomVoiceOverlay() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const rawState = useSpeechVisualState();
  const pushToTalkKey = usePushToTalkKeyLabel(rawState.phase);
  const hintParams = useMemo(() => ({ key: pushToTalkKey }), [pushToTalkKey]);
  const { width: windowWidth } = useWindowDimensions();
  const upperAreaHeight = useBottomVoiceUpperAreaHeight();
  const liveLevelSV = useSharedValue(getSpeechOverlayState().level);

  const initialShowing = rawState.cardVisible && rawState.phase !== "idle";
  const [displayState, setDisplayState] = useState<SpeechOverlayState>(rawState);
  const [showing, setShowing] = useState(initialShowing);
  const [visible, setVisible] = useState(initialShowing);
  const [measuredCardSize, setMeasuredCardSize] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const opacity = useSharedValue(initialShowing ? 1 : 0);
  const showingRef = useRef(showing);
  showingRef.current = showing;
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useLayoutEffect(() => registerSpeechOverlay(), []);

  useEffect(() => {
    const syncLevel = () => {
      liveLevelSV.value = getSpeechOverlayState().level;
    };
    syncLevel();
    return subscribeSpeechOverlay(syncLevel);
  }, [liveLevelSV]);

  const clearTimers = useCallback(() => {
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (errorHoldTimerRef.current) {
      clearTimeout(errorHoldTimerRef.current);
      errorHoldTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearTimers();

    if (
      rawState.cardVisible &&
      (rawState.phase === "provisional" ||
        rawState.phase === "listening" ||
        rawState.phase === "processing")
    ) {
      setDisplayState(rawState);
      setShowing(true);
      setVisible(true);
      opacity.value = withTiming(1, { duration: OVERLAY_ENTER_DURATION_MS });
      return clearTimers;
    }

    if (rawState.phase === "error") {
      setDisplayState(rawState);
      setShowing(true);
      setVisible(true);
      opacity.value = withTiming(1, { duration: OVERLAY_ENTER_DURATION_MS });
      errorHoldTimerRef.current = setTimeout(() => {
        errorHoldTimerRef.current = null;
        setVisible(false);
        opacity.value = withTiming(0, { duration: OVERLAY_EXIT_DURATION_MS });
        exitTimerRef.current = setTimeout(() => {
          exitTimerRef.current = null;
          setShowing(false);
          setDisplayState(IDLE_DISPLAY_STATE);
          clearSpeechOverlayError();
        }, OVERLAY_EXIT_DURATION_MS);
      }, OVERLAY_ERROR_HOLD_MS);
      return clearTimers;
    }

    if (!showingRef.current) {
      // Short press (< 150 ms) or initial idle: keep pre-mounted canvas hidden with zero flash.
      setVisible(false);
      opacity.value = 0;
      return clearTimers;
    }

    setVisible(false);
    opacity.value = withTiming(0, { duration: OVERLAY_EXIT_DURATION_MS });
    exitTimerRef.current = setTimeout(() => {
      exitTimerRef.current = null;
      setShowing(false);
      setDisplayState(IDLE_DISPLAY_STATE);
    }, OVERLAY_EXIT_DURATION_MS);
    return clearTimers;
  }, [rawState, clearTimers, opacity]);

  const handleCardLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    setMeasuredCardSize((prev) => {
      if (prev && Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5) {
        return prev;
      }
      return { width, height };
    });
  }, []);

  const animatedFrameStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const verticalMargins = insets.top + CARD_OUTER_GUTTER * 2;
  const horizontalMargins = insets.left + insets.right + CARD_OUTER_GUTTER * 2;
  const fallbackHeight = resolveVoiceOverlayHeight(upperAreaHeight, verticalMargins);
  const fallbackWidth = Math.max(240, Math.round(windowWidth - horizontalMargins));
  const canvasWidth = measuredCardSize?.width ?? fallbackWidth;
  const canvasHeight = measuredCardSize?.height ?? fallbackHeight;

  const frameBoundsStyle = useMemo(
    () => ({
      paddingTop: insets.top + CARD_OUTER_GUTTER,
      paddingBottom: CARD_OUTER_GUTTER,
      paddingLeft: insets.left + CARD_OUTER_GUTTER,
      paddingRight: insets.right + CARD_OUTER_GUTTER,
      ...(upperAreaHeight !== null && upperAreaHeight > 0
        ? { height: upperAreaHeight }
        : { bottom: 0 }),
    }),
    [insets.top, insets.left, insets.right, upperAreaHeight],
  );
  const frameStyle = useMemo(
    () => [frameStyles.frame, frameBoundsStyle, animatedFrameStyle],
    [frameBoundsStyle, animatedFrameStyle],
  );

  // Pre-mount the Skia canvas at lower-screen initialization and toggle fade/RAF only, never tearing
  // down or re-creating GPU surfaces on press-down.
  const content = showing ? resolveVoiceOverlayContent(displayState) : null;

  return (
    <Portal hostName={BOTTOM_SURFACE_PORTAL_HOST}>
      <Animated.View
        pointerEvents="none"
        style={frameStyle}
        testID="bottom-voice-overlay"
        accessibilityElementsHidden={!showing}
        importantForAccessibility={showing ? "no" : "no-hide-descendants"}
      >
        {/* Read `styles.card` directly at render time; never cache in `useMemo` while idle. */}
        <View style={styles.card} testID="bottom-voice-overlay-card" onLayout={handleCardLayout}>
          <ThemedVoiceCardCanvas
            width={canvasWidth}
            height={canvasHeight}
            glowMode={content?.glowMode ?? "reactive"}
            waveMode={content?.waveMode ?? "scrolling"}
            liveLevel={liveLevelSV}
            visible={visible}
          />
          <View style={styles.hintSlot}>
            {content?.errorMessageKey ? (
              <>
                <ThemedCircleAlert
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE_WIDTH}
                  uniProps={dangerIconMapping}
                  testID="bottom-voice-overlay-error-icon"
                />
                <Text
                  style={styles.errorText}
                  numberOfLines={2}
                  testID="bottom-voice-overlay-error"
                >
                  {t(content.errorMessageKey)}
                </Text>
              </>
            ) : (
              <>
                {content &&
                (displayState.phase === "listening" || displayState.phase === "provisional") ? (
                  <ThemedMic size={ICON_SIZE.sm} uniProps={mutedIconMapping} />
                ) : null}
                {content?.hintKey ? (
                  <Text
                    style={styles.hintText}
                    numberOfLines={1}
                    testID="bottom-voice-overlay-hint"
                  >
                    {t(content.hintKey, hintParams)}
                  </Text>
                ) : null}
              </>
            )}
          </View>
        </View>
      </Animated.View>
    </Portal>
  );
}

const frameStyles = RNStyleSheet.create({
  frame: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});

const styles = StyleSheet.create((theme) => ({
  card: {
    flex: 1,
    width: "100%",
    borderRadius: VOICE_CARD_RADIUS,
    backgroundColor: theme.colors.surface1,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: "hidden",
    paddingTop: 24,
    paddingHorizontal: 24,
    paddingBottom: 24,
    ...theme.shadow.lg,
  },
  hintSlot: {
    minHeight: 22,
    width: "100%",
    zIndex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[1.5],
  },
  hintText: {
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foregroundMuted,
  },
  errorText: {
    fontSize: theme.fontSize.base,
    lineHeight: 20,
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.statusDanger,
  },
}));
