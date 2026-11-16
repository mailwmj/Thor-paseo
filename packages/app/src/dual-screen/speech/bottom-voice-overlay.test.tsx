/** @vitest-environment jsdom */
import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { View } from "react-native";
import { PortalProvider } from "@gorhom/portal";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hasActiveOverlay } from "@/keyboard";
import { thorFocus } from "../focus/focus-store";
import { getActiveTalkKey } from "../keys/active-talk-key";
import { resolveThorKeyIntent, type ThorKeyContext } from "../keys/key-table";
import { usePadBindingStore } from "../keys/pad-binding-store";
import { createYHold, Y_HOLD_MS } from "../keys/y-long-press";
import type { GamepadKeyEvent, SpeechHandlers } from "../native-contract";

const mocks = vi.hoisted(() => ({
  handlers: null as SpeechHandlers | null,
  startResult: true,
  deferStart: false,
  resolveStart: null as ((started: boolean) => void) | null,
  toastError: vi.fn(),
  translate: ((key: string) => key) as (key: string, params?: Record<string, unknown>) => string,
}));

vi.mock("react-native-reanimated", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAnimatedStyle: (factory: () => unknown) => factory(),
  useFrameCallback: () => ({ setActive: () => {}, isActive: false, callbackId: 0 }),
  withTiming: <T,>(toValue: T) => toValue,
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({ t: mocks.translate }),
}));

vi.mock("lucide-react-native", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const icon = (name: string) => (props: { testID?: string }) =>
    React.createElement("span", { "data-testid": props.testID ?? `lucide-${name}` });
  return {
    ...actual,
    CircleAlert: icon("circle-alert"),
    Mic: icon("mic"),
    LucideProvider: ({ children }: { children: React.ReactNode }) => children,
  };
});

vi.mock("@/contexts/toast-api-context", () => ({
  useToastOptional: () => ({ error: mocks.toastError, show: vi.fn(), copied: vi.fn() }),
}));

vi.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  impactAsync: vi.fn(() => Promise.resolve()),
}));

vi.mock("../native", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isSpeechSupported: () => true,
  subscribeSpeech: (handlers: SpeechHandlers) => {
    mocks.handlers = handlers;
    return () => {
      mocks.handlers = null;
    };
  },
  startSpeech: () => {
    if (mocks.deferStart) {
      return new Promise<boolean>((resolve) => {
        mocks.resolveStart = resolve;
      });
    }
    return Promise.resolve(mocks.startResult);
  },
  stopSpeech: vi.fn(),
  cancelSpeech: vi.fn(),
}));

import {
  BOTTOM_SURFACE_PORTAL_HOST,
  FloatingPanelPortalHost,
} from "@/components/ui/floating-panel-portal";
import { OVERLAY_SHOW_DELAY_MS } from "./bottom-voice-overlay-model";
import { setBottomUpperAreaHeight } from "./bottom-speech-layout";
import { BottomVoiceOverlay } from "./bottom-voice-overlay";
import {
  cancelSpeechSession,
  clearSpeechOverlayError,
  confirmSpeechSession,
  getSpeechOverlayState,
  registerSpeechSink,
  startSpeechSession,
  stopSpeechSession,
} from "./speech-session";
import { useSystemSpeech, type SystemSpeech } from "./use-system-speech";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const unregisters: Array<() => void> = [];

function registerBox() {
  let state = { text: "", caret: 0 };
  const unreg = registerSpeechSink(
    {
      read: () => state,
      write: (text, caret) => {
        state = { text, caret };
      },
    },
    (code) => mocks.toastError(code),
  );
  unregisters.push(unreg);
  return { read: () => state };
}

function engine(): SpeechHandlers {
  const handlers = mocks.handlers;
  if (!handlers) throw new Error("native speech did not subscribe");
  return handlers;
}

async function settlePromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

function emptyBoxRead() {
  return { text: "", caret: 0 };
}

function noopBoxWrite() {}

function keyContext(overrides: Partial<ThorKeyContext> = {}): ThorKeyContext {
  return {
    keyboardVisible: false,
    approvalVisible: false,
    overlayVisible: hasActiveOverlay(),
    conversationOpen: false,
    moreSubpageOpen: false,
    bottomTab: "input",
    browserCanGoBack: false,
    terminal: null,
    terminalPassThrough: false,
    focusVisible: false,
    focusOpenOnTop: false,
    focusTrapActive: thorFocus.hasTrap(),
    readReminderCount: () => 0,
    ...overrides,
  };
}

