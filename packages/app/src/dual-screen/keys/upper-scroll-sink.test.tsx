/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ThorKeyContext } from "./key-table";

/**
 * The surfaces call `useUpperScrollSink`; the driver decides where the steps go. This suite renders
 * the calling side of that contract — which surface is attached, and when — and drives the real
 * driver's readings through it, so the assertion is about the offset the surface receives.
 */
const mocks = vi.hoisted(() => ({
  context: null as unknown,
}));

vi.mock("./press-context", () => ({
  readThorKeyContext: () => mocks.context,
}));

import { FloatingPanelPortalHostNameProvider } from "@/components/ui/floating-panel-portal";
import { upperScroll } from "./upper-scroll";
import { useUpperScrollSink } from "./upper-scroll-sink";

const FREE_SCREEN: ThorKeyContext = {
  keyboardVisible: false,
  focusTrapActive: false,
  approvalVisible: false,
  overlayVisible: false,
  conversationOpen: false,
  moreSubpageOpen: false,
  bottomTab: "input",
  terminal: null,
  terminalPassThrough: true,
  focusVisible: false,
  focusOpenOnTop: false,
  browserCanGoBack: false,
  readReminderCount: () => 0,
};

const steps: string[] = [];
const events: string[] = [];

/** One upper-screen surface: the timeline, or a file preview. */
function Surface({ label, active }: { label: string; active: boolean }) {
  useUpperScrollSink(
    {
      scrollBy: (deltaDp: number) => steps.push(`${label}:${deltaDp > 0 ? "down" : "up"}`),
      begin: () => events.push(`${label}:begin`),
      end: () => events.push(`${label}:end`),
    },
    active,
  );
  return null;
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function render(element: React.ReactNode) {
  act(() => {
    root?.render(element);
  });
}

function scrollOneFrame() {
  act(() => {
    upperScroll.publish(1);
  });
  act(() => {
    vi.advanceTimersByTime(16);
  });
}

describe("upper screen scroll sink", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    steps.length = 0;
    events.length = 0;
    mocks.context = FREE_SCREEN;
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container = null;
    // A held stick from a failed test must not keep scrolling into the next one.
    upperScroll.publish(0);
    vi.useRealTimers();
  });

  it("attaches while the surface is the visible tab and detaches when it is not", () => {
    render(<Surface label="timeline" active={false} />);
    scrollOneFrame();
    expect(steps).toEqual([]);

    render(<Surface label="timeline" active />);
    scrollOneFrame();
    expect(steps).toEqual(["timeline:down"]);

    render(<Surface label="timeline" active={false} />);
    scrollOneFrame();
    expect(steps).toEqual(["timeline:down"]);
  });

  it("gives the stick to the tab the user switched to and back again", () => {
    // Both tabs stay mounted, as `RetainedPanel` keeps them; only one is attached at a time.
    render(
      <>
        <Surface label="agent-a" active />
        <Surface label="agent-b" active={false} />
      </>,
    );
    scrollOneFrame();
    expect(steps).toEqual(["agent-a:down"]);

    render(
      <>
        <Surface label="agent-a" active={false} />
        <Surface label="agent-b" active />
      </>,
    );
    scrollOneFrame();
    expect(steps).toEqual(["agent-a:down", "agent-b:down"]);
    // The tab that lost the stick stopped following in the frame it lost it.
    expect(events).toEqual(["agent-a:begin", "agent-a:end", "agent-b:begin"]);

    render(
      <>
        <Surface label="agent-a" active />
        <Surface label="agent-b" active={false} />
      </>,
    );
    scrollOneFrame();
    expect(steps).toEqual(["agent-a:down", "agent-b:down", "agent-a:down"]);
  });

  it("hands the timeline its gesture begin and end around the stick", () => {
    render(<Surface label="timeline" active />);
    scrollOneFrame();
    act(() => {
      upperScroll.publish(0);
    });

    expect(events).toEqual(["timeline:begin", "timeline:end"]);
  });

  it("detaches when the surface unmounts", () => {
    render(<Surface label="timeline" active />);
    scrollOneFrame();
    render(null);
    scrollOneFrame();

    expect(steps).toEqual(["timeline:down"]);
    expect(events).toEqual(["timeline:begin", "timeline:end"]);
  });

  it("never attaches a surface on the lower screen", () => {
    // The lower screen renders the same timeline; it is a separate React root and the only one
    // that sets the lower-surface flag.
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Surface label="lower-timeline" active />
      </FloatingPanelPortalHostNameProvider>,
    );
    scrollOneFrame();

    expect(steps).toEqual([]);
    expect(events).toEqual([]);
  });

  it("attaches an upper-screen surface next to the lower screen's flag", () => {
    render(
      <>
        <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
          <Surface label="lower-timeline" active />
        </FloatingPanelPortalHostNameProvider>
        <Surface label="upper-timeline" active />
      </>,
    );
    scrollOneFrame();

    expect(steps).toEqual(["upper-timeline:down"]);
  });
});
