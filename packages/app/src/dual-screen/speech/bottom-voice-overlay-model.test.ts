import { describe, expect, it } from "vitest";
import {
  resolveVoiceOverlayContent,
  resolveVoiceOverlayHeight,
  tailSpeechPreview,
} from "./bottom-voice-overlay-model";

describe("bottom voice overlay model", () => {
  it("preserves the tail with an ellipsis when live speech exceeds the character budget", () => {
    expect(tailSpeechPreview("   hello")).toBe("hello");
    expect(tailSpeechPreview("")).toBe("");

    const long = `前段内容${"一二三四五六七八九十".repeat(8)}最新结尾`;
    const preview = tailSpeechPreview(long, 20);
    expect(preview.startsWith("…")).toBe(true);
    expect(Array.from(preview).length).toBeLessThanOrEqual(20);
    expect(preview.endsWith("最新结尾")).toBe(true);
  });

  it("uses measured upper area height above the composer and falls back to upper half", () => {
    expect(resolveVoiceOverlayHeight(336, 468)).toBe(336);
    expect(resolveVoiceOverlayHeight(336, 0)).toBe(336);
    // Unmeasured or subpage filling the full screen keeps the bottom band open.
    expect(resolveVoiceOverlayHeight(null, 468)).toBe(257);
    expect(resolveVoiceOverlayHeight(468, 468)).toBe(257);
    expect(resolveVoiceOverlayHeight(0, 468)).toBe(257);
    expect(resolveVoiceOverlayHeight(null, 0)).toBe(0);
  });

  it("maps listening, processing, error, and idle states cleanly", () => {
    expect(
      resolveVoiceOverlayContent({
        phase: "idle",
        text: "",
        level: 0,
        source: null,
        errorCode: null,
      }),
    ).toBeNull();

    expect(
      resolveVoiceOverlayContent({
        phase: "listening",
        text: "打开项目",
        level: 0.6,
        source: "y",
        errorCode: null,
      }),
    ).toStrictEqual({
      kind: "listening",
      transcript: "打开项目",
      hintKey: "message.speech.releaseToFinish",
      level: 0.6,
    });

    expect(
      resolveVoiceOverlayContent({
        phase: "listening",
        text: "",
        level: 0.2,
        source: "mic",
        errorCode: null,
      }),
    ).toStrictEqual({
      kind: "listening",
      transcript: "",
      hintKey: "message.speech.releaseHoldToFinish",
      level: 0.2,
    });

    expect(
      resolveVoiceOverlayContent({
        phase: "processing",
        text: "已说内容",
        level: 0,
        source: "y",
        errorCode: null,
      }),
    ).toStrictEqual({
      kind: "processing",
      transcript: "已说内容",
      hintKey: "message.speech.recognizing",
      level: 0,
    });

    expect(
      resolveVoiceOverlayContent({
        phase: "error",
        text: "",
        level: 0,
        source: "mic",
        errorCode: "network",
      }),
    ).toStrictEqual({
      kind: "error",
      messageKey: "message.speech.network",
    });
  });
});
