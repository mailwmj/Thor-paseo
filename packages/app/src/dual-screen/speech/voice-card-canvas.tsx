/**
 * THOR(speech) P2-36: Scheme A Skia + Reanimated voice card backdrop and waveform.
 *
 * Uses `@shopify/react-native-skia` over `react-native-svg` so the soft multi-stop radial glow and
 * 13 rounded waveform bars paint into a single GPU surface driven entirely on the Reanimated UI
 * thread (`useFrameCallback` -> SharedValues), with zero per-frame React re-renders.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet as RNStyleSheet } from "react-native";
import {
  Canvas,
  Circle,
  Group,
  LinearGradient,
  RadialGradient,
  RoundedRect,
  vec,
} from "@shopify/react-native-skia";
import {
  cancelAnimation,
  makeMutable,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  type FrameInfo,
  type SharedValue,
} from "react-native-reanimated";
import { hexColorWithAlpha } from "@/utils/color";
import {
  ACCENT_GLOW_POSITIONS,
  createWaveHistory,
  ERROR_GLOW_POSITIONS,
  GLOW_CENTER_Y_RATIO,
  GLOW_ELLIPSE_SCALE_Y,
  pushWaveSample,
  resolveAccentGlowOpacity,
  resolveAccentGlowScale,
  resolveErrorGlowOpacity,
  resolveWaveBarHeight,
  resolveWaveBarOffsetY,
  resolveWaveBarOpacity,
  WAVE_BAR_COUNT,
  WAVE_BAR_GAP,
  WAVE_BAR_WIDTH,
  WAVE_DOT_SIZE,
  WAVE_EDGE_ENVELOPE,
  WAVE_MAX_BAR_HEIGHT,
  WAVE_SAMPLE_INTERVAL_MS,
  type VoiceGlowMode,
  type VoiceWaveMode,
} from "./bottom-voice-overlay-model";

const WAVE_BAR_RADIUS = WAVE_BAR_WIDTH * 0.5;
const WAVE_TOTAL_WIDTH = WAVE_BAR_COUNT * WAVE_BAR_WIDTH + (WAVE_BAR_COUNT - 1) * WAVE_BAR_GAP;
const WAVE_HINT_SAFE_TOP = 64;
const ERROR_SETTLE_MS = 450;
const BAR_INDICES = Array.from({ length: WAVE_BAR_COUNT }, (_, index) => index);

export interface VoiceCardCanvasProps {
  width: number;
  height: number;
  glowMode: VoiceGlowMode;
  waveMode: VoiceWaveMode;
  liveLevel: SharedValue<number>;
  visible: boolean;
  /** Theme tokens supplied live by `withUnistyles` (optional only under bare unit-test stub). */
  accent?: string;
  accentBright?: string;
  statusDanger?: string;
  colorScheme?: "light" | "dark";
}

interface BarSharedArrays {
  heights: SharedValue<number>[];
  ys: SharedValue<number>[];
  opacities: SharedValue<number>[];
}

function safeHexAlpha(hex: string | undefined, alpha: number): string {
  if (!hex) return "transparent";
  return hexColorWithAlpha(hex, alpha);
}

function createBarSharedArrays(waveCenterY: number, initialMode: VoiceWaveMode): BarSharedArrays {
  const heights: SharedValue<number>[] = [];
  const ys: SharedValue<number>[] = [];
  const opacities: SharedValue<number>[] = [];
  const initialOpacity = resolveWaveBarOpacity(initialMode, 0, 0, 0);
  const initialY = waveCenterY - WAVE_DOT_SIZE * 0.5;

  for (let i = 0; i < WAVE_BAR_COUNT; i++) {
    heights.push(makeMutable(WAVE_DOT_SIZE));
    ys.push(makeMutable(initialY));
    opacities.push(makeMutable(initialOpacity));
  }

  return { heights, ys, opacities };
}

