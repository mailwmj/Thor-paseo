import { useCallback, useMemo } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { Globe } from "lucide-react-native";
import { DensityIcon } from "@/components/ui/density-icon";
import { PressHighlight } from "@/components/ui/press-highlight";
import { useHostRuntimeSnapshot } from "@/runtime/host-runtime";
import type { WorkspaceDescriptor } from "@/stores/session-store";
import { useWorkspaceFields } from "@/stores/session-store-hooks";
import { density } from "@/styles/density";
import { resolveWorkspaceScriptLink } from "@/utils/workspace-script-links";
import { useVisibleWorkspace } from "../../shared/visible-workspace";
import { openBrowserTarget } from "../open-browser-target";

const selectScripts = (workspace: WorkspaceDescriptor) => workspace.scripts;

interface ServiceRow {
  scriptName: string;
  url: string;
  label: string;
}

/**
 * The visible workspace's running services that answer on an address, above the file tree of the
 * "More → Files" page. Upstream resolves those addresses (proxy URL, else the daemon's host and
 * the service's port) for its own scripts menu; this reuses the same resolution and hands the
 * result to `openBrowserTarget`.
 */
export function FilesServices() {
  const visible = useVisibleWorkspace();
  const selection = visible.ready ? visible.selection : null;
  if (!selection) return null;
  return <WorkspaceServices serverId={selection.serverId} workspaceId={selection.workspaceId} />;
}

function WorkspaceServices({ serverId, workspaceId }: { serverId: string; workspaceId: string }) {
  const { t } = useTranslation();
  const scripts = useWorkspaceFields(serverId, workspaceId, selectScripts);
  const activeConnection = useHostRuntimeSnapshot(serverId)?.activeConnection ?? null;

  const rows = useMemo(() => {
    const services: ServiceRow[] = [];
    for (const script of scripts ?? []) {
      const link = resolveWorkspaceScriptLink({ script, activeConnection }).primary;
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
    void openBrowserTarget(row.url);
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
