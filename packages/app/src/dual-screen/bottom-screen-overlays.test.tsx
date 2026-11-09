/** @vitest-environment jsdom */
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

/**
 * Every sheet the tests open records the stack and the sheet host it resolved at its call site.
 * The real `IsolatedBottomSheetModal` looks both up in these two providers, and the real
 * `SheetHostScope` replaces the host with its own; recording them is how a test can tell which
 * window's tree a sheet was opened in.
 */
const sheetLog = vi.hoisted(() => ({
  entries: [] as { host: string; stack: string }[],
  /** Set by the `@gorhom/bottom-sheet` fake so the sheet fake can read the current stack. */
  useStack: (): string => "unset",
}));

vi.mock("@gorhom/bottom-sheet", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const { createContext, createElement, useContext, useState } = await import("react");
  const StackContext = createContext("root-stack");
  const InternalContext = createContext({
    hostName: "content-floating-panels",
    containerLayoutState: { get: () => ({}), set: () => {} },
    mountSheet: () => {},
    unmountSheet: () => {},
    willUnmountSheet: () => {},
  });
  let nextStack = 0;
  sheetLog.useStack = () => useContext(StackContext);
  function BottomSheetModalProvider({ children }: { children?: React.ReactNode }) {
    const [id] = useState(() => `stack-${++nextStack}`);
    return createElement(
      StackContext.Provider,
      { value: id },
      createElement("div", { "data-sheet-stack": id }),
      children,
    );
  }
  return {
    ...actual,
    BottomSheetModalProvider,
    BottomSheetModalInternalProvider: InternalContext.Provider,
    useBottomSheetModalInternal: () => useContext(InternalContext),
    useBottomSheetModal: () => ({ dismissAll: () => {} }),
  };
});

vi.mock("@/components/ui/isolated-bottom-sheet-modal", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const { createElement, useEffect } = await import("react");
  const { useBottomSheetModalInternal } = await import("@gorhom/bottom-sheet");
  function SheetProbe() {
    const { hostName } = useBottomSheetModalInternal() as { hostName: string };
    const stack = sheetLog.useStack();
    useEffect(() => {
      sheetLog.entries.push({ host: hostName, stack });
    }, [hostName, stack]);
    return createElement("div", { "data-testid": "sheet" });
  }
  return { ...actual, IsolatedBottomSheetModal: () => createElement(SheetProbe) };
});

vi.mock("@/components/status-ring", async () => ({
  StatusRing: () => null,
}));

vi.mock("./overlays/bottom-confirm-dialog-host", async () => {
  const { createElement } = await import("react");
  return {
    BottomConfirmDialogHost: () => createElement("div", { "data-testid": "bottom-confirm-host" }),
  };
});

import { useBottomSheetModalInternal } from "@gorhom/bottom-sheet";
import { PortalProvider } from "@gorhom/portal";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { SheetHostScope } from "@/components/ui/isolated-bottom-sheet-modal";
import { useFloatingPanelPortalHostName } from "@/components/ui/floating-panel-portal";
import { ComposerTrackPill } from "@/composer/tracks";
import { BOTTOM_PORTAL_HOST, BottomScreenProviders } from "./bottom-screen-providers";

const segments = [{ bucket: null, text: "2 tasks" }];

function PortalHostProbe() {
  return <Text testID="portal-host-probe">{useFloatingPanelPortalHostName()}</Text>;
}

/** Records the sheet host this position resolves, i.e. where a sheet opened here would draw. */
function HostProbe({ testID }: { testID: string }) {
  const { hostName } = useBottomSheetModalInternal() as { hostName: string };
  return <Text testID={testID}>{hostName}</Text>;
}

/** A sheet stack of its own, standing in for the upper window's `BottomSheetModalProvider`. */
function StackProvider({ children }: { children: React.ReactNode }) {
  return <BottomSheetModalProvider>{children}</BottomSheetModalProvider>;
}

function TrackPill({ testID }: { testID: string }) {
  return (
    <ComposerTrackPill
      testID={testID}
      segments={segments}
      panelTitle="Tasks"
      // The lower screen fixes this to a sheet even though the window is wide.
      overlayCompactLayout
    >
      <Text>row</Text>
    </ComposerTrackPill>
  );
}

afterEach(() => {
  cleanup();
  sheetLog.entries.length = 0;
});

describe("bottom screen overlay hosts", () => {
  it("mounts its own sheet stack, sheet host scope, portal host and confirm host", () => {
    vi.stubGlobal("React", React);
    render(
      <BottomScreenProviders>
        <PortalHostProbe />
      </BottomScreenProviders>,
    );

    expect(screen.getByTestId("bottom-confirm-host")).toBeTruthy();
    expect(screen.getByTestId("portal-host-probe").textContent).toBe(BOTTOM_PORTAL_HOST);
  });

  it("opens a sheet from the lower screen in the lower sheet host and stack, not the upper one", () => {
    vi.stubGlobal("React", React);
    // The upper screen's tree, mounted beside the lower one: its own stack, its own sheet host.
    const upper = render(
      <PortalProvider>
        <StackProvider>
          <SheetHostScope>
            <HostProbe testID="upper-host" />
          </SheetHostScope>
        </StackProvider>
      </PortalProvider>,
    );
    const upperHost = within(upper.container).getByTestId("upper-host").textContent;
    const upperStack = upper.container
      .querySelector("[data-sheet-stack]")
      ?.getAttribute("data-sheet-stack");

    // The stack provider is the sheet stack; without it the sheet resolves the root stack.
    const lower = render(
      <BottomScreenProviders>
        <HostProbe testID="bottom-host" />
        <TrackPill testID="bottom-track-pill" />
      </BottomScreenProviders>,
    );
    const bottomHost = within(lower.container).getByTestId("bottom-host").textContent;
    const bottomStack = lower.container
      .querySelector("[data-sheet-stack]")
      ?.getAttribute("data-sheet-stack");
    expect(bottomHost).not.toBe(upperHost);
    expect(bottomStack).not.toBe(upperStack);

    act(() => {
      fireEvent.click(within(lower.container).getByTestId("bottom-track-pill"));
    });

    // The panel opened in the lower tree, and it drew in the lower scope's host.
    expect(within(lower.container).getByTestId("sheet")).toBeTruthy();
    expect(within(upper.container).queryByTestId("sheet")).toBeNull();

    const opened = sheetLog.entries.at(-1);
    // The lower window's own stack, not the upper screen's.
    expect(opened?.host).toBe(bottomHost);
    expect(opened?.stack).toBe(bottomStack);

    upper.unmount();
  });
});
