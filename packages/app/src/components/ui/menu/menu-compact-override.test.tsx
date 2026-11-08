/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

afterEach(() => cleanup());
const layout = vi.hoisted(() => ({ compact: false }));
vi.mock("@/constants/layout", () => ({
  useIsCompactFormFactor: () => layout.compact,
}));

import { MenuRoot, useMenuContext } from "./index";

function PresentationProbe() {
  const { presentation } = useMenuContext("PresentationProbe");
  return <Text testID="menu-presentation">{presentation}</Text>;
}

function renderMenu(isCompactLayout?: boolean) {
  return render(
    <MenuRoot compactMode="sheet" defaultOpen isCompactLayout={isCompactLayout}>
      <PresentationProbe />
    </MenuRoot>,
  );
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  layout.compact = false;
});

describe("menu compact override", () => {
  it("opens the sheet on a surface that is compact even when the window is wide", () => {
    renderMenu(true);
    expect(screen.getByTestId("menu-presentation").textContent).toBe("sheet");
  });

  it("keeps the popover on a surface that is wide", () => {
    layout.compact = true;
    renderMenu(false);
    expect(screen.getByTestId("menu-presentation").textContent).toBe("popover");
  });

  it("falls back to the window form factor without an override", () => {
    renderMenu();
    expect(screen.getByTestId("menu-presentation").textContent).toBe("popover");
  });
});
