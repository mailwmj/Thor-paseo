/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

afterEach(() => cleanup());

const surface = vi.hoisted(() => ({ portalHostName: "content-floating-panels" }));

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

  it("leaves a wide surface with the default portal host on the popover", () => {
    surface.portalHostName = "content-floating-panels";
    renderMenu("popover");
    expect(screen.getByTestId("menu-presentation").textContent).toBe("popover");
  });
});
