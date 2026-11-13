import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { ArrowLeft } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { PressHighlight } from "@/components/ui/press-highlight";
import { ThorFocusTarget } from "../focus/thor-focus-target";
import type { ThorFocusShape } from "../focus/focus-store";
import { THOR_BOTTOM, thorBottomType } from "../shared/thor-ui";

/** The cursor id of a subpage's back button; the page's own stops sort below it. */
export function pageBackFocusId(page: string): string {
  return `console-more-back-focus-${page}`;
}

/** The cursor id of the one control the header's trailing slot may hold. */
export function pageTrailingFocusId(page: string): string {
  return `console-more-trailing-focus-${page}`;
}

/** `theme.borderRadius.lg`; a stylesheet value cannot be read outside one. */
const HEADER_FOCUS_RADIUS = 8;

/**
 * The one page header every lower-screen subpage shares (UX-v2 card T-02).
 *
 * Before this, each page drew its own: "More" and its subpages were 43dp with no divider, so the
 * content below them looked like it started at a different place on every page. This is
 * `pageHeaderHeight` (48dp) tall with the 1px `border` baseline that separates it from the content,
 * a `minTarget` back button, and one `trailing` slot for at most one 44dp button or one pill.
 *
 * The conversation page's header is S-08; it has two title lines and is not this component.
 */
export function ConsolePageHeader({
  title,
  onBack,
  backTestID,
  testID,
  trailing,
  focus,
}: {
  title: string;
  onBack: () => void;
  backTestID?: string;
  testID?: string;
  /** At most one 44dp button or one pill; anything wider pushes the title out of the row. */
  trailing?: ReactNode;
  /**
   * UX-v2 card S-12: the header is the subpage's first band for the cursor. `page` names it, and
   * `trailing` joins the back button as a stop when it is something the pad can land on.
   */
  focus?: {
    page: string;
    trailingActivate?: () => void;
    trailingInitial?: boolean;
    /** The trailing control's own corner radius; a pill passes its half-height. */
    trailingRadius?: number;
    /** The trailing control's shape; a capsule passes `pill` so its ring is a pill too. */
    trailingShape?: ThorFocusShape;
  };
}) {
  const { t } = useTranslation();
  const backButton = (
    <PressHighlight
      accessibilityRole="button"
      accessibilityLabel={t("common.actions.back")}
      onPress={onBack}
      testID={backTestID}
      style={styles.backButton}
    >
      <ArrowLeft size={styles.backIcon.width} color={styles.backIcon.color} strokeWidth={1.5} />
    </PressHighlight>
  );
  return (
    <View style={styles.header} testID={testID}>
      {focus ? (
        <ThorFocusTarget
          focusId={pageBackFocusId(focus.page)}
          onActivate={onBack}
          radius={HEADER_FOCUS_RADIUS}
        >
          {backButton}
        </ThorFocusTarget>
      ) : (
        backButton
      )}
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {trailing ? (
        <View style={styles.trailing}>
          {focus ? (
            <ThorFocusTarget
              focusId={pageTrailingFocusId(focus.page)}
              onActivate={focus.trailingActivate}
              initial={focus.trailingInitial}
              radius={focus.trailingRadius ?? HEADER_FOCUS_RADIUS}
              shape={focus.trailingShape}
            >
              {trailing}
            </ThorFocusTarget>
          ) : (
            trailing
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  header: {
    height: THOR_BOTTOM.pageHeaderHeight,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: THOR_BOTTOM.gutter,
    gap: theme.spacing[2],
    borderBottomWidth: theme.borderWidth[1],
    borderColor: theme.colors.border,
    flexShrink: 0,
  },
  backButton: {
    width: THOR_BOTTOM.minTarget,
    height: THOR_BOTTOM.minTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.lg,
  },
  backIcon: {
    width: theme.iconSize.lg,
    color: theme.colors.foregroundMuted,
  },
  title: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    fontSize: theme.fontSize[thorBottomType.primary],
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.foreground,
  },
  trailing: {
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
}));
