/** @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";

const platform = vi.hoisted(() => ({ native: true }));
vi.mock("@/constants/platform", () => ({
  get isNative() {
    return platform.native;
  },
  isWeb: false,
}));

import { restoreBottomSurfaceInputFocus } from "./picker-focus";

function createInput() {
  const focus = vi.fn();
  return { focus, ref: { current: { focus } } };
}

describe("restoreBottomSurfaceInputFocus", () => {
  it("focuses the lower composer input after a system picker returns", () => {
    platform.native = true;
    const input = createInput();

    restoreBottomSurfaceInputFocus({ isBottomSurface: true, messageInputRef: input.ref });

    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  it("leaves focus alone when the picker came from the upper surface", () => {
    platform.native = true;
    const input = createInput();

    restoreBottomSurfaceInputFocus({ isBottomSurface: false, messageInputRef: input.ref });

    expect(input.focus).not.toHaveBeenCalled();
  });

  it("retries focus on web instead of requiring a native input", () => {
    platform.native = false;
    const input = createInput();
    const element = {};

    restoreBottomSurfaceInputFocus({
      isBottomSurface: true,
      messageInputRef: {
        current: { focus: input.focus, getNativeElement: () => element },
      },
    });

    expect(input.focus).toHaveBeenCalled();
  });
});
