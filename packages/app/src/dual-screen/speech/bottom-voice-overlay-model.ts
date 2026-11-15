/**
 * THOR(speech) P2-36: pure presentation model and Scheme A waveform/glow kinematics for the
 * lower-screen voice overlay.
 *
 * The card renders ONLY state cues (top hint row, centered radial glow, 13-bar waveform history)
 * while recognized words go straight to the bottom composer input. Pure numeric functions carry a
 * `"worklet"` directive so Reanimated's UI runtime and Vitest execute identical math.
 */
import { THOR_BOTTOM } from "../shared/thor-ui";
import { speechErrorMessageKey } from "./speech-messages";
import type { SpeechOverlayState } from "./speech-session";

export const OVERLAY_SHOW_DELAY_MS = 150;
export const OVERLAY_ENTER_DURATION_MS = 160;
export const OVERLAY_EXIT_DURATION_MS = 180;
export const OVERLAY_ERROR_HOLD_MS = 2000;

export const CARD_OUTER_GUTTER = THOR_BOTTOM.gutter;
export const VOICE_CARD_RADIUS = 24;
export const DEFAULT_CARD_HEIGHT = 296;
export const MIN_CARD_HEIGHT = 120;

export const WAVE_BAR_COUNT = 13;
export const WAVE_BAR_WIDTH = 7;
export const WAVE_BAR_GAP = 8;
export const WAVE_DOT_SIZE = 7;
export const WAVE_MAX_BAR_HEIGHT = 70;
export const WAVE_SAMPLE_INTERVAL_MS = 66.7;
export const WAVE_EDGE_ENVELOPE: readonly number[] = [
  0.56, 0.68, 0.78, 0.88, 0.95, 1.0, 1.0, 1.0, 0.95, 0.88, 0.78, 0.68, 0.56,
];

export const GLOW_CENTER_Y_RATIO = 0.56;
export const GLOW_ELLIPSE_SCALE_Y = 0.54;
export const ACCENT_GLOW_POSITIONS: readonly number[] = [0, 0.36, 0.68, 0.88];
export const ERROR_GLOW_POSITIONS: readonly number[] = [0, 0.44, 0.82];

export type VoiceGlowMode = "reactive" | "dimmed" | "danger";
export type VoiceWaveMode = "scrolling" | "loading" | "error";

export interface VoiceOverlayContent {
  visible: boolean;
  hintKey: string | null;
  errorMessageKey: string | null;
  glowMode: VoiceGlowMode;
  waveMode: VoiceWaveMode;
}

export interface WaveBarTarget {
  height: number;
  offsetY: number;
  opacity: number;
}

/**
 * Fallback height for the Scheme A card inside the region above the composer dock when a layout
 * pass has not yet reported exact pixel dimensions.
 */
export function resolveVoiceOverlayHeight(
  upperAreaHeight: number | null,
  verticalMargins: number = CARD_OUTER_GUTTER * 2,
): number {
  if (upperAreaHeight === null || upperAreaHeight <= 0) return DEFAULT_CARD_HEIGHT;
  return Math.max(MIN_CARD_HEIGHT, Math.round(upperAreaHeight - verticalMargins));
}

/** Maps speech session state to Scheme A card cues, glow mode, and waveform mode. */
export function resolveVoiceOverlayContent(state: SpeechOverlayState): VoiceOverlayContent | null {
  if (state.phase === "idle") return null;

  if (state.phase === "provisional" || state.phase === "listening") {
    const hintKey =
      state.source === "mic"
        ? "message.speech.releaseHoldToFinish"
        : "message.speech.releaseToFinish";
    return {
      visible: true,
      hintKey,
      errorMessageKey: null,
      glowMode: "reactive",
      waveMode: "scrolling",
    };
  }

  if (state.phase === "processing") {
    return {
      visible: true,
      hintKey: "message.speech.recognizing",
      errorMessageKey: null,
      glowMode: "dimmed",
      waveMode: "loading",
    };
  }

  return {
    visible: true,
    hintKey: null,
    errorMessageKey: speechErrorMessageKey(state.errorCode ?? "unknown"),
    glowMode: "danger",
    waveMode: "error",
  };
}

export function clampUnit(value: number): number {
  "worklet";
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function createWaveHistory(count: number = WAVE_BAR_COUNT): number[] {
  "worklet";
  const result: number[] = [];
  for (let i = 0; i < count; i++) {
    result.push(0);
  }
  return result;
}

/** Shifts rolling history right-to-left in place; newest normalized loudness enters at `last`. */
export function pushWaveSample(history: number[], level: number): void {
  "worklet";
  const len = history.length;
  if (len === 0) return;
  for (let i = 0; i < len - 1; i++) {
    history[i] = history[i + 1];
  }
  history[len - 1] = clampUnit(level);
}

export function resolveWaveBarHeight(
  mode: VoiceWaveMode,
  index: number,
  historySample: number,
): number {
  "worklet";
  if (mode !== "scrolling") return WAVE_DOT_SIZE;
  const envelope = WAVE_EDGE_ENVELOPE[index] ?? 1;
  const weighted = clampUnit(historySample) * envelope;
  return WAVE_DOT_SIZE + (WAVE_MAX_BAR_HEIGHT - WAVE_DOT_SIZE) * weighted;
}

export function resolveWaveBarOffsetY(mode: VoiceWaveMode, index: number, timeSec: number): number {
  "worklet";
  if (mode !== "loading") return 0;
  return Math.sin(timeSec * 2.6 - index * 0.48) * 4.2;
}

export function resolveWaveBarOpacity(
  mode: VoiceWaveMode,
  index: number,
  historySample: number,
  timeSec: number,
): number {
  "worklet";
  if (mode === "scrolling") {
    const envelope = WAVE_EDGE_ENVELOPE[index] ?? 1;
    const weighted = clampUnit(historySample) * envelope;
    return 0.56 + 0.44 * Math.min(1, weighted * 1.4);
  }
  if (mode === "loading") {
    const wave = Math.sin(timeSec * 2.6 - index * 0.48);
    return 0.32 + 0.5 * (0.5 + 0.5 * wave);
  }
  return 0.58;
}

export function resolveWaveBarTarget(
  mode: VoiceWaveMode,
  index: number,
  historySample: number,
  timeSec: number,
): WaveBarTarget {
  "worklet";
  return {
    height: resolveWaveBarHeight(mode, index, historySample),
    offsetY: resolveWaveBarOffsetY(mode, index, timeSec),
    opacity: resolveWaveBarOpacity(mode, index, historySample, timeSec),
  };
}

export function resolveAccentGlowOpacity(mode: VoiceGlowMode, energy: number): number {
  "worklet";
  if (mode === "reactive") return 0.78 + 0.22 * clampUnit(energy);
  if (mode === "dimmed") return 0.34;
  return 0;
}

export function resolveAccentGlowScale(mode: VoiceGlowMode, energy: number): number {
  "worklet";
  if (mode === "reactive") return 0.96 + 0.08 * clampUnit(energy);
  if (mode === "dimmed") return 0.86;
  return 0.92;
}

export function resolveErrorGlowOpacity(mode: VoiceGlowMode): number {
  "worklet";
  return mode === "danger" ? 1 : 0;
}
