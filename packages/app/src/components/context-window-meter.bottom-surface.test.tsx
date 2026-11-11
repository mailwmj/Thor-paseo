/** @vitest-environment jsdom */
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContextWindowMeter } from "./context-window-meter";

// The lower surface is 538 x 480 dp and sits below the upper screen, so its measurements are
// window-wide.
const SURFACE = { x: 0, y: 600, width: 538, height: 480 };
const CONTENT = { width: 280, height: 160 };
const DEFAULT_HOST = "content-floating-panels";
const BOTTOM_HOST = "thor-bottom-floating-panels";

const surface = vi.hoisted(() => ({
  portalHostName: "thor-bottom-floating-panels",
  lowerSurface: true,
}));

vi.mock("@/constants/platform", () => ({ isNative: true, isWeb: false }));
// The upper display is a phone, so upstream's own rule asks for the compact sheet here. The lower
// surface must not take it: its `Modal` would present on the upper screen.
vi.mock("@/constants/layout", () => ({ useIsCompactFormFactor: () => true }));
vi.mock("@/components/retained-panel", () => ({ useRetainedPanelActive: () => true }));
vi.mock("@/components/ui/floating-panel-portal", () => ({
  DEFAULT_FLOATING_PANEL_PORTAL_HOST: "content-floating-panels",
  useFloatingPanelPortalHostName: () => surface.portalHostName,
  useFloatingPanelLowerSurface: () => surface.lowerSurface,
  measureFloatingPanelPortalHost: () => Promise.resolve(SURFACE),
}));
// Records where the tooltip was addressed, which is the whole claim under test.
vi.mock("@gorhom/portal", () => ({
  Portal: ({ hostName, children }: { hostName: string; children: React.ReactNode }) => (
    <div data-testid={`portal-host:${hostName}`}>{children}</div>
  ),
}));
vi.mock("@/components/ui/modal", () => ({
  Modal: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="native-modal">{children}</div>
  ),
}));
vi.mock("@/components/ui/floating", () => ({
  FloatingSurface: ({
    children,
    testID,
    onLayout,
  }: {
    children: React.ReactNode;
    testID?: string;
    onLayout?: (event: { nativeEvent: { layout: { width: number; height: number } } }) => void;
  }) => {
    React.useEffect(() => {
      onLayout?.({ nativeEvent: { layout: CONTENT } });
    }, [onLayout]);
    return <div data-testid={testID ?? "floating-surface"}>{children}</div>;
  },
}));
vi.mock("@/components/ui/hover-card", () => ({
  HoverCard: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="hover-card">{children}</div>
  ),
  HoverCardTrigger: ({ children }: { children: React.ReactNode }) => children,
  HoverCardContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/context-window-sheet", () => ({
  ContextWindowSheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div data-testid="context-window-sheet">{children}</div> : null,
}));
vi.mock("@/usage", () => ({
  useHostReportsUsage: () => true,
  AgentUsage: () => <div data-testid="agent-usage" />,
}));
vi.mock("react-native-reanimated", () => ({
  default: { View: "div" },
  FadeIn: { duration: () => ({}) },
  FadeOut: { duration: () => ({}) },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: "en" } }),
}));

function drawMeter() {
  return render(
    <ContextWindowMeter
      serverId="server-1"
      agentId="agent-1"
      maxTokens={200_000}
      usedTokens={46_000}
      totalCostUsd={0.37}
    />,
  );
}

beforeEach(() => {
  surface.portalHostName = BOTTOM_HOST;
  surface.lowerSurface = true;
});

afterEach(() => {
  cleanup();
});

async function pressMeter(): Promise<void> {
  fireEvent.click(screen.getByTestId("context-window-meter"));
  // The trigger, the surface and the content each measure once before the tooltip can place itself.
  await act(async () => {});
  await act(async () => {});
}

describe("ContextWindowMeter on the lower surface", () => {
  it("opens the details in that surface's own portal host, never through a native Modal", async () => {
    const { container } = drawMeter();
    await pressMeter();

    await waitFor(() => expect(screen.getByTestId("context-window-meter-tooltip")).toBeTruthy());
    expect(
      container.querySelector(`[data-testid="portal-host:${BOTTOM_HOST}"]`)?.innerHTML,
    ).toContain('data-testid="context-window-meter-tooltip"');
    expect(container.querySelector('[data-testid="native-modal"]')).toBeNull();
    expect(container.querySelector('[data-testid="context-window-sheet"]')).toBeNull();
    // The details are what opened: the session's own numbers, then the account's usage cards.
    expect(screen.getByText("contextWindow.used")).toBeTruthy();
    expect(screen.getByTestId("agent-usage")).toBeTruthy();
  });

  it("keeps the compact sheet everywhere else", async () => {
    surface.portalHostName = DEFAULT_HOST;
    surface.lowerSurface = false;
    const { container } = drawMeter();
    await pressMeter();

    expect(container.querySelector('[data-testid="context-window-sheet"]')).toBeTruthy();
    expect(screen.queryByTestId("context-window-meter-tooltip")).toBeNull();
  });
});
