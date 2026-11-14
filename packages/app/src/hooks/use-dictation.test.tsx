/** @vitest-environment jsdom */
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SpeechHandlers } from "@/dual-screen/native-contract";

const mocks = vi.hoisted(() => ({
  handlers: null as SpeechHandlers | null,
  start: vi.fn(async () => true),
  stop: vi.fn(),
  cancel: vi.fn(),
}));
vi.mock("@/dual-screen/native", () => ({
  isSpeechSupported: () => true,
  startSpeech: mocks.start,
  stopSpeech: mocks.stop,
  cancelSpeech: mocks.cancel,
  subscribeSpeech: (handlers: SpeechHandlers) => {
    mocks.handlers = handlers;
    return () => {
      mocks.handlers = null;
    };
  },
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
import { useDictation } from "./use-dictation";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
afterEach(() => {
  vi.clearAllMocks();
});

describe("Ling dictation", () => {
  it("publishes partials for the current segment without repeating committed text", async () => {
    const onPartialTranscript = vi.fn();
    const hook = renderHook(() =>
      useDictation({ client: null, onTranscript: vi.fn(), onPartialTranscript }),
    );
    await act(async () => {
      await hook.result.current.startDictation();
    });
    act(() => {
      mocks.handlers!.onPartial({ text: "seg-a" });
      mocks.handlers!.onPartial({ text: "seg-ab" });
      mocks.handlers!.onResult({ text: "seg-ab" });
      mocks.handlers!.onPartial({ text: "next" });
    });
    expect(onPartialTranscript.mock.calls.map((call) => call[0])).toEqual([
      "seg-a",
      "seg-ab",
      "seg-ab",
      "seg-ab next",
    ]);
    hook.unmount();
  });
  it("delivers ordered segments after stopping", async () => {
    const onTranscript = vi.fn();
    const hook = renderHook(() => useDictation({ client: null, onTranscript }));
    await act(async () => {
      await hook.result.current.startDictation();
    });
    act(() => {
      mocks.handlers!.onResult({ text: "first" });
    });
    await act(async () => {
      await hook.result.current.confirmDictation();
    });
    act(() => {
      mocks.handlers!.onResult({ text: "second" });
      mocks.handlers!.onEnd();
    });
    expect(mocks.stop).toHaveBeenCalledOnce();
    expect(onTranscript).toHaveBeenCalledWith("first second", expect.any(Object));
    expect(hook.result.current.status).toBe("idle");
    hook.unmount();
  });
  it("does not deliver results after cancellation", async () => {
    const onTranscript = vi.fn();
    const hook = renderHook(() => useDictation({ client: null, onTranscript }));
    await act(async () => {
      await hook.result.current.startDictation();
    });
    await act(async () => {
      await hook.result.current.cancelDictation();
    });
    act(() => {
      mocks.handlers!.onResult({ text: "late" });
      mocks.handlers!.onEnd();
    });
    expect(onTranscript).not.toHaveBeenCalled();
    expect(mocks.cancel).toHaveBeenCalledOnce();
    hook.unmount();
  });
  it("reports a missing key and stops", async () => {
    const onError = vi.fn();
    mocks.start.mockImplementationOnce(async () => {
      mocks.handlers!.onError({ code: "missing-key" });
      return false;
    });
    const hook = renderHook(() => useDictation({ client: null, onTranscript: vi.fn(), onError }));
    await act(async () => {
      await hook.result.current.startDictation();
    });
    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0][0].message).toBe("message.speech.missingLingKey");
    expect(hook.result.current.status).toBe("idle");
    hook.unmount();
  });

  it("finishes a press released while microphone permission is pending", async () => {
    let resolveStart!: (value: boolean) => void;
    mocks.start.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStart = resolve;
        }),
    );
    const onTranscript = vi.fn();
    const hook = renderHook(() => useDictation({ client: null, onTranscript }));
    let start!: Promise<void>;
    act(() => {
      start = hook.result.current.startDictation();
    });
    await act(async () => {
      await hook.result.current.confirmDictation();
    });
    expect(mocks.stop).not.toHaveBeenCalled();
    await act(async () => {
      resolveStart(true);
      await start;
    });
    expect(mocks.stop).toHaveBeenCalledOnce();
    act(() => {
      mocks.handlers!.onEnd();
    });
    expect(hook.result.current.status).toBe("idle");
    hook.unmount();
  });
});
