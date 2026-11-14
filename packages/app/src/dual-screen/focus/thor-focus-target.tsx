import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { useThorFocusable } from "./thor-focus-scope";
import type { ThorFocusRect } from "./focus-geometry";
import type { ThorFocusShape } from "./focus-store";

/**
 * THOR(ux-v2): one element the lower screen's cursor can stand on (card S-12).
 *
 * The ring itself is drawn by the scope's overlay layer, so this only registers geometry and runs
 * the element's action on A. It is also what the upstream cards receive through their `focusSlot`
 * prop: the cards own their own buttons and layouts, and this wraps a node they already draw
 * without asking those files to import anything from `dual-screen/`.
 */
export function ThorFocusTarget({
  focusId,
  onActivate,
  onOpenOnTop,
  onFocus,
  radius,
  shape,
  initial,
  preferred,
  disabled,
  enabled,
  ringLayer,
  scrollIntoView,
  style,
  testID,
  children,
}: {
  focusId: string;
  onActivate?: () => void;
  /** The wrapped element's own "open on top", for Y (P2-30). */
  onOpenOnTop?: () => void;
  onFocus?: () => void;
  /** The wrapped element's own corner radius; the ring grows it by 4. */
  radius?: number;
  /** `pill` for an element drawn as a pill: the ring takes the same full corners (card R1-04). */
  shape?: ThorFocusShape;
  /** The band's first stop (see `useThorFocusable`). */
  initial?: boolean;
  /** Wins a tie in a move, for an action that shares its row (see `useThorFocusable`). */
  preferred?: boolean;
  /** Not a cursor stop at all (see `useThorFocusable`). */
  disabled?: boolean;
  /** Never a stop (see `useThorFocusable`), for a target that is only reachable some of the time. */
  enabled?: boolean;
  /** The ring layer that draws this element's ring (see `useThorFocusable`). */
  ringLayer?: string | null;
  scrollIntoView?: (rect: ThorFocusRect) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}) {
  const focusable = useThorFocusable({
    id: focusId,
    onActivate,
    onOpenOnTop,
    onFocus,
    radius,
    shape,
    initial,
    preferred,
    disabled,
    enabled,
    ringLayer,
    scrollIntoView,
  });
  return (
    <View ref={focusable.ref} onLayout={focusable.onLayout} style={style} testID={testID}>
      {children}
    </View>
  );
}
