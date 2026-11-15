// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { TOOLBAR_DISC_GLYPH_SIZES, toolbarGlyphsFor } from "@/components/ui/control-geometry";

vi.mock("lucide-react-native", async (importOriginal) => {
  const actual = await importOriginal<typeof import("lucide-react-native")>();
  const React = await import("react");
  function makeMockIcon(name: string) {
    return function MockLucideIcon(props: Record<string, unknown>) {
      return React.createElement("span", {
        "data-icon": name,
        "data-color": typeof props.color === "string" ? props.color : undefined,
        "data-size": typeof props.size === "number" ? String(props.size) : undefined,
      });
    };
  }
  return {
    ...actual,
    ArrowUp: makeMockIcon("ArrowUp"),
    AudioLines: makeMockIcon("AudioLines"),
    Mic: makeMockIcon("Mic"),
    MicOff: makeMockIcon("MicOff"),
  };
});

vi.mock("@/dual-overlays", () => ({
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

vi.mock("@/components/ui/loading-spinner", async () => {
  const React = await import("react");
  return {
    LoadingSpinner: function MockLoadingSpinner() {
      return React.createElement("span", { "data-spinner": "loading" });
    },
  };
});

const glyph = toolbarGlyphsFor("touch").icon;
const discGlyphSize = TOOLBAR_DISC_GLYPH_SIZES.touch;

let activeRoot: Root | null = null;
let activeContainer: HTMLDivElement | null = null;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  if (activeRoot) {
    act(() => {
      activeRoot?.unmount();
    });
    activeRoot = null;
  }
  activeContainer?.remove();
  activeContainer = null;
  vi.unstubAllEnvs();
});

async function loadInputModule(thorDualEnabled: "0" | "1") {
  vi.resetModules();
  vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", thorDualEnabled);
  return await import("./input");
}

function renderIntoDom(element: React.ReactElement): HTMLDivElement {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  activeContainer = container;
  activeRoot = root;
  act(() => {
    root.render(element);
  });
  return container;
}

describe("VoiceButtonIcon", () => {
  it("renders AudioLines in idle and recording states on the bottom-surface Ling path when THOR_DUAL_ENABLED is on", async () => {
    const { VoiceButtonIcon } = await loadInputModule("1");

    const container = renderIntoDom(
      <VoiceButtonIcon
        hovered={false}
        isDictating={false}
        isProcessing={false}
        isMutedRealtime={false}
        isBottomSurface={true}
        isRealtimeVoice={false}
        glyph={glyph}
        discGlyphSize={discGlyphSize}
      />,
    );
    expect(container.querySelector('[data-icon="AudioLines"]')).not.toBeNull();
    expect(container.querySelector('[data-icon="Mic"]')).toBeNull();

    act(() => {
      activeRoot?.render(
        <VoiceButtonIcon
          hovered={false}
          isDictating={true}
          isProcessing={false}
          isMutedRealtime={false}
          isBottomSurface={true}
          isRealtimeVoice={false}
          glyph={glyph}
          discGlyphSize={discGlyphSize}
        />,
      );
    });
    const recordingIcon = container.querySelector('[data-icon="AudioLines"]');
    expect(recordingIcon).not.toBeNull();
    expect(recordingIcon?.getAttribute("data-color")).toBe("white");
    expect(container.querySelector('[data-icon="Mic"]')).toBeNull();
  }, 15_000);

  it("keeps the spinner while processing and keeps Mic/MicOff for realtime voice on the bottom surface", async () => {
    const { VoiceButtonIcon } = await loadInputModule("1");

    const container = renderIntoDom(
      <VoiceButtonIcon
        hovered={false}
        isDictating={false}
        isProcessing={true}
        isMutedRealtime={false}
        isBottomSurface={true}
        isRealtimeVoice={false}
        glyph={glyph}
        discGlyphSize={discGlyphSize}
      />,
    );
    expect(container.querySelector('[data-spinner="loading"]')).not.toBeNull();
    expect(container.querySelector('[data-icon="AudioLines"]')).toBeNull();
    expect(container.querySelector('[data-icon="Mic"]')).toBeNull();

    act(() => {
      activeRoot?.render(
        <VoiceButtonIcon
          hovered={false}
          isDictating={false}
          isProcessing={false}
          isMutedRealtime={true}
          isBottomSurface={true}
          isRealtimeVoice={true}
          glyph={glyph}
          discGlyphSize={discGlyphSize}
        />,
      );
    });
    expect(container.querySelector('[data-icon="MicOff"]')).not.toBeNull();
    expect(container.querySelector('[data-icon="AudioLines"]')).toBeNull();
  }, 15_000);

  it("keeps Mic and MicOff off the bottom surface when THOR_DUAL_ENABLED is on", async () => {
    const { VoiceButtonIcon } = await loadInputModule("1");

    const container = renderIntoDom(
      <VoiceButtonIcon
        hovered={false}
        isDictating={false}
        isProcessing={false}
        isMutedRealtime={false}
        isBottomSurface={false}
        isRealtimeVoice={false}
        glyph={glyph}
        discGlyphSize={discGlyphSize}
      />,
    );
    expect(container.querySelector('[data-icon="Mic"]')).not.toBeNull();
    expect(container.querySelector('[data-icon="AudioLines"]')).toBeNull();

    act(() => {
      activeRoot?.render(
        <VoiceButtonIcon
          hovered={false}
          isDictating={true}
          isProcessing={false}
          isMutedRealtime={false}
          isBottomSurface={false}
          isRealtimeVoice={false}
          glyph={glyph}
          discGlyphSize={discGlyphSize}
        />,
      );
    });
    const recordingMic = container.querySelector('[data-icon="Mic"]');
    expect(recordingMic).not.toBeNull();
    expect(recordingMic?.getAttribute("data-color")).toBe("white");
    expect(container.querySelector('[data-icon="AudioLines"]')).toBeNull();
  }, 15_000);

  it("preserves Mic on the bottom surface when THOR_DUAL_ENABLED is off", async () => {
    const { VoiceButtonIcon } = await loadInputModule("0");

    const container = renderIntoDom(
      <VoiceButtonIcon
        hovered={false}
        isDictating={false}
        isProcessing={false}
        isMutedRealtime={false}
        isBottomSurface={true}
        isRealtimeVoice={false}
        glyph={glyph}
        discGlyphSize={discGlyphSize}
      />,
    );
    expect(container.querySelector('[data-icon="Mic"]')).not.toBeNull();
    expect(container.querySelector('[data-icon="AudioLines"]')).toBeNull();

    act(() => {
      activeRoot?.render(
        <VoiceButtonIcon
          hovered={false}
          isDictating={true}
          isProcessing={false}
          isMutedRealtime={false}
          isBottomSurface={true}
          isRealtimeVoice={false}
          glyph={glyph}
          discGlyphSize={discGlyphSize}
        />,
      );
    });
    expect(container.querySelector('[data-icon="Mic"]')?.getAttribute("data-color")).toBe("white");
    expect(container.querySelector('[data-icon="AudioLines"]')).toBeNull();
  }, 15_000);
});
