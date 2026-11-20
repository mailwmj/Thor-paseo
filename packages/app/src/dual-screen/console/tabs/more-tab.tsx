import { useCallback, useMemo } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import {
  ArrowUpRight,
  CalendarClock,
  FolderTree,
  GitBranch,
  Globe,
  History,
  Search,
  Server,
  Settings,
  type LucideIcon,
} from "lucide-react-native";
import { HostStatusDot } from "@/components/host-status-dot";
import { PressHighlight } from "@/components/ui/press-highlight";
import { openHostOverview, openSettingsRoot } from "@/navigation/settings-navigation";
import { useHosts } from "@/runtime/host-runtime";
import { SchedulesScreenContent } from "@/screens/schedules-screen";
import { SessionsScreenContent } from "@/screens/sessions-screen";
import { useKeyboardShortcutsStore } from "@/stores/keyboard-shortcuts-store";
import { density } from "@/styles/density";
import { THOR_BOTTOM, thorBottomType } from "../../shared/thor-ui";
import { useThorFocusable } from "../../focus/thor-focus-scope";
import { LowerScrollView, useLowerScrollReveal } from "../../keys/lower-scroll-sink";
import { useConsoleTabStore, type ConsoleMoreSubpage } from "../console-tab-store";
import { ConsoleGitTab } from "../console-git-tab";
import { ConsolePageHeader } from "../console-page-header";
import { MoreFilesPage } from "./files-page";

/**
 * The pages this tab draws itself. `search` and `settings` are the upper screen's own surfaces and
 * are listed as entries, but they are never a lower-screen page.
 */
const LOWER_PAGES = ["files", "git", "hosts", "history", "schedules"] as const;

type LowerMorePage = (typeof LOWER_PAGES)[number];

function isLowerPage(page: ConsoleMoreSubpage): page is LowerMorePage {
  return (LOWER_PAGES as readonly string[]).includes(page);
}

interface MoreEntryBase {
  labelKey: string;
  icon: LucideIcon;
}

type MoreEntry =
  /** Opens a page under this list. */
  | (MoreEntryBase & { id: LowerMorePage; opens: "subpage" })
  /** Opens an upstream surface on the upper screen, which owns its route and its layout. */
  | (MoreEntryBase & { id: "search" | "settings"; opens: "upper" })
  /**
   * THOR(browser): asks for an address on this screen and opens a browser tab with it (card
   * P2-15). It is a row of this list like "主机" and "历史", and it keeps the screen it was
   * entered from.
   */
  | (MoreEntryBase & { id: "browserUrl"; opens: "ask" });

/**
 * P2-UX 3b: the lower screen's "More" tab. Entries reuse the upstream i18n labels so the wording
 * never drifts from the sidebar and the settings screens.
 *
 * UX-v2 card S-04: read row-first, two tiles per row — Git, 文件 / 历史, 搜索 / 计划, 主机 / 设置 —
 * so the seven tiles fit one screen without scrolling and "设置" lands in the bottom-left corner.
 * THOR(browser): "打开网址" is the eighth tile and starts the next row (card P2-15); the list is a
 * `ScrollView`, so the extra row scrolls rather than squeezing the tiles.
 */
const MORE_ENTRIES: readonly MoreEntry[] = [
  { id: "git", labelKey: "console.tabs.git", icon: GitBranch, opens: "subpage" },
  { id: "files", labelKey: "console.tabs.files", icon: FolderTree, opens: "subpage" },
  { id: "history", labelKey: "sidebar.sections.sessions", icon: History, opens: "subpage" },
  { id: "search", labelKey: "sidebar.sections.search", icon: Search, opens: "upper" },
  {
    id: "schedules",
    labelKey: "sidebar.sections.schedules",
    icon: CalendarClock,
    opens: "subpage",
  },
  { id: "hosts", labelKey: "sidebar.actions.hosts", icon: Server, opens: "subpage" },
  { id: "settings", labelKey: "sidebar.actions.settings", icon: Settings, opens: "upper" },
  { id: "browserUrl", labelKey: "console.browser.openUrl", icon: Globe, opens: "ask" },
] as const;

