import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { router } from "expo-router";
import {
  ArrowLeft,
  CalendarClock,
  FolderTree,
  GitBranch,
  History,
  Search,
  Server,
  Settings,
  type LucideIcon,
} from "lucide-react-native";
import { FileExplorerPane } from "@/components/file-explorer-pane";
import { HostStatusDot } from "@/components/host-status-dot";
import { DensityIcon } from "@/components/ui/density-icon";
import { PressHighlight } from "@/components/ui/press-highlight";
import { openHostOverview } from "@/navigation/settings-navigation";
import { useHosts } from "@/runtime/host-runtime";
import { SchedulesScreenContent } from "@/screens/schedules-screen";
import { SessionsScreenContent } from "@/screens/sessions-screen";
import { useKeyboardShortcutsStore } from "@/stores/keyboard-shortcuts-store";
import { useWorkspaceDirectory } from "@/stores/session-store-hooks";
import { density } from "@/styles/density";
import { buildSettingsRoute } from "@/utils/host-routes";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { openWorkspaceTargetAtLocation } from "@/workspace-tabs/open-beside";
import { useVisibleWorkspace } from "../../shared/visible-workspace";
import { useConsoleTabStore, type ConsoleMoreSubpage } from "../console-tab-store";
import { ConsoleGitTab } from "../console-git-tab";

interface MoreEntryDescriptor {
  id: ConsoleMoreSubpage;
  labelKey: string;
  icon: LucideIcon;
  /**
   * "subpage" opens on this screen under the entry list. "upper" opens the upstream surface on the
   * upper screen, which owns its route; those two screens cannot be extracted without a rewrite.
   */
  opens: "subpage" | "upper";
}

/**
 * P2-UX 3b: the lower screen's "More" tab. Entries reuse the upstream i18n labels so the wording
 * never drifts from the sidebar and the settings screens.
 */
const MORE_ENTRIES: readonly MoreEntryDescriptor[] = [
  { id: "files", labelKey: "console.tabs.files", icon: FolderTree, opens: "subpage" },
  { id: "git", labelKey: "console.tabs.git", icon: GitBranch, opens: "subpage" },
  { id: "hosts", labelKey: "sidebar.actions.hosts", icon: Server, opens: "subpage" },
  { id: "history", labelKey: "sidebar.sections.sessions", icon: History, opens: "subpage" },
  { id: "search", labelKey: "sidebar.sections.search", icon: Search, opens: "upper" },
  {
    id: "schedules",
    labelKey: "sidebar.sections.schedules",
    icon: CalendarClock,
    opens: "subpage",
  },
  { id: "settings", labelKey: "sidebar.actions.settings", icon: Settings, opens: "upper" },
] as const;

function entryFor(id: ConsoleMoreSubpage): MoreEntryDescriptor {
  const entry = MORE_ENTRIES.find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`unknown "more" entry: ${id}`);
  return entry;
}

/**
 * The lower screen's "More" tab: one list of entries, each opening its own page with a back
 * button. `moreSubpage` in the tab store lets another surface (the diff-stat pill) open a page
 * directly; the value is consumed once so returning to the tab later starts on the list.
 */
export function ConsoleMoreTab() {
  const requestedSubpage = useConsoleTabStore((state) => state.moreSubpage);
  const setMoreSubpage = useConsoleTabStore((state) => state.setMoreSubpage);
  const setCommandCenterOpen = useKeyboardShortcutsStore((state) => state.setCommandCenterOpen);
  const [openSubpage, setOpenSubpage] = useState<ConsoleMoreSubpage | null>(null);

  useEffect(() => {
    if (!requestedSubpage) return;
    setOpenSubpage(requestedSubpage);
    setMoreSubpage(null);
  }, [requestedSubpage, setMoreSubpage]);

  const handleSelect = useCallback(
    (entry: MoreEntryDescriptor) => {
      if (entry.opens === "subpage") {
        setOpenSubpage(entry.id);
        return;
      }
      // The command center and the settings screens own routes, focus and layout on the upper
      // screen; opening them there keeps one implementation of each.
      if (entry.id === "search") {
        setCommandCenterOpen(true);
        return;
      }
      router.push(buildSettingsRoute());
    },
    [setCommandCenterOpen],
  );

  const handleBack = useCallback(() => setOpenSubpage(null), []);

  if (openSubpage) {
    return <MoreSubpage id={openSubpage} onBack={handleBack} />;
  }

  return (
    <ScrollView
      contentContainerStyle={styles.listContent}
      style={styles.scrollView}
      testID="console-more-entries"
    >
      {MORE_ENTRIES.map((entry) => (
        <MoreEntryRow key={entry.id} entry={entry} onSelect={handleSelect} />
      ))}
    </ScrollView>
  );
}

