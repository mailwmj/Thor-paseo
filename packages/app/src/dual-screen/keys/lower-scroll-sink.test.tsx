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
      scrollBy: (deltaDp: number) => {
        steps.push(deltaDp);
        viewport = { ...viewport, offset: viewport.offset + deltaDp };
      },
      viewport: withViewport ? () => viewport : undefined,
      canScroll: () => true,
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

  it("moves one stop per push at either edge, but only scrolls between edges", () => {
    function BoundedSurface() {
      useLowerScrollSink(
        {
          scrollBy: (delta) => {
            viewport = { ...viewport, offset: Math.max(0, Math.min(100, viewport.offset + delta)) };
          },
          viewport: () => viewport,
          canScroll: (direction) =>
            direction === "up" ? viewport.offset > 0 : viewport.offset < 100,
        },
        true,
      );
      return null;
    }
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <BoundedSurface />
      </FloatingPanelPortalHostNameProvider>,
    );
    registerRow("row-1", 100);
    registerRow("row-2", 180);
    registerRow("row-3", 260);
    act(() => {
      thorFocus.move("down");
      thorFocus.move("down");
    });
    scrollOneFrame(-1);
    expect(thorFocus.getSnapshot().focusedId).toBe("row-1");
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(thorFocus.getSnapshot().focusedId).toBe("row-1");
    act(() => lowerScroll.publish(0));
    viewport.offset = 50;
    scrollOneFrame(-1);
    expect(viewport.offset).toBeLessThan(50);
    expect(thorFocus.getSnapshot().focusedId).toBe("row-1");
    act(() => lowerScroll.publish(0));
    viewport.offset = 100;
    scrollOneFrame(1);
    expect(thorFocus.getSnapshot().focusedId).toBe("row-2");
    act(() => lowerScroll.publish(0));
    scrollOneFrame(1);
    expect(thorFocus.getSnapshot().focusedId).toBe("row-3");
  });

  it("does not move after scrolling to an edge until the whole stick returns to rest", () => {
    function Bounded() {
      useLowerScrollSink(
        {
          canScroll: () => viewport.offset > 0,
          scrollBy: (delta) => {
            viewport = { ...viewport, offset: Math.max(0, viewport.offset + delta) };
          },
          viewport: () => viewport,
        },
        true,
      );
      return null;
    }
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Bounded />
      </FloatingPanelPortalHostNameProvider>,
    );
    registerRow("one", 100);
    registerRow("two", 180);
    registerRow("three", 260);
    act(() => {
      thorFocus.move("down");
      thorFocus.move("down");
      thorFocus.move("down");
    });
    viewport.offset = 5;
    scrollOneFrame(-1);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(viewport.offset).toBe(0);
    expect(thorFocus.getSnapshot().focusedId).toBe("three");
    act(() => {
      lowerScroll.publish(0, 1);
      lowerScroll.publish(-1, 1);
      vi.advanceTimersByTime(16);
    });
    expect(thorFocus.getSnapshot().focusedId).toBe("three");
    act(() => lowerScroll.publish(0, 0));
    scrollOneFrame(-1);
    expect(thorFocus.getSnapshot().focusedId).toBe("two");
    act(() => {
      vi.advanceTimersByTime(320);
      lowerScroll.publish(-1);
      vi.advanceTimersByTime(16);
    });
    expect(thorFocus.getSnapshot().focusedId).toBe("two");
  });

  it("captures the edge at the start of a gradual push and does not repeat when sinks change", () => {
    function Edge({ active }: { active: boolean }) {
      useLowerScrollSink(
        { canScroll: () => false, scrollBy: () => {}, viewport: () => viewport },
        active,
      );
      return null;
    }
    function screen(second: boolean) {
      return (
        <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
          <Edge active />
          <Edge active={second} />
        </FloatingPanelPortalHostNameProvider>
      );
    }
    render(screen(false));
    registerRow("one", 100);
    registerRow("two", 180);
    registerRow("three", 260);
    act(() => {
      thorFocus.move("down");
      thorFocus.move("down");
      thorFocus.move("down");
    });
    scrollOneFrame(-0.5);
    expect(thorFocus.getSnapshot().focusedId).toBe("three");
    scrollOneFrame(-1);
    expect(thorFocus.getSnapshot().focusedId).toBe("two");
    render(screen(true));
    scrollOneFrame(-1);
    expect(thorFocus.getSnapshot().focusedId).toBe("two");
  });

  it("does not rearm an unfinished push after approval pauses the driver", () => {
    function Edge() {
      useLowerScrollSink(
        { canScroll: () => false, scrollBy: () => {}, viewport: () => viewport },
        true,
      );
      return null;
    }
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Edge />
      </FloatingPanelPortalHostNameProvider>,
    );
    registerRow("one", 100);
    registerRow("two", 180);
    act(() => {
      thorFocus.move("down");
      thorFocus.move("down");
    });
    scrollOneFrame(-0.5);
    mocks.context = { ...FREE_SCREEN, approvalVisible: true };
    act(() => {
      vi.advanceTimersByTime(16);
    });
    mocks.context = FREE_SCREEN;
    scrollOneFrame(-1);
    expect(thorFocus.getSnapshot().focusedId).toBe("two");
  });

  it("moves to a pinned stop in another list group and reveals it", () => {
    const reveal = vi.fn();
    function Edge() {
      useLowerScrollSink(
        { canScroll: () => false, scrollBy: () => {}, viewport: () => viewport },
        true,
      );
      return null;
    }
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Edge />
      </FloatingPanelPortalHostNameProvider>,
    );
    act(() => {
      thorFocus.register("pinned", {
        group: "content",
        trapId: null,
        radius: 8,
        onActivate: () => {},
        onFocus: undefined,
        scrollIntoView: reveal,
      });
      thorFocus.setRect("pinned", { x: 40, y: 100, width: 400, height: 48 });
    });
    registerRow("other-group", 260);
    act(() => {
      thorFocus.move("down");
      thorFocus.move("down");
    });
    expect(thorFocus.getSnapshot().focusedId).toBe("other-group");
    reveal.mockClear();
    scrollOneFrame(-1);
    expect(thorFocus.getSnapshot().focusedId).toBe("pinned");
    expect(reveal).toHaveBeenCalledWith(expect.objectContaining({ y: 100 }));
  });

  it("preserves a real unrelated trap while the lower page scrolls", () => {
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Surface active />
      </FloatingPanelPortalHostNameProvider>,
    );
    act(() => {
      thorFocus.openTrap("settings");
      thorFocus.register("settings-a", {
        group: "content",
        trapId: "settings",
        radius: 8,
        onActivate: () => {},
        onFocus: undefined,
        scrollIntoView: undefined,
      });
      thorFocus.setRect("settings-a", { x: 40, y: 1000, width: 100, height: 48 });
      thorFocus.move("down");
    });
    expect(thorFocus.getSnapshot().focusedId).toBe("settings-a");
    mocks.context = { ...FREE_SCREEN, focusTrapActive: true };
    scrollOneFrame(-1);
    expect(steps).toHaveLength(1);
    expect(thorFocus.getSnapshot().focusedId).toBe("settings-a");
  });

  it("keeps focus and offset when bounds are unknown, and when the keyboard is open", () => {
    let bounds: boolean | "unknown" = "unknown";
    function SurfaceWithBounds() {
      useLowerScrollSink(
        {
          canScroll: () => bounds,
          scrollBy: () => {
            throw new Error("must not scroll");
          },
          viewport: () => viewport,
        },
        true,
      );
      return null;
    }
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <SurfaceWithBounds />
      </FloatingPanelPortalHostNameProvider>,
    );
    registerRow("one", 100);
    registerRow("two", 180);
    act(() => {
      thorFocus.move("down");
      thorFocus.move("down");
    });
    scrollOneFrame(-1);
    expect(thorFocus.getSnapshot().focusedId).toBe("two");
    act(() => lowerScroll.publish(0));
    bounds = false;
    mocks.context = { ...FREE_SCREEN, keyboardVisible: true };
    scrollOneFrame(-1);
    expect(thorFocus.getSnapshot().focusedId).toBe("two");
  });

  it("moves within the menu trap at its edge", () => {
    function Menu() {
      useLowerScrollSink(
        { scrollBy: () => {}, viewport: () => viewport, canScroll: () => false, trapId: "menu" },
        true,
      );
      return null;
    }
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Menu />
      </FloatingPanelPortalHostNameProvider>,
    );
    act(() => {
      thorFocus.openTrap("menu");
      for (const [id, y] of [
        ["one", 120],
        ["two", 200],
      ] as const) {
        thorFocus.register(id, {
          group: "content",
          trapId: "menu",
          radius: 8,
          onActivate: () => {},
          onFocus: undefined,
          scrollIntoView: undefined,
        });
        thorFocus.setRect(id, { x: 40, y, width: 400, height: 48 });
      }
      thorFocus.move("down");
      thorFocus.enterTrap("menu", "two");
    });
    expect(thorFocus.getSnapshot().focusedId).toBe("two");
    mocks.context = { ...FREE_SCREEN, focusTrapActive: true };
    scrollOneFrame(-1);
    expect(thorFocus.getSnapshot().focusedId).toBe("one");
  });

  it("does not move lower focus while an unrelated focus trap is active", () => {
    function EdgeSurface() {
      useLowerScrollSink(
        { scrollBy: () => {}, viewport: () => viewport, canScroll: () => false },
        true,
      );
      return null;
    }
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <EdgeSurface />
      </FloatingPanelPortalHostNameProvider>,
    );
    registerRow("row-1", 100);
    registerRow("row-2", 180);
    act(() => {
      thorFocus.move("down");
      thorFocus.move("down");
    });
    act(() => thorFocus.openTrap("settings"));
    mocks.context = { ...FREE_SCREEN, focusTrapActive: true };
    scrollOneFrame(-1);
    expect(thorFocus.getSnapshot().focusedId).toBe("row-2");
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

  it("keeps the ring visible on screen during stick scroll and tracks post-scroll stop positions", () => {
    const scrollEvents: string[] = [];
    const observedOffsets: number[] = [];
    const observedDeltas: number[] = [];
    const baseRowTops: Record<string, number> = { "row-1": 100, "row-2": 240 };

    const originalStickScrolled = thorFocus.stickScrolled;
    const stickSpy = vi.spyOn(thorFocus, "stickScrolled").mockImplementation((vp, deltaDp) => {
      scrollEvents.push(`stickScrolled:${vp?.offset ?? "null"}`);
      observedDeltas.push(deltaDp);
      if (vp) observedOffsets.push(vp.offset);
      originalStickScrolled(vp, deltaDp);
    });

    try {
      thorFocus.subscribeRemeasure(() => {
        for (const [id, initialTop] of Object.entries(baseRowTops)) {
          thorFocus.setRect(id, {
            x: 40,
            y: initialTop - viewport.offset,
            width: 400,
            height: 48,
          });
        }
      });

      function OrderedSurface() {
        useLowerScrollSink(
          {
            scrollBy: (deltaDp: number) => {
              steps.push(deltaDp);
              viewport = { ...viewport, offset: viewport.offset + deltaDp };
              scrollEvents.push(`scrollBy:${viewport.offset}`);
            },
            viewport: () => viewport,
            canScroll: () => true,
          },
          true,
        );
        return null;
      }

      render(
        <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
          <OrderedSurface />
        </FloatingPanelPortalHostNameProvider>,
      );
      registerRow("row-1", 100);
      registerRow("row-2", 240);
      act(() => thorFocus.move("down"));
      expect(thorFocus.getSnapshot()).toMatchObject({ focusedId: "row-1", visible: true });

      // Small scroll down while row-1 remains completely visible: keeps row-1 and ring visible.
      scrollOneFrame(1);
      expect(thorFocus.getSnapshot()).toMatchObject({ focusedId: "row-1", visible: true });
      expect(scrollEvents.slice(0, 2)).toEqual([
        `scrollBy:${observedOffsets[0]}`,
        `stickScrolled:${observedOffsets[0]}`,
      ]);

      expect(observedDeltas[0]).toBeGreaterThan(0);

      // Advance time until row-1 (base top 100) is pushed above viewport top (80); focus hands off
      // to row-2 while keeping the ring visible.
      act(() => {
        vi.advanceTimersByTime(160);
      });
      expect(thorFocus.getSnapshot()).toMatchObject({ focusedId: "row-2", visible: true });

      // Reversing stick upward passes a negative delta and keeps the ring visible.
      act(() => {
        lowerScroll.publish(-1);
        vi.advanceTimersByTime(16);
      });
      expect(observedDeltas.at(-1)).toBeLessThan(0);
      expect(thorFocus.getSnapshot().visible).toBe(true);
    } finally {
      stickSpy.mockRestore();
    }
  });

  it("remeasures during stick scroll frames and once more when the stick is let go", () => {
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Surface active />
      </FloatingPanelPortalHostNameProvider>,
    );

    scrollOneFrame();
    expect(remeasures).toBe(1);

    // The release: ensures any trailing decelerated frame also has fresh rects.
    act(() => {
      lowerScroll.publish(0);
    });

    expect(remeasures).toBe(2);
  });

  it("keeps scrolling and hides the ring on a surface that cannot say which box it shows", () => {
    render(
      <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
        <Surface active withViewport={false} />
      </FloatingPanelPortalHostNameProvider>,
    );
    registerRow("row-1", 120);
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot()).toMatchObject({ focusedId: "row-1", visible: true });

    scrollOneFrame();

    expect(steps).toHaveLength(1);
    expect(thorFocus.getSnapshot()).toMatchObject({ focusedId: null, visible: false });
  });
});
