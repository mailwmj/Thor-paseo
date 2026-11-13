/** @vitest-environment jsdom */
import React, { act, forwardRef, useEffect, useImperativeHandle } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BOTTOM_TOOLTIP_MAX_WIDTH,
  computeBottomTooltipFrame,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "./tooltip";

// The lower surface is 537.6 x 468.3 dp and sits below the upper screen, so its window origin is
// offset; every measurement below is window-wide, exactly like `measureInWindow`.
const SURFACE = { x: 0, y: 600, width: 538, height: 480 };
const TRIGGER = { x: 200, y: 980, width: 24, height: 24 };
const CONTENT = { width: 280, height: 120 };
const DEFAULT_HOST = "content-floating-panels";
const BOTTOM_HOST = "thor-bottom-floating-panels";

const surface = vi.hoisted(() => ({ portalHostName: "thor-bottom-floating-panels" }));
const surfaceFrame = vi.hoisted(() => ({ style: undefined as unknown }));

vi.mock("@/constants/platform", () => ({ isNative: true, isWeb: false }));
vi.mock("@/constants/layout", () => ({ useIsCompactFormFactor: () => false }));
vi.mock("@/components/retained-panel", () => ({ useRetainedPanelActive: () => true }));
vi.mock("@/components/ui/floating-panel-portal", () => ({
  DEFAULT_FLOATING_PANEL_PORTAL_HOST: "content-floating-panels",
  useFloatingPanelPortalHostName: () => surface.portalHostName,
  measureFloatingPanelPortalHost: () => Promise.resolve(SURFACE),
}));
vi.mock("@gorhom/portal", () => ({
  Portal: ({ children }: { children: React.ReactNode }) => children,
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
    frameStyle,
  }: {
    children: React.ReactNode;
    testID?: string;
    onLayout?: (event: { nativeEvent: { layout: { width: number; height: number } } }) => void;
    frameStyle?: unknown;
  }) => {
    surfaceFrame.style = frameStyle;
    useEffect(() => {
      onLayout?.({ nativeEvent: { layout: CONTENT } });
    }, [onLayout]);
    return <div data-testid={testID ?? "floating-surface"}>{children}</div>;
  },
}));
vi.mock("react-native-reanimated", () => ({
  default: { View: "div" },
  FadeIn: { duration: () => ({}) },
  FadeOut: { duration: () => ({}) },
}));
vi.mock("react-native-unistyles", () => ({
  StyleSheet: { create: (styles: unknown) => styles },
}));

const Measurable = forwardRef<
  { measureInWindow: (callback: (...rect: number[]) => void) => void },
  { children?: React.ReactNode }
>(function Measurable({ children }, ref) {
  useImperativeHandle(ref, () => ({
    measureInWindow: (callback) => callback(TRIGGER.x, TRIGGER.y, TRIGGER.width, TRIGGER.height),
  }));
  return <div>{children}</div>;
});

let root: Root | null = null;
let container: HTMLElement | null = null;

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  surface.portalHostName = BOTTOM_HOST;
  surfaceFrame.style = undefined;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  container?.remove();
  container = null;
  vi.unstubAllGlobals();
});

async function renderTooltip(maxWidth = 300): Promise<void> {
  await act(async () => {
    root?.render(
      <Tooltip defaultOpen enabledOnMobile>
        <TooltipTrigger asChild>
          <Measurable />
        </TooltipTrigger>
        <TooltipContent
          side="top"
          align="center"
          offset={8}
          maxWidth={maxWidth}
          testID="context-window-meter-tooltip"
        >
          usage
        </TooltipContent>
      </Tooltip>,
    );
  });
  // The trigger measurement and the surface measurement both resolve in microtasks.
  await act(async () => {});
  await act(async () => {});
}

function readFrame(): Record<string, number> {
  // `surfaceFrameStyles` splits the frame into the holder and the surface; the surface's own style
  // comes first, the caller's width cap second.
  const style = surfaceFrame.style as [Record<string, number>, { maxWidth?: number }] | undefined;
  expect(style).toBeDefined();
  return { ...style![0], ...style![1] } as Record<string, number>;
}

describe("computeBottomTooltipFrame", () => {
  it("sits the tooltip above the trigger and inside the lower surface", () => {
    expect(
      computeBottomTooltipFrame({
        triggerRect: TRIGGER,
        contentSize: CONTENT,
        surfaceRect: SURFACE,
        side: "top",
        align: "center",
        offset: 8,
      }),
    ).toEqual({ x: 72, y: 252 });
  });

  it("pulls the tooltip 12dp inside the surface edge it would otherwise cross", () => {
    const placed = computeBottomTooltipFrame({
      triggerRect: { x: 2, y: TRIGGER.y, width: TRIGGER.width, height: TRIGGER.height },
      contentSize: CONTENT,
      surfaceRect: SURFACE,
      side: "top",
      align: "center",
      offset: 8,
    });
    expect(placed.x).toBe(12);
  });
});

describe("TooltipContent on the lower surface", () => {
  it("draws in that surface's portal host instead of a native Modal", async () => {
    await renderTooltip();

    expect(container?.querySelector('[data-testid="native-modal"]')).toBeNull();
    expect(container?.querySelector('[data-testid="context-window-meter-tooltip"]')).not.toBeNull();
    // Anchored above the trigger, in the surface's own coordinates.
    expect(readFrame()).toMatchObject({ top: 252, left: 72 });
    // The composer's usage popover asks for 300dp; the lower surface caps it at 280dp.
    expect(readFrame().maxWidth).toBe(BOTTOM_TOOLTIP_MAX_WIDTH);
  });

  it("keeps the Modal on every other surface", async () => {
    surface.portalHostName = DEFAULT_HOST;
    await renderTooltip();

    expect(container?.querySelector('[data-testid="native-modal"]')).not.toBeNull();
  });
});
