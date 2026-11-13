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

/**
 * THOR(ux-11): what the cursor's reveal needs from a list's own scroller (card 2, the limit B and C
 * left: a ring that walked past the fold stayed on a row nobody could see).
 *
 * The list keeps its own `ScrollView`; a surface hands in this region and the list attaches it, so
 * nothing here knows which scroller it is — the sidebar's own screens pass nothing. The box the row
 * has to fit into is measured by the surface's own frame, not by the scroller: the list's scroller
 * is a nestable one (a gesture-handler wrapper), and what it hands back for measuring is not the
 * viewport.
 */
export interface SidebarScrollNode {
  scrollTo(options: { y: number; animated?: boolean }): void;
}

type MeasureCallback = (x: number, y: number, width: number, height: number) => void;

/** What a surface measures: its own frame around the list, which is the box the row must fit in. */
export interface SidebarScrollViewport {
  measureInWindow(callback: MeasureCallback): void;
}

/** The one number a reveal needs from a scroll event; a real `NativeScrollEvent` carries more. */
export interface SidebarScrollOffset {
  nativeEvent: { contentOffset: { y: number } };
}

/** A surface's reveal, attached to the list's scroller. */
export interface SidebarScrollRegion {
  /** Callback ref rather than an object ref: the list passes it to whichever scroller it drew. */
  setNode: (node: SidebarScrollNode | null) => void;
  onLayout: () => void;
  onScroll: (event: SidebarScrollOffset) => void;
  /**
   * The rows moved without a press: a project collapsed or expanded under the cursor. The surface
   * re-measures its viewport and asks the cursor's stops to measure again, so the ring is drawn
   * where the focused row is now rather than where it was. THOR(p2-33b): the height is the
   * content's, which is what a stick step is clamped against.
   */
  onContentSizeChange: (width: number, height: number) => void;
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
