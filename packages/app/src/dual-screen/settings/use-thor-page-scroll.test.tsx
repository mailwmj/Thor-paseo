/**
 * @vitest-environment jsdom
 */
import React from "react";
import { render, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ScrollView } from "react-native";
import type { KeyboardAwareScrollViewRef } from "react-native-keyboard-controller";
import {
  FocusScrollRegionProvider,
  useFocusScrollRegion,
} from "@/components/ui/focus-scroll-region";
import { __setThorDualActiveForTest } from "@/dual-top-clean";
import {
  adaptThorPageScrollTarget,
  useThorPageScroll,
  type ThorPageScrollBinding,
} from "./use-thor-page-scroll";

describe("adaptThorPageScrollTarget", () => {
  it("returns null for null input and KeyboardAwareScrollView's unattached fallback handle", () => {
    expect(adaptThorPageScrollTarget(null)).toBeNull();

    const fallbackHandle = {
      assureFocusedInputVisible: vi.fn(),
    } as unknown as KeyboardAwareScrollViewRef;
    expect(adaptThorPageScrollTarget(fallbackHandle)).toBeNull();
  });

  it("preserves ScrollView and attached KeyboardAwareScrollView refs that expose getNativeScrollRef and scrollTo", () => {
    const attached = {
      assureFocusedInputVisible: vi.fn(),
      scrollTo: vi.fn(),
      getNativeScrollRef: vi.fn(() => ({ measureInWindow: vi.fn() })),
    } as unknown as KeyboardAwareScrollViewRef;

    expect(adaptThorPageScrollTarget(attached)).toBe(attached as unknown as ScrollView);
  });

  it("wraps scroll hosts exposing scrollTo and measureInWindow directly without getNativeScrollRef", () => {
    const scrollTo = vi.fn();
    const measureInWindow = vi.fn();
    const bareHost = { scrollTo, measureInWindow } as unknown as ScrollView;

    const adapted = adaptThorPageScrollTarget(bareHost);
    expect(adapted).not.toBeNull();
    expect(adapted?.getNativeScrollRef()).toBe(bareHost);
    adapted?.scrollTo({ y: 42, animated: false });
    expect(scrollTo).toHaveBeenCalledWith({ y: 42, animated: false });
  });
});

describe("useThorPageScroll", () => {
  afterEach(() => {
    cleanup();
    __setThorDualActiveForTest(null);
  });

  it("returns null when dual mode is inactive or outside a FocusScrollRegionProvider", () => {
    let seen: ThorPageScrollBinding | null = {
      ref: () => {},
      scrollProps: {},
    };

    function Probe() {
      seen = useThorPageScroll();
      return null;
    }

    __setThorDualActiveForTest(false);
    render(
      <FocusScrollRegionProvider>
        <Probe />
      </FocusScrollRegionProvider>,
    );
    expect(seen).toBeNull();
    cleanup();

    __setThorDualActiveForTest(true);
    seen = { ref: () => {}, scrollProps: {} };
    render(<Probe />);
    expect(seen).toBeNull();
  });

  it("publishes useFocusScroll region when dual mode is active inside FocusScrollRegionProvider and avoids crashing on fallback ref", () => {
    __setThorDualActiveForTest(true);
    const captured: {
      binding: ThorPageScrollBinding | null;
      regionRef: ReturnType<typeof useFocusScrollRegion>;
    } = {
      binding: null,
      regionRef: null,
    };

    function RegionProbe() {
      captured.regionRef = useFocusScrollRegion();
      captured.binding = useThorPageScroll();
      return null;
    }

    render(
      <FocusScrollRegionProvider>
        <RegionProbe />
      </FocusScrollRegionProvider>,
    );

    expect(captured.binding).not.toBeNull();
    expect(typeof captured.binding!.ref).toBe("function");
    expect(typeof captured.binding!.scrollProps.onLayout).toBe("function");
    expect(typeof captured.binding!.scrollProps.onScroll).toBe("function");
    expect(typeof captured.binding!.scrollProps.onContentSizeChange).toBe("function");
    expect(typeof captured.regionRef?.current?.reveal).toBe("function");

    // Passing KeyboardAwareScrollView's unattached fallback handle before inner ScrollView mounts must not throw on layout.
    captured.binding!.ref({
      assureFocusedInputVisible: vi.fn(),
    } as unknown as KeyboardAwareScrollViewRef);
    expect(() =>
      captured.binding!.scrollProps.onLayout?.({
        nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 300 } },
      } as never),
    ).not.toThrow();

    // Once the inner ScrollView attaches, reveal drives scrollTo using viewport measured via getNativeScrollRef.
    const scrollTo = vi.fn();
    captured.binding!.ref({
      assureFocusedInputVisible: vi.fn(),
      scrollTo,
      getNativeScrollRef: () => ({
        measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) =>
          cb(0, 80, 320, 300),
      }),
    } as unknown as KeyboardAwareScrollViewRef);
    captured.binding!.scrollProps.onLayout?.({
      nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 300 } },
    } as never);
    captured.regionRef!.current!.reveal({ y: 520, height: 40 });
    expect(scrollTo).toHaveBeenCalledWith({ y: 196, animated: false });
  });
});
