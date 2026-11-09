import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { useThorFocusable } from "./thor-focus-scope";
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
  onFocus,
  radius,
  shape,
  initial,
  scrollIntoView,
  style,
  testID,
  children,
}: {
  focusId: string;
  onActivate?: () => void;
  onFocus?: () => void;
  /** The wrapped element's own corner radius; the ring grows it by 4. */
  radius?: number;
  /** `pill` for an element drawn as a pill: the ring takes the same full corners (card R1-04). */
  shape?: ThorFocusShape;
  /** The band's first stop (see `useThorFocusable`). */
  initial?: boolean;
  scrollIntoView?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}) {
  const focusable = useThorFocusable({
    id: focusId,
    onActivate,
    onFocus,
    radius,
    shape,
    initial,
    scrollIntoView,
  });
  return (
    <View ref={focusable.ref} onLayout={focusable.onLayout} style={style} testID={testID}>
      {children}
    </View>
  );
}
