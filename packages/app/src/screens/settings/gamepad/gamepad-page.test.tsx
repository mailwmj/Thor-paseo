/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PAD_ACTION_IDS, type AssignableKey } from "@/dual-screen/keys/pad-bindings";
import { usePadBindingStore } from "@/dual-screen/keys/pad-binding-store";
import { ThorFocusScope } from "@/dual-screen/focus/thor-focus-scope";
import { thorFocus } from "@/dual-screen/focus/focus-store";

const captureTracker = vi.hoisted(() => ({
  calls: [] as Array<{
    onKey: (key: AssignableKey) => void;
    onCancel: () => void;
    stop: ReturnType<typeof vi.fn>;
  }>,
}));

vi.mock("@/dual-screen/keys/thor-key-host", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/dual-screen/keys/thor-key-host")>();
  return {
    ...actual,
    beginPadCapture: (onKey: (key: AssignableKey) => void, onCancel: () => void) => {
      const realStop = actual.beginPadCapture(onKey, onCancel);
      const stop = vi.fn(() => {
        realStop();
      });
      captureTracker.calls.push({ onKey, onCancel, stop });
      return stop;
    },
  };
});

vi.mock("react-native-reanimated", () => ({
  default: { View: "div" },
  Keyframe: class {
    duration() {
      return this;
    }
  },
  useReducedMotion: () => false,
  useAnimatedStyle: (factory: () => unknown) => factory(),
  useDerivedValue: (factory: () => unknown) => ({ value: factory() }),
  useSharedValue: (value: unknown) => ({ value }),
  withTiming: (value: unknown) => value,
  interpolateColor: (value: number, _input: number[], output: string[]) =>
    value >= 1 ? output[1] : output[0],
  Easing: { ease: "ease", inOut: (value: unknown) => value },
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) => {
      const map: Record<string, string> = {
        "settings.gamepad.title": "Gamepad",
        "settings.gamepad.swapAB": "Swap A/B",
        "settings.gamepad.capturing": "Press key...",
        "settings.gamepad.resetAll": "Reset all to default",
        "settings.gamepad.actions.send-to-top": "Send to top screen",
        "settings.gamepad.actions.focus-input": "Focus input",
        "settings.gamepad.actions.push-to-talk": "Push to talk",
        "settings.gamepad.actions.reminder-previous": "Previous pending conversation",
        "settings.gamepad.actions.reminder-next": "Next pending conversation",
        "settings.gamepad.actions.workspace-previous": "Previous workspace",
        "settings.gamepad.actions.workspace-next": "Next workspace",
        "settings.gamepad.actions.previous-top-tab": "Previous top tab",
        "settings.gamepad.actions.new-agent": "New agent",
        "settings.gamepad.actions.bottom-tab-input": "Back to Input tab",
        "settings.gamepad.actions.toggle-terminal-pass-through": "Toggle terminal pass-through",
      };
      if (key === "settings.gamepad.resetAction" && values?.action) {
        return `Reset ${String(values.action)} to default`;
      }
      return map[key] ?? key;
    },
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
}));

import { GamepadPage } from "./gamepad-page";

function renderGamepadPage() {
  return render(
    <ThorFocusScope root>
      <GamepadPage />
    </ThorFocusScope>,
  );
}

