/** @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";

const platform = vi.hoisted(() => ({ native: true }));
vi.mock("@/constants/platform", () => ({
  get isNative() {
    return platform.native;
  },
  isWeb: false,
}));

import { restoreBottomSurfaceInputFocus, runWithPickerFocus } from "./picker-focus";

function createInput() {
  const calls: string[] = [];
  const input = {
    focus: vi.fn(() => calls.push("focus")),
    blur: vi.fn(() => calls.push("blur")),
  };
  return { input, calls, ref: { current: input } };
}

describe("restoreBottomSurfaceInputFocus", () => {
  it("blurs before it focuses so the native focus command is not swallowed", () => {
    platform.native = true;
    const { input, calls, ref } = createInput();

    restoreBottomSurfaceInputFocus({ isBottomSurface: true, messageInputRef: ref });

    // `focus()` alone is a no-op while RN still records this input as focused.
    expect(calls).toEqual(["blur", "focus"]);
    expect(input.blur).toHaveBeenCalledTimes(1);
    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  it("still focuses when the input cannot blur", () => {
    platform.native = true;
    const focus = vi.fn();

    restoreBottomSurfaceInputFocus({
      isBottomSurface: true,
      messageInputRef: { current: { focus } },
    });

    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("leaves focus alone when the picker came from the upper surface", () => {
    platform.native = true;
    const { input, ref } = createInput();

    restoreBottomSurfaceInputFocus({ isBottomSurface: false, messageInputRef: ref });

    expect(input.focus).not.toHaveBeenCalled();
    expect(input.blur).not.toHaveBeenCalled();
  });

  it("retries focus on web instead of requiring a native input", () => {
    platform.native = false;
    const { input } = createInput();
    const element = {};

    restoreBottomSurfaceInputFocus({
      isBottomSurface: true,
      messageInputRef: { current: { ...input, getNativeElement: () => element } },
    });

    expect(input.focus).toHaveBeenCalled();
  });
});

describe("runWithPickerFocus", () => {
  // The two shapes the composer's pickers have: images yield a list, documents yield files or null
  // when the user cancels. Focus must come back for both, and for either outcome.
  const imagePicker = async (result: readonly string[] | Error) => {
    if (result instanceof Error) throw result;
    return result;
  };
  const documentPicker = async (result: readonly string[] | null | Error) => {
    if (result instanceof Error) throw result;
    return result;
  };

  it("restores focus after the image picker returns images", async () => {
    platform.native = true;
    const { input, ref } = createInput();

    const images = await runWithPickerFocus({ isBottomSurface: true, messageInputRef: ref }, () =>
      imagePicker(["a.png"]),
    );

    expect(images).toEqual(["a.png"]);
    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  it("restores focus after the image picker is cancelled", async () => {
    platform.native = true;
    const { input, ref } = createInput();

    const images = await runWithPickerFocus({ isBottomSurface: true, messageInputRef: ref }, () =>
      imagePicker([]),
    );

    expect(images).toEqual([]);
    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  it("restores focus when the image picker throws and keeps the failure", async () => {
    platform.native = true;
    const { input, ref } = createInput();

    await expect(
      runWithPickerFocus({ isBottomSurface: true, messageInputRef: ref }, () =>
        imagePicker(new Error("picker crashed")),
      ),
    ).rejects.toThrow("picker crashed");
    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  it("restores focus after the document picker returns files", async () => {
    platform.native = true;
    const { input, ref } = createInput();

    const files = await runWithPickerFocus({ isBottomSurface: true, messageInputRef: ref }, () =>
      documentPicker(["a.txt"]),
    );

    expect(files).toEqual(["a.txt"]);
    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  it("restores focus after the document picker is cancelled", async () => {
    platform.native = true;
    const { input, ref } = createInput();

    const files = await runWithPickerFocus({ isBottomSurface: true, messageInputRef: ref }, () =>
      documentPicker(null),
    );

    expect(files).toBeNull();
    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  it("restores focus when the document picker throws and keeps the failure", async () => {
    platform.native = true;
    const { input, ref } = createInput();

    await expect(
      runWithPickerFocus({ isBottomSurface: true, messageInputRef: ref }, () =>
        documentPicker(new Error("no document provider")),
      ),
    ).rejects.toThrow("no document provider");
    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  it("does not touch focus for a picker opened from the upper surface", async () => {
    platform.native = true;
    const { input, ref } = createInput();

    await runWithPickerFocus({ isBottomSurface: false, messageInputRef: ref }, () =>
      imagePicker(["a.png"]),
    );

    expect(input.focus).not.toHaveBeenCalled();
  });
});