function computeWaveCenterY(height: number): number {
  return Math.max(WAVE_HINT_SAFE_TOP + WAVE_MAX_BAR_HEIGHT * 0.5, height * GLOW_CENTER_Y_RATIO);
}

export function VoiceCardCanvas({
  width,
  height,
  glowMode,
  waveMode,
  liveLevel,
  visible,
  accent,
  accentBright,
  statusDanger,
  colorScheme = "dark",
}: VoiceCardCanvasProps) {
  const waveCenterY = computeWaveCenterY(height);
  const waveStartX = (width - WAVE_TOTAL_WIDTH) * 0.5;

  const modeSV = useSharedValue<VoiceWaveMode>(waveMode);
  const glowModeSV = useSharedValue<VoiceGlowMode>(glowMode);
  const waveCenterYSV = useSharedValue(waveCenterY);
  const historySV = useSharedValue<number[]>(createWaveHistory());
  const accumulatorMsSV = useSharedValue<number>(WAVE_SAMPLE_INTERVAL_MS);
  const elapsedSecSV = useSharedValue(0);
  const smoothedEnergySV = useSharedValue(0);

  const accentGlowOpacitySV = useSharedValue(resolveAccentGlowOpacity(glowMode, 0));
  const accentGlowScaleSV = useSharedValue(resolveAccentGlowScale(glowMode, 0));
  const errorGlowOpacitySV = useSharedValue(resolveErrorGlowOpacity(glowMode));

  const [barArrays] = useState<BarSharedArrays>(() => createBarSharedArrays(waveCenterY, waveMode));
  const { heights: barHeights, ys: barYs, opacities: barOpacities } = barArrays;

  useEffect(() => {
    return () => {
      for (let i = 0; i < WAVE_BAR_COUNT; i++) {
        cancelAnimation(barHeights[i]);
        cancelAnimation(barYs[i]);
        cancelAnimation(barOpacities[i]);
      }
    };
  }, [barHeights, barYs, barOpacities]);

  useEffect(() => {
    modeSV.value = waveMode;
    glowModeSV.value = glowMode;
    if (waveMode === "scrolling" && visible) {
      historySV.value = createWaveHistory();
      accumulatorMsSV.value = WAVE_SAMPLE_INTERVAL_MS;
      elapsedSecSV.value = 0;
    }
    if (!visible) {
      historySV.value = createWaveHistory();
      smoothedEnergySV.value = 0;
      accumulatorMsSV.value = 0;
      elapsedSecSV.value = 0;
      accentGlowOpacitySV.value = resolveAccentGlowOpacity(glowMode, 0);
      accentGlowScaleSV.value = resolveAccentGlowScale(glowMode, 0);
      errorGlowOpacitySV.value = resolveErrorGlowOpacity(glowMode);
      const centerY = waveCenterYSV.value;
      for (let i = 0; i < WAVE_BAR_COUNT; i++) {
        barHeights[i].value = WAVE_DOT_SIZE;
        barYs[i].value = centerY - WAVE_DOT_SIZE * 0.5;
        barOpacities[i].value = resolveWaveBarOpacity("scrolling", i, 0, 0);
      }
    }
  }, [
    waveMode,
    glowMode,
    visible,
    modeSV,
    glowModeSV,
    waveCenterYSV,
    historySV,
    accumulatorMsSV,
    elapsedSecSV,
    smoothedEnergySV,
    accentGlowOpacitySV,
    accentGlowScaleSV,
    errorGlowOpacitySV,
    barHeights,
    barYs,
    barOpacities,
  ]);

  useEffect(() => {
    waveCenterYSV.value = waveCenterY;
    for (let i = 0; i < WAVE_BAR_COUNT; i++) {
      barYs[i].value = waveCenterY - barHeights[i].value * 0.5;
    }
  }, [waveCenterY, waveCenterYSV, barYs, barHeights]);

  const stepFrame = useCallback(
    (frameInfo: FrameInfo) => {
      "worklet";
      const rawDt = frameInfo.timeSincePreviousFrame;
      const dtMs = rawDt === null || rawDt <= 0 ? 16.67 : Math.min(50, Math.max(1, rawDt));
      const lerpScale = dtMs / 16.67;

      const currentWaveMode = modeSV.value;
      const currentGlowMode = glowModeSV.value;
      const centerY = waveCenterYSV.value;
      const history = historySV.value;

      if (currentWaveMode === "scrolling") {
        let accum = accumulatorMsSV.value + dtMs;
        while (accum >= WAVE_SAMPLE_INTERVAL_MS) {
          accum -= WAVE_SAMPLE_INTERVAL_MS;
          pushWaveSample(history, liveLevel.value);
        }
        accumulatorMsSV.value = accum;
      } else if (currentWaveMode === "loading") {
        elapsedSecSV.value += dtMs / 1000;
      }

      const elapsedSec = elapsedSecSV.value;
      const factorOther = 1 - Math.pow(1 - 0.22, lerpScale);
      let sumEnergy = 0;

      for (let i = 0; i < WAVE_BAR_COUNT; i++) {
        const sample = history[i] ?? 0;
        if (currentWaveMode === "scrolling") {
          sumEnergy += sample * (WAVE_EDGE_ENVELOPE[i] ?? 1);
        }

        const targetH = resolveWaveBarHeight(currentWaveMode, i, sample);
        const targetOffset = resolveWaveBarOffsetY(currentWaveMode, i, elapsedSec);
        const targetOpacity = resolveWaveBarOpacity(currentWaveMode, i, sample, elapsedSec);

        const prevH = barHeights[i].value;
        const rateH = targetH > prevH ? 0.34 : 0.17;
        const factorH = 1 - Math.pow(1 - rateH, lerpScale);
        const nextH = prevH + (targetH - prevH) * factorH;

        const prevCenterOffset = barYs[i].value - (centerY - prevH * 0.5);
        const nextOffset = prevCenterOffset + (targetOffset - prevCenterOffset) * factorOther;
        const nextOpacity =
          barOpacities[i].value + (targetOpacity - barOpacities[i].value) * factorOther;

        barHeights[i].value = nextH;
        barYs[i].value = centerY - nextH * 0.5 + nextOffset;
        barOpacities[i].value = nextOpacity;
      }

      const targetEnergy =
        currentWaveMode === "scrolling" ? Math.min(1, (sumEnergy / WAVE_BAR_COUNT) * 1.9) : 0;
      const factorEnergy = 1 - Math.pow(1 - 0.14, lerpScale);
      const nextEnergy =
        smoothedEnergySV.value + (targetEnergy - smoothedEnergySV.value) * factorEnergy;
      smoothedEnergySV.value = nextEnergy;

      const glowFactor = 1 - Math.pow(1 - 0.16, lerpScale);
      const targetAccentOpacity = resolveAccentGlowOpacity(currentGlowMode, nextEnergy);
      const targetAccentScale = resolveAccentGlowScale(currentGlowMode, nextEnergy);
      const targetErrorOpacity = resolveErrorGlowOpacity(currentGlowMode);

      accentGlowOpacitySV.value += (targetAccentOpacity - accentGlowOpacitySV.value) * glowFactor;
      accentGlowScaleSV.value += (targetAccentScale - accentGlowScaleSV.value) * glowFactor;
      errorGlowOpacitySV.value += (targetErrorOpacity - errorGlowOpacitySV.value) * glowFactor;
    },
    [
      modeSV,
      glowModeSV,
      waveCenterYSV,
      historySV,
      accumulatorMsSV,
      liveLevel,
      elapsedSecSV,
      barHeights,
      barYs,
      barOpacities,
      smoothedEnergySV,
      accentGlowOpacitySV,
      accentGlowScaleSV,
      errorGlowOpacitySV,
    ],
  );

  const frameCallback = useFrameCallback(stepFrame, false);

  useEffect(() => {
    if (!visible) {
      frameCallback.setActive(false);
      return;
    }

    if (waveMode === "scrolling" || waveMode === "loading") {
      frameCallback.setActive(true);
      return;
    }

    // Settle the waveform smoothly into resting dots and cross-fade to danger glow, then stop RAF.
    frameCallback.setActive(true);
    const timer = setTimeout(() => {
      frameCallback.setActive(false);
    }, ERROR_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [visible, waveMode, frameCallback]);

  const accentScaleTransform = useDerivedValue(() => [{ scale: accentGlowScaleSV.value }]);

  const glowCenter = useMemo(() => vec(width * 0.5, height * GLOW_CENTER_Y_RATIO), [width, height]);
  const glowRadius = useMemo(
    () => Math.max(120, Math.min(width * 0.48, height * 1.05)),
    [width, height],
  );
  const ellipseTransform = useMemo(() => [{ scaleY: GLOW_ELLIPSE_SCALE_Y }], []);

  const accentGlowColors = useMemo(() => {
    const isLight = colorScheme === "light";
    return [
      safeHexAlpha(accentBright, isLight ? 0.16 : 0.25),
      safeHexAlpha(accent, isLight ? 0.08 : 0.16),
      safeHexAlpha(accent, isLight ? 0.015 : 0.04),
      safeHexAlpha(accent, 0),
    ];
  }, [accent, accentBright, colorScheme]);

  const errorGlowColors = useMemo(() => {
    const isLight = colorScheme === "light";
    return [
      safeHexAlpha(statusDanger, isLight ? 0.14 : 0.22),
      safeHexAlpha(statusDanger, isLight ? 0.06 : 0.1),
      safeHexAlpha(statusDanger, 0),
    ];
  }, [statusDanger, colorScheme]);

  const barColors = useMemo(() => {
    if (waveMode === "error") {
      const danger = statusDanger ?? "transparent";
      return [danger, danger];
    }
    return [accentBright ?? "transparent", accent ?? "transparent"];
  }, [waveMode, accent, accentBright, statusDanger]);

  const barGradientStart = useMemo(
    () => vec(0, waveCenterY - WAVE_MAX_BAR_HEIGHT * 0.5),
    [waveCenterY],
  );
  const barGradientEnd = useMemo(
    () => vec(0, waveCenterY + WAVE_MAX_BAR_HEIGHT * 0.5),
    [waveCenterY],
  );

  return (
    <Canvas
      style={RNStyleSheet.absoluteFill}
      pointerEvents="none"
      testID="bottom-voice-overlay-canvas"
    >
      <Group transform={ellipseTransform} origin={glowCenter}>
        <Group opacity={accentGlowOpacitySV} transform={accentScaleTransform} origin={glowCenter}>
          <Circle cx={glowCenter.x} cy={glowCenter.y} r={glowRadius}>
            <RadialGradient
              c={glowCenter}
              r={glowRadius}
              colors={accentGlowColors}
              positions={[...ACCENT_GLOW_POSITIONS]}
            />
          </Circle>
        </Group>
        <Group opacity={errorGlowOpacitySV}>
          <Circle cx={glowCenter.x} cy={glowCenter.y} r={glowRadius * 0.92}>
            <RadialGradient
              c={glowCenter}
              r={glowRadius * 0.92}
              colors={errorGlowColors}
              positions={[...ERROR_GLOW_POSITIONS]}
            />
          </Circle>
        </Group>
      </Group>

      <Group>
        <LinearGradient start={barGradientStart} end={barGradientEnd} colors={barColors} />
        {BAR_INDICES.map((index) => (
          <RoundedRect
            key={index}
            x={waveStartX + index * (WAVE_BAR_WIDTH + WAVE_BAR_GAP)}
            y={barYs[index]}
            width={WAVE_BAR_WIDTH}
            height={barHeights[index]}
            r={WAVE_BAR_RADIUS}
            opacity={barOpacities[index]}
          />
        ))}
      </Group>
    </Canvas>
  );
}
