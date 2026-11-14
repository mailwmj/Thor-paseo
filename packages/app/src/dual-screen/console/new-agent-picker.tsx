import { useCallback } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { ArrowLeft } from "lucide-react-native";
import { DensityIcon } from "@/components/ui/density-icon";
import { PressHighlight } from "@/components/ui/press-highlight";
import { SidebarSectionHeader } from "@/components/sidebar/sidebar-section-header";
import { SidebarWorkspaceRow } from "@/components/sidebar/sidebar-workspace-row";
import { density } from "@/styles/density";
import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import { useConsoleWorkspacesModel, type ConsoleWorkspaceItem } from "./workspaces-model";
import { LowerScrollView } from "../keys/lower-scroll-sink";

/**
 * The workspace the new agent is created in, asked only when the upper screen is showing none
 * (P2-UX D5, card step 1). It lists the same rows as the "projects" tab — the sidebar's own
 * workspace row, its project sections and the console's existing derivation — and every row is a
 * choice here instead of a navigation.
 */
export function ConsoleNewAgentPicker({
  onSelect,
  onClose,
}: {
  onSelect: (selection: ActiveWorkspaceSelection) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const model = useConsoleWorkspacesModel();

  return (
    <View style={styles.page} testID="console-new-agent-picker">
      <View style={styles.pageHeader}>
        <PressHighlight
          accessibilityRole="button"
          accessibilityLabel={t("common.actions.back")}
          onPress={onClose}
          testID="console-new-agent-picker-back"
          style={styles.backButton}
        >
          <DensityIcon icon={ArrowLeft} size="md" color="foregroundMuted" />
        </PressHighlight>
        <Text style={styles.pageTitle} numberOfLines={1} testID="console-new-agent-picker-title">
          {t("console.newAgent.chooseWorkspace")}
        </Text>
      </View>
      {model.projects.length === 0 ? (
        <View style={styles.empty} testID="console-new-agent-picker-empty" />
      ) : (
        <LowerScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          testID="console-new-agent-picker-list"
        >
          {model.projects.map((project) => (
            <View
              key={project.id}
              style={styles.projectSection}
              testID={`console-new-agent-project-${project.id}`}
            >
              <SidebarSectionHeader title={project.displayName} />
              <View style={styles.workspaceList}>
                {project.workspaces.map((workspaceItem) => (
                  <WorkspaceChoice
                    key={workspaceItem.workspaceKey}
                    workspaceItem={workspaceItem}
                    onSelect={onSelect}
                  />
                ))}
              </View>
            </View>
          ))}
        </LowerScrollView>
      )}
    </View>
  );
}

function WorkspaceChoice({
  workspaceItem,
  onSelect,
}: {
  workspaceItem: ConsoleWorkspaceItem;
  onSelect: (selection: ActiveWorkspaceSelection) => void;
}) {
  const { serverId, workspaceId, workspace, isSelected } = workspaceItem;
  const handlePress = useCallback(() => {
    onSelect({ serverId, workspaceId });
  }, [onSelect, serverId, workspaceId]);

  return (
    <SidebarWorkspaceRow
      workspace={workspace}
      selected={isSelected}
      shortcutNumber={null}
      showShortcutBadge={false}
      canCopyBranchName={workspace.projectKind === "git"}
      onPress={handlePress}
    />
  );
}

const styles = StyleSheet.create((theme) => ({
  page: {
    flex: 1,
    minHeight: 0,
  },
  pageHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[1.5],
    flexShrink: 0,
  },
  backButton: {
    width: density.iconButton,
    height: density.iconButton,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.lg,
  },
  pageTitle: {
    flexShrink: 1,
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
    fontWeight: theme.fontWeight.semibold,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: theme.spacing[4],
    paddingVertical: theme.spacing[2],
    gap: theme.spacing[4],
  },
  projectSection: {
    flexDirection: "column",
    gap: theme.spacing[1.5],
  },
  // Interactive rows stay at least 8dp apart (P2-UX D6).
  workspaceList: {
    flexDirection: "column",
    gap: theme.spacing[2],
  },
  empty: {
    flex: 1,
  },
}));
