import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Platform, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { StyleSheet } from "react-native-unistyles";
import { useFocusEffect, useIsFocused } from "expo-router/react-navigation";
import { useTranslation } from "react-i18next";
import { Undo2 } from "lucide-react-native";
import { SettingsCard, SettingsRow, SettingsSection, SettingsSwitch } from "@/components/settings";
import { Button } from "@/components/ui/button";
import {
  useFocusScrollRegionRegistered,
  useFocusScrollRegionReveal,
} from "@/components/ui/focus-scroll-region";
import { PressHighlight } from "@/components/ui/press-highlight";
import { ThorFocusTarget } from "@/dual-screen/focus/thor-focus-target";
import { useLowerScrollReveal } from "@/dual-screen/keys/lower-scroll-sink";
import { GAMEPAD_RING_LAYER, ThorSettingsGamepadFocus } from "@/dual-screen/settings/gamepad-focus";

export { ThorSettingsGamepadFocus };
import {
  DEFAULT_PAD_BINDINGS,
  PAD_ACTION_IDS,
  physicalKeyForAction,
  type PadActionId,
} from "@/dual-screen/keys/pad-bindings";
import { usePadBindings, usePadBindingStore } from "@/dual-screen/keys/pad-binding-store";
import { beginPadCapture } from "@/dual-screen/keys/thor-key-host";
import { formatPadKeyLabel } from "@/dual-screen/shared/pad-key-label";

const SWAP_AB_FOCUS_ID = "gamepad-focus-swap-ab";
const RESET_ALL_FOCUS_ID = "gamepad-focus-reset-all";
const CAPTURE_TIMEOUT_MS = 5000;
const SHAKE_DURATION_MS = 320;
const SHAKE_DATASET = { shaking: "true" } as const;
const IDLE_DATASET = { shaking: "false" } as const;

function actionFocusId(action: PadActionId): string {
  return `gamepad-focus-action-${action}`;
}

function resetFocusId(action: PadActionId): string {
  return `gamepad-focus-reset-${action}`;
}

function playRowShake(translateX: Animated.Value): Animated.CompositeAnimation {
  translateX.setValue(0);
  const useNativeDriver = Platform.OS !== "web";
  return Animated.sequence([
    Animated.timing(translateX, {
      toValue: -8,
      duration: 55,
      easing: Easing.linear,
      useNativeDriver,
    }),
    Animated.timing(translateX, {
      toValue: 8,
      duration: 65,
      easing: Easing.linear,
      useNativeDriver,
    }),
    Animated.timing(translateX, {
      toValue: -6,
      duration: 65,
      easing: Easing.linear,
      useNativeDriver,
    }),
    Animated.timing(translateX, {
      toValue: 6,
      duration: 65,
      easing: Easing.linear,
      useNativeDriver,
    }),
    Animated.timing(translateX, {
      toValue: 0,
      duration: 50,
      easing: Easing.linear,
      useNativeDriver,
    }),
  ]);
}

interface GamepadActionRowProps {
  action: PadActionId;
  keyLabel: string;
  isModified: boolean;
  isCapturing: boolean;
  shakeNonce: number;
  reduceMotion: boolean;
  onStartCapture: (action: PadActionId) => void;
  onReset: (action: PadActionId) => void;
  ringLayer?: string | null;
  scrollIntoView?: (rect: { y: number; height: number }) => void;
}

