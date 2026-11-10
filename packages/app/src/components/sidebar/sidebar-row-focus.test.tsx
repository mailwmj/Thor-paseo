/**
 * @vitest-environment jsdom
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import { act } from "react";
import { Text } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MenuRoot } from "@/components/ui/menu";
import {
  SidebarMenuTrigger,
  sidebarRowFocusId,
  useSidebarRowFocus,
  type SidebarRowFocus,
  type SidebarRowFocusHook,
  type SidebarRowFocusInput,
} from "./sidebar-row-focus";

beforeEach(() => vi.stubGlobal("React", React));

const INERT_SHAPE: SidebarRowFocus = { ref: { current: null }, onLayout: () => {}, focused: false };

const ROW_INPUT: SidebarRowFocusInput = {
  id: sidebarRowFocusId.workspaceRow("srv:ws"),
  onActivate: () => {},
};

const ROW_INPUT_WITH_RADIUS: SidebarRowFocusInput = {
  id: sidebarRowFocusId.workspaceRow("srv:ws"),
  onActivate: () => {},
  radius: 8,
};

/** A row that uses the shared hook exactly as a sidebar row does. */
function Row({ hook, input }: { hook?: SidebarRowFocusHook; input: SidebarRowFocusInput }) {
  const { focused } = useSidebarRowFocus(hook, input);
  return <Text>{focused ? "focused" : "row"}</Text>;
}

describe("useSidebarRowFocus", () => {
  it("registers nothing when the surface has no cursor", () => {
    // The upper sidebar passes no hook; the rows still call one, and it answers the inert shape.
    render(<Row input={ROW_INPUT} />);
    expect(screen.getByText("row")).not.toBeNull();
  });

  it("hands the surface the element's identity and its action", () => {
    const register = vi.fn<SidebarRowFocusHook>(() => INERT_SHAPE);
    render(<Row hook={register} input={ROW_INPUT_WITH_RADIUS} />);

    expect(register).toHaveBeenCalledWith({
      id: "workspace-row:srv:ws",
      onActivate: ROW_INPUT_WITH_RADIUS.onActivate,
      radius: 8,
    });
  });

  it("names every stop of a row, so two rows cannot share one", () => {
    expect(sidebarRowFocusId.workspaceRow("srv:ws")).not.toBe(
      sidebarRowFocusId.workspaceMenu("srv:ws"),
    );
    expect(sidebarRowFocusId.workspaceRow("srv:a")).not.toBe(
      sidebarRowFocusId.workspaceRow("srv:b"),
    );
  });
});

/** What the surface's cursor kept: the action A runs. Module scope, so the prop stays stable. */
let capturedActivate: (() => void) | null = null;
const captureActivate: SidebarRowFocusHook = (input) => {
  capturedActivate = input.onActivate;
  return INERT_SHAPE;
};

describe("SidebarMenuTrigger", () => {
  it("opens the menu on A, the same way its own press does", () => {
    render(
      <MenuRoot>
        <SidebarMenuTrigger
          accessibilityLabel="Workspace actions"
          useRowFocus={captureActivate}
          focusId="workspace-menu:srv:ws"
        >
          <Text>menu</Text>
        </SidebarMenuTrigger>
      </MenuRoot>,
    );

    // The trigger reports its open state; A has to flip it exactly like a press does.
    const trigger = screen.getByLabelText("Workspace actions");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    act(() => capturedActivate?.());
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });
});
