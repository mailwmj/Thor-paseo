/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { KeyHint } from "./key-hint";

afterEach(() => {
  cleanup();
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
});
