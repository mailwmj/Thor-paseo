import { afterEach, describe, expect, it, vi } from "vitest";
import { Keyboard, Platform } from "react-native";
import * as Haptics from "expo-haptics";
import type { SpeechErrorCode, SpeechHandlers } from "../native-contract";
import { thorFocus } from "../focus/focus-store";
import { useBottomApprovalStore } from "../console/approval/bottom-approval-store";

/**
 * The session is a wire between native and one text box: native says what was heard, the box shows
 * it. Native is mocked so the test states what the engine reported, not how it reported it.
 */
const mocks = vi.hoisted(() => ({
  supported: true,
  /** What native answers `startSpeech` with: `false` means nothing started. */
  startResult: true,
  handlers: null as SpeechHandlers | null,
  start: 0,
  stop: 0,
  cancel: 0,
}));

vi.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  impactAsync: vi.fn(() => Promise.resolve()),
}));

vi.mock("../native", () => ({
  isSpeechSupported: () => mocks.supported,
  subscribeSpeech: (handlers: SpeechHandlers) => {
    mocks.handlers = handlers;
    return () => {
      mocks.handlers = null;
    };
  },
  startSpeech: () => {
    mocks.start += 1;
    return Promise.resolve(mocks.startResult);
  },
  stopSpeech: () => {
    mocks.stop += 1;
  },
  cancelSpeech: () => {
    mocks.cancel += 1;
  },
}));

import {
  SPEECH_CARD_REVEAL_DELAY_MS,
  cancelSpeechSession,
  clearSpeechOverlayError,
  confirmSpeechSession,
  getSpeechOverlayState,
  activateSpeechSink,
  isSpeechListening,
  isSpeechRecording,
  registerSpeechSink,
  startSpeechSession,
  stopSpeechSession,
  subscribeSpeechListening,
  subscribeSpeechOverlay,
} from "./speech-session";
import { runWithSpeechSource } from "./speech-source";

function engine(): SpeechHandlers {
  const handlers = mocks.handlers;
  if (!handlers) throw new Error("the session did not subscribe to native speech");
  return handlers;
}

/** A text box: the whole text and a caret, exactly what the session is allowed to touch. */
function createBox(text: string, caret = text.length) {
  let state = { text, caret };
  const errors: SpeechErrorCode[] = [];
  const sink = {
    read: () => state,
    write: (next: string, nextCaret: number) => {
      state = { text: next, caret: nextCaret };
    },
  };
  const unregister = registerSpeechSink(sink, (code) => errors.push(code));
  boxes.push(unregister);
  return {
    read: () => state,
    errors,
    unregister,
    activate: () => activateSpeechSink(sink),
    /** The user typing in the box: the session has to treat this text as theirs. */
    type: (nextText: string, nextCaret: number) => {
      state = { text: nextText, caret: nextCaret };
    },
  };
}

/** Every box a test registered, so a test that fails mid-way cannot leave a sink behind. */
const boxes: Array<() => void> = [];
const originalPlatformOS = Platform.OS;

afterEach(() => {
  Platform.OS = originalPlatformOS;
  vi.mocked(Haptics.impactAsync).mockClear();
  thorFocus.reset();
  useBottomApprovalStore.getState().publish(null);
  boxes.splice(0).forEach((unregister) => unregister());
  // A test that fails mid-session must not leave the next one listening.
  cancelSpeechSession();
  clearSpeechOverlayError();
  mocks.supported = true;
  mocks.startResult = true;
  mocks.start = 0;
  mocks.stop = 0;
  mocks.cancel = 0;
});

