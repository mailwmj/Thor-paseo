import { useCallback, useMemo } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { Globe } from "lucide-react-native";
import { DensityIcon } from "@/components/ui/density-icon";
import { PressHighlight } from "@/components/ui/press-highlight";
import { useHostRuntimeSnapshot } from "@/runtime/host-runtime";
import type { ActiveConnection } from "@/runtime/host-runtime";
import type { WorkspaceScriptPayload } from "@getpaseo/protocol/messages";
import type { WorkspaceDescriptor } from "@/stores/session-store";
import { useWorkspaceFields } from "@/stores/session-store-hooks";
import { density } from "@/styles/density";
import { resolveWorkspaceScriptLink } from "@/utils/workspace-script-links";
import type { WorkspaceScriptLinkTarget } from "@/utils/workspace-script-links";
import { useVisibleWorkspace } from "../../shared/visible-workspace";
import { openUpperBrowserUrl } from "../open-browser-target";

const selectScripts = (workspace: WorkspaceDescriptor) => workspace.scripts;

interface ServiceRow {
  scriptName: string;
  url: string;
  label: string;
}

/**
 * The visible workspace's running services that the device can reach, above the file tree of the
 * "More → Files" page. Upstream resolves the addresses (public alias, else the daemon's proxy URL,
 * else the daemon host and the service port); this keeps the ones that answer from the phone.
 */
export function FilesServices() {
  const visible = useVisibleWorkspace();
  const selection = visible.ready ? visible.selection : null;
  if (!selection) return null;
  return <WorkspaceServices serverId={selection.serverId} workspaceId={selection.workspaceId} />;
}

/**
 * THOR(service-address): upstream's primary address is the daemon's proxy name, which is a
 * `.localhost` name (or `localhost`/`127.0.0.1` for a direct connection) and therefore points at
 * the phone itself. Only an address the device can actually reach earns a row: a public alias, or
 * the daemon's own host on the service port (LAN, Tailscale). Nothing reachable means no services
 * section at all; comparing that address through the app belongs to the P2-15 browser tab.
 */
function isReachableFromDevice(target: WorkspaceScriptLinkTarget): boolean {
  try {
    const hostname = new URL(target.url).hostname.toLowerCase();
    return (
      hostname !== "localhost" &&
      hostname !== "127.0.0.1" &&
      hostname !== "::1" &&
      hostname !== "[::1]" &&
      !hostname.endsWith(".localhost")
    );
  } catch {
    return false;
  }
}

function resolveDeviceServiceTarget(
  script: WorkspaceScriptPayload,
  activeConnection: ActiveConnection | null,
): WorkspaceScriptLinkTarget | null {
  const { targets } = resolveWorkspaceScriptLink({ script, activeConnection });
  return targets.find(isReachableFromDevice) ?? null;
}

function WorkspaceServices({ serverId, workspaceId }: { serverId: string; workspaceId: string }) {
  const { t } = useTranslation();
  const scripts = useWorkspaceFields(serverId, workspaceId, selectScripts);
  const activeConnection = useHostRuntimeSnapshot(serverId)?.activeConnection ?? null;

  const rows = useMemo(() => {
    const services: ServiceRow[] = [];
    for (const script of scripts ?? []) {
      const link = resolveDeviceServiceTarget(script, activeConnection);
      if (link) {
        services.push({ scriptName: script.scriptName, url: link.url, label: link.label });
      }
    }
    return services;
  }, [activeConnection, scripts]);

  if (rows.length === 0) return null;

  return (
    <View style={styles.services} testID="console-more-files-services">
      {rows.map((row) => (
        <ServiceEntryRow
          key={row.scriptName}
          row={row}
          accessibilityLabel={t("workspace.scripts.accessibility.openService", {
            scriptName: row.scriptName,
          })}
        />
      ))}
    </View>
  );
}

function ServiceEntryRow({
  row,
  accessibilityLabel,
}: {
  row: ServiceRow;
  accessibilityLabel: string;
}) {
  const handlePress = useCallback(() => {
    void openUpperBrowserUrl(row.url);
  }, [row.url]);
  return (
    <PressHighlight
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={handlePress}
      testID={`console-more-files-service-${row.scriptName}`}
      style={styles.serviceRow}
    >
      <DensityIcon icon={Globe} size="md" color="foregroundMuted" />
      <Text style={styles.serviceName} numberOfLines={1}>
        {row.scriptName}
      </Text>
      <Text style={styles.serviceAddress} numberOfLines={1}>
        {row.label}
      </Text>
    </PressHighlight>
  );
}

const styles = StyleSheet.create((theme) => ({
  services: {
    // Interactive rows stay at least 8dp apart (P2-UX D6).
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[4],
    paddingBottom: theme.spacing[2],
    flexShrink: 0,
  },
  serviceRow: {
    minHeight: density.rowHeight,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: theme.spacing[1.5],
    paddingHorizontal: theme.spacing[3],
    backgroundColor: theme.colors.surface1,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing[3],
  },
  serviceName: {
    flexShrink: 1,
    flexBasis: "auto",
    minWidth: 0,
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
    fontWeight: theme.fontWeight.medium,
  },
  serviceAddress: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    minWidth: 0,
    fontSize: theme.fontSize.sm,
    color: theme.colors.foregroundMuted,
    textAlign: "right",
  },
}));
