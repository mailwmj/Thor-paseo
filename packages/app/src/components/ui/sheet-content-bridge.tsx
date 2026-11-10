import { createContext, useContext, type ReactNode } from "react";

/**
 * THOR(ux-11): how a surface wraps a sheet's content as it renders on the far side of the portal.
 *
 * `@gorhom/portal` is not a React portal: it stores the element and lets a host elsewhere render
 * it, so context resolves at the *host's* position. `IsolatedBottomSheetModal`'s `contextBridge`
 * already carries a caller's own providers across for that reason; this is the same idea one layer
 * up, for the content a shared surface (the menu engine) renders there on the caller's behalf.
 *
 * The lower screen registers one, because its menu sheets join that screen's gamepad cursor: the
 * content has to come back wrapped in a focus trap, and the rows inside it wrapped for the ring.
 * On every other surface nothing is registered and the content is drawn exactly as it was.
 *
 * `active` is whether the sheet is on screen. A bridge that holds a trap for a whole screen needs
 * it: a trap that stayed open would own every press.
 */
export type SheetContentBridge = (active: boolean, node: ReactNode) => ReactNode;

const SheetContentBridgeContext = createContext<SheetContentBridge | null>(null);

export function SheetContentBridgeProvider({
  bridge,
  children,
}: {
  bridge: SheetContentBridge | null;
  children: ReactNode;
}): ReactNode {
  return (
    <SheetContentBridgeContext.Provider value={bridge}>
      {children}
    </SheetContentBridgeContext.Provider>
  );
}

/** The registered wrapper, or `null` for "draw the content as it is". */
export function useSheetContentBridge(): SheetContentBridge | null {
  return useContext(SheetContentBridgeContext);
}
