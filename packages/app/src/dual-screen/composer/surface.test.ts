import { describe, expect, it } from "vitest";
import { composerSurfaceState } from "./surface";

describe("composer surface ownership", () => {
  it("mounts only the upper editor in single screen and only the lower editor in dual screen", () => {
    expect(composerSurfaceState(false, true)).toEqual({
      topEditor: true,
      bottomEditor: false,
      topFullscreen: true,
    });
    expect(composerSurfaceState(true, true)).toEqual({
      topEditor: false,
      bottomEditor: true,
      topFullscreen: false,
    });
  });
});
