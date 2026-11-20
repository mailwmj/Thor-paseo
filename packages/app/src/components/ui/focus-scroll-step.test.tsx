/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LayoutChangeEvent, ScrollView } from "react-native";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useFocusScroll } from "./focus-scroll";

/**
 * THOR(p2-33b): the region's side of one stick step. The arithmetic is `focus-scroll.test.ts`'s
 * subject; this is the wiring — which numbers a step reads, and what happens to them at the end of
 * the content.
 */
let region: ReturnType<typeof useFocusScroll> | null = null;

function Region() {
  region = useFocusScroll();
  return null;
}

/** jsdom lays nothing out and scrolls nothing, so the region's own scroll view is handed in. */
function fakeScrollView(height: number) {
  const targets: number[] = [];
  return {
    view: {
      scrollTo: ({ y }: { y: number }) => targets.push(y),
      getNativeScrollRef: () => ({
        measureInWindow: (callback: (x: number, y: number, w: number, h: number) => void) =>
          callback(0, 100, 0, height),
      }),
    } as unknown as ScrollView,
    targets,
  };
}

describe("one stick step through the cursor's region (card P2-33b)", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container = null;
    region = null;
  });

  /** A 400dp box showing 1000dp of content, laid out and scrolled to its top. */
  function laidOut(box: { view: ScrollView; targets: number[] }) {
    act(() => {
      root?.render(<Region />);
    });
    const scroll = region;
    if (!scroll) throw new Error("the region did not render");
    scroll.scrollRef.current = box.view;
    act(() => {
      // The box's own layout pass: jsdom has none, so the event is what the hook would have got.
      scroll.scrollProps.onLayout?.({} as unknown as LayoutChangeEvent);
      scroll.scrollProps.onContentSizeChange?.(0, 1000);
    });
    return scroll;
  }

  it("stops counting at the content's end, so the first step back moves", () => {
    const box = fakeScrollView(400);
    const scroll = laidOut(box);

    for (let frame = 0; frame < 20; frame += 1) {
      act(() => {
        scroll.scrollBy(40);
      });
    }

    // The last offset the content can show is 1000 - 400; nothing above it was ever asked for.
    expect(Math.max(...box.targets)).toBe(600);
    expect(box.targets.every((target) => target <= 600)).toBe(true);

    act(() => {
      scroll.scrollBy(-40);
    });

    expect(box.targets.at(-1)).toBe(560);
  });

  it("leaves the offset alone until the content's height is known", () => {
    const box = fakeScrollView(400);
    act(() => {
      root?.render(<Region />);
    });
    const scroll = region;
    if (!scroll) throw new Error("the region did not render");
    scroll.scrollRef.current = box.view;
    act(() => {
      scroll.scrollProps.onLayout?.({} as unknown as LayoutChangeEvent);
    });

    // No content-size event yet: scrolling waits until the bounds are known.
    act(() => {
      scroll.scrollBy(40);
      scroll.scrollBy(40);
    });

    expect(box.targets).toEqual([]);
    expect(scroll.canScroll("down")).toBe("unknown");
    expect(scroll.viewport().offset).toBe(0);
  });
});
