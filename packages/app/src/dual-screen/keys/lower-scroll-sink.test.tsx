/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FocusScrollViewport } from "@/components/ui/focus-scroll";

/**
 * The calling side of the lower screen's stick contract: which surface attaches, and what one step
 * does to the cursor. The driver's own arithmetic is `stick-scroll-driver.test.ts`'s subject.
 */
const mocks = vi.hoisted(() => ({
  context: null as unknown,
}));

vi.mock("./press-context", () => ({
  readThorKeyContext: () => mocks.context,
}));

import { FloatingPanelPortalHostNameProvider } from "@/components/ui/floating-panel-portal";
import { thorFocus } from "../focus/focus-store";
import type { ThorKeyContext } from "./key-table";
import { lowerScroll } from "./lower-scroll";
import { useLowerScrollSink } from "./lower-scroll-sink";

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

const steps: number[] = [];
let viewport: FocusScrollViewport = { top: 80, height: 400, offset: 0 };

/** One lower-screen scroller: a page's list, or the sheet that opened over it. */
function Surface({ active, withViewport = true }: { active: boolean; withViewport?: boolean }) {
  useLowerScrollSink(
    {
      scrollBy: (deltaDp: number) => steps.push(deltaDp),
      viewport: withViewport ? () => viewport : undefined,
    },
    active,
  );
  return null;
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
let remeasures = 0;

function render(element: React.ReactNode) {
  act(() => {
    root?.render(element);
  });
}

function scrollOneFrame(axisY = 1) {
  act(() => {
    lowerScroll.publish(axisY);
  });
  act(() => {
    vi.advanceTimersByTime(16);
  });
}

/** A page row the cursor can stand on. */
function registerRow(id: string, top: number) {
  act(() => {
    thorFocus.register(id, {
      group: "content",
      trapId: null,
      radius: 8,
      onActivate: () => {},
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    thorFocus.setRect(id, { x: 40, y: top, width: 400, height: 48 });
  });
}

describe("lower screen scroll sink", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.context = FREE_SCREEN;
    steps.length = 0;
    remeasures = 0;
    viewport = { top: 80, height: 400, offset: 0 };
    thorFocus.reset();
    thorFocus.subscribeRemeasure(() => {
      remeasures += 1;
    });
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
    lowerScroll.publish(0);
    thorFocus.reset();
    vi.useRealTimers();
  });

  it("scrolls the surface attached to the lower screen", () => {
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Surface active />
      </FloatingPanelPortalHostNameProvider>,
    );

    scrollOneFrame();

    expect(steps).toHaveLength(1);
    expect(steps[0]).toBeGreaterThan(0);
  });

  it("never attaches the same surface on the upper screen", () => {
    render(<Surface active />);
    scrollOneFrame();
    expect(steps).toEqual([]);
  });

  it("scrolls the sheet that opened over the page, and the page again after it closes", () => {
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Surface active />
        <Surface active={false} />
      </FloatingPanelPortalHostNameProvider>,
    );
    scrollOneFrame();
    expect(steps).toHaveLength(1);

    // The menu opened: its scroller attached last, so it is what the stick moves.
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Surface active />
        <Surface active />
      </FloatingPanelPortalHostNameProvider>,
    );
    scrollOneFrame();
    expect(steps).toHaveLength(2);

    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Surface active />
        <Surface active={false} />
      </FloatingPanelPortalHostNameProvider>,
    );
    scrollOneFrame();
    expect(steps).toHaveLength(3);
  });

  it("hides the ring where it is, without forgetting the row it was on", () => {
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Surface active />
      </FloatingPanelPortalHostNameProvider>,
    );
    registerRow("row-1", 120);
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot()).toMatchObject({ focusedId: "row-1", visible: true });

    scrollOneFrame();

    expect(thorFocus.getSnapshot()).toMatchObject({ focusedId: "row-1", visible: false });
  });

  it("measures every stop again when the stick is let go", () => {
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Surface active />
      </FloatingPanelPortalHostNameProvider>,
    );

    scrollOneFrame();
    expect(remeasures).toBe(0);

    // The release: the rows moved with the content and the rects the cursor holds are stale.
    act(() => {
      lowerScroll.publish(0);
    });

    expect(remeasures).toBe(1);
  });

  it("keeps scrolling a surface that cannot say which box it shows", () => {
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Surface active withViewport={false} />
      </FloatingPanelPortalHostNameProvider>,
    );

    scrollOneFrame();

    expect(steps).toHaveLength(1);
  });
});
