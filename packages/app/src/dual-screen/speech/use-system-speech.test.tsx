/**
 * @vitest-environment jsdom
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBottomApprovalStore } from "../console/approval/bottom-approval-store";

/**
 * The hook decides one thing: whose press the mic is. A realtime call already holds the microphone,
 * so the press must stay the app's own; on the lower screen without a call it is the phone's. The
 * session and the toast host are mocked so the test states the answer, not the machinery.
 */
const mocks = vi.hoisted(() => ({
  listening: false,
  startResult: true,
  startCalls: 0,
  startOptions: null as { allowCurrentApproval?: boolean } | null,
  stopCalls: 0,
  locked: false,
  overlayMounted: false,
  overlayPhase: "idle" as "idle" | "listening" | "processing" | "error",
  unregisterCalls: 0,
  sink: null as {
    read: () => { text: string; caret: number };
    write: (text: string, caret: number) => void;
    reportError: (code: string) => void;
  } | null,
  toastError: vi.fn(),
}));

vi.mock("./speech-session", () => ({
  isSpeechListening: () => mocks.listening,
  isSpeechRecording: () => mocks.listening,
  isSpeechInputLocked: () => mocks.locked,
  hasSpeechOverlay: () => mocks.overlayMounted,
  getSpeechOverlayState: () => ({ phase: mocks.overlayPhase }),
  subscribeSpeechListening: () => () => {},
  registerSpeechSink: (
    sink: { read: () => { text: string; caret: number }; write: (text: string) => void },
    reportError: (code: string) => void,
  ) => {
    mocks.sink = { ...sink, reportError };
    return () => {
      mocks.unregisterCalls += 1;
      mocks.sink = null;
    };
  },
  activateSpeechSink: () => {},
  startSpeechSession: (options: { allowCurrentApproval?: boolean }) => {
    mocks.startCalls += 1;
    mocks.startOptions = options;
    return mocks.startResult;
  },
  stopSpeechSession: () => {
    mocks.stopCalls += 1;
  },
}));