describe("GamepadPage (P2-42b)", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    captureTracker.calls = [];
    usePadBindingStore.getState().resetAll();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    thorFocus.reset();
    usePadBindingStore.getState().resetAll();
  });

  it("calls setSwapAB when toggling the A/B swap switch or activating it via lower-screen focus", () => {
    const originalSetSwapAB = usePadBindingStore.getState().setSwapAB;
    const setSwapABSpy = vi.fn(originalSetSwapAB);
    usePadBindingStore.setState({ setSwapAB: setSwapABSpy });

    try {
      renderGamepadPage();

      const swapSwitch = screen.getByRole("switch", { name: "Swap A/B" });
      expect(swapSwitch.getAttribute("aria-checked")).toBe("false");

      fireEvent.click(swapSwitch);
      expect(setSwapABSpy).toHaveBeenCalledWith(true);
      expect(usePadBindingStore.getState().bindings.swapAB).toBe(true);
      expect(swapSwitch.getAttribute("aria-checked")).toBe("true");

      // Lower-screen D-pad lands on the switch row first, and A activates the same toggle.
      act(() => {
        thorFocus.move("down");
      });
      expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-swap-ab");

      act(() => {
        thorFocus.activate();
      });
      expect(setSwapABSpy).toHaveBeenLastCalledWith(false);
      expect(usePadBindingStore.getState().bindings.swapAB).toBe(false);
      expect(swapSwitch.getAttribute("aria-checked")).toBe("false");
    } finally {
      usePadBindingStore.setState({ setSwapAB: originalSetSwapAB });
    }
  });

  it("renders all PAD_ACTION_IDS rows with physical keys and '—' when unbound", () => {
    usePadBindingStore.getState().assignAction("focus-input", null);
    usePadBindingStore.getState().assignAction("focus-input", "x");
    renderGamepadPage();

    const rows = PAD_ACTION_IDS.map((action) => screen.getByTestId(`gamepad-row-${action}`));
    expect(rows).toHaveLength(PAD_ACTION_IDS.length);
    expect(screen.getByTestId("gamepad-action-key-send-to-top").textContent).toBe("—");
    expect(screen.getByTestId("gamepad-action-key-focus-input").textContent).toBe("X");
    expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe("Y");
    expect(screen.getByTestId("gamepad-action-key-toggle-terminal-pass-through").textContent).toBe(
      "L3",
    );
  });

  it("captures a new binding on A activation, writes it, and stops capture", () => {
    renderGamepadPage();

    // Activate via lower-screen focus A on push-to-talk row.
    act(() => {
      thorFocus.setRect("gamepad-focus-swap-ab", { x: 0, y: 0, width: 300, height: 48 });
      thorFocus.setRect("gamepad-focus-action-send-to-top", {
        x: 0,
        y: 56,
        width: 300,
        height: 48,
      });
      thorFocus.setRect("gamepad-focus-action-focus-input", {
        x: 0,
        y: 112,
        width: 300,
        height: 48,
      });
      thorFocus.setRect("gamepad-focus-action-push-to-talk", {
        x: 0,
        y: 168,
        width: 300,
        height: 48,
      });
      thorFocus.move("down");
      thorFocus.move("down");
      thorFocus.move("down");
      thorFocus.move("down");
    });
    expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-action-push-to-talk");

    act(() => {
      thorFocus.activate();
    });
    expect(captureTracker.calls).toHaveLength(1);
    expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe("Press key...");

    act(() => {
      captureTracker.calls[0].onKey("r1");
    });
    expect(usePadBindingStore.getState().bindings.actions["push-to-talk"]).toBe("r1");
    expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe("R1");
    expect(captureTracker.calls[0].stop).toHaveBeenCalledTimes(1);
  });

  it("shakes the row without writing or opening a modal when a binding is rejected", () => {
    vi.useFakeTimers();
    renderGamepadPage();

    fireEvent.click(screen.getByTestId("gamepad-action-toggle-terminal-pass-through"));
    expect(captureTracker.calls).toHaveLength(1);

    const row = screen.getByTestId("gamepad-row-toggle-terminal-pass-through");
    expect(row.getAttribute("data-shaking")).toBe("false");

    act(() => {
      captureTracker.calls[0].onKey("x");
    });

    expect(usePadBindingStore.getState().bindings.actions["toggle-terminal-pass-through"]).toBe(
      "l3",
    );
    expect(row.getAttribute("data-shaking")).toBe("true");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();

    // Still capturing so the user can press a valid key right after rejection.
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(row.getAttribute("data-shaking")).toBe("false");

    act(() => {
      captureTracker.calls[0].onKey("start");
    });
    expect(usePadBindingStore.getState().bindings.actions["toggle-terminal-pass-through"]).toBe(
      "start",
    );
    expect(captureTracker.calls[0].stop).toHaveBeenCalledTimes(1);
  });

  it("cancels capture on B and on 5-second timeout and stops on unmount", () => {
    vi.useFakeTimers();
    const { unmount } = renderGamepadPage();

    // B cancel
    fireEvent.click(screen.getByTestId("gamepad-action-send-to-top"));
    expect(captureTracker.calls).toHaveLength(1);
    act(() => {
      captureTracker.calls[0].onCancel();
    });
    expect(captureTracker.calls[0].stop).toHaveBeenCalledTimes(1);
    expect(usePadBindingStore.getState().bindings.actions["send-to-top"]).toBe("x");
    expect(screen.getByTestId("gamepad-action-key-send-to-top").textContent).toBe("X");

    // 5s timeout cancel
    fireEvent.click(screen.getByTestId("gamepad-action-send-to-top"));
    expect(captureTracker.calls).toHaveLength(2);
    act(() => {
      vi.advanceTimersByTime(4999);
    });
    expect(captureTracker.calls[1].stop).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(captureTracker.calls[1].stop).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("gamepad-action-key-send-to-top").textContent).toBe("X");

    // Unmount while capturing calls stop()
    fireEvent.click(screen.getByTestId("gamepad-action-focus-input"));
    expect(captureTracker.calls).toHaveLength(3);
    unmount();
    expect(captureTracker.calls[2].stop).toHaveBeenCalledTimes(1);
  });

  it("resets an individual action row to default without resetting other changes", () => {
    usePadBindingStore.getState().setSwapAB(true);
    usePadBindingStore.getState().assignAction("push-to-talk", "r1");
    usePadBindingStore.getState().assignAction("new-agent", "l1");
    renderGamepadPage();

    const resetUnmodified = screen.getByTestId("gamepad-reset-send-to-top");
    expect(resetUnmodified.getAttribute("aria-disabled")).toBe("true");

    const resetPushToTalk = screen.getByTestId("gamepad-reset-push-to-talk");
    expect(resetPushToTalk.getAttribute("aria-disabled")).not.toBe("true");

    fireEvent.click(resetPushToTalk);
    expect(captureTracker.calls).toHaveLength(0);
    expect(usePadBindingStore.getState().bindings.actions["push-to-talk"]).toBe("y");
    expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe("Y");
    expect(usePadBindingStore.getState().bindings.actions["new-agent"]).toBe("l1");
    expect(usePadBindingStore.getState().bindings.swapAB).toBe(true);

    // Lower-screen focus can also reach and activate a modified row's reset button.
    act(() => {
      thorFocus.setRect("gamepad-focus-swap-ab", { x: 0, y: 0, width: 300, height: 48 });
      thorFocus.setRect("gamepad-focus-reset-new-agent", { x: 260, y: 400, width: 32, height: 32 });
      thorFocus.move("down");
      thorFocus.move("down");
    });
    expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-reset-new-agent");
    act(() => {
      thorFocus.activate();
    });
    expect(usePadBindingStore.getState().bindings.actions["new-agent"]).toBe("start");
  });

  it("resets all bindings and swapAB via the bottom reset-all button and stops active capture", () => {
    renderGamepadPage();

    const resetAllButton = screen.getByTestId("gamepad-reset-all");
    expect(resetAllButton.getAttribute("aria-disabled")).toBe("true");

    act(() => {
      usePadBindingStore.getState().setSwapAB(true);
      usePadBindingStore.getState().assignAction("push-to-talk", "r1");
    });
    expect(resetAllButton.getAttribute("aria-disabled")).not.toBe("true");

    fireEvent.click(screen.getByTestId("gamepad-action-send-to-top"));
    expect(captureTracker.calls).toHaveLength(1);

    fireEvent.click(resetAllButton);
    expect(captureTracker.calls[0].stop).toHaveBeenCalledTimes(1);
    expect(usePadBindingStore.getState().bindings.swapAB).toBe(false);
    expect(usePadBindingStore.getState().bindings.actions["push-to-talk"]).toBe("y");
    expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe("Y");
    expect(resetAllButton.getAttribute("aria-disabled")).toBe("true");
  });
});
