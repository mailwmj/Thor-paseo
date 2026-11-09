/** @vitest-environment jsdom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { THOR_BOTTOM } from "../shared/thor-ui";
import { useTrackRail } from "./track-rail";

describe("useTrackRail", () => {
  it("takes no space before anything has reported pills", () => {
    const { result } = renderHook(() => useTrackRail());
    expect(result.current.railHeight).toBe(0);
  });

  it("reserves the filled height once the rail holds a pill", () => {
    const { result } = renderHook(() => useTrackRail());
    act(() => result.current.reportTrackContentHeight(32));
    expect(result.current.railHeight).toBe(THOR_BOTTOM.trackRailHeightFilled);
  });

  it("collapses again when the last pill goes away", () => {
    const { result } = renderHook(() => useTrackRail());
    act(() => result.current.reportTrackContentHeight(32));
    // An empty pill row measures 0, which is the only signal that no pill is on screen.
    act(() => result.current.reportTrackContentHeight(0));
    expect(result.current.railHeight).toBe(0);
  });

  it("keeps the reporter stable so the bar's layout effect does not re-run on every render", () => {
    const { result, rerender } = renderHook(() => useTrackRail());
    const first = result.current.reportTrackContentHeight;
    rerender();
    expect(result.current.reportTrackContentHeight).toBe(first);
  });
});