function gamepadKey(keyName: string, action: "down" | "up" = "down"): GamepadKeyEvent {
  return {
    keyCode: 0,
    keyName,
    action,
    repeatCount: 0,
    window: "bottom",
    deviceName: "test",
    synthetic: false,
  };
}

let latestSpeech: SystemSpeech | null = null;

function SpeechHookHarness() {
  latestSpeech = useSystemSpeech({
    bottomSurface: true,
    readOnly: false,
    read: emptyBoxRead,
    write: noopBoxWrite,
  });
  return null;
}

function renderOverlay() {
  return render(
    <PortalProvider>
      <View testID="portal-container">
        <FloatingPanelPortalHost name={BOTTOM_SURFACE_PORTAL_HOST} />
      </View>
      <BottomVoiceOverlay />
    </PortalProvider>,
  );
}

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  unregisters.splice(0).forEach((u) => u());
  cancelSpeechSession();
  clearSpeechOverlayError();
  setBottomUpperAreaHeight(null);
  thorFocus.reset();
  latestSpeech = null;
  mocks.startResult = true;
  mocks.deferStart = false;
  mocks.resolveStart = null;
  mocks.toastError.mockClear();
});

describe("BottomVoiceOverlay", () => {
  it("pre-mounts the hidden Skia canvas on mount and reveals the same canvas into BOTTOM_PORTAL_HOST", async () => {
    vi.useFakeTimers();
    registerBox();
    renderOverlay();

    const portalContainer = screen.getByTestId("portal-container");
    const overlay = screen.getByTestId("bottom-voice-overlay");
    const preMountedCanvas = screen.getByTestId("bottom-voice-overlay-canvas");
    expect(portalContainer.contains(overlay)).toBe(true);
    expect(getComputedStyle(overlay).opacity).toBe("0");
    expect(screen.queryByTestId("bottom-voice-overlay-hint")).toBeNull();

    await act(async () => {
      setBottomUpperAreaHeight(328);
      startSpeechSession({ source: "y" });
      await settlePromises();
      vi.advanceTimersByTime(OVERLAY_SHOW_DELAY_MS);
    });

    const card = screen.getByTestId("bottom-voice-overlay-card");
    const canvas = screen.getByTestId("bottom-voice-overlay-canvas");
    // Pre-mounted Skia canvas instance is reused on press rather than created lazily.
    expect(canvas).toBe(preMountedCanvas);
    expect(getComputedStyle(overlay).opacity).toBe("1");
    expect(overlay.getAttribute("style")).toContain("height: 328px");
    expect(overlay.getAttribute("style")).toContain("padding: 12px 12px 12px 12px");
    expect(getComputedStyle(overlay).pointerEvents).toBe("none");
    expect(getComputedStyle(overlay).backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(getComputedStyle(card).width).toBe("100%");
    expect(getComputedStyle(card).borderTopLeftRadius).toBe("24px");
    expect(getComputedStyle(card).borderTopWidth).toBe("1px");
    expect(screen.queryByTestId("bottom-voice-overlay-transcript-slot")).toBeNull();
    expect(screen.queryByTestId("bottom-voice-overlay-transcript")).toBeNull();
    expect(screen.queryByTestId("bottom-voice-overlay-meter")).toBeNull();
    expect(thorFocus.hasTrap()).toBe(false);
    expect(canvas.querySelectorAll('[data-skia="RadialGradient"]')).toHaveLength(2);
    expect(canvas.querySelectorAll('[data-skia="LinearGradient"]')).toHaveLength(1);
    const bars = canvas.querySelectorAll('[data-skia="RoundedRect"]');
    expect(bars).toHaveLength(13);
    expect(bars[0]?.getAttribute("data-width")).toBe("7");
    expect(bars[0]?.getAttribute("data-height")).toBe("7");
    expect(bars[0]?.getAttribute("data-r")).toBe("3.5");
    expect(screen.getByTestId("bottom-voice-overlay-hint").textContent).toBe(
      "message.speech.releaseToFinish",
    );
  });

  it("keeps the card hidden when released within 150ms, shows at 150ms without native ack, and switches to error on failure", async () => {
    vi.useFakeTimers();
    registerBox();
    renderOverlay();

    // Case 1: release < 150 ms never displays the card.
    await act(async () => {
      startSpeechSession({ source: "y", provisional: true });
      vi.advanceTimersByTime(100);
    });
    expect(getComputedStyle(screen.getByTestId("bottom-voice-overlay")).opacity).toBe("0");
    expect(screen.queryByTestId("bottom-voice-overlay-hint")).toBeNull();

    await act(async () => {
      cancelSpeechSession();
      vi.advanceTimersByTime(200);
    });
    expect(getComputedStyle(screen.getByTestId("bottom-voice-overlay")).opacity).toBe("0");
    expect(screen.queryByTestId("bottom-voice-overlay-hint")).toBeNull();

    // Case 2: slow native start still reveals the card at 150 ms, then flips to error if start fails.
    mocks.deferStart = true;
    await act(async () => {
      startSpeechSession({ source: "mic" });
      vi.advanceTimersByTime(OVERLAY_SHOW_DELAY_MS);
    });
    expect(getComputedStyle(screen.getByTestId("bottom-voice-overlay")).opacity).toBe("1");
    expect(screen.getByTestId("bottom-voice-overlay-hint").textContent).toBe(
      "message.speech.releaseHoldToFinish",
    );

    await act(async () => {
      mocks.resolveStart?.(false);
      await settlePromises();
    });
    expect(screen.getByTestId("bottom-voice-overlay-error").textContent).toBe(
      "message.speech.unavailable",
    );
  });

  it("writes streamed partials only to the composer sink and never shows transcript text in the card", async () => {
    vi.useFakeTimers();
    const box = registerBox();
    renderOverlay();

    await act(async () => {
      startSpeechSession({ source: "y" });
      await settlePromises();
      vi.advanceTimersByTime(OVERLAY_SHOW_DELAY_MS);
    });

    await act(async () => {
      engine().onPartial({ text: "一句话" });
    });

    expect(box.read().text).toBe("一句话");
    expect(screen.queryByTestId("bottom-voice-overlay-transcript-slot")).toBeNull();
    expect(screen.queryByTestId("bottom-voice-overlay-transcript")).toBeNull();
    expect(screen.getByTestId("bottom-voice-overlay").textContent).not.toContain("一句话");
  });

  it("shows mic hint, omits transcript text from card, enters processing on release, then fades out", async () => {
    vi.useFakeTimers();
    const box = registerBox();
    renderOverlay();

    await act(async () => {
      startSpeechSession({ source: "mic" });
      await settlePromises();
      vi.advanceTimersByTime(OVERLAY_SHOW_DELAY_MS);
    });

    expect(screen.getByTestId("bottom-voice-overlay-hint").textContent).toBe(
      "message.speech.releaseHoldToFinish",
    );

    const longText = `${"前面内容".repeat(25)}末尾关键字`;
    await act(async () => {
      engine().onLevel?.({ level: 0.72, db: -24 });
      engine().onPartial({ text: longText });
    });

    expect(box.read().text).toBe(longText);
    expect(screen.queryByTestId("bottom-voice-overlay-transcript")).toBeNull();
    expect(screen.getByTestId("bottom-voice-overlay").textContent).not.toContain("末尾关键字");

    await act(async () => {
      stopSpeechSession();
    });
    expect(screen.getByTestId("bottom-voice-overlay-hint").textContent).toBe(
      "message.speech.recognizing",
    );

    await act(async () => {
      engine().onEnd();
    });
    // Still holding exit frame content before 180ms elapses, then clears back to hidden pre-mount.
    expect(screen.queryByTestId("bottom-voice-overlay-hint")).not.toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(190);
    });
    expect(screen.queryByTestId("bottom-voice-overlay-hint")).toBeNull();
    expect(getComputedStyle(screen.getByTestId("bottom-voice-overlay")).opacity).toBe("0");
    expect(screen.queryByTestId("bottom-voice-overlay-canvas")).not.toBeNull();
  });

  it("holds error message for ~2s then fades out and clears session error", async () => {
    vi.useFakeTimers();
    registerBox();
    renderOverlay();

    await act(async () => {
      startSpeechSession({ source: "y" });
      await settlePromises();
      engine().onError({ code: "no-speech" });
      engine().onEnd();
    });

    expect(screen.getByTestId("bottom-voice-overlay-error-icon")).toBeTruthy();
    expect(screen.getByTestId("bottom-voice-overlay-error").textContent).toBe(
      "message.speech.noSpeech",
    );

    await act(async () => {
      vi.advanceTimersByTime(1900);
    });
    expect(screen.queryByTestId("bottom-voice-overlay-error")).not.toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("bottom-voice-overlay-error")).toBeNull();
    expect(getComputedStyle(screen.getByTestId("bottom-voice-overlay")).opacity).toBe("0");
    expect(getSpeechOverlayState().phase).toBe("idle");
  });

  it("shows session errors on the overlay without a toast, and falls back to toast when unmounted", async () => {
    const { rerender } = render(
      <PortalProvider>
        <View testID="portal-container">
          <FloatingPanelPortalHost name={BOTTOM_SURFACE_PORTAL_HOST} />
        </View>
        <BottomVoiceOverlay />
        <SpeechHookHarness />
      </PortalProvider>,
    );

    await act(async () => {
      latestSpeech?.start();
      await settlePromises();
      engine().onError({ code: "no-speech" });
      engine().onEnd();
    });

    expect(screen.getByTestId("bottom-voice-overlay-error").textContent).toBe(
      "message.speech.noSpeech",
    );
    expect(mocks.toastError).not.toHaveBeenCalled();

    rerender(
      <PortalProvider>
        <View testID="portal-container">
          <FloatingPanelPortalHost name={BOTTOM_SURFACE_PORTAL_HOST} />
        </View>
        <SpeechHookHarness />
      </PortalProvider>,
    );

    await act(async () => {
      latestSpeech?.start();
      await settlePromises();
      engine().onError({ code: "no-speech" });
      engine().onEnd();
    });

    expect(mocks.toastError).toHaveBeenCalledTimes(1);
    expect(mocks.toastError).toHaveBeenCalledWith("message.speech.noSpeech");
  });

  it("keeps Y release and B/L1/R1 key intents identical while visible across listening, processing, and error", async () => {
    vi.useFakeTimers();
    registerBox();
    renderOverlay();

    const baselineBConversation = resolveThorKeyIntent({
      ...gamepadKey("BUTTON_B"),
      ...keyContext({ conversationOpen: true }),
    });
    const baselineBIdle = resolveThorKeyIntent({
      ...gamepadKey("BUTTON_B"),
      ...keyContext(),
    });
    const baselineL1 = resolveThorKeyIntent({
      ...gamepadKey("BUTTON_L1"),
      ...keyContext(),
    });
    const baselineR1 = resolveThorKeyIntent({
      ...gamepadKey("BUTTON_R1"),
      ...keyContext(),
    });

    const stopSpy = vi.fn(stopSpeechSession);
    const hold = createYHold({
      speech: {
        start: () =>
          startSpeechSession({ allowCurrentApproval: true, source: "y", provisional: true }),
        confirm: confirmSpeechSession,
        cancel: cancelSpeechSession,
        stop: stopSpy,
      },
      readContext: () => keyContext(),
    });

    await act(async () => {
      expect(hold.handle(gamepadKey("BUTTON_Y", "down")).kind).toBe("consume");
      vi.advanceTimersByTime(Y_HOLD_MS);
      await settlePromises();
    });

    expect(screen.getByTestId("bottom-voice-overlay")).toBeTruthy();
    expect(hasActiveOverlay()).toBe(false);
    expect(thorFocus.hasTrap()).toBe(false);
    expect(
      resolveThorKeyIntent({
        ...gamepadKey("BUTTON_B"),
        ...keyContext({ conversationOpen: true }),
      }),
    ).toEqual(baselineBConversation);
    expect(resolveThorKeyIntent({ ...gamepadKey("BUTTON_B"), ...keyContext() })).toEqual(
      baselineBIdle,
    );
    expect(resolveThorKeyIntent({ ...gamepadKey("BUTTON_L1"), ...keyContext() })).toEqual(
      baselineL1,
    );
    expect(resolveThorKeyIntent({ ...gamepadKey("BUTTON_R1"), ...keyContext() })).toEqual(
      baselineR1,
    );

    await act(async () => {
      expect(hold.handle(gamepadKey("BUTTON_Y", "up")).kind).toBe("consume");
    });
    expect(stopSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("bottom-voice-overlay-hint").textContent).toBe(
      "message.speech.recognizing",
    );
    expect(hasActiveOverlay()).toBe(false);
    expect(thorFocus.hasTrap()).toBe(false);
    expect(resolveThorKeyIntent({ ...gamepadKey("BUTTON_L1"), ...keyContext() })).toEqual(
      baselineL1,
    );
    expect(resolveThorKeyIntent({ ...gamepadKey("BUTTON_R1"), ...keyContext() })).toEqual(
      baselineR1,
    );

    await act(async () => {
      engine().onError({ code: "no-speech" });
      engine().onEnd();
    });
    expect(screen.getByTestId("bottom-voice-overlay-error").textContent).toBe(
      "message.speech.noSpeech",
    );
    expect(hasActiveOverlay()).toBe(false);
    expect(thorFocus.hasTrap()).toBe(false);

    hold.dispose();
  });

  it("formats the rebound push-to-talk key into the release hint", async () => {
    vi.useFakeTimers();
    const previousTranslate = mocks.translate;
    mocks.translate = (key: string, params?: Record<string, unknown>) =>
      key === "message.speech.releaseToFinish"
        ? `Release ${String(params?.key ?? "MISSING")} to finish`
        : key;
    usePadBindingStore.getState().assignAction("push-to-talk", "r1");

    try {
      registerBox();
      renderOverlay();

      await act(async () => {
        startSpeechSession({ source: "y" });
        await settlePromises();
        vi.advanceTimersByTime(OVERLAY_SHOW_DELAY_MS);
      });

      expect(screen.getByTestId("bottom-voice-overlay-hint").textContent).toBe(
        "Release R1 to finish",
      );
    } finally {
      mocks.translate = previousTranslate;
      usePadBindingStore.getState().resetAll();
    }
  });

  it("keeps showing the locked physical key R1 in the release hint if bindings reset while talking, then ends recording when R1 releases", async () => {
    vi.useFakeTimers();
    const previousTranslate = mocks.translate;
    mocks.translate = (key: string, params?: Record<string, unknown>) =>
      key === "message.speech.releaseToFinish"
        ? `Release ${String(params?.key ?? "MISSING")} to finish`
        : key;
    usePadBindingStore.getState().assignAction("push-to-talk", "r1");

    const stopSpy = vi.fn(stopSpeechSession);
    const hold = createYHold({
      speech: {
        start: () =>
          startSpeechSession({ allowCurrentApproval: true, source: "y", provisional: true }),
        confirm: confirmSpeechSession,
        cancel: cancelSpeechSession,
        stop: stopSpy,
      },
      readBindings: () => usePadBindingStore.getState().bindings,
      readContext: () => keyContext(),
    });

    try {
      registerBox();
      renderOverlay();

      await act(async () => {
        expect(hold.handle(gamepadKey("BUTTON_R1", "down")).kind).toBe("consume");
        vi.advanceTimersByTime(Y_HOLD_MS);
        await settlePromises();
      });

      expect(getActiveTalkKey()).toBe("r1");
      expect(screen.getByTestId("bottom-voice-overlay-hint").textContent).toBe(
        "Release R1 to finish",
      );

      act(() => {
        usePadBindingStore.getState().resetAll();
      });

      expect(usePadBindingStore.getState().bindings.actions["push-to-talk"]).toBe("y");
      expect(screen.getByTestId("bottom-voice-overlay-hint").textContent).toBe(
        "Release R1 to finish",
      );

      await act(async () => {
        expect(hold.handle(gamepadKey("BUTTON_R1", "up")).kind).toBe("consume");
      });

      expect(getActiveTalkKey()).toBeNull();
      expect(stopSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("bottom-voice-overlay-hint").textContent).toBe(
        "message.speech.recognizing",
      );
    } finally {
      act(() => {
        hold.dispose();
        mocks.translate = previousTranslate;
        usePadBindingStore.getState().resetAll();
      });
    }
  });
});
