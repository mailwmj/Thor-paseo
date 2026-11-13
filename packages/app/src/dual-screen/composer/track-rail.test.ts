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

  it("reserves the filled height for one row of pills", () => {
    const { result } = renderHook(() => useTrackRail());
    act(() => result.current.reportTrackContentHeight(32));
    expect(result.current.railHeight).toBe(THOR_BOTTOM.trackRailHeightFilled);
  });

  it("leaves the pill row's clearance towards the content above it (card R2-04)", () => {
    const { result } = renderHook(() => useTrackRail());
    act(() => result.current.reportTrackContentHeight(32));
    // The rail's own bar hangs the pills `trackRailClearance` above its bottom edge, so the box has
    // to be that much taller than the pills on top as well: the content ends above the pills, not on
    // their upper edge.
    expect(result.current.railHeight - 32).toBe(2 * THOR_BOTTOM.trackRailClearance);
  });

  it("grows with a taller pill row instead of clipping it", () => {
    const { result } = renderHook(() => useTrackRail());
    act(() => result.current.reportTrackContentHeight(64));
    expect(result.current.railHeight).toBe(64 + 2 * THOR_BOTTOM.trackRailClearance);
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
