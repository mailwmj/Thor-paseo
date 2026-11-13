/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

afterEach(() => cleanup());

const surface = vi.hoisted(() => ({ portalHostName: "content-floating-panels", lower: false }));

// The lower surface is native: it is the second RN root of the Activity, which is why its menus
// cannot use a `Modal` (that presents on the upper display).
vi.mock("@/constants/platform", () => ({ isNative: true, isWeb: false }));
vi.mock("@/constants/layout", () => ({ useIsCompactFormFactor: () => false }));
vi.mock("@/components/ui/floating-panel-portal", async () => {
  const actual = await vi.importActual<typeof import("@/components/ui/floating-panel-portal")>(
    "@/components/ui/floating-panel-portal",
  );
  return {
    ...actual,
    useFloatingPanelPortalHostName: () => surface.portalHostName,
    useFloatingPanelLowerSurface: () => surface.lower,
  };
});

import { BOTTOM_SURFACE_PORTAL_HOST } from "@/components/ui/floating-panel-portal";
import { MenuRoot, useMenuContext } from "./index";

function PresentationProbe() {
  const { presentation } = useMenuContext("PresentationProbe");
  return <Text testID="menu-presentation">{presentation}</Text>;
}

function renderMenu(compactMode: "popover" | "sheet") {
  return render(
    <MenuRoot compactMode={compactMode} defaultOpen>
      <PresentationProbe />
    </MenuRoot>,
  );
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  surface.portalHostName = BOTTOM_SURFACE_PORTAL_HOST;
  surface.lower = true;
});

describe("menu on the lower surface", () => {
  it("sheets a dropdown that asks for a popover, so nothing opens a Modal there", () => {
    renderMenu("popover");
    expect(screen.getByTestId("menu-presentation").textContent).toBe("sheet");
  });

  it("keeps the sheet every other compact menu already uses", () => {
    renderMenu("sheet");
    expect(screen.getByTestId("menu-presentation").textContent).toBe("sheet");
  });

  it("sheets on the lower surface even when that surface renamed its portal host", () => {
    // `screens/workspace` registers a host of its own inside whichever surface renders it. The
    // surface, not the host name, decides the presentation (R2-02).
    surface.portalHostName = "workspace-floating-panels:server:workspace";
    renderMenu("popover");
    expect(screen.getByTestId("menu-presentation").textContent).toBe("sheet");
  });
});

describe("menu on the upper surface", () => {
  it("keeps the popover, whatever portal host that screen registered", () => {
    surface.lower = false;
    renderMenu("popover");
    expect(screen.getByTestId("menu-presentation").textContent).toBe("popover");
  });

  it("pops over even when the upper screen owns a named portal host", () => {
    // The upper screen has its own floating-panel host (F-04) — the round-2 regression this card
    // came from was a menu reading "not the default host" as "lower surface".
    surface.lower = false;
    surface.portalHostName = "workspace-floating-panels:server:workspace";
    renderMenu("popover");
    expect(screen.getByTestId("menu-presentation").textContent).toBe("popover");
  });
});
