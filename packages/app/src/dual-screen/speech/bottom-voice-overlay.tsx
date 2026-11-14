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
import { StyleSheet } from "react-native-unistyles";
import { Portal } from "@gorhom/portal";
import { useTranslation } from "react-i18next";
import { CircleAlert, Mic } from "lucide-react-native";
import { VolumeMeter } from "@/components/volume-meter";
import { BOTTOM_SURFACE_PORTAL_HOST } from "@/components/ui/floating-panel-portal";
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

function ThorSpeechVolumeMeter({ level, active }: { level: number; active: boolean }) {
  return (
    <VolumeMeter
      volume={active ? level : 0}
      isMuted={!active}
      isSpeaking={active && level > 0.05}
      orientation="vertical"
      variant="compact"
      color={active ? styles.meterActive.color : styles.meterMuted.color}
    />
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
  const frameStyle = useMemo(
    () => [rnStyles.frame, { height: overlayHeight }, animatedStyle],
    [animatedStyle, overlayHeight],
  );
  const surfaceStyle = useMemo(
    () => [styles.surface, { paddingTop: insets.top + styles.surface.paddingTop }],
    [insets.top],
  );

  if (!content) return null;

  return (
    <Portal hostName={BOTTOM_SURFACE_PORTAL_HOST}>
      <Animated.View pointerEvents="none" style={frameStyle} testID="bottom-voice-overlay">
        <View style={surfaceStyle}>
          {content.kind === "error" ? (
            <>
              <CircleAlert
                size={styles.errorIcon.width}
                color={styles.errorIcon.color}
                strokeWidth={styles.errorIcon.strokeWidth}
                testID="bottom-voice-overlay-error-icon"
              />
              <Text style={styles.errorText} numberOfLines={2} testID="bottom-voice-overlay-error">
                {t(content.messageKey)}
              </Text>
            </>
          ) : (
            <>
              <View style={styles.meterWrap} testID="bottom-voice-overlay-meter">
                <ThorSpeechVolumeMeter
                  level={content.level}
                  active={content.kind === "listening"}
                />
              </View>
              {content.transcript.length > 0 ? (
                <Text
                  style={styles.transcript}
                  numberOfLines={3}
                  testID="bottom-voice-overlay-transcript"
                >
                  {content.transcript}
                </Text>
              ) : null}
              <View style={styles.hintRow}>
                {content.kind === "listening" ? (
                  <Mic
                    size={styles.hintIcon.width}
                    color={styles.hintIcon.color}
                    strokeWidth={styles.hintIcon.strokeWidth}
                  />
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
  },
});

const styles = StyleSheet.create((theme) => ({
  surface: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: theme.colors.surface1,
    borderBottomWidth: theme.borderWidth[1],
    borderBottomColor: theme.colors.border,
    paddingTop: theme.spacing[2],
    paddingBottom: theme.spacing[2],
    paddingHorizontal: theme.spacing[4],
    justifyContent: "center",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  meterWrap: {
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
  },
  meterActive: {
    color: theme.colors.foreground,
  },
  meterMuted: {
    color: theme.colors.foregroundMuted,
  },
  transcript: {
    fontSize: theme.fontSize["3xl"],
    color: theme.colors.foreground,
    textAlign: "center",
  },
  hintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1.5],
  },
  hintIcon: {
    width: theme.iconSize.sm,
    color: theme.colors.foregroundMuted,
    strokeWidth: 1.5,
  },
  hintText: {
    fontSize: theme.fontSize.base,
    color: theme.colors.foregroundMuted,
  },
  errorIcon: {
    width: theme.iconSize.lg,
    color: theme.colors.statusDanger,
    strokeWidth: 1.5,
  },
  errorText: {
    fontSize: theme.fontSize.lg,
    color: theme.colors.statusDanger,
    textAlign: "center",
  },
}));
