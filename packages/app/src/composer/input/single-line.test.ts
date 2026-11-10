import { describe, expect, it } from "vitest";
import { resolveOneLineDock } from "./single-line";

const resting = {
  forced: false,
  collapseWhenIdle: true,
  inputFocused: false,
  hasText: false,
  attachmentCount: 0,
};

describe("resolveOneLineDock (UX-v2 card R-01)", () => {
  it("rests as one line while the dock is untouched", () => {
    expect(resolveOneLineDock(resting)).toBe(true);
  });

  it("expands as soon as the editor has focus", () => {
    expect(resolveOneLineDock({ ...resting, inputFocused: true })).toBe(false);
  });

  it("expands while there is text, even after focus is lost", () => {
    expect(resolveOneLineDock({ ...resting, hasText: true })).toBe(false);
  });

  it("expands while there is an attachment", () => {
    expect(resolveOneLineDock({ ...resting, attachmentCount: 2 })).toBe(false);
  });

  it("keeps the full form when the surface does not ask for the resting shape", () => {
    expect(resolveOneLineDock({ ...resting, collapseWhenIdle: false })).toBe(false);
  });

  it("stays one line while a request card owns the page, whatever the input holds", () => {
    expect(
      resolveOneLineDock({
        forced: true,
        collapseWhenIdle: true,
        inputFocused: true,
        hasText: true,
        attachmentCount: 1,
      }),
    ).toBe(true);
  });
});