function GamepadActionRow({
  action,
  keyLabel,
  isModified,
  isCapturing,
  shakeNonce,
  reduceMotion,
  onStartCapture,
  onReset,
  ringLayer,
  scrollIntoView,
}: GamepadActionRowProps) {
  const { t } = useTranslation();
  const label = t(`settings.gamepad.actions.${action}`);
  const translateX = useRef(new Animated.Value(0)).current;
  const isShaking = shakeNonce > 0;

  useEffect(() => {
    if (shakeNonce === 0 || reduceMotion) {
      translateX.setValue(0);
      return undefined;
    }
    const animation = playRowShake(translateX);
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, shakeNonce, translateX]);

  const handlePress = useCallback(() => {
    onStartCapture(action);
  }, [action, onStartCapture]);

  const handleReset = useCallback(() => {
    onReset(action);
  }, [action, onReset]);

  const animatedStyle = useMemo(() => ({ transform: [{ translateX }] }), [translateX]);
  const containerStyle = useMemo(
    () => [styles.actionRowContainer, isShaking ? styles.actionRowRejected : null],
    [isShaking],
  );
  const badgeStyle = useMemo(
    () => [styles.keyBadge, isCapturing ? styles.keyBadgeCapturing : null],
    [isCapturing],
  );
  const keyTextStyle = useMemo(
    () => [
      styles.keyText,
      isCapturing ? styles.keyTextCapturing : null,
      isShaking ? styles.keyTextRejected : null,
    ],
    [isCapturing, isShaking],
  );
  const accessibilityState = useMemo(() => ({ busy: isCapturing }), [isCapturing]);
  const displayValue = isCapturing ? t("settings.gamepad.capturing") : keyLabel;

  return (
    <Animated.View
      style={animatedStyle}
      testID={`gamepad-row-${action}`}
      dataSet={isShaking ? SHAKE_DATASET : IDLE_DATASET}
    >
      <View style={containerStyle}>
        <ThorFocusTarget
          focusId={actionFocusId(action)}
          onActivate={handlePress}
          ringLayer={ringLayer}
          scrollIntoView={scrollIntoView}
          style={styles.actionTriggerTarget}
        >
          <PressHighlight
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${displayValue}`}
            accessibilityState={accessibilityState}
            onPress={handlePress}
            testID={`gamepad-action-${action}`}
          >
            <SettingsRow label={label}>
              <View style={badgeStyle} testID={`gamepad-action-key-${action}`}>
                <Text style={keyTextStyle} numberOfLines={1}>
                  {displayValue}
                </Text>
              </View>
            </SettingsRow>
          </PressHighlight>
        </ThorFocusTarget>
        <View style={styles.resetButtonSlot}>
          <ThorFocusTarget
            focusId={resetFocusId(action)}
            onActivate={handleReset}
            disabled={!isModified}
            ringLayer={ringLayer}
            scrollIntoView={scrollIntoView}
          >
            <Button
              variant="ghost"
              size="sm"
              leftIcon={Undo2}
              onPress={handleReset}
              disabled={!isModified}
              accessibilityLabel={t("settings.gamepad.resetAction", { action: label })}
              testID={`gamepad-reset-${action}`}
            />
          </ThorFocusTarget>
        </View>
      </View>
    </Animated.View>
  );
}

interface ShakeState {
  action: PadActionId;
  nonce: number;
}

export function GamepadPage() {
  const { t } = useTranslation();
  const isFocused = useIsFocused();
  const bindings = usePadBindings();
  const regionReveal = useFocusScrollRegionReveal();
  const lowerReveal = useLowerScrollReveal();
  const scrollIntoView = regionReveal ?? lowerReveal;
  const hasFocusRegion = useFocusScrollRegionRegistered();
  const ringLayer = hasFocusRegion ? GAMEPAD_RING_LAYER : null;
  const reduceMotion = useReducedMotion();

  const [capturingAction, setCapturingAction] = useState<PadActionId | null>(null);
  const [shake, setShake] = useState<ShakeState | null>(null);

  const stopCaptureRef = useRef<(() => void) | null>(null);
  const captureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopCapture = useCallback(() => {
    if (captureTimerRef.current !== null) {
      clearTimeout(captureTimerRef.current);
      captureTimerRef.current = null;
    }
    if (stopCaptureRef.current !== null) {
      const stop = stopCaptureRef.current;
      stopCaptureRef.current = null;
      stop();
    }
    setCapturingAction(null);
  }, []);

  const triggerRowShake = useCallback((action: PadActionId) => {
    if (shakeTimerRef.current !== null) {
      clearTimeout(shakeTimerRef.current);
    }
    setShake((current) => ({
      action,
      nonce: (current?.action === action ? current.nonce : 0) + 1,
    }));
    shakeTimerRef.current = setTimeout(() => {
      shakeTimerRef.current = null;
      setShake(null);
    }, SHAKE_DURATION_MS);
  }, []);

  useFocusEffect(
    useCallback(() => {
      return () => {
        stopCapture();
      };
    }, [stopCapture]),
  );

  useEffect(() => {
    if (!isFocused) {
      stopCapture();
    }
  }, [isFocused, stopCapture]);

  useEffect(() => {
    return () => {
      stopCapture();
      if (shakeTimerRef.current !== null) {
        clearTimeout(shakeTimerRef.current);
        shakeTimerRef.current = null;
      }
    };
  }, [stopCapture]);

  const handleSwapAB = useCallback(
    (next: boolean) => {
      stopCapture();
      usePadBindingStore.getState().setSwapAB(next);
    },
    [stopCapture],
  );

  const handleToggleSwapAB = useCallback(() => {
    stopCapture();
    const store = usePadBindingStore.getState();
    store.setSwapAB(!store.bindings.swapAB);
  }, [stopCapture]);

  const handleStartCapture = useCallback(
    (action: PadActionId) => {
      if (!isFocused) return;
      if (capturingAction === action) {
        stopCapture();
        return;
      }
      stopCapture();
      setCapturingAction(action);
      captureTimerRef.current = setTimeout(() => {
        stopCapture();
      }, CAPTURE_TIMEOUT_MS);
      stopCaptureRef.current = beginPadCapture(
        (key) => {
          const result = usePadBindingStore.getState().assignAction(action, key);
          if (result.ok) {
            stopCapture();
            return;
          }
          triggerRowShake(action);
        },
        () => {
          stopCapture();
        },
      );
    },
    [capturingAction, isFocused, stopCapture, triggerRowShake],
  );

  const handleResetAction = useCallback(
    (action: PadActionId) => {
      stopCapture();
      const result = usePadBindingStore.getState().resetAction(action);
      if (!result.ok) {
        triggerRowShake(action);
      }
    },
    [stopCapture, triggerRowShake],
  );

  const handleResetAll = useCallback(() => {
    stopCapture();
    usePadBindingStore.getState().resetAll();
  }, [stopCapture]);

  const hasCustomBindings =
    bindings.swapAB !== DEFAULT_PAD_BINDINGS.swapAB ||
    PAD_ACTION_IDS.some(
      (action) => bindings.actions[action] !== DEFAULT_PAD_BINDINGS.actions[action],
    );

  return (
    <View testID="gamepad-settings">
      <SettingsSection title={t("settings.gamepad.title")}>
        <SettingsCard>
          <ThorFocusTarget
            key="swap-ab"
            focusId={SWAP_AB_FOCUS_ID}
            onActivate={handleToggleSwapAB}
            initial
            ringLayer={ringLayer}
            scrollIntoView={scrollIntoView}
          >
            <SettingsSwitch
              label={t("settings.gamepad.swapAB")}
              value={bindings.swapAB}
              onValueChange={handleSwapAB}
              testID="gamepad-swap-ab-row"
            />
          </ThorFocusTarget>
          {PAD_ACTION_IDS.map((action) => (
            <GamepadActionRow
              key={action}
              action={action}
              keyLabel={formatPadKeyLabel(physicalKeyForAction(bindings, action))}
              isModified={bindings.actions[action] !== DEFAULT_PAD_BINDINGS.actions[action]}
              isCapturing={capturingAction === action}
              shakeNonce={shake?.action === action ? shake.nonce : 0}
              reduceMotion={reduceMotion}
              onStartCapture={handleStartCapture}
              onReset={handleResetAction}
              ringLayer={ringLayer}
              scrollIntoView={scrollIntoView}
            />
          ))}
        </SettingsCard>
        <View style={styles.footer}>
          <ThorFocusTarget
            focusId={RESET_ALL_FOCUS_ID}
            onActivate={handleResetAll}
            disabled={!hasCustomBindings}
            ringLayer={ringLayer}
            scrollIntoView={scrollIntoView}
          >
            <Button
              variant="outline"
              onPress={handleResetAll}
              disabled={!hasCustomBindings}
              testID="gamepad-reset-all"
            >
              {t("settings.gamepad.resetAll")}
            </Button>
          </ThorFocusTarget>
        </View>
      </SettingsSection>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  actionRowContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  actionRowRejected: {
    backgroundColor: theme.colors.statusDangerTint,
  },
  actionTriggerTarget: {
    flex: 1,
    minWidth: 0,
  },
  resetButtonSlot: {
    paddingRight: theme.spacing[2],
  },
  footer: {
    alignItems: "flex-start",
  },
  keyBadge: {
    paddingHorizontal: theme.spacing[2],
    paddingVertical: theme.spacing[1],
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface2,
  },
  keyBadgeCapturing: {
    backgroundColor: theme.colors.surface3,
  },
  keyText: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.foregroundMuted,
  },
  keyTextCapturing: {
    color: theme.colors.foreground,
  },
  keyTextRejected: {
    color: theme.colors.statusDanger,
  },
}));
