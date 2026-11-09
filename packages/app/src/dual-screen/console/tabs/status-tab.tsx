import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { SidebarModelProvider } from "@/components/sidebar/sidebar-model";
import { SidebarStatusWorkspaceListContent } from "@/components/sidebar/sidebar-status-list";
import { useVisibleWorkspace } from "../../shared/visible-workspace";
import { useConsoleStatusModel } from "../status-model";

/** The console has no gamepad/keyboard shortcut badges, so rows never show numbers. */
const NO_SHORTCUT_INDEX: Map<string, number> = new Map();

/**
 * "状态" tab: the sidebar's status grouping (pinned, then needs-input/failed/ready/working/done),
 * reusing the sidebar's model and status rows. The model is projected in status mode whatever the
 * sidebar's own grouping preference is — this tab is the status view by definition.
 */
export function ConsoleStatusTab() {
  return (
    <SidebarModelProvider groupModeOverride="status">
      <ConsoleStatusTabBody />
    </SidebarModelProvider>
  );
}

function ConsoleStatusTabBody() {
  const model = useConsoleStatusModel();
  const visible = useVisibleWorkspace();

  if (model.isEmpty) {
    return <View style={styles.empty} testID="console-tab-content-status" />;
  }

  return (
    <SidebarStatusWorkspaceListContent
      activeWorkspaceSelection={visible.ready ? visible.selection : null}
      groups={model.groups}
      pinnedWorkspaces={model.pinnedWorkspaces}
      projectIconByProjectViewKey={model.projectIconByProjectViewKey}
      shortcutIndexByWorkspaceKey={NO_SHORTCUT_INDEX}
      showShortcutBadges={false}
      hostBadgeByServerId={model.hostBadgeByServerId}
      supportsPinningByServerId={model.supportsPinningByServerId}
      onToggleWorkspacePin={model.onToggleWorkspacePin}
      onPinnedWorkspaceReorder={model.onPinnedWorkspaceReorder}
      sidebarFilterEmpty={model.filterEmpty}
      handlerScope="console"
    />
  );
}

const styles = StyleSheet.create(() => ({
  empty: {
    flex: 1,
  },
}));
