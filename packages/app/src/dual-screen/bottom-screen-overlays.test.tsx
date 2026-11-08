/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { Text } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("lucide-react-native", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return new Proxy(
    { ...actual, LucideProvider: ({ children }: { children: React.ReactNode }) => children },
    {
      get(target, property) {
        if (property === "then") return undefined;
        return Reflect.get(target, property) ?? (() => null);
      },
      has() {
        return true;
      },
    },
  );
});

vi.mock("react-native-reanimated", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAnimatedStyle: (factory: () => unknown) => factory(),
}));

vi.mock("@gorhom/bottom-sheet", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    BottomSheetModalProvider: ({ children }: { children?: React.ReactNode }) => (
      <div data-testid="bottom-sheet-stack">{children}</div>
    ),
  };
});

vi.mock("@/components/ui/isolated-bottom-sheet-modal", async () => {
  const { createElement } = await import("react");
  return {
    SheetHostScope: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", { "data-testid": "bottom-sheet-host-scope" }, children),
  };
});

vi.mock("./overlays/bottom-confirm-dialog-host", async () => {
  const { createElement } = await import("react");
  return {
    BottomConfirmDialogHost: () => createElement("div", { "data-testid": "bottom-confirm-host" }),
  };
});

import { useFloatingPanelPortalHostName } from "@/components/ui/floating-panel-portal";
import { BOTTOM_PORTAL_HOST, BottomScreenProviders } from "./bottom-screen-providers";

function PortalHostProbe() {
  return <Text testID="portal-host-probe">{useFloatingPanelPortalHostName()}</Text>;
}

afterEach(() => cleanup());

describe("bottom screen overlay hosts", () => {
  it("mounts its own sheet stack, sheet host scope, portal host and confirm host", () => {
    vi.stubGlobal("React", React);
    render(
      <BottomScreenProviders>
        <PortalHostProbe />
      </BottomScreenProviders>,
    );

    expect(screen.getByTestId("bottom-sheet-stack")).toBeTruthy();
    expect(screen.getByTestId("bottom-sheet-host-scope")).toBeTruthy();
    expect(screen.getByTestId("bottom-confirm-host")).toBeTruthy();
    expect(screen.getByTestId("portal-host-probe").textContent).toBe(BOTTOM_PORTAL_HOST);
  });
});
