import { afterEach, describe, expect, it, vi } from "vitest";
import type { SpeechErrorCode, SpeechHandlers } from "../native-contract";

/**
 * The session is a wire between native and one text box: native says what was heard, the box shows
 * it. Native is mocked so the test states what the engine reported, not how it reported it.
 */
const mocks = vi.hoisted(() => ({
  supported: true,
  handlers: null as SpeechHandlers | null,
  start: 0,
  stop: 0,
  cancel: 0,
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
    return Promise.resolve(true);
  },
  stopSpeech: () => {
    mocks.stop += 1;
  },
  cancelSpeech: () => {
    mocks.cancel += 1;
  },
}));

import {
  cancelSpeechSession,
  isSpeechListening,
  registerSpeechSink,
  startSpeechSession,
  stopSpeechSession,
  subscribeSpeechListening,
} from "./speech-session";

function engine(): SpeechHandlers {
  const handlers = mocks.handlers;
  if (!handlers) throw new Error("the session did not subscribe to native speech");
  return handlers;
}

/** A text box: the whole text and a caret, exactly what the session is allowed to touch. */
function createBox(text: string, caret = text.length) {
  let state = { text, caret };
  const errors: SpeechErrorCode[] = [];
  const unregister = registerSpeechSink(
    {
      read: () => state,
      write: (next, nextCaret) => {
        state = { text: next, caret: nextCaret };
      },
    },
    (code) => errors.push(code),
  );
  return {
    read: () => state,
    errors,
    unregister,
  };
}

afterEach(() => {
  // A test that fails mid-session must not leave the next one listening.
  cancelSpeechSession();
  mocks.supported = true;
  mocks.start = 0;
  mocks.stop = 0;
  mocks.cancel = 0;
});

describe("speech session", () => {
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

  it("starts and stops with the press without touching the text", () => {
    const box = createBox("hello", 5);
    startSpeechSession();
    stopSpeechSession();
    expect(mocks.start).toBe(1);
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

  it("puts the box back when the session is cancelled", () => {
    const box = createBox("keep me", 7);
    startSpeechSession();
    engine().onPartial({ text: " and this" });
    expect(box.read().text).toBe("keep me and this");
    cancelSpeechSession();
    expect(box.read()).toStrictEqual({ text: "keep me", caret: 7 });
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
    expect(box.errors).toStrictEqual(["no-service"]);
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
