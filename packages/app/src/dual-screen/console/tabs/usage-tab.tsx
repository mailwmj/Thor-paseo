import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useHostUsageWithControls } from "@/usage/controls";
import { useUsageDisplay } from "@/usage/display";
import { useUsageHostSelectionFor } from "@/usage/hosts";
import type { UsageHost } from "@/usage/model";
import { UsageBody, UsageMessage } from "@/usage/usage-section";
import { useVisibleWorkspace } from "../../shared/visible-workspace";

/**
 * The lower screen's Usage tab: Paseo's own usage surface, for the host the upper screen's
 * workspace lives on. The lower root has no Router, so the host comes from the selection the upper
 * screen published, never from a route.
 */
export function ConsoleUsageTab() {
  const { t } = useTranslation();
  const visible = useVisibleWorkspace();
  const activeServerId = visible.ready ? (visible.selection?.serverId ?? null) : null;
  const { serverId, connectedHosts, select } = useUsageHostSelectionFor(activeServerId);
  return (
    <View style={styles.container} testID="console-tab-content-usage">
      {serverId ? (
        // Keyed by host so a refresh in flight on one host never shows on another's cards.
        <HostUsageConsole
          key={serverId}
          serverId={serverId}
          hosts={connectedHosts}
          onSelectHost={select}
        />
      ) : (
        <View style={styles.noHost}>
          <UsageMessage text={t("providerUsage.noHosts")} />
        </View>
      )}
    </View>
  );
}

function HostUsageConsole({
  serverId,
  hosts,
  onSelectHost,
}: {
  serverId: string;
  hosts: UsageHost[];
  onSelectHost: (serverId: string) => void;
}) {
  const hostSelection = useMemo(
    () => ({ hosts, serverId, onSelect: onSelectHost }),
    [hosts, onSelectHost, serverId],
  );
  const { view, refresh, controls } = useHostUsageWithControls(hostSelection);
  const { display } = useUsageDisplay(view.kind === "ready" ? view.reports : []);
  return (
    <View style={styles.host} testID={`console-usage-host-${serverId}`}>
      {controls ? <View style={styles.controlsRow}>{controls}</View> : null}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        testID="console-usage-scroll"
      >
        <UsageBody serverId={serverId} view={view} display={display} onRefresh={refresh} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
  },
  host: {
    flex: 1,
  },
  noHost: {
    padding: theme.spacing[4],
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingHorizontal: theme.spacing[4],
    paddingTop: theme.spacing[2],
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing[4],
  },
}));
