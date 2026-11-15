import { describe, expect, it } from "vitest";
import {
  CARD_OUTER_GUTTER,
  DEFAULT_CARD_HEIGHT,
  MIN_CARD_HEIGHT,
  OVERLAY_SHOW_DELAY_MS,
  WAVE_BAR_COUNT,
  WAVE_DOT_SIZE,
  WAVE_EDGE_ENVELOPE,
  WAVE_MAX_BAR_HEIGHT,
  createWaveHistory,
  pushWaveSample,
  resolveAccentGlowOpacity,
  resolveAccentGlowScale,
  resolveErrorGlowOpacity,
  resolveVoiceOverlayContent,
  resolveVoiceOverlayHeight,
  resolveWaveBarTarget,
} from "./bottom-voice-overlay-model";
import type { SpeechOverlayState } from "./speech-session";

function state(overrides: Partial<SpeechOverlayState> = {}): SpeechOverlayState {
  return {
    phase: "idle",
    cardVisible: true,
    text: "",
    level: 0,
    source: "y",
    errorCode: null,
    ...overrides,
  };
}

describe("resolveVoiceOverlayHeight", () => {
  it("fills the available height minus outer page gutters", () => {
    expect(resolveVoiceOverlayHeight(340)).toBe(340 - CARD_OUTER_GUTTER * 2);
  });

  it("clamps very compact upper areas to the minimum card height", () => {
    expect(resolveVoiceOverlayHeight(90)).toBe(MIN_CARD_HEIGHT);
  });

  it("falls back to the Scheme A height when layout has not measured yet", () => {
    expect(resolveVoiceOverlayHeight(null)).toBe(DEFAULT_CARD_HEIGHT);
    expect(resolveVoiceOverlayHeight(0)).toBe(DEFAULT_CARD_HEIGHT);
  });
});

describe("resolveVoiceOverlayContent", () => {
  it("returns null while idle", () => {
    expect(resolveVoiceOverlayContent(state({ phase: "idle" }))).toBeNull();
  });

  it("maps key-held listening and provisional phase without exposing any transcript preview", () => {
    expect(OVERLAY_SHOW_DELAY_MS).toBe(150);
    const provisionalContent = resolveVoiceOverlayContent(
      state({ phase: "provisional", source: "y", text: "应该只进输入框", level: 0.72 }),
    );
    expect(provisionalContent).toEqual({
      visible: true,
      hintKey: "message.speech.releaseToFinish",
      errorMessageKey: null,
      glowMode: "reactive",
      waveMode: "scrolling",
    });

    const content = resolveVoiceOverlayContent(
      state({ phase: "listening", source: "y", text: "应该只进输入框", level: 0.72 }),
    );
    expect(content).toEqual(provisionalContent);
  });

  it("maps press-and-hold mic listening to the release-hold hint", () => {
    const content = resolveVoiceOverlayContent(
      state({ phase: "listening", source: "mic", text: "你好" }),
    );
    expect(content).toEqual({
      visible: true,
      hintKey: "message.speech.releaseHoldToFinish",
      errorMessageKey: null,
      glowMode: "reactive",
      waveMode: "scrolling",
    });
  });

  it("maps processing to recognizing hint, dimmed glow, and loading wave", () => {
    const content = resolveVoiceOverlayContent(state({ phase: "processing", text: "前面那句话" }));
    expect(content).toEqual({
      visible: true,
      hintKey: "message.speech.recognizing",
      errorMessageKey: null,
      glowMode: "dimmed",
      waveMode: "loading",
    });
  });

  it("maps speech errors to danger glow, error wave dots, and mapped message key", () => {
    expect(resolveVoiceOverlayContent(state({ phase: "error", errorCode: "network" }))).toEqual({
      visible: true,
      hintKey: null,
      errorMessageKey: "message.speech.network",
      glowMode: "danger",
      waveMode: "error",
    });

    expect(resolveVoiceOverlayContent(state({ phase: "error", errorCode: "no-speech" }))).toEqual({
      visible: true,
      hintKey: null,
      errorMessageKey: "message.speech.noSpeech",
      glowMode: "danger",
      waveMode: "error",
    });
  });
});

describe("Scheme A waveform history and glow kinematics", () => {
  it("scrolls newest loudness samples from the right edge toward the left", () => {
    const history = createWaveHistory();
    expect(history).toHaveLength(WAVE_BAR_COUNT);
    expect(history.every((value) => value === 0)).toBe(true);

    pushWaveSample(history, 0.8);
    expect(history[WAVE_BAR_COUNT - 1]).toBe(0.8);
    expect(history[WAVE_BAR_COUNT - 2]).toBe(0);

    pushWaveSample(history, 0.25);
    expect(history[WAVE_BAR_COUNT - 2]).toBe(0.8);
    expect(history[WAVE_BAR_COUNT - 1]).toBe(0.25);

    pushWaveSample(history, 1.5);
    expect(history[WAVE_BAR_COUNT - 1]).toBe(1);
    pushWaveSample(history, Number.NaN);
    expect(history[WAVE_BAR_COUNT - 1]).toBe(0);
  });

  it("collapses silent scrolling bars to resting circular dots and scales with envelope", () => {
    const silent = resolveWaveBarTarget("scrolling", 6, 0, 0);
    expect(silent.height).toBe(WAVE_DOT_SIZE);
    expect(silent.offsetY).toBe(0);
    expect(silent.opacity).toBeCloseTo(0.56);

    const centerPeak = resolveWaveBarTarget("scrolling", 6, 1, 0);
    expect(centerPeak.height).toBe(WAVE_MAX_BAR_HEIGHT);
    expect(centerPeak.opacity).toBe(1);

    const edgePeak = resolveWaveBarTarget("scrolling", 0, 1, 0);
    expect(edgePeak.height).toBeCloseTo(
      WAVE_DOT_SIZE + (WAVE_MAX_BAR_HEIGHT - WAVE_DOT_SIZE) * WAVE_EDGE_ENVELOPE[0],
    );
    expect(edgePeak.height).toBeLessThan(centerPeak.height);
  });

  it("drives a slow circular dot wave while recognizing and rests on error", () => {
    const first = resolveWaveBarTarget("loading", 0, 0.9, 0.5);
    const neighbor = resolveWaveBarTarget("loading", 1, 0.9, 0.5);
    expect(first.height).toBe(WAVE_DOT_SIZE);
    expect(neighbor.height).toBe(WAVE_DOT_SIZE);
    expect(first.offsetY).not.toBe(neighbor.offsetY);

    const erred = resolveWaveBarTarget("error", 4, 0.9, 1.2);
    expect(erred).toEqual({ height: WAVE_DOT_SIZE, offsetY: 0, opacity: 0.58 });
  });

  it("brightens radial glow with energy while listening, dims on processing, and swaps to danger", () => {
    expect(resolveAccentGlowOpacity("reactive", 0)).toBeCloseTo(0.78);
    expect(resolveAccentGlowOpacity("reactive", 1)).toBeCloseTo(1.0);
    expect(resolveAccentGlowScale("reactive", 1)).toBeGreaterThan(
      resolveAccentGlowScale("reactive", 0),
    );

    expect(resolveAccentGlowOpacity("dimmed", 1)).toBeCloseTo(0.34);
    expect(resolveAccentGlowScale("dimmed", 1)).toBeCloseTo(0.86);
    expect(resolveErrorGlowOpacity("dimmed")).toBe(0);

    expect(resolveAccentGlowOpacity("danger", 1)).toBe(0);
    expect(resolveErrorGlowOpacity("danger")).toBe(1);
  });
});