function MoreEntryRow({
  entry,
  onSelect,
}: {
  entry: MoreEntryDescriptor;
  onSelect: (entry: MoreEntryDescriptor) => void;
}) {
  const { t } = useTranslation();
  const handlePress = useCallback(() => onSelect(entry), [entry, onSelect]);
  return (
    <PressHighlight
      accessibilityRole="button"
      accessibilityLabel={t(entry.labelKey)}
      onPress={handlePress}
      testID={`console-more-entry-${entry.id}`}
      style={styles.entryRow}
    >
      <DensityIcon icon={entry.icon} size="md" color="foregroundMuted" />
      <Text style={styles.entryLabel} numberOfLines={1}>
        {t(entry.labelKey)}
      </Text>
    </PressHighlight>
  );
}

function MoreSubpage({ id, onBack }: { id: ConsoleMoreSubpage; onBack: () => void }) {
  const { t } = useTranslation();
  const entry = entryFor(id);
  return (
    <View style={styles.subpage} testID={`console-more-subpage-${id}`}>
      <View style={styles.subpageHeader}>
        <PressHighlight
          accessibilityRole="button"
          accessibilityLabel={t("common.actions.back")}
          onPress={onBack}
          testID={`console-more-back-${id}`}
          style={styles.backButton}
        >
          <DensityIcon icon={ArrowLeft} size="md" color="foregroundMuted" />
        </PressHighlight>
        <Text style={styles.subpageTitle} numberOfLines={1}>
          {t(entry.labelKey)}
        </Text>
      </View>
      <View style={styles.subpageBody}>{renderSubpageBody(id)}</View>
    </View>
  );
}

function renderSubpageBody(id: ConsoleMoreSubpage) {
  switch (id) {
    case "files":
      return <MoreFilesPage />;
    case "git":
      return <ConsoleGitTab />;
    case "hosts":
      return <MoreHostsPage />;
    case "history":
      return <SessionsScreenContent />;
    case "schedules":
      return <SchedulesScreenContent />;
    case "search":
    case "settings":
      // These entries open on the upper screen; they never render a lower-screen page.
      return null;
  }
}

/**
 * The active workspace's file tree. Poses the same props `FilesPanel` gives the explorer on the
 * upper screen, and turns a file tap into a tab in the upper screen's main pane.
 */
function MoreFilesPage() {
  const visible = useVisibleWorkspace();
  const selection = visible.ready ? visible.selection : null;
  const serverId = selection?.serverId ?? null;
  const workspaceId = selection?.workspaceId ?? null;
  const workspaceRoot = useWorkspaceDirectory(serverId, workspaceId);
  const workspaceKey = useMemo(
    () =>
      serverId && workspaceId ? buildWorkspaceTabPersistenceKey({ serverId, workspaceId }) : null,
    [serverId, workspaceId],
  );

  const handleOpenFile = useCallback(
    (filePath: string) => {
      openWorkspaceTargetAtLocation({
        workspaceKey,
        target: { kind: "file", path: filePath },
        location: "main",
      });
    },
    [workspaceKey],
  );

  if (!selection || !workspaceRoot || !workspaceKey) {
    return <View style={styles.subpageEmpty} testID="console-more-files-empty" />;
  }

  return (
    <FileExplorerPane
      serverId={selection.serverId}
      workspaceId={selection.workspaceId}
      workspaceRoot={workspaceRoot}
      onOpenFile={handleOpenFile}
    />
  );
}

/**
 * Registered hosts with their live connection dot. A host opens its settings page on the upper
 * screen through the same helper the sidebar uses.
 */
function MoreHostsPage() {
  const hosts = useHosts();
  return (
    <ScrollView
      contentContainerStyle={styles.listContent}
      style={styles.scrollView}
      testID="console-more-hosts"
    >
      {hosts.map((host) => (
        <MoreHostRow key={host.serverId} serverId={host.serverId} label={host.label} />
      ))}
    </ScrollView>
  );
}

function MoreHostRow({ serverId, label }: { serverId: string; label: string }) {
  const handlePress = useCallback(() => openHostOverview(serverId), [serverId]);
  return (
    <PressHighlight
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={handlePress}
      testID={`console-more-host-${serverId}`}
      style={styles.entryRow}
    >
      <HostStatusDot serverId={serverId} />
      <Text style={styles.entryLabel} numberOfLines={1}>
        {label}
      </Text>
    </PressHighlight>
  );
}

const styles = StyleSheet.create((theme) => ({
  scrollView: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    flexDirection: "column",
    // Interactive rows stay at least 8dp apart (P2-UX D6).
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[4],
    paddingVertical: theme.spacing[2],
  },
  entryRow: {
    minHeight: density.rowHeight,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: theme.spacing[1.5],
    paddingHorizontal: theme.spacing[3],
    backgroundColor: theme.colors.surface1,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing[3],
  },
  entryLabel: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    minWidth: 0,
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
    fontWeight: theme.fontWeight.medium,
  },
  subpage: {
    flex: 1,
    minHeight: 0,
  },
  subpageHeader: {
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
  subpageTitle: {
    flexShrink: 1,
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
    fontWeight: theme.fontWeight.semibold,
  },
  subpageBody: {
    flex: 1,
    minHeight: 0,
  },
  subpageEmpty: {
    flex: 1,
  },
}));
