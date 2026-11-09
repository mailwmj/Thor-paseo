// THOR(bottom-workspaces): the row content and its press/hover chrome moved out of `track.tsx`
// whole, so the console's workspace subagent rows and the composer's track render the same row.
import type { AgentAddress } from "@getpaseo/protocol/addresses";
import { useHosts } from "@/runtime/host-runtime";
import { useCallback, useMemo, type ReactElement, type ReactNode } from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useTranslation } from "react-i18next";
import { Archive, Unlink } from "lucide-react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { useProviderIcon } from "@/components/provider-icons";
import { mutedIconColorMapping } from "@/components/ui/icon-button-chrome";
import { ToolbarButton, paneContentToolbarIconSize } from "@/components/ui/pane-content-toolbar";
import { PressHighlight } from "@/components/ui/press-highlight";
import { useIsCompactFormFactor } from "@/constants/layout";
import { isNative } from "@/constants/platform";
import { density } from "@/styles/density";
import {
  WorkspaceTabIcon,
  type WorkspaceTabPresentation,
} from "@/screens/workspace/workspace-tab-presentation";
import { useAgentFactsLine } from "@/panels/agent-facts-line";
import type { SubagentRow } from "./select";
import { buildSubagentRowPresentationData } from "./track-presentation";

const ThemedArchive = withUnistyles(Archive);
const ThemedUnlink = withUnistyles(Unlink);

export function useSubagentRowPresentation(
  row: SubagentRow,
  serverId: string,
): WorkspaceTabPresentation {
  const icon = useProviderIcon(row.provider, serverId);
  const data = buildSubagentRowPresentationData(row);
  return {
    ...data,
    tooltip: data.label,
    modified: false,
    showCloseButton: false,
    icon,
  };
}

export interface SubagentRowContentProps {
  serverId: string;
  row: SubagentRow;
  active?: boolean;
  showActions?: boolean;
  onArchiveSubagent?: (address: AgentAddress) => void;
  onDetachSubagent?: (address: AgentAddress) => void;
}

export function SubagentRowContent({
  serverId,
  row,
  active = false,
  showActions = true,
  onArchiveSubagent,
  onDetachSubagent,
}: SubagentRowContentProps): ReactElement {
  const { t } = useTranslation();
  const isCompact = useIsCompactFormFactor();
  const rowServerId = row.kind === "paseo" ? row.address.serverId : serverId;
  const hostLabel = useHosts().find((host) => host.serverId === rowServerId)?.label ?? rowServerId;
  const presentation = useSubagentRowPresentation(row, rowServerId);
  const displayLabel =
    presentation.titleState === "loading" ? t("common.states.loading") : presentation.label;

  const handleArchivePress = useCallback(() => {
    if (row.kind === "paseo") onArchiveSubagent?.(row.address);
  }, [onArchiveSubagent, row]);

  const handleDetachPress = useCallback(() => {
    if (row.kind === "paseo") onDetachSubagent?.(row.address);
  }, [onDetachSubagent, row]);

  const actionsAlwaysVisible = isNative || isCompact;

  return (
    <>
      <WorkspaceTabIcon presentation={presentation} backdrop={active ? "surface2" : "surface1"} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {displayLabel}
        </Text>
        {row.kind === "paseo" ? (
          <>
            <SubagentFacts rowId={row.id} text={rowServerId !== serverId ? hostLabel : ""} />
            <PaseoSubagentFacts serverId={rowServerId} agentId={row.id} />
          </>
        ) : (
          <SubagentFacts rowId={row.id} text={presentation.subtitle} />
        )}
      </View>
      {showActions && row.kind === "paseo" ? (
        <SubagentRowActions
          rowId={row.id}
          displayLabel={displayLabel}
          compact={isCompact}
          visible={actionsAlwaysVisible || active}
          onDetachPress={onDetachSubagent ? handleDetachPress : undefined}
          onArchivePress={handleArchivePress}
        />
      ) : null}
    </>
  );
}

export interface SubagentListItemProps {
  serverId: string;
  row: SubagentRow;
  isActive?: boolean;
  onOpenSubagent: (address: AgentAddress) => void;
  onOpenProviderSubagent?: (parentAgentId: string, subagentId: string) => void;
  style?: StyleProp<ViewStyle>;
}

