// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/composer/agent-controls", () => ({}));
vi.mock("@/components/ui/combobox", () => ({}));
vi.mock("@/components/ui/combobox-trigger", () => ({}));
vi.mock("@/components/combined-model-selector", () => ({}));
vi.mock("@/hooks/use-image-attachment-picker", () => ({}));
vi.mock("@/hooks/use-file-picker", () => ({}));
vi.mock("@/screens/workspace/sheet-pane", () => ({}));
vi.mock("@/dual-top-clean", () => ({
  useIsThorDualActive: () => false,
  useCollapseLeftSidebarOnDualEnd: () => {},
  __setThorDualActiveForTest: () => {},
  getIsThorDualActive: () => false,
}));
vi.mock("@/dual-overlays", () => ({
  resolveOverlayCompactLayout: (x: unknown) => x,
  runWithPickerFocus: () => {},
  useSpeechListening: () => false,
  resolveMicRecording: (dictating: boolean) => dictating,
  useSystemSpeech: () => ({
    available: false,
    active: false,
    listening: false,
    processing: false,
    start: () => {},
    stop: () => {},
    cancel: () => {},
  }),
}));

const baseOffersInput = {
  isVoiceModeForAgent: false,
  hasAgent: true,
  isAgentRunning: false,
  showVoice: true,
};

async function loadComposerModule(thorDualEnabled: "0" | "1") {
  vi.resetModules();
  vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", thorDualEnabled);
  return await import("./index");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("offersVoiceMode", () => {
  it("suppresses the voice mode disc on the bottom surface when THOR_DUAL_ENABLED is on", async () => {
    const { offersVoiceMode } = await loadComposerModule("1");

    expect(
      offersVoiceMode({
        ...baseOffersInput,
        isBottomSurface: true,
      }),
    ).toBe(false);
  }, 15_000);

  it("keeps offering the voice mode disc off the bottom surface when THOR_DUAL_ENABLED is on", async () => {
    const { offersVoiceMode } = await loadComposerModule("1");

    expect(
      offersVoiceMode({
        ...baseOffersInput,
        isBottomSurface: false,
      }),
    ).toBe(true);
    expect(offersVoiceMode(baseOffersInput)).toBe(true);
    expect(offersVoiceMode({ ...baseOffersInput, isBottomSurface: false, showVoice: false })).toBe(
      false,
    );
    expect(
      offersVoiceMode({ ...baseOffersInput, isBottomSurface: false, isAgentRunning: true }),
    ).toBe(false);
    expect(offersVoiceMode({ ...baseOffersInput, isBottomSurface: false, hasAgent: false })).toBe(
      false,
    );
    expect(
      offersVoiceMode({ ...baseOffersInput, isBottomSurface: false, isVoiceModeForAgent: true }),
    ).toBe(false);
  }, 15_000);

  it("preserves upstream behavior on the bottom surface when THOR_DUAL_ENABLED is off", async () => {
    const { offersVoiceMode } = await loadComposerModule("0");

    expect(
      offersVoiceMode({
        ...baseOffersInput,
        isBottomSurface: true,
      }),
    ).toBe(true);
    expect(
      offersVoiceMode({
        ...baseOffersInput,
        isBottomSurface: false,
      }),
    ).toBe(true);
  }, 15_000);
});
