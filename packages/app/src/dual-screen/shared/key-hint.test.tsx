/** @vitest-environment jsdom */
import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { usePadBindingStore } from "../keys/pad-binding-store";
import { KeyHint } from "./key-hint";

beforeEach(() => {
  usePadBindingStore.getState().resetAll();
});

afterEach(() => {
  cleanup();
  usePadBindingStore.getState().resetAll();
});

describe("KeyHint", () => {
  it("draws the letter in an 18dp circle with a 1.5dp stroke", () => {
    render(<KeyHint letter="A" />);
    const disc = screen.getByTestId("key-hint-A");
    expect(disc.style.width).toBe("18px");
    expect(disc.style.height).toBe("18px");
    // The stroke is the disc's own width; react-native-web writes the four sides separately.
    expect(parseFloat(disc.style.borderTopWidth)).toBe(1.5);
    expect(parseFloat(disc.style.borderLeftWidth)).toBe(1.5);
    expect(disc.style.borderTopLeftRadius).toBe("9999px");
    expect(disc.textContent).toBe("A");
  });

  it("uses the muted tone by default and the accent foreground on the filled button", () => {
    render(<KeyHint letter="B" />);
    // react-native-web writes the four sides separately; the stub theme's foregroundMuted is
    // #666666 and its accentForeground is white.
    const muted = screen.getByTestId("key-hint-B");
    expect(muted.style.borderTopColor).toBe("rgba(102,102,102,1.00)");
    expect(muted.style.color).toBe("rgb(102, 102, 102)");
    cleanup();

    render(<KeyHint letter="B" tone="onAccent" />);
    const onAccent = screen.getByTestId("key-hint-B");
    expect(onAccent.style.borderTopColor).toBe("rgba(255,255,255,1.00)");
    expect(onAccent.style.color).toBe("rgb(255, 255, 255)");
  });

  it("prints each of the four face buttons", () => {
    for (const letter of ["A", "B", "X", "Y"] as const) {
      render(<KeyHint letter={letter} />);
      expect(screen.getByText(letter)).toBeTruthy();
      cleanup();
    }
  });

  it("maps logical A/B letters to swapped physical keys when swapAB is enabled", () => {
    usePadBindingStore.getState().setSwapAB(true);

    render(<KeyHint letter="A" />);
    const confirmDisc = screen.getByTestId("key-hint-A");
    expect(confirmDisc.textContent).toBe("B");
    expect(confirmDisc.style.width).toBe("18px");

    render(<KeyHint letter="B" />);
    expect(screen.getByTestId("key-hint-B").textContent).toBe("A");

    render(<KeyHint letter="X" />);
    expect(screen.getByTestId("key-hint-X").textContent).toBe("X");

    act(() => {
      usePadBindingStore.getState().setSwapAB(false);
    });
    expect(confirmDisc.textContent).toBe("A");
  });

  it("renders the configured physical key or '—' for action hints", () => {
    render(<KeyHint action="push-to-talk" />);
    const disc = screen.getByTestId("key-hint-push-to-talk");
    expect(disc.textContent).toBe("Y");
    expect(disc.style.width).toBe("18px");

    act(() => {
      usePadBindingStore.getState().assignAction("push-to-talk", "r1");
    });
    expect(disc.textContent).toBe("R1");
    expect(disc.style.minWidth).toBe("18px");

    act(() => {
      usePadBindingStore.getState().assignAction("send-to-top", null);
    });
    render(<KeyHint action="send-to-top" />);
    expect(screen.getByTestId("key-hint-send-to-top").textContent).toBe("—");
  });
});