vi.mock("@/contexts/toast-api-context", () => ({
  useToastOptional: () => ({ error: mocks.toastError, show: vi.fn(), copied: vi.fn() }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { resolveMicRecording, useSystemSpeech } from "./use-system-speech";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const read = () => ({ text: "hi", caret: 2 });
const write = () => {};

function mic(options: {
  bottomSurface?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  inputDisabled?: boolean;
}) {
  return renderHook(() =>
    useSystemSpeech({
      bottomSurface: options.bottomSurface ?? true,
      readOnly: options.readOnly ?? false,
      disabled: options.disabled,
      inputDisabled: options.inputDisabled,
      read,
      write,
    }),
  );
}

afterEach(() => {
  mocks.listening = false;
  mocks.startResult = true;
  mocks.startCalls = 0;
  mocks.startOptions = null;
  mocks.stopCalls = 0;
  mocks.locked = false;
  mocks.overlayMounted = false;
  mocks.overlayPhase = "idle";
  mocks.unregisterCalls = 0;
  mocks.sink = null;
  mocks.toastError.mockClear();
  useBottomApprovalStore.getState().publish(null);
});

describe("system speech on the lower screen's mic", () => {
  it("hands the press back while a realtime voice call holds the microphone", () => {
    const { result } = mic({ disabled: true });
    // `false` is what makes the composer run its own handler: mute or stop the call, don't listen.
    expect(result.current.enabled).toBe(false);
    expect(result.current.press()).toBe(false);
    expect(mocks.startCalls).toBe(0);
    expect(mocks.sink).toBeNull();
  });

  it("starts the recognizer for the lower screen's own box", () => {
    const { result } = mic({});
    expect(result.current.enabled).toBe(true);
    expect(result.current.press()).toBe(true);
    expect(mocks.startCalls).toBe(1);
    expect(mocks.sink).not.toBeNull();
  });

  it("takes a second press as stop", () => {
    mocks.listening = true;
    const { result } = mic({});
    expect(result.current.press()).toBe(true);
    expect(mocks.stopCalls).toBe(1);
    expect(mocks.startCalls).toBe(0);
  });

  it("does not fall back to a second dictation when no session could start", () => {
    mocks.startResult = false;
    const { result } = mic({});
    expect(result.current.press()).toBe(true);
  });

  it("stays out of the way on a read-only or upper box", () => {
    expect(mic({ readOnly: true }).result.current.enabled).toBe(false);
    expect(mic({ bottomSurface: false }).result.current.enabled).toBe(false);
  });

  it("unregisters on input lock and consumes locked presses", () => {
    const options = { inputDisabled: false };
    const { result, rerender } = mic(options);
    expect(mocks.sink).not.toBeNull();
    options.inputDisabled = true;
    rerender();
    expect(mocks.sink).toBeNull();
    expect(mocks.unregisterCalls).toBe(1);
    expect(result.current.press()).toBe(true);
    expect(mocks.startCalls).toBe(0);
  });

  it("unregisters and consumes presses when the editor becomes read-only", () => {
    const options = { readOnly: false };
    const { result, rerender } = mic(options);
    options.readOnly = true;
    rerender();
    expect(mocks.sink).toBeNull();
    expect(mocks.unregisterCalls).toBe(1);
    expect(result.current.press()).toBe(true);
    expect(mocks.startCalls).toBe(0);
  });

  it("consumes a press while a card holds the cursor", () => {
    const { result } = mic({});
    mocks.locked = true;
    expect(result.current.press()).toBe(true);
    expect(mocks.startCalls).toBe(0);
  });

  it("starts Ling from the composer mic while a question is visible", () => {
    const { result } = mic({});
    mocks.locked = true;
    useBottomApprovalStore.setState({ current: { item: {} as never, position: 1, total: 1 } });
    expect(result.current.press()).toBe(true);
    expect(mocks.startCalls).toBe(1);
    expect(mocks.startOptions).toEqual({ allowCurrentApproval: true });
  });

  it("does not fall back to another recording path when a question's mic cannot start", () => {
    const { result } = mic({});
    mocks.locked = true;
    mocks.startResult = false;
    useBottomApprovalStore.setState({ current: { item: {} as never, position: 1, total: 1 } });
    expect(result.current.press()).toBe(true);
    expect(mocks.startCalls).toBe(1);
  });

  it("reports one toast per failed session", () => {
    mic({});
    const sink = mocks.sink;
    if (!sink) throw new Error("the hook did not register its box");
    act(() => {
      sink.reportError("no-speech");
    });
    expect(mocks.toastError).toHaveBeenCalledTimes(1);
    expect(mocks.toastError).toHaveBeenCalledWith("message.speech.noSpeech");
  });

  it("suppresses the toast while the lower-screen voice overlay is showing the error", () => {
    mic({});
    const sink = mocks.sink;
    if (!sink) throw new Error("the hook did not register its box");
    mocks.overlayMounted = true;
    mocks.overlayPhase = "error";
    act(() => {
      sink.reportError("no-speech");
    });
    expect(mocks.toastError).not.toHaveBeenCalled();

    mocks.overlayMounted = false;
    act(() => {
      sink.reportError("no-speech");
    });
    expect(mocks.toastError).toHaveBeenCalledTimes(1);
    expect(mocks.toastError).toHaveBeenCalledWith("message.speech.noSpeech");
  });

  it("unregisters the box when the composer goes away", () => {
    const { unmount } = mic({});
    expect(mocks.sink).not.toBeNull();
    unmount();
    expect(mocks.sink).toBeNull();
  });

  it("draws the app's recording state for either pipeline", () => {
    const speaking = { enabled: true, listening: true, press: () => true };
    const idle = { enabled: true, listening: false, press: () => true };
    expect(resolveMicRecording(false, speaking)).toBe(true);
    expect(resolveMicRecording(true, idle)).toBe(true);
    expect(resolveMicRecording(false, idle)).toBe(false);
  });
});
