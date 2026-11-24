/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The ordinary build's half of the right stick's scroll sink: with `EXPO_PUBLIC_THOR_DUAL` unset,
 * the hook upstream surfaces call attaches nothing, so an ordinary build behaves as it always did.
 *
 * The switch-on half cannot run here — it is the conditional `require` `dual-overlays.ts` copies
 * from `dual-build-mount.tsx` — so this drives the real driver and asserts the sink never sees a
 * step, which is what a wrong fallback would break.
 */
const mocks = vi.hoisted(() => ({ canScroll: true }));

vi.mock("@/dual-screen/keys/press-context", () => ({
  readThorKeyContext: () => ({
    keyboardVisible: false,
    focusTrapActive: false,
    approvalVisible: false,
    overlayVisible: !mocks.canScroll,
    conversationOpen: false,
    moreSubpageOpen: false,
    terminal: null,
    terminalPassThrough: true,
    focusVisible: false,
  }),
}));

const steps: number[] = [];

type UseUpperScrollSink = typeof import("@/dual-overlays").useUpperScrollSink;
type UpperScroll = typeof import("@/dual-screen/keys/upper-scroll").upperScroll;

function Surface({ useScrollSink }: { useScrollSink: UseUpperScrollSink }) {
  useScrollSink({ scrollBy: (deltaDp: number) => steps.push(deltaDp) }, true);
  return null;
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
let useUpperScrollSink: UseUpperScrollSink | null = null;
let upperScroll: UpperScroll | null = null;

describe("right stick scroll sink in an ordinary build", () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", "");
    const overlays = await import("@/dual-overlays");
    const scroll = await import("@/dual-screen/keys/upper-scroll");
    useUpperScrollSink = overlays.useUpperScrollSink;
    upperScroll = scroll.upperScroll;
    vi.useFakeTimers();
    mocks.canScroll = true;
    steps.length = 0;
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container = null;
    upperScroll?.publish(0);
    upperScroll = null;
    useUpperScrollSink = null;
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("does not scroll a surface with the switch off", () => {
    expect(useUpperScrollSink).toBeTypeOf("function");
    const useScrollSink = useUpperScrollSink!;
    const scroll = upperScroll!;
    act(() => {
      root?.render(<Surface useScrollSink={useScrollSink} />);
    });
    act(() => {
      scroll.publish(1);
    });
    act(() => {
      vi.advanceTimersByTime(64);
    });

    expect(steps).toEqual([]);
  });
});
