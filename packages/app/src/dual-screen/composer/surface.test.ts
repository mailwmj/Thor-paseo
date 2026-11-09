import { describe, expect, it } from "vitest";
import { resolveTopComposerFullscreen } from "@/dual-top-clean";

describe("upper composer fullscreen", () => {
  it("preserves fullscreen in single-screen mode and ignores lower fullscreen in dual-screen mode", () => {
    expect(resolveTopComposerFullscreen(true, false)).toBe(true);
    expect(resolveTopComposerFullscreen(true, true)).toBe(false);
    expect(resolveTopComposerFullscreen(false, false)).toBe(false);
  });
});
