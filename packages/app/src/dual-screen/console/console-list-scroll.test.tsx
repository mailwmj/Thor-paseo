/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type {
  SidebarScrollNode,
  SidebarScrollViewport,
} from "@/components/sidebar/sidebar-row-focus";

import { useConsoleListScroll } from "./console-list-scroll";

/**
 * THOR(p2-33b): the lower "projects" list answers the right stick. jsdom lays nothing out and the
 * list is the row-focus sidebar underneath, so both halves it measures through are faked here: the
 * frame around the list (the box) and the list's own scroller (the offset).
 */
let list: ReturnType<typeof useConsoleListScroll> | null = null;

function List() {
  list = useConsoleListScroll();
  return null;
}

describe("one stick step through the projects list (card P2-33b)", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;
  let targets: number[] = [];

  /** The list's own scroller: 1000dp of projects in a 400dp frame. */
  const node: SidebarScrollNode = {
    scrollTo: ({ y }: { y: number }) => targets.push(y),
  };
  const frame: SidebarScrollViewport = {
    measureInWindow: (callback) => callback(0, 100, 0, 400),
  };

  beforeEach(() => {
    targets = [];
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container = null;
    list = null;
  });

  function laidOut() {
    act(() => {
      root?.render(<List />);
    });
    const handle = list;
    if (!handle) throw new Error("the list did not render");
    act(() => {
      handle.viewport.ref(frame);
      handle.scrollRegion.setNode(node);
      handle.scrollRegion.onContentSizeChange(0, 1000);
    });
    return handle;
  }

  it("stops counting at the content's end, so the first step back moves", () => {
    const handle = laidOut();

    for (let frameStep = 0; frameStep < 20; frameStep += 1) {
      act(() => {
        handle.scrollBy(40);
      });
    }

    // The last offset the panels can show is 1000 - 400; nothing above it was ever asked for.
    expect(Math.max(...targets)).toBe(600);

    act(() => {
      handle.scrollBy(-40);
    });

    expect(targets.at(-1)).toBe(560);
  });
});
