import type { ComponentProps, RefObject } from "react";
import type { LayoutChangeEvent, View } from "react-native";
import { MenuTrigger, useMenuContext } from "@/components/ui/menu";

/**
 * THOR(ux-11): the sidebar is shared with the upper screen, which has no pad cursor, and the lower
 * screen's "项目" tab draws the same list and needs one cursor stop per row, per "+" and per "⋮".
 *
 * A surface hands the rows its own registration hook; without one every row, "+" and "⋮" calls a
 * no-op and the upper screen behaves exactly as before. The sidebar imports nothing from
 * `@/dual-screen` — the hook arrives as a prop, and this file only names the shape both sides agree
 * on.
 */

/** What an element needs to take part in the cursor: its view, its layout, and whether it is here. */
export interface SidebarRowFocus {
  ref: RefObject<View | null>;
  onLayout: (event: LayoutChangeEvent) => void;
  /** The cursor is on this element. The ring is drawn by the surface's own layer. */
  focused: boolean;
}

export interface SidebarRowFocusInput {
  /** Stable element identity, namespaced by the row (see `sidebarRowFocusId`). */
  id: string;
  /** What A runs: the row's press, the "+"'s new agent, the "⋮"'s menu. */
  onActivate: () => void;
  /** The element's own corner radius; the ring grows it by the surface's own offset. */
  radius?: number;
}

export type SidebarRowFocusHook = (input: SidebarRowFocusInput) => SidebarRowFocus;

const INERT_ROW_FOCUS: SidebarRowFocus = {
  ref: { current: null },
  onLayout: () => {},
  focused: false,
};

/** The upper sidebar's row focus: nothing to register, nothing to draw. */
function useNoRowFocus(_input: SidebarRowFocusInput): SidebarRowFocus {
  return INERT_ROW_FOCUS;
}

/**
 * One call either way, so a row's hook order never depends on which surface drew it. The surface
 * decides how the ids are namespaced: two RN roots can hold a row for the same workspace.
 */
export function useSidebarRowFocus(
  hook: SidebarRowFocusHook | undefined,
  input: SidebarRowFocusInput,
): SidebarRowFocus {
  const register = hook ?? useNoRowFocus;
  return register(input);
}

/** The ids a surface's hook receives. Prefixing happens on the surface's side. */
export const sidebarRowFocusId = {
  projectRow: (projectViewKey: string) => `project-row:${projectViewKey}`,
  projectNewWorkspace: (projectViewKey: string) => `project-new-workspace:${projectViewKey}`,
  projectMenu: (projectViewKey: string) => `project-menu:${projectViewKey}`,
  workspaceRow: (workspaceKey: string) => `workspace-row:${workspaceKey}`,
  workspaceMenu: (workspaceKey: string) => `workspace-menu:${workspaceKey}`,
} as const;

/**
 * A menu trigger the cursor can also open. The press path is the menu's own; A runs the same
 * `setOpen`, so the two ways in cannot drift.
 */
export function SidebarMenuTrigger({
  useRowFocus,
  focusId,
  ...triggerProps
}: ComponentProps<typeof MenuTrigger> & {
  useRowFocus?: SidebarRowFocusHook;
  /** Absent on a surface with no cursor; the trigger then registers nothing. */
  focusId?: string;
}) {
  const { setOpen } = useMenuContext("SidebarMenuTrigger");
  const focus = useSidebarRowFocus(useRowFocus, {
    id: focusId ?? "menu-trigger",
    onActivate: () => setOpen(true),
    radius: 8,
  });
  return <MenuTrigger {...triggerProps} ref={focus.ref} onLayout={focus.onLayout} />;
}
