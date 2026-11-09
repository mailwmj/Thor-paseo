import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { useThorFocusable } from "./thor-focus-scope";

/**
 * THOR(ux-v2): one element the lower screen's cursor can stand on (card S-12).
 *
 * The ring itself is drawn by the root scope's overlay, so this only registers geometry and runs
 * the element's action on A. It is also what the upstream cards receive through their `focusSlot`
 * prop: the cards own their own buttons and layouts, and this wraps a node they already draw
 * without asking those files to import anything from `dual-screen/`.
 *
 * `focusedStyle` exists for elements that cannot be reached by the overlay — a sheet presented above
 * the lower screen's own view tree draws its focus itself.
 */
export function ThorFocusTarget({
  focusId,
  onActivate,
  onFocus,
  radius,
  initial,
  scrollIntoView,
  focusedStyle,
  style,
  testID,
  children,
}: {
  focusId: string;
  onActivate?: () => void;
  onFocus?: () => void;
  /** The wrapped element's own corner radius; the ring grows it by 4. */
  radius?: number;
  /** The band's first stop (see `useThorFocusable`). */
  initial?: boolean;
  scrollIntoView?: () => void;
  focusedStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}) {
  const focusable = useThorFocusable({
    id: focusId,
    onActivate,
    onFocus,
    radius,
    initial,
    scrollIntoView,
  });
  return (
    <View
      ref={focusable.ref}
      onLayout={focusable.onLayout}
      style={[style, focusable.focused ? focusedStyle : null]}
      testID={testID}
    >
      {children}
    </View>
  );
}
