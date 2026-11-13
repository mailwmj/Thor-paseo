/**
 * @vitest-environment jsdom
 */
import React from "react";
import { Text } from "react-native";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.stubGlobal("React", React);

import { SheetContentBridgeProvider, useSheetContentBridge } from "./sheet-content-bridge";

/** The probe reports the value it read; the module keeps it, so no test builds a prop inline. */
let captured: unknown = null;
function capture(value: unknown) {
  captured = value;
}

/**
 * THOR(ux-11): the seam a surface uses to wrap a sheet's content inside the portal. Nothing is
 * registered on a surface that has no use for it, and that has to stay a no-op.
 */
describe("SheetContentBridgeProvider", () => {
  function Probe() {
    capture(useSheetContentBridge());
    return <Text>content</Text>;
  }

  it("answers null when no surface registered a bridge", () => {
    captured = "unset";
    renderToStaticMarkup(<Probe />);

    expect(captured).toBeNull();
  });

  it("hands the registered bridge to the sheet", () => {
    const bridge = vi.fn((_active: boolean, node: React.ReactNode) => node);
    captured = null;
    renderToStaticMarkup(
      <SheetContentBridgeProvider bridge={bridge}>
        <Probe />
      </SheetContentBridgeProvider>,
    );

    expect(captured).toBe(bridge);
  });
});
