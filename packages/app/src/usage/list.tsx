import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { settingsStyles } from "@/styles/settings";
import { UsageCard, type FocusSlot, type UsageCardVariant } from "./card";
import type { UsageDisplay } from "./display";
import { useUsageInSidebar } from "./in-sidebar";
import type { UsageReportEntry } from "./types";

/** One card per report (source + account). Window rows pin while the sidebar summary is on. */
/** One card per report (source + account). Window rows pin while the sidebar summary is on. */
export function UsageList({
  serverId,
  reports,
  display,
  variant = "default",
  focusSlot,
}: {
  serverId: string;
  reports: UsageReportEntry[];
  display: UsageDisplay;
  /** THOR(ux-v2) S-09: `console` frames each card for the lower screen. */
  variant?: UsageCardVariant;
  /** THOR(ux-v2) S-12: wraps each card's refresh button for the lower screen's cursor. */
  focusSlot?: FocusSlot;
}) {
  const { inSidebar } = useUsageInSidebar();
  return (
    <View style={[styles.list, variant === "console" ? styles.listConsole : null]}>
      {reports.map((entry) => (
        <View
          key={entry.id}
          style={variant === "console" ? styles.cardConsole : settingsStyles.card}
        >
          <UsageCard
            serverId={serverId}
            entry={entry}
            display={display}
            pinnable={inSidebar}
            refreshable
            variant={variant}
            focusSlot={focusSlot}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  list: {
    gap: theme.spacing[3],
  },
  // THOR(ux-v2) S-09: 8dp between cards on the lower screen.
  listConsole: {
    gap: theme.spacing[2],
  },
  // THOR(ux-v2) S-09: no border, 12dp padding, and the console card's own corners.
  cardConsole: {
    backgroundColor: theme.colors.surface1,
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing[3],
    overflow: "hidden",
  },
}));