/** Lets the promise a start returns settle. */
async function settle(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe("speech session", () => {
  it("stops showing recording on release while the final result is pending", () => {
    createBox("");
    expect(startSpeechSession()).toBe(true);
    expect(isSpeechRecording()).toBe(true);
    stopSpeechSession();
    expect(isSpeechRecording()).toBe(false);
    expect(isSpeechListening()).toBe(true);
    engine().onEnd();
    expect(isSpeechListening()).toBe(false);
  });

  it("writes to the last focused mounted editor, not a different visible editor", () => {
    const composer = createBox("draft: ");
    const question = createBox("answer: ");
    composer.activate();
    expect(startSpeechSession()).toBe(true);
    engine().onResult({ text: "chat" });
    engine().onEnd();
    expect(composer.read().text).toBe("draft: chat");
    expect(question.read().text).toBe("answer: ");
    question.activate();
    expect(startSpeechSession()).toBe(true);
    engine().onPartial({ text: "hel" });
    engine().onPartial({ text: "hello" });
    engine().onResult({ text: "hello" });
    engine().onEnd();
    expect(question.read().text).toBe("answer: hello");
    expect(composer.read().text).toBe("draft: chat");
  });
  it("allows an explicit mic press in the composer while a question card is visible", () => {
    const box = createBox("draft: ");
    useBottomApprovalStore.setState({ current: { item: {} as never, position: 1, total: 1 } });
    thorFocus.openTrap("question");
    expect(startSpeechSession({ allowCurrentApproval: true })).toBe(true);
    engine().onResult({ text: "hello" });
    expect(box.read().text).toBe("draft: hello");
    engine().onEnd();
  });

  it("cancels speech started under a question if another modal opens", () => {
    createBox("");
    useBottomApprovalStore.setState({ current: { item: {} as never, position: 1, total: 1 } });
    thorFocus.openTrap("question");
    expect(startSpeechSession({ allowCurrentApproval: true })).toBe(true);
    thorFocus.openTrap("modal");
    expect(mocks.cancel).toBe(1);
    expect(isSpeechListening()).toBe(false);
    expect(startSpeechSession({ allowCurrentApproval: true })).toBe(false);
  });

  it("cancels speech when the question that was visible changes", () => {
    createBox("");
    useBottomApprovalStore.setState({
      current: { item: { key: "first" } as never, position: 1, total: 1 },
    });
    thorFocus.openTrap("question");
    expect(startSpeechSession({ allowCurrentApproval: true })).toBe(true);
    useBottomApprovalStore.setState({
      current: { item: { key: "second" } as never, position: 1, total: 1 },
    });
    expect(mocks.cancel).toBe(1);
    expect(isSpeechListening()).toBe(false);
  });

  it("cancels immediately on a focus trap and ignores late recognition", () => {
    const box = createBox("before");
    expect(startSpeechSession()).toBe(true);
    thorFocus.openTrap("card");
    expect(mocks.cancel).toBe(1);
    expect(isSpeechListening()).toBe(false);
    engine().onPartial({ text: "late" });
    expect(box.read().text).toBe("before");
    expect(startSpeechSession()).toBe(false);
    thorFocus.closeTrap("card");
    expect(startSpeechSession()).toBe(true);
  });

  it("cancels when an approval becomes visible", () => {
    createBox("before");
    expect(startSpeechSession()).toBe(true);
    useBottomApprovalStore.setState({ current: { item: {} as never, position: 1, total: 1 } });
    expect(mocks.cancel).toBe(1);
    expect(isSpeechListening()).toBe(false);
    expect(startSpeechSession()).toBe(false);
  });

  it("cancels the old session when the active editor changes", () => {
    const oldBox = createBox("old");
    expect(startSpeechSession()).toBe(true);
    const newBox = createBox("new");
    engine().onResult({ text: "late" });
    expect(oldBox.read().text).toBe("old");
    expect(newBox.read().text).toBe("new");
    expect(isSpeechListening()).toBe(false);
  });

  it("cancels and ignores late results when the editor unmounts", () => {
    const box = createBox("before");
    expect(startSpeechSession()).toBe(true);
    box.unregister();
    engine().onResult({ text: "late" });
    expect(box.read().text).toBe("before");
    expect(isSpeechListening()).toBe(false);
    expect(startSpeechSession()).toBe(false);
  });
  it("writes partial results and replaces them with the final one", () => {
    const box = createBox("reply: ", 7);
    expect(startSpeechSession()).toBe(true);
    engine().onPartial({ text: "send" });
    expect(box.read()).toStrictEqual({ text: "reply: send", caret: 11 });
    engine().onPartial({ text: "send it" });
    expect(box.read()).toStrictEqual({ text: "reply: send it", caret: 14 });
    engine().onResult({ text: "send it now" });
    expect(box.read()).toStrictEqual({ text: "reply: send it now", caret: 18 });
    engine().onEnd();
    expect(isSpeechListening()).toBe(false);
    box.unregister();
  });

  it("starts and stops with the press without touching the text", async () => {
    const box = createBox("hello", 5);
    startSpeechSession();
    stopSpeechSession();
    expect(mocks.start).toBe(1);
    await settle();
    expect(mocks.stop).toBe(1);
    expect(box.read()).toStrictEqual({ text: "hello", caret: 5 });
    engine().onEnd();
    box.unregister();
  });

  it("keeps the box's own text when the engine reports an error", () => {
    const box = createBox("untouched", 9);
    startSpeechSession();
    engine().onError({ code: "no-speech" });
    expect(box.read()).toStrictEqual({ text: "untouched", caret: 9 });
    expect(box.errors).toStrictEqual(["no-speech"]);
    expect(isSpeechListening()).toBe(false);
    box.unregister();
  });

  it("keeps a half-heard sentence instead of throwing it away", () => {
    const box = createBox("", 0);
    startSpeechSession();
    engine().onPartial({ text: "打开文件" });
    engine().onError({ code: "network" });
    expect(box.read()).toStrictEqual({ text: "打开文件", caret: 4 });
    expect(box.errors).toStrictEqual(["network"]);
    box.unregister();
  });

  it("keeps the words a cancelled session already wrote, and adds nothing", () => {
    const box = createBox("keep me", 7);
    startSpeechSession();
    engine().onPartial({ text: " and this" });
    expect(box.read().text).toBe("keep me and this");
    cancelSpeechSession();
    // What was said is the user's text now; cancelling ends the session, it does not edit the box.
    expect(box.read()).toStrictEqual({ text: "keep me and this", caret: 16 });
    expect(mocks.cancel).toBe(1);
    expect(isSpeechListening()).toBe(false);
    box.unregister();
  });

  it("does not start without a box to talk into", () => {
    expect(startSpeechSession()).toBe(false);
    expect(mocks.start).toBe(0);
  });

  it("reports a build without the recognizer instead of pretending to listen", () => {
    const box = createBox("", 0);
    mocks.supported = false;
    expect(startSpeechSession()).toBe(false);
    // A build without the recognizer is not a failure to read about: the mic falls back to the app's
    // own dictation, which is what the caller does with `false`.
    expect(box.errors).toStrictEqual([]);
    expect(isSpeechListening()).toBe(false);
    box.unregister();
  });

  it("ends a session native refused to start, instead of leaving the mic on", async () => {
    const box = createBox("", 0);
    mocks.startResult = false;
    expect(startSpeechSession()).toBe(true);
    await settle();
    expect(isSpeechListening()).toBe(false);
    expect(box.errors).toStrictEqual(["unknown"]);
    // The next press starts a fresh session: the refusal did not lock the session up.
    mocks.startResult = true;
    expect(startSpeechSession()).toBe(true);
    engine().onEnd();
    box.unregister();
  });

  it("does not hijack the session while the last sentence is still finishing", () => {
    const box = createBox("", 0);
    startSpeechSession();
    stopSpeechSession();
    // The engine has not sent its final result yet; a second press must not start on top of it.
    expect(startSpeechSession()).toBe(false);
    expect(mocks.start).toBe(1);
    engine().onResult({ text: "第一句" });
    engine().onEnd();
    expect(box.read()).toStrictEqual({ text: "第一句", caret: 3 });
    // Once the sentence is over, the next press talks again.
    expect(startSpeechSession()).toBe(true);
    engine().onEnd();
    box.unregister();
  });

  it("keeps the words when the box is unregistered after a result", () => {
    const box = createBox("", 0);
    startSpeechSession();
    engine().onResult({ text: "说了话" });
    // The composer goes away before the engine's end arrives (a tab switch, the panel closing).
    box.unregister();
    expect(box.read()).toStrictEqual({ text: "说了话", caret: 3 });
  });

  it("keeps what the user typed after its own words while it was listening", () => {
    const box = createBox("", 0);
    startSpeechSession();
    engine().onPartial({ text: "打开" });
    expect(box.read()).toStrictEqual({ text: "打开", caret: 2 });
    // The user typed after the partial. The session may only ever replace its own words, so the
    // typed text survives the next partial instead of being swallowed.
    box.type("打开文件", 4);
    engine().onPartial({ text: "打开文档" });
    expect(box.read()).toStrictEqual({ text: "打开文档文件", caret: 4 });
    engine().onEnd();
    box.unregister();
  });

  it("stops rewriting in place once the user edited inside its words", () => {
    const box = createBox("", 0);
    startSpeechSession();
    engine().onPartial({ text: "打开" });
    // Edited inside the run: nothing there is safely ours any more, so the next partial goes in at
    // the caret and deletes nothing.
    box.type("打X开", 2);
    engine().onPartial({ text: "打开文档" });
    expect(box.read()).toStrictEqual({ text: "打X打开文档开", caret: 6 });
    engine().onEnd();
    box.unregister();
  });

  it("ends silently when the session was interrupted from outside", () => {
    const box = createBox("", 0);
    startSpeechSession();
    engine().onError({ code: "interrupted" });
    // Being backgrounded or losing the microphone is not a failure the user reads about.
    expect(box.errors).toStrictEqual([]);
    expect(isSpeechListening()).toBe(false);
    box.unregister();
  });

  it("tells the mic when a session starts and ends", () => {
    const box = createBox("", 0);
    const seen: boolean[] = [];
    const unsubscribe = subscribeSpeechListening(() => seen.push(isSpeechListening()));
    startSpeechSession();
    engine().onEnd();
    expect(seen).toStrictEqual([true, false]);
    unsubscribe();
    box.unregister();
  });
});

describe("speech overlay state", () => {
  it("reveals the card at ~150ms without waiting for native start, and tracks adaptive levels", async () => {
    vi.useFakeTimers();
    try {
      createBox("", 0);
      expect(getSpeechOverlayState()).toStrictEqual({
        phase: "idle",
        cardVisible: false,
        text: "",
        level: 0,
        source: null,
        errorCode: null,
      });

      const states: Array<{ phase: string; cardVisible: boolean }> = [];
      const unsub = subscribeSpeechOverlay(() => {
        const snap = getSpeechOverlayState();
        states.push({ phase: snap.phase, cardVisible: snap.cardVisible });
      });

      runWithSpeechSource("y", () => startSpeechSession({ provisional: true }));
      expect(getSpeechOverlayState()).toStrictEqual({
        phase: "provisional",
        cardVisible: false,
        text: "",
        level: 0,
        source: "y",
        errorCode: null,
      });

      await settle();
      expect(getSpeechOverlayState().cardVisible).toBe(false);

      vi.advanceTimersByTime(SPEECH_CARD_REVEAL_DELAY_MS);
      expect(getSpeechOverlayState().cardVisible).toBe(true);

      confirmSpeechSession();
      expect(getSpeechOverlayState().phase).toBe("listening");

      // Ambient baseline frames stay 0; normal speech moves into mid-high; NaN is treated as silence.
      for (let i = 0; i < 6; i += 1) {
        engine().onLevel?.({ level: 0, db: -64 });
        vi.advanceTimersByTime(66);
      }
      expect(getSpeechOverlayState().level).toBe(0);

      for (let i = 0; i < 6; i += 1) {
        engine().onLevel?.({ level: 0.5, db: -28 });
        vi.advanceTimersByTime(66);
      }
      expect(getSpeechOverlayState().level).toBeGreaterThanOrEqual(0.55);
      expect(getSpeechOverlayState().level).toBeLessThanOrEqual(1);

      engine().onLevel?.({ level: Number.NaN });
      expect(getSpeechOverlayState().level).toBe(0);

      expect(states[0]).toStrictEqual({ phase: "provisional", cardVisible: false });
      unsub();
    } finally {
      vi.useRealTimers();
    }
  });

  it("tracks only the words written by the current session across partials and segments", async () => {
    const box = createBox("before after", 7);
    runWithSpeechSource("mic", () => startSpeechSession());
    await settle();

    engine().onPartial({ text: "一" });
    expect(getSpeechOverlayState().text).toBe("一");
    expect(getSpeechOverlayState().source).toBe("mic");

    engine().onResult({ text: "第一段" });
    expect(getSpeechOverlayState().text).toBe("第一段");
    expect(box.read().text).toBe("before 第一段after");

    engine().onPartial({ text: "第二" });
    expect(getSpeechOverlayState().text).toBe("第一段第二");

    engine().onResult({ text: "第二段" });
    expect(getSpeechOverlayState().text).toBe("第一段第二段");
    expect(box.read().text).toBe("before 第一段第二段after");
  });

  it("transitions to processing on release, ignores late levels, and resets on completion", async () => {
    vi.useFakeTimers();
    try {
      createBox("", 0);
      startSpeechSession({ source: "y" });
      await settle();
      vi.advanceTimersByTime(SPEECH_CARD_REVEAL_DELAY_MS);

      engine().onLevel?.({ level: 0.8, db: -22 });
      engine().onPartial({ text: "正在" });

      stopSpeechSession();
      expect(getSpeechOverlayState()).toStrictEqual({
        phase: "processing",
        cardVisible: true,
        text: "正在",
        level: 0,
        source: "y",
        errorCode: null,
      });

      engine().onLevel?.({ level: 0.9, db: -18 });
      expect(getSpeechOverlayState().level).toBe(0);

      engine().onResult({ text: "正在说话" });
      expect(getSpeechOverlayState().text).toBe("正在说话");
      expect(getSpeechOverlayState().phase).toBe("processing");

      engine().onEnd();
      expect(getSpeechOverlayState()).toStrictEqual({
        phase: "idle",
        cardVisible: false,
        text: "",
        level: 0,
        source: null,
        errorCode: null,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("enters error on failure, preserves error across trailing onEnd, and clears when dismissed", async () => {
    createBox("", 0);
    startSpeechSession({ source: "mic" });
    await settle();

    engine().onError({ code: "no-speech" });
    expect(getSpeechOverlayState()).toStrictEqual({
      phase: "error",
      cardVisible: true,
      text: "",
      level: 0,
      source: "mic",
      errorCode: "no-speech",
    });

    // Ling native always sends onEnd right after onError; it must not clear the error prematurely.
    engine().onEnd();
    expect(getSpeechOverlayState().phase).toBe("error");
    expect(getSpeechOverlayState().errorCode).toBe("no-speech");

    clearSpeechOverlayError();
    expect(getSpeechOverlayState().phase).toBe("idle");
  });

  it("enters error with unknown when native refuses to start without an error event", async () => {
    createBox("", 0);
    mocks.startResult = false;
    startSpeechSession({ source: "y" });
    await settle();

    expect(getSpeechOverlayState()).toStrictEqual({
      phase: "error",
      cardVisible: true,
      text: "",
      level: 0,
      source: "y",
      errorCode: "unknown",
    });
  });

  it("returns straight to idle when interrupted or cancelled", async () => {
    createBox("", 0);
    startSpeechSession({ source: "y" });
    await settle();
    engine().onPartial({ text: "草稿" });

    engine().onError({ code: "interrupted" });
    expect(getSpeechOverlayState()).toStrictEqual({
      phase: "idle",
      cardVisible: false,
      text: "",
      level: 0,
      source: null,
      errorCode: null,
    });

    startSpeechSession({ source: "mic" });
    await settle();
    engine().onLevel?.({ level: 0.5, db: -28 });
    cancelSpeechSession();
    expect(getSpeechOverlayState()).toStrictEqual({
      phase: "idle",
      cardVisible: false,
      text: "",
      level: 0,
      source: null,
      errorCode: null,
    });
  });

  it("plays heavy haptic on confirmed start and light haptic on release into processing", async () => {
    Platform.OS = "android";
    const dismissSpy = vi.spyOn(Keyboard, "dismiss").mockImplementation(() => {});
    try {
      createBox("", 0);
      startSpeechSession({ source: "mic" });
      expect(dismissSpy).toHaveBeenCalledTimes(1);
      expect(Haptics.impactAsync).not.toHaveBeenCalled();

      await settle();
      expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
      expect(Haptics.impactAsync).toHaveBeenNthCalledWith(1, Haptics.ImpactFeedbackStyle.Heavy);

      stopSpeechSession();
      expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
      expect(Haptics.impactAsync).toHaveBeenNthCalledWith(2, Haptics.ImpactFeedbackStyle.Light);
    } finally {
      dismissSpy.mockRestore();
    }
  });

  it("defers haptic and keyboard dismiss during provisional Y press, suppresses errors on short tap, and confirms at 350ms", async () => {
    Platform.OS = "android";
    const dismissSpy = vi.spyOn(Keyboard, "dismiss").mockImplementation(() => {});
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.useFakeTimers();
    try {
      const box = createBox("", 0);

      // Case 1: short release (< 150ms) when native fails immediately stays completely silent.
      mocks.startResult = false;
      startSpeechSession({ source: "y", provisional: true });
      expect(dismissSpy).not.toHaveBeenCalled();
      expect(Haptics.impactAsync).not.toHaveBeenCalled();
      await settle();
      vi.advanceTimersByTime(100);
      expect(getSpeechOverlayState().cardVisible).toBe(false);
      expect(getSpeechOverlayState().phase).toBe("provisional");
      cancelSpeechSession();
      expect(getSpeechOverlayState().phase).toBe("idle");
      expect(box.errors).toStrictEqual([]);
      expect(Haptics.impactAsync).not.toHaveBeenCalled();

      // Case 2: native fails early (missing-key) while held past 350ms -> surfaces on confirm without haptic.
      mocks.startResult = true;
      startSpeechSession({ source: "y", provisional: true });
      await settle();
      engine().onError({ code: "missing-key" });
      engine().onEnd();
      expect(box.errors).toStrictEqual([]);
      vi.advanceTimersByTime(SPEECH_CARD_REVEAL_DELAY_MS);
      expect(getSpeechOverlayState().cardVisible).toBe(true);
      expect(getSpeechOverlayState().phase).toBe("provisional");
      vi.advanceTimersByTime(200);
      confirmSpeechSession();
      expect(getSpeechOverlayState().phase).toBe("error");
      expect(getSpeechOverlayState().errorCode).toBe("missing-key");
      expect(box.errors).toStrictEqual(["missing-key"]);
      expect(Haptics.impactAsync).not.toHaveBeenCalled();
      clearSpeechOverlayError();

      // Case 3: successful provisional hold reveals card at 150ms, plays haptic and dismisses keyboard on confirm.
      startSpeechSession({ source: "y", provisional: true });
      await settle();
      expect(dismissSpy).not.toHaveBeenCalled();
      expect(Haptics.impactAsync).not.toHaveBeenCalled();
      vi.advanceTimersByTime(SPEECH_CARD_REVEAL_DELAY_MS);
      expect(getSpeechOverlayState().cardVisible).toBe(true);
      vi.advanceTimersByTime(200);
      confirmSpeechSession();
      expect(dismissSpy).toHaveBeenCalledTimes(1);
      expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
      expect(Haptics.impactAsync).toHaveBeenNthCalledWith(1, Haptics.ImpactFeedbackStyle.Heavy);
      expect(getSpeechOverlayState().phase).toBe("listening");
      expect(
        logSpy.mock.calls.some(
          ([msg]) => typeof msg === "string" && msg.includes("speech timing event=card-visible"),
        ),
      ).toBe(true);
    } finally {
      vi.useRealTimers();
      logSpy.mockRestore();
      dismissSpy.mockRestore();
    }
  });
});
