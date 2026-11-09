import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { HostFilter } from "@/components/hosts/host-filter";
import { useHostUsageWithControls } from "@/usage/controls";
import { useUsageDisplay } from "@/usage/display";
import { useUsageHostSelectionFor } from "@/usage/hosts";
import type { UsageHost } from "@/usage/model";
import { UsageBody, UsageMessage } from "@/usage/usage-section";
import { useVisibleWorkspace } from "../../shared/visible-workspace";
import { THOR_BOTTOM } from "../../shared/thor-ui";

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
  const { view, refresh } = useHostUsageWithControls(hostSelection);
  const { display } = useUsageDisplay(view.kind === "ready" ? view.reports : []);
  return (
    <View style={styles.host} testID={`console-usage-host-${serverId}`}>
      {/* THOR(ux-v2) S-09: no title row of its own. Every card carries its own refresh, and the
          gear is a settings surface with no place on the lower screen. Only the host filter stays:
          it is the one control the cards cannot replace. */}
      {hosts.length > 1 ? (
        <View style={styles.hostFilterRow}>
          <HostFilter
            hosts={hosts}
            selectedHost={serverId}
            onSelectHost={onSelectHost}
            includeAllHost={false}
            triggerTestID="usage-host-filter-trigger"
            hostOptionTestID={usageHostOptionTestID}
          />
        </View>
      ) : null}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        testID="console-usage-scroll"
      >
        <UsageBody
          serverId={serverId}
          view={view}
          display={display}
          onRefresh={refresh}
          variant="console"
        />
      </ScrollView>
    </View>
  );
}

function usageHostOptionTestID(serverId: string): string {
  return `usage-host-filter-item-${serverId}`;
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
  // The filter is the only control left above the list, and it stays on the gutter rail.
  hostFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingHorizontal: THOR_BOTTOM.gutter,
    paddingTop: THOR_BOTTOM.gutter,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: THOR_BOTTOM.gutter,
  },
}));