function entryFor(page: LowerMorePage): MoreEntryBase {
  const entry = MORE_ENTRIES.find((candidate) => candidate.id === page);
  if (!entry) throw new Error(`unknown "more" entry: ${page}`);
  return entry;
}

/** The cursor id of one entry tile; the page's first stop is "Git"'s (UX-v2 card S-12). */
export function moreEntryFocusId(entry: MoreEntry["id"]): string {
  return `console-more-entry-focus-${entry}`;
}

/** `theme.borderRadius.xl`; a stylesheet value cannot be read outside one. */
const TILE_RADIUS = 12;

/**
 * The lower screen's "More" tab: one list of entries, each opening its own page with a back
 * button. The store holds which page is open, so another surface (the diff-stat pill) can land
 * inside one; `setActiveTab` clears it, and going back clears it here.
 */
export function ConsoleMoreTab() {
  const requestedPage = useConsoleTabStore((state) => state.moreSubpage);
  const setMoreSubpage = useConsoleTabStore((state) => state.setMoreSubpage);
  const setCommandCenterOpen = useKeyboardShortcutsStore((state) => state.setCommandCenterOpen);

  // A request for an upper-screen page renders the list rather than an empty page: nothing sets
  // one today, and this tab has no body for them.
  const page = requestedPage && isLowerPage(requestedPage) ? requestedPage : null;

  const handleSelect = useCallback(
    (entry: MoreEntry) => {
      if (entry.opens === "subpage") {
        setMoreSubpage(entry.id);
        return;
      }
      if (entry.id === "search") {
        setCommandCenterOpen(true);
        return;
      }
      if (entry.id === "browserUrl") {
        useConsoleTabStore.getState().openUrlPrompt();
        return;
      }
      openSettingsRoot();
    },
    [setCommandCenterOpen, setMoreSubpage],
  );

  const handleBack = useCallback(() => setMoreSubpage(null), [setMoreSubpage]);

  if (page) {
    return <MorePage id={page} onBack={handleBack} />;
  }

  return (
    <LowerScrollView
      contentContainerStyle={styles.entriesContent}
      style={styles.scrollView}
      testID="console-more-entries"
    >
      {MORE_ENTRIES.map((entry) => (
        <MoreEntryTile key={entry.id} entry={entry} onSelect={handleSelect} />
      ))}
    </LowerScrollView>
  );
}

/**
 * UX-v2 card S-04: one 64dp tile of the two-column grid. An entry that opens on the upper screen
 * carries the `ArrowUpRight` in its corner, so "this leaves this screen" is visible before the tap.
 */
function MoreEntryTile({
  entry,
  onSelect,
}: {
  entry: MoreEntry;
  onSelect: (entry: MoreEntry) => void;
}) {
  const { t } = useTranslation();
  const handlePress = useCallback(() => onSelect(entry), [entry, onSelect]);
  const reveal = useLowerScrollReveal();
  // UX-v2 card S-12: the seven tiles are the page's stops, read row-first like the grid; ← → walk
  // the two columns because the movement rule counts the row offset twice.
  const focusable = useThorFocusable({
    id: moreEntryFocusId(entry.id),
    onActivate: handlePress,
    radius: TILE_RADIUS,
    scrollIntoView: reveal,
    initial: entry.id === "git",
  });
  return (
    <PressHighlight
      ref={focusable.ref}
      onLayout={focusable.onLayout}
      accessibilityRole="button"
      accessibilityLabel={t(entry.labelKey)}
      onPress={handlePress}
      testID={`console-more-entry-${entry.id}`}
      style={styles.tile}
      highlightStyle={styles.tileHighlight}
    >
      <entry.icon
        size={styles.tileIcon.width}
        color={styles.tileIcon.color}
        strokeWidth={styles.tileIcon.strokeWidth}
      />
      <Text style={styles.tileLabel} numberOfLines={1}>
        {t(entry.labelKey)}
      </Text>
      {entry.opens === "upper" ? (
        <View
          style={styles.tileCorner}
          pointerEvents="none"
          testID={`console-more-entry-${entry.id}-upper`}
        >
          <ArrowUpRight
            size={styles.tileCornerIcon.width}
            color={styles.tileCornerIcon.color}
            strokeWidth={styles.tileCornerIcon.strokeWidth}
          />
        </View>
      ) : null}
    </PressHighlight>
  );
}

