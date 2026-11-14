import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { CornerDownLeft, Globe } from "lucide-react-native";
import { DensityIcon } from "@/components/ui/density-icon";
import { EditingTextInput } from "@/components/ui/text-input";
import { PressHighlight } from "@/components/ui/press-highlight";
import { useRecentAddressStore } from "./browser-recent-store";
import { ConsolePageHeader } from "./console-page-header";
import { LowerScrollView } from "../keys/lower-scroll-sink";
import { openBrowserTarget } from "./open-browser-target";
import { THOR_BOTTOM } from "../shared/thor-ui";

/**
 * THOR(browser): the lower screen's "open URL" page (P2-15).
 *
 * One line to type into and the addresses already visited below it; Enter opens the upper screen's
 * browser tab on that address and closes this page. It is a page rather than a dialog on purpose:
 * a `Modal` opened from this surface lands on the upper display, and this question belongs under
 * the thumb.
 */
export function OpenUrlPrompt({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const recent = useRecentAddressStore((state) => state.addresses);
  const [draft, setDraft] = useState("");
  const [rejected, setRejected] = useState(false);

  const open = useCallback(
    (address: string) => {
      const result = openBrowserTarget(address);
      if (result.opened) {
        onClose();
        return;
      }
      setRejected(true);
    },
    [onClose],
  );

  const handleChangeText = useCallback((text: string) => {
    setDraft(text);
    setRejected(false);
  }, []);

  const handleSubmit = useCallback(() => {
    open(draft);
  }, [draft, open]);

  return (
    <View style={styles.page} testID="console-open-url">
      <ConsolePageHeader
        title={t("console.browser.openUrl")}
        onBack={onClose}
        backTestID="console-open-url-back"
      />
      <View style={styles.body}>
        {/* GATE-G: the field is the last thing on the page, so it sits above the dock the keyboard
            lifts — typing an address keeps it in view instead of scrolling off the surface. */}
        {recent.length > 0 ? (
          <LowerScrollView
            style={styles.recentList}
            contentContainerStyle={styles.recentContent}
            keyboardShouldPersistTaps="handled"
            testID="console-open-url-recent"
          >
            {recent.map((address) => (
              <RecentAddressRow key={address} address={address} onPress={open} />
            ))}
          </LowerScrollView>
        ) : null}
        {rejected ? (
          <Text style={styles.error} testID="console-open-url-invalid">
            {t("console.browser.invalidAddress")}
          </Text>
        ) : null}
        <View style={styles.field}>
          <EditingTextInput
            autoFocus
            initialValue=""
            onChangeText={handleChangeText}
            onSubmitEditing={handleSubmit}
            placeholder={t("console.browser.addressPlaceholder")}
            placeholderTextColor={styles.placeholder.color}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            accessibilityLabel={t("console.browser.openUrl")}
            style={styles.input}
            testID="console-open-url-input"
          />
          <CornerDownLeft
            size={styles.enterIcon.width}
            color={styles.enterIcon.color}
            strokeWidth={1.5}
          />
        </View>
      </View>
    </View>
  );
}

function RecentAddressRow({
  address,
  onPress,
}: {
  address: string;
  onPress: (address: string) => void;
}) {
  const handlePress = useCallback(() => onPress(address), [address, onPress]);
  return (
    <PressHighlight
      accessibilityRole="button"
      accessibilityLabel={address}
      onPress={handlePress}
      testID={`console-open-url-recent-${address}`}
      style={styles.recentRow}
    >
      <DensityIcon icon={Globe} size="md" color="foregroundMuted" />
      <Text style={styles.recentAddress} numberOfLines={1}>
        {address}
      </Text>
    </PressHighlight>
  );
}

const styles = StyleSheet.create((theme) => ({
  page: {
    flex: 1,
    minHeight: 0,
  },
  body: {
    flex: 1,
    minHeight: 0,
    paddingTop: theme.spacing[3],
    paddingBottom: theme.spacing[2],
    gap: theme.spacing[2],
    // The keyboard lifts the dock and this page with it; anchoring the block to its bottom edge keeps
    // the field on screen right above the dock, like the lower screen's own input frame.
    justifyContent: "flex-end",
  },
  // The same bordered surface and one-line height as the terminal's line editor.
  field: {
    height: THOR_BOTTOM.minTarget,
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    marginHorizontal: THOR_BOTTOM.gutter,
    paddingLeft: theme.spacing[3],
    paddingRight: theme.spacing[3],
    backgroundColor: theme.colors.surface1,
    borderWidth: theme.borderWidth[1],
    borderColor: theme.colors.borderAccent,
    borderRadius: theme.borderRadius.lg,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    paddingVertical: 0,
    color: theme.colors.foreground,
    fontSize: theme.fontSize.content,
  },
  placeholder: {
    color: theme.colors.foregroundMuted,
  },
  enterIcon: {
    width: theme.iconSize.md,
    color: theme.colors.foregroundMuted,
  },
  error: {
    marginHorizontal: THOR_BOTTOM.gutter,
    fontSize: theme.fontSize.sm,
    color: theme.colors.palette.red[500],
  },
  recentList: {
    // Grows upward as far as the space the field and the keyboard leave, and scrolls inside it.
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 0,
  },
  recentContent: {
    // Interactive rows stay at least 8dp apart (P2-UX D6).
    gap: theme.spacing[2],
    paddingHorizontal: THOR_BOTTOM.gutter,
    paddingBottom: theme.spacing[2],
  },
  recentRow: {
    minHeight: THOR_BOTTOM.rowHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[3],
    paddingVertical: theme.spacing[1.5],
    paddingHorizontal: theme.spacing[3],
    backgroundColor: theme.colors.surface1,
    borderRadius: theme.borderRadius.md,
  },
  recentAddress: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
  },
}));
