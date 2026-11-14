import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { StyleSheet as RNStyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { Portal } from "@gorhom/portal";
import { useTranslation } from "react-i18next";
import { CircleAlert, Mic } from "lucide-react-native";
import { VolumeMeter } from "@/components/volume-meter";
import { BOTTOM_SURFACE_PORTAL_HOST } from "@/components/ui/floating-panel-portal";
import { ICON_STROKE_WIDTH, type Theme } from "@/styles/theme";
import { getBottomUpperAreaHeight, subscribeBottomUpperAreaHeight } from "./bottom-speech-layout";
import {
  resolveVoiceOverlayContent,
  resolveVoiceOverlayHeight,
} from "./bottom-voice-overlay-model";
import {
  clearSpeechOverlayError,
  getSpeechOverlayState,
  registerSpeechOverlay,
  subscribeSpeechOverlay,
  type SpeechOverlayState,
} from "./speech-session";

const FADE_IN_MS = 150;
const FADE_OUT_MS = 150;
const ERROR_HOLD_MS = 2000;
const TRANSCRIPT_MAX_LINES = 3;

const ACTIVE_METER_PROPS = (theme: Theme) => ({ color: theme.colors.accent });
const MUTED_METER_PROPS = (theme: Theme) => ({ color: theme.colors.foregroundMuted });
const MUTED_HINT_ICON_PROPS = (theme: Theme) => ({
  size: theme.iconSize.sm,
  color: theme.colors.foregroundMuted,
});
const DANGER_ICON_PROPS = (theme: Theme) => ({
  size: theme.iconSize.lg,
  color: theme.colors.statusDanger,
});

const ThemedVolumeMeter = withUnistyles(VolumeMeter);
const ThemedMic = withUnistyles(Mic);
const ThemedCircleAlert = withUnistyles(CircleAlert);

function ThorSpeechVolumeMeter({ level, active }: { level: number; active: boolean }) {
  return (
    <View style={styles.meterWrap} testID="bottom-voice-overlay-meter">
      <View style={styles.meterScaled}>
        <ThemedVolumeMeter
          volume={active ? level : 0}
          isMuted={!active}
          isSpeaking={active && level > 0.05}
          orientation="horizontal"
          variant="default"
          uniProps={active ? ACTIVE_METER_PROPS : MUTED_METER_PROPS}
        />
      </View>
      <View
        style={[
          styles.meterBaseline,
          active ? styles.meterBaselineActive : styles.meterBaselineMuted,
        ]}
        testID="bottom-voice-overlay-meter-baseline"
      />
    </View>
  );
}

/**
 * Non-interactive voice status overlay for the lower Thor screen.
 *
 * Renders into `BOTTOM_SURFACE_PORTAL_HOST` (`BOTTOM_PORTAL_HOST`), occupies only the upper region
 * above the composer so the input bar stays visible and tappable, and never registers a focusable
 * or trap so hardware keys retain their normal meaning.
 */
export function BottomVoiceOverlay() {
  const { t } = useTranslation();
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const state = useSyncExternalStore(
    subscribeSpeechOverlay,
    getSpeechOverlayState,
    getSpeechOverlayState,
  );
  const upperAreaHeight = useSyncExternalStore(
    subscribeBottomUpperAreaHeight,
    getBottomUpperAreaHeight,
    getBottomUpperAreaHeight,
  );

  useLayoutEffect(() => registerSpeechOverlay(), []);

  const [visibleState, setVisibleState] = useState<SpeechOverlayState | null>(() =>
    state.phase === "idle" ? null : state,
  );
  const opacity = useSharedValue(state.phase === "idle" ? 0 : 1);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (state.phase !== "idle") {
      setVisibleState(state);
    }
  }, [state]);

  useEffect(() => {
    clearTimers();
    if (state.phase === "listening" || state.phase === "processing") {
      opacity.value = withTiming(1, { duration: FADE_IN_MS });
      return clearTimers;
    }
    if (state.phase === "error") {
      opacity.value = withTiming(1, { duration: FADE_IN_MS });
      holdTimerRef.current = setTimeout(() => {
        holdTimerRef.current = null;
        opacity.value = withTiming(0, { duration: FADE_OUT_MS });
        hideTimerRef.current = setTimeout(() => {
          hideTimerRef.current = null;
          setVisibleState(null);
          clearSpeechOverlayError();
        }, FADE_OUT_MS);
      }, ERROR_HOLD_MS);
      return clearTimers;
    }
    opacity.value = withTiming(0, { duration: FADE_OUT_MS });
    hideTimerRef.current = setTimeout(() => {
      hideTimerRef.current = null;
      setVisibleState(null);
    }, FADE_OUT_MS);
    return clearTimers;
  }, [clearTimers, opacity, state.errorCode, state.phase]);

  const content = visibleState ? resolveVoiceOverlayContent(visibleState) : null;
  const overlayHeight = resolveVoiceOverlayHeight(upperAreaHeight, windowHeight);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));
  const frameBoundsStyle = useMemo(
    () => ({ height: overlayHeight, paddingTop: insets.top }),
    [insets.top, overlayHeight],
  );
  const frameStyle = useMemo(
    () => [rnStyles.frame, frameBoundsStyle, animatedStyle],
    [animatedStyle, frameBoundsStyle],
  );

  if (!content) return null;

  return (
    <Portal hostName={BOTTOM_SURFACE_PORTAL_HOST}>
      <Animated.View pointerEvents="none" style={frameStyle} testID="bottom-voice-overlay">
        {/* Read `styles.card` directly at render time; caching it in `useMemo` while idle froze
            the startup adaptive light theme across the async dark-theme transition. */}
        <View style={styles.card} testID="bottom-voice-overlay-card">
          {content.kind === "error" ? (
            <View style={styles.errorState}>
              <ThemedCircleAlert
                uniProps={DANGER_ICON_PROPS}
                strokeWidth={ICON_STROKE_WIDTH}
                testID="bottom-voice-overlay-error-icon"
              />
              <Text style={styles.errorText} numberOfLines={3} testID="bottom-voice-overlay-error">
                {t(content.messageKey)}
              </Text>
            </View>
          ) : (
            <>
              <ThorSpeechVolumeMeter level={content.level} active={content.kind === "listening"} />
              <View style={styles.transcriptSlot} testID="bottom-voice-overlay-transcript-slot">
                {content.transcript.length > 0 ? (
                  <Text
                    style={styles.transcript}
                    numberOfLines={TRANSCRIPT_MAX_LINES}
                    ellipsizeMode="head"
                    testID="bottom-voice-overlay-transcript"
                  >
                    {content.transcript}
                  </Text>
                ) : null}
              </View>
              <View style={styles.hintRow}>
                {content.kind === "listening" ? (
                  <ThemedMic uniProps={MUTED_HINT_ICON_PROPS} strokeWidth={ICON_STROKE_WIDTH} />
                ) : null}
                <Text style={styles.hintText} numberOfLines={1} testID="bottom-voice-overlay-hint">
                  {t(content.hintKey)}
                </Text>
              </View>
            </>
          )}
        </View>
      </Animated.View>
    </Portal>
  );
}

