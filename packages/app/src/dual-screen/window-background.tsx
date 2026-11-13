import { useEffect } from "react";
import { withUnistyles } from "react-native-unistyles";
import { setBottomWindowBackground } from "./native";

/**
 * The lower screen's window background, kept equal to the theme's surface.
 *
 * The window is a `Presentation`: its decor colour comes from the activity theme, and `AppTheme` is
 * `DayNight`, so it follows the *system* while the app's own theme is chosen in the app. Whatever
 * the React tree has not painted — a frame while the surface is rebuilt, the window before its first
 * mount — showed the system's colour, a white band under the composer with a light system and a dark
 * theme. The tree paints its own surface too (`bottom-screen-root.tsx`); this covers the rest.
 *
 * `withUnistyles` gives the colour to this component as a prop, so only it re-renders when the theme
 * changes (`docs/unistyles.md`: `useUnistyles()` is not an option).
 */
function WindowBackground({ color }: { color: string }) {
  useEffect(() => {
    setBottomWindowBackground(color);
  }, [color]);
  return null;
}

export const BottomWindowBackground = withUnistyles(WindowBackground, (theme) => ({
  color: theme.colors.surface0,
}));
