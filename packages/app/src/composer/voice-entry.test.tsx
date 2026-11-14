// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { toolbarGlyphsFor } from "@/components/ui/control-geometry";
import { resolvePresentationSendDisabled } from "./input/state";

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

const TOUCH_GLYPH = toolbarGlyphsFor("touch").icon;
const ACTIVE_ACTION_CONTENT = <span data-slot="active-action" />;
const VOICE_MODE_DISC = <span data-slot="voice-mode-disc" />;

function noopHandler(): void {}

async function loadComposerModule(thorDualEnabled: "0" | "1") {
  vi.resetModules();
  vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", thorDualEnabled);
  return await import("./index");
}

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

describe("offersVoiceMode", () => {
  it("suppresses the voice mode disc on the bottom surface when THOR_DUAL_ENABLED is on", async () => {
    const { offersVoiceMode } = await loadComposerModule("1");

    expect(
      offersVoiceMode({
        ...baseOffersInput,
        isBottomSurface: true,
      }),
    ).toBe(false);
  }, 20_000);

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
  }, 20_000);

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
  }, 20_000);
});

describe("primary action slot with offersVoiceMode", () => {
  it("renders a disabled Send button instead of the realtime voice disc on the bottom surface when input is empty and agent is idle", async () => {
    const { offersVoiceMode } = await loadComposerModule("1");
    const { PrimaryAction, resolvePrimaryActionKind, resolvePrimaryActionPresentation } =
      await import("./input/input");

    const bottomOffersVoiceMode = offersVoiceMode({
      ...baseOffersInput,
      isBottomSurface: true,
    });
    expect(bottomOffersVoiceMode).toBe(false);

    const voiceModeContent = bottomOffersVoiceMode ? VOICE_MODE_DISC : null;
    expect(voiceModeContent).toBeNull();

    const kind = resolvePrimaryActionKind({
      hasSendableContent: false,
      allowEmptySubmit: false,
      isAgentRunning: false,
      isSubmitLoading: false,
      offersVoiceMode: voiceModeContent != null,
    });
    expect(kind).toBe("none");

    const { sendStandsIn, presentedActionKind } = resolvePrimaryActionPresentation({
      primaryActionKind: kind,
      isFullscreen: false,
    });
    expect(sendStandsIn).toBe(true);
    expect(presentedActionKind).toBe("send");

    const disabled = resolvePresentationSendDisabled({
      standsIn: sendStandsIn,
      disabled: false,
      hasText: false,
      attachments: [],
      hasExternalContent: false,
      allowEmpty: false,
      readOnly: false,
    });
    expect(disabled).toBe(true);

    const container = renderIntoDom(
      <PrimaryAction
        kind={presentedActionKind}
        activeActionContent={ACTIVE_ACTION_CONTENT}
        voiceModeContent={voiceModeContent}
        shouldShow={true}
        canPressLoadingButton={false}
        onSubmitLoadingPress={undefined}
        onDefaultSendAction={noopHandler}
        onLongPressSend={noopHandler}
        isSendButtonDisabled={disabled}
        submitAccessibilityLabel="Send"
        submitAccessibilityHint={undefined}
        sendButtonCombinedStyle={undefined}
        isSubmitLoading={false}
        submitIcon="arrow"
        submitLabel={undefined}
        submitButtonTestID="composer-send-button"
        glyph={TOUCH_GLYPH}
        sendKeys={undefined}
        sendTooltipLabel="Send"
      />,
    );

    expect(container.querySelector('[data-slot="voice-mode-disc"]')).toBeNull();
    const sendButton = container.querySelector('[data-testid="composer-send-button"]');
    expect(sendButton).not.toBeNull();
    expect(sendButton?.getAttribute("aria-label")).toBe("Send");
    expect(sendButton?.getAttribute("aria-disabled")).toBe("true");

    expect(
      resolvePrimaryActionKind({
        hasSendableContent: true,
        allowEmptySubmit: false,
        isAgentRunning: false,
        isSubmitLoading: false,
        offersVoiceMode: false,
      }),
    ).toBe("send");
    expect(
      resolvePrimaryActionKind({
        hasSendableContent: false,
        allowEmptySubmit: false,
        isAgentRunning: true,
        isSubmitLoading: false,
        offersVoiceMode: false,
      }),
    ).toBe("active");
  }, 20_000);

  it("renders the realtime voice disc off the bottom surface when input is empty and agent is idle", async () => {
    const { offersVoiceMode } = await loadComposerModule("1");
    const { PrimaryAction, resolvePrimaryActionKind, resolvePrimaryActionPresentation } =
      await import("./input/input");

    const upperOffersVoiceMode = offersVoiceMode({
      ...baseOffersInput,
      isBottomSurface: false,
    });
    expect(upperOffersVoiceMode).toBe(true);

    const voiceModeContent = upperOffersVoiceMode ? VOICE_MODE_DISC : null;
    expect(voiceModeContent).not.toBeNull();

    const kind = resolvePrimaryActionKind({
      hasSendableContent: false,
      allowEmptySubmit: false,
      isAgentRunning: false,
      isSubmitLoading: false,
      offersVoiceMode: voiceModeContent != null,
    });
    expect(kind).toBe("voiceMode");

    const { sendStandsIn, presentedActionKind } = resolvePrimaryActionPresentation({
      primaryActionKind: kind,
      isFullscreen: false,
    });
    expect(sendStandsIn).toBe(false);
    expect(presentedActionKind).toBe("voiceMode");

    const container = renderIntoDom(
      <PrimaryAction
        kind={presentedActionKind}
        activeActionContent={ACTIVE_ACTION_CONTENT}
        voiceModeContent={voiceModeContent}
        shouldShow={true}
        canPressLoadingButton={false}
        onSubmitLoadingPress={undefined}
        onDefaultSendAction={noopHandler}
        onLongPressSend={noopHandler}
        isSendButtonDisabled={true}
        submitAccessibilityLabel="Send"
        submitAccessibilityHint={undefined}
        sendButtonCombinedStyle={undefined}
        isSubmitLoading={false}
        submitIcon="arrow"
        submitLabel={undefined}
        submitButtonTestID="composer-send-button"
        glyph={TOUCH_GLYPH}
        sendKeys={undefined}
        sendTooltipLabel="Send"
      />,
    );

    expect(container.querySelector('[data-slot="voice-mode-disc"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="composer-send-button"]')).toBeNull();
  }, 20_000);
});