// Plain React Native style: passed to Reanimated Animated.View so Unistyles never binds directly to it.
const rnStyles = RNStyleSheet.create({
  frame: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    justifyContent: "center",
    alignItems: "center",
  },
});

const styles = StyleSheet.create((theme) => ({
  card: {
    width: "80%",
    backgroundColor: theme.colors.surface1,
    borderRadius: theme.borderRadius.xl,
    borderWidth: theme.borderWidth[1],
    borderColor: theme.colors.border,
    paddingVertical: theme.spacing[4],
    paddingHorizontal: theme.spacing[4],
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[3],
    ...theme.shadow.md,
  },
  meterWrap: {
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[1],
  },
  meterScaled: {
    alignItems: "center",
    justifyContent: "center",
    transform: [{ scale: 1.25 }],
  },
  meterBaseline: {
    width: 72,
    height: 3,
    borderRadius: theme.borderRadius.full,
  },
  meterBaselineActive: {
    backgroundColor: theme.colors.accent,
  },
  meterBaselineMuted: {
    backgroundColor: theme.colors.foregroundMuted,
    opacity: theme.opacity[50],
  },
  transcriptSlot: {
    width: "100%",
    height: Math.round(theme.fontSize.lg * 1.5) * TRANSCRIPT_MAX_LINES,
    justifyContent: "center",
    alignItems: "center",
  },
  transcript: {
    fontSize: theme.fontSize.lg,
    lineHeight: Math.round(theme.fontSize.lg * 1.5),
    color: theme.colors.foreground,
    textAlign: "center",
  },
  hintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  hintText: {
    fontSize: theme.fontSize.base,
    color: theme.colors.foregroundMuted,
  },
  errorState: {
    minHeight: Math.round(theme.fontSize.lg * 1.5) * TRANSCRIPT_MAX_LINES,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[2],
  },
  errorText: {
    fontSize: theme.fontSize.lg,
    color: theme.colors.statusDanger,
    textAlign: "center",
  },
}));