export function SubagentListItem({
  serverId,
  row,
  isActive = false,
  onOpenSubagent,
  onOpenProviderSubagent,
  style,
}: SubagentListItemProps): ReactElement {
  const handlePress = useCallback(() => {
    if (row.kind === "provider") {
      onOpenProviderSubagent?.(row.parentAgentId, row.id);
    } else {
      onOpenSubagent(row.address);
    }
  }, [onOpenProviderSubagent, onOpenSubagent, row]);

  const rowStyle = useMemo(
    () => [styles.standaloneRow, isActive && styles.standaloneRowSelected, style],
    [isActive, style],
  );
  const accessibilityState = useMemo(() => ({ selected: isActive }), [isActive]);

  return (
    <PressHighlight
      style={rowStyle}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityState={accessibilityState}
      aria-selected={isActive}
      testID={`subagent-item-${row.id}`}
    >
      <SubagentRowContent serverId={serverId} row={row} active={isActive} showActions={false} />
    </PressHighlight>
  );
}

/** The same facts line the agent's sheet shows when it opens without its composer. */
export function PaseoSubagentFacts({ serverId, agentId }: { serverId: string; agentId: string }) {
  const text = useAgentFactsLine(serverId, agentId);
  return <SubagentFacts rowId={agentId} text={text} />;
}

export function SubagentFacts({ rowId, text }: { rowId: string; text: string | null }) {
  if (!text) return null;
  return (
    <Text style={styles.rowFacts} numberOfLines={1} testID={`subagents-track-row-facts-${rowId}`}>
      {text}
    </Text>
  );
}

export function SubagentRowActions({
  rowId,
  displayLabel,
  compact,
  visible,
  onDetachPress,
  onArchivePress,
}: {
  rowId: string;
  displayLabel: string;
  compact: boolean;
  visible: boolean;
  onDetachPress?: () => void;
  onArchivePress: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const iconSize = paneContentToolbarIconSize(compact);
  return (
    <View
      style={visible ? styles.actionClusterVisible : styles.actionClusterHidden}
      pointerEvents={visible ? "auto" : "none"}
    >
      {onDetachPress ? (
        <SubagentActionButton
          label={t("subagents.detachAction", { label: displayLabel })}
          tooltipLabel={t("subagents.detachTooltip")}
          compact={compact}
          onPress={onDetachPress}
          testID={`subagents-track-detach-${rowId}`}
        >
          <ThemedUnlink size={iconSize} uniProps={mutedIconColorMapping} />
        </SubagentActionButton>
      ) : null}
      <SubagentActionButton
        label={t("subagents.archiveAction", { label: displayLabel })}
        tooltipLabel={t("subagents.archiveTooltip")}
        compact={compact}
        onPress={onArchivePress}
        testID={`subagents-track-archive-${rowId}`}
      >
        <ThemedArchive size={iconSize} uniProps={mutedIconColorMapping} />
      </SubagentActionButton>
    </View>
  );
}

/** The standard icon action, with a tooltip that names the action without repeating the row. */
export function SubagentActionButton({
  label,
  tooltipLabel,
  compact,
  onPress,
  testID,
  children,
}: {
  label: string;
  tooltipLabel: string;
  compact: boolean;
  onPress: () => void;
  testID: string;
  children: ReactNode;
}): ReactElement {
  const tooltip = useMemo(
    () => <Text style={styles.tooltipText}>{tooltipLabel}</Text>,
    [tooltipLabel],
  );
  return (
    <ToolbarButton
      label={label}
      tooltip={tooltip}
      tooltipSide="top"
      compact={compact}
      onPress={onPress}
      testID={testID}
    >
      {children}
    </ToolbarButton>
  );
}

const styles = StyleSheet.create((theme) => ({
  rowText: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    minWidth: 0,
  },
  rowTitle: {
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
  },
  rowFacts: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.foregroundMuted,
  },
  actionClusterVisible: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    opacity: 1,
  },
  actionClusterHidden: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    opacity: 0,
  },
  tooltipText: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.foreground,
  },
  standaloneRow: {
    minHeight: density.rowHeight,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: theme.spacing[1.5],
    paddingHorizontal: theme.spacing[2],
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing[2],
    userSelect: "none",
  },
  standaloneRowSelected: {
    backgroundColor: theme.colors.surfaceSidebarSelected,
  },
  standaloneRowHovered: {
    backgroundColor: theme.colors.surfaceSidebarHover,
  },
  standaloneRowPressed: {
    backgroundColor: theme.colors.surface2,
  },
}));
