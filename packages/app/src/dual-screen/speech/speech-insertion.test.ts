import { describe, expect, it } from "vitest";
import {
  advanceSpeechAnchor,
  composeSpeechText,
  createSpeechAnchor,
  resolveSpeechAnchor,
} from "./speech-insertion";

/**
 * The rule the card fixes: the words go where the caret was, after what was already typed there, and
 * a partial result replaces the one before it instead of piling up.
 */
describe("speech insertion", () => {
  it("appends at the end of an empty box", () => {
    const anchor = createSpeechAnchor("", 0);
    expect(composeSpeechText(anchor, "你好")).toStrictEqual({ text: "你好", caret: 2 });
  });

  it("appends after the text that was already there when the caret is at its end", () => {
    const anchor = createSpeechAnchor("fix the", 7);
    expect(composeSpeechText(anchor, " tests")).toStrictEqual({
      text: "fix the tests",
      caret: 13,
    });
  });

  it("inserts at the caret, keeping the text after it", () => {
    const anchor = createSpeechAnchor("one two", 4);
    expect(composeSpeechText(anchor, "and ")).toStrictEqual({
      text: "one and two",
      caret: 8,
    });
  });

  it("replaces the previous partial instead of repeating it", () => {
    const anchor = createSpeechAnchor("> ", 2);
    const first = composeSpeechText(anchor, "打开");
    const second = composeSpeechText(anchor, "打开文件");
    expect(first.text).toBe("> 打开");
    expect(second.text).toBe("> 打开文件");
    expect(second.caret).toBe(6);
  });

  it("clamps a caret outside the text", () => {
    expect(createSpeechAnchor("abc", 99)).toStrictEqual({ prefix: "abc", suffix: "" });
    expect(createSpeechAnchor("abc", -4)).toStrictEqual({ prefix: "", suffix: "abc" });
  });

  it("continues after a result when the session reports a second one", () => {
    const anchor = createSpeechAnchor("A", 1);
    const next = advanceSpeechAnchor(anchor, " B");
    expect(composeSpeechText(next, " C")).toStrictEqual({ text: "A B C", caret: 5 });
  });

  describe("with the box in front of it", () => {
    const anchor = createSpeechAnchor("> ", 2);

    it("replaces its own words in place while nothing else changed", () => {
      const next = resolveSpeechAnchor({ anchor, spoken: "打开" }, { text: "> 打开", caret: 4 });
      expect(next).toStrictEqual(anchor);
    });

    it("keeps text the user typed after its words", () => {
      const next = resolveSpeechAnchor(
        { anchor, spoken: "打开" },
        { text: "> 打开文件", caret: 6 },
      );
      expect(next).toStrictEqual({ prefix: "> ", suffix: "文件" });
    });

    it("inserts at the caret and deletes nothing once its words were edited", () => {
      const next = resolveSpeechAnchor({ anchor, spoken: "打开" }, { text: "> 打X开", caret: 4 });
      expect(next).toStrictEqual({ prefix: "> 打X", suffix: "开" });
    });
  });
});