/**
 * Pages whose body draws the header itself, because the header carries something only the body
 * knows: "文件" puts the explorer's commands there as one menu (S-05), "Git" the branch pill (S-06).
 */
function pageOwnsHeader(id: LowerMorePage): boolean {
  return id === "files" || id === "git";
}

function MorePage({ id, onBack }: { id: LowerMorePage; onBack: () => void }) {
  const { t } = useTranslation();
  const entry = entryFor(id);
  const headerFocus = useMemo(() => ({ page: id }), [id]);
  return (
    <View style={styles.page} testID={`console-more-page-${id}`}>
      {pageOwnsHeader(id) ? null : (
        <ConsolePageHeader
          title={t(entry.labelKey)}
          onBack={onBack}
          backTestID={`console-more-back-${id}`}
          focus={headerFocus}
        />
      )}
      <View style={styles.pageBody}>{renderPageBody(id, onBack)}</View>
    </View>
  );
}

function renderPageBody(id: LowerMorePage, onBack: () => void) {
  switch (id) {
    case "files":
      return <MoreFilesPage onBack={onBack} />;
    case "git":
      return <ConsoleGitTab onBack={onBack} />;
    case "hosts":
      return <MoreHostsPage />;
    case "history":
      return <SessionsScreenContent listLayout="stacked" />;
    case "schedules":
      // THOR(ux-v2) S-10: the lower screen's empty state is the sentence and "新建计划".
      return <SchedulesScreenContent emptyState="console" />;
  }
}

/**
 * Registered hosts with their live connection dot. A host opens its settings page on the upper
 * screen through the same helper the sidebar uses.
 */
function MoreHostsPage() {
  const hosts = useHosts();
  return (
    <LowerScrollView
      contentContainerStyle={styles.listContent}
      style={styles.scrollView}
      testID="console-more-hosts"
    >
      {hosts.map((host) => (
        <MoreHostRow key={host.serverId} serverId={host.serverId} label={host.label} />
      ))}
    </LowerScrollView>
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
  // Two tiles per row: 45% basis plus 8dp gap leaves the row with room for exactly two, and the
  // 49% cap keeps flexGrow from stretching the last tile across the full row, so the seventh tile
  // ("设置") stays in the left column.
  entriesContent: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing[2],
    paddingHorizontal: THOR_BOTTOM.gutter,
    paddingTop: theme.spacing[3],
  },
  tile: {
    flexBasis: "45%",
    flexGrow: 1,
    maxWidth: "49%",
    height: THOR_BOTTOM.tileHeight,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing[3],
    gap: theme.spacing[3],
    backgroundColor: theme.colors.surface1,
    borderRadius: theme.borderRadius.xl,
  },
  tileHighlight: {
    backgroundColor: theme.colors.interactionHighlight,
  },
  tileIcon: {
    width: theme.iconSize.lg,
    color: theme.colors.foregroundMuted,
    strokeWidth: 1.5,
  },
  tileLabel: {
    flexShrink: 1,
    minWidth: 0,
    // 卡片 R1-08: 入口块名称一屏只有七个，是下屏留在 `glance` 上的大目标之一。
    fontSize: theme.fontSize[thorBottomType.glance],
    color: theme.colors.foreground,
  },
  tileCorner: {
    position: "absolute",
    top: theme.spacing[2],
    right: theme.spacing[2],
  },
  tileCornerIcon: {
    width: 14,
    color: theme.colors.foregroundMuted,
    strokeWidth: 1.5,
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
  page: {
    flex: 1,
    minHeight: 0,
  },
  pageBody: {
    flex: 1,
    minHeight: 0,
  },
  filesPage: {
    flex: 1,
    minHeight: 0,
  },
  filesTree: {
    flex: 1,
    minHeight: 0,
  },
  pageEmpty: {
    flex: 1,
  },
}));
