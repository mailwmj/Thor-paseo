import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, Platform } from "react-native";

export const SHAKE_DURATION_MS = 320;
export const SHAKE_DATASET = { shaking: "true" } as const;
export const IDLE_DATASET = { shaking: "false" } as const;

interface RowShakeOptions {
  shakeNonce: number;
  reduceMotion: boolean;
}

interface RowShakeTransform {
  translateX: Animated.Value;
}

interface RowShakeStyle {
  transform: RowShakeTransform[];
}

export function playRowShake(translateX: Animated.Value): Animated.CompositeAnimation {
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

export function useRowShakeStyle({ shakeNonce, reduceMotion }: RowShakeOptions): RowShakeStyle {
  const translateX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (shakeNonce === 0 || reduceMotion) {
      translateX.setValue(0);
      return undefined;
    }
    const animation = playRowShake(translateX);
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, shakeNonce, translateX]);

  return useMemo(() => ({ transform: [{ translateX }] }), [translateX]);
}
