/** @vitest-environment jsdom */
import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

/**
 * Unistyles only resolves a themed style for the React Native components its Babel plugin
 * remaps. A third-party root such as `GestureHandlerRootView` drops the theme value without an
 * error, so the colour has to live on a `View` below it: on the device the missing background let
 * the lower window's own (system-theme) background through, a white band under the composer while
 * the app itself was dark. jsdom cannot show that colour, so this test pins the structure that
 * carries it.
 */
const captured: { style?: unknown } = {};

vi.mock("react-native-gesture-handler", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  GestureHandlerRootView: ({
    children,
    style,
  }: {
    children?: React.ReactNode;
    style?: unknown;
  }) => {
    captured.style = style;
    return <div data-testid="gesture-root">{children}</div>;
  },
}));

vi.mock("./bottom-screen-providers", () => ({
  BottomScreenProviders: ({ children }: { children?: React.ReactNode }) => children,
}));

vi.mock("./composer/bottom-composer", () => ({
  BottomComposerScreen: () => <div data-testid="composer-screen" />,
}));

import { BottomScreenRoot } from "./bottom-screen-root";

describe("BottomScreenRoot", () => {
  it("paints the surface on a View inside the gesture root, not on the gesture root", () => {
    render(<BottomScreenRoot />);
    const gestureRoot = screen.getByTestId("gesture-root");
    const composerScreen = screen.getByTestId("composer-screen");
    const surface = composerScreen.parentElement;

    // The gesture root gets layout only; a theme entry here means the colour is dropped again.
    expect(Object.keys(captured.style as object)).toEqual(["flex"]);
    expect(surface).not.toBeNull();
    expect(surface?.parentElement).toBe(gestureRoot);
  });
});
