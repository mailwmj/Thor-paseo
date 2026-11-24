import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bottomSurfaceFocus } from "@/composer/bottom-surface-focus";
import { useDualScreenStore } from "@/dual-screen/dual-screen-store";
import {
  BOTTOM_EDITOR_FOCUS_RETRY_MS,
  cancelBottomEditorFocusRetry,
  focusBottomEditor,
  subscribeBottomEditorNoTarget,
} from "./editor-focus";

/**
 * THOR(smallfix-1): X and A both land here, and the cold-session press is the one the IME drops.
 * The editor reports whether it holds focus; the surface reports whether the keyboard is up. Both
 * are real stores, so the test drives the same facts the device publishes.
 */
function setKeyboardPx(bottomPx: number) {
  useDualScreenStore.setState({
    ime: { generation: 1, bottomPx, bottomDp: bottomPx / 2.30625, densityDpi: 369 },
  });
}

describe("focusBottomEditor", () => {
  let focus = vi.fn();
  let holdsFocus = true;
  let unregister: (() => void) | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    focus = vi.fn();
    holdsFocus = true;
    setKeyboardPx(0);
    unregister = bottomSurfaceFocus.register(
      () => focus(),
      () => holdsFocus,
    );
  });

  afterEach(() => {
    unregister?.();
    unregister = null;
    cancelBottomEditorFocusRetry();
    vi.useRealTimers();
  });

  it("asks again when the editor kept focus but the keyboard never came up", () => {
    focusBottomEditor();
    expect(focus).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(BOTTOM_EDITOR_FOCUS_RETRY_MS);

    expect(focus).toHaveBeenCalledTimes(2);
  });

  it("leaves a keyboard that did come up alone", () => {
    focusBottomEditor();
    setKeyboardPx(368);

    vi.advanceTimersByTime(BOTTOM_EDITOR_FOCUS_RETRY_MS);

    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("does not pull focus back to an editor the user left", () => {
    focusBottomEditor();
    holdsFocus = false;

    vi.advanceTimersByTime(BOTTOM_EDITOR_FOCUS_RETRY_MS);

    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("does not bring back a keyboard the user put away", () => {
    focusBottomEditor();
    cancelBottomEditorFocusRetry();

    vi.advanceTimersByTime(BOTTOM_EDITOR_FOCUS_RETRY_MS);

    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("only ever retries once", () => {
    focusBottomEditor();

    vi.advanceTimersByTime(BOTTOM_EDITOR_FOCUS_RETRY_MS * 10);

    expect(focus).toHaveBeenCalledTimes(2);
  });

  it("stays quiet when no editor is registered", () => {
    unregister?.();
    unregister = null;

    expect(() => {
      focusBottomEditor();
      vi.advanceTimersByTime(BOTTOM_EDITOR_FOCUS_RETRY_MS);
    }).not.toThrow();
    expect(focus).not.toHaveBeenCalled();
  });

  it("notifies no-target listeners only when no editor is registered", () => {
    const onNoTarget = vi.fn();
    const unsubscribe = subscribeBottomEditorNoTarget(onNoTarget);

    try {
      focusBottomEditor();
      expect(focus).toHaveBeenCalledTimes(1);
      expect(onNoTarget).not.toHaveBeenCalled();

      unregister?.();
      unregister = null;

      focusBottomEditor();
      expect(onNoTarget).toHaveBeenCalledTimes(1);

      unsubscribe();
      focusBottomEditor();
      expect(onNoTarget).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  });
});
