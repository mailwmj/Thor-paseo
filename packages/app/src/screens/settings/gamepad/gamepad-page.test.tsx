/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePadBindingStore } from "@/dual-screen/keys/pad-binding-store";
import { ThorFocusScope } from "@/dual-screen/focus/thor-focus-scope";
import { thorFocus } from "@/dual-screen/focus/focus-store";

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
    usePadBindingStore.getState().resetAll();
  });

  afterEach(() => {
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
});
