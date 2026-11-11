/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import type {
  SidebarScrollNode,
  SidebarScrollViewport,
} from "@/components/sidebar/sidebar-row-focus";
import { thorFocus } from "../focus/focus-store";
import { useConsoleListScroll } from "./console-list-scroll";

/**
 * The "项目" tab's scroller as far as the reveal is concerned: a viewport at window y = 100, 400
 * tall, and a `scrollTo` the test can read.
 */
function fakeScroller() {
  const scrolls: number[] = [];
  const node: SidebarScrollNode = {
    scrollTo: ({ y }) => {
      scrolls.push(y);
    },
  };
  const viewport: SidebarScrollViewport = {
    measureInWindow: (callback) => callback(0, 100, 300, 400),
  };
  return { node, viewport, scrolls };
}

type ListScroll = ReturnType<typeof useConsoleListScroll>;

let current: ListScroll | null = null;

function Harness() {
  current = useConsoleListScroll();
  return null;
}

function renderHook() {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<Harness />);
  });
  return { container, root };
}

describe("useConsoleListScroll", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    current = null;
    const rendered = renderHook();
    container = rendered.container;
    root = rendered.root;
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
    current = null;
  });

  it("leaves a row that is already whole in the viewport where it is", () => {
    const { node, viewport, scrolls } = fakeScroller();
    act(() => {
      current?.viewport.ref(viewport);
      current?.scrollRegion.setNode(node);
    });

    act(() => {
      current?.reveal({ y: 200, height: 40 });
    });

    expect(scrolls).toEqual([]);
  });

  it("scrolls a row below the fold up to the lower margin", () => {
    const { node, viewport, scrolls } = fakeScroller();
    act(() => {
      current?.viewport.ref(viewport);
      current?.scrollRegion.setNode(node);
    });

    // The viewport runs window y 100…500, so a row at 600 is past the fold; its bottom comes up to
    // the fold minus the 16dp margin: 0 + (600 + 40 - 100) - (400 - 16).
    act(() => {
      current?.reveal({ y: 600, height: 40 });
    });

    expect(scrolls).toEqual([156]);
  });

  it("scrolls back up to a row above the fold, from where the list is now", () => {
    const { node, viewport, scrolls } = fakeScroller();
    act(() => {
      current?.viewport.ref(viewport);
      current?.scrollRegion.setNode(node);
      current?.scrollRegion.onScroll({ nativeEvent: { contentOffset: { y: 300 } } });
    });

    // A row above the viewport aligns its top with the margin above it, from the offset the list
    // is scrolled to: 300 + (60 - 100) - 16.
    act(() => {
      current?.reveal({ y: 60, height: 40 });
    });

    expect(scrolls).toEqual([244]);
  });

  it("never scrolls past the top of the list", () => {
    const { node, viewport, scrolls } = fakeScroller();
    act(() => {
      current?.viewport.ref(viewport);
      current?.scrollRegion.setNode(node);
    });

    act(() => {
      current?.reveal({ y: 0, height: 40 });
    });

    expect(scrolls).toEqual([0]);
  });

  it("records the offset it scrolled to, so a second press does not scroll twice", () => {
    const { node, viewport, scrolls } = fakeScroller();
    act(() => {
      current?.viewport.ref(viewport);
      current?.scrollRegion.setNode(node);
    });
    act(() => {
      current?.reveal({ y: 600, height: 40 });
    });

    // The same row once the viewport has moved with it: bottom at the fold's lower limit.
    act(() => {
      current?.reveal({ y: 444, height: 40 });
    });

    expect(scrolls).toEqual([156]);
  });

  it("asks the cursor to measure again when the list's content changes size", () => {
    const { node, viewport } = fakeScroller();
    const remeasure = vi.spyOn(thorFocus, "remeasure");
    const measure = vi.spyOn(viewport, "measureInWindow");
    try {
      act(() => {
        current?.viewport.ref(viewport);
        current?.scrollRegion.setNode(node);
      });
      measure.mockClear();

      // A project collapsed under the ring: the rows moved without a press.
      act(() => {
        current?.scrollRegion.onContentSizeChange();
      });

      expect(measure).toHaveBeenCalled();
      expect(remeasure).toHaveBeenCalledTimes(1);
    } finally {
      remeasure.mockRestore();
      measure.mockRestore();
    }
  });

  it("does nothing before the list has handed over its scroller", () => {
    expect(current).not.toBeNull();
    expect(() => current?.reveal({ y: 600, height: 40 })).not.toThrow();
  });
});
