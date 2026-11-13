import { useCallback, useMemo, useState } from "react";
import type { ReactElement } from "react";
import { View } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff, FilePlus, FolderPlus, MoreHorizontal, RotateCw } from "lucide-react-native";
import {
  FileExplorerPane,
  type FileExplorerToolbarCommands,
} from "@/components/file-explorer-pane";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSubTrigger,
  type MenuPageDefinition,
} from "@/components/ui/dropdown-menu";
import { PressHighlight } from "@/components/ui/press-highlight";
import { useWorkspaceDirectory } from "@/stores/session-store-hooks";
import type { SortOption } from "@/stores/panel-store";
import { ICON_SIZE, type Theme } from "@/styles/theme";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { openWorkspaceTargetAtLocation } from "@/workspace-tabs/open-beside";
import { useVisibleWorkspace } from "../../shared/visible-workspace";
import { ConsolePageHeader } from "../console-page-header";
import { FilesServices } from "./files-services";

const SORT_PAGE_ID = "sort";
/** Card S-05 asks for a 44dp button in the header's trailing slot; `minTarget` is the hit-area floor. */
const HEADER_BUTTON_SIZE = 44;
const SORT_OPTIONS: readonly SortOption[] = ["name", "modified", "size"];

const mutedIconMapping = (theme: Theme) => ({ color: theme.colors.foregroundMuted });
const ThemedFilePlus = withUnistyles(FilePlus);
const ThemedFolderPlus = withUnistyles(FolderPlus);
const ThemedEye = withUnistyles(Eye);
const ThemedEyeOff = withUnistyles(EyeOff);
const ThemedRotateCw = withUnistyles(RotateCw);

const NEW_FILE_LEADING = <ThemedFilePlus size={ICON_SIZE.lg} uniProps={mutedIconMapping} />;
const NEW_FOLDER_LEADING = <ThemedFolderPlus size={ICON_SIZE.lg} uniProps={mutedIconMapping} />;
const SHOW_HIDDEN_LEADING = <ThemedEye size={ICON_SIZE.lg} uniProps={mutedIconMapping} />;
const HIDE_HIDDEN_LEADING = <ThemedEyeOff size={ICON_SIZE.lg} uniProps={mutedIconMapping} />;
const REFRESH_LEADING = <ThemedRotateCw size={ICON_SIZE.lg} uniProps={mutedIconMapping} />;

/**
 * UX-v2 card S-05: "More → Files" on the lower screen.
 *
 * The page header owns the explorer's commands as one "⋯" menu, so the tree starts directly under
 * the header instead of under a 43dp toolbar row. The tree itself is still upstream's
 * `FileExplorerPane`: it publishes what its toolbar would have drawn (it owns the create-entry
 * draft row, the refresh and the hidden-files restore) and hides the row when told to.
 */
export function MoreFilesPage({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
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
  const [commands, setCommands] = useState<FileExplorerToolbarCommands | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const openMenu = useCallback(() => setMenuOpen(true), []);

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

  const trailing = useMemo(
    () => <FilesMenuButton commands={commands} open={menuOpen} onOpenChange={setMenuOpen} />,
    [commands, menuOpen],
  );
  // UX-v2 card S-12: the page has no rows of its own, so its one header control is where the cursor
  // starts; A opens the same menu a tap does.
  const headerFocus = useMemo(
    () => ({ page: "files", trailingActivate: openMenu, trailingInitial: true }),
    [openMenu],
  );
  const header = useMemo(
    () => (
      <ConsolePageHeader
        title={t("console.tabs.files")}
        onBack={onBack}
        backTestID="console-more-back-files"
        trailing={trailing}
        focus={headerFocus}
      />
    ),
    [headerFocus, onBack, t, trailing],
  );

  if (!selection || !workspaceRoot || !workspaceKey) {
    return (
      <View style={styles.page} testID="console-more-files-empty">
        {header}
      </View>
    );
  }

  return (
    <View style={styles.page}>
      {header}
      <FilesServices />
      <View style={styles.tree}>
        <FileExplorerPane
          serverId={selection.serverId}
          workspaceId={selection.workspaceId}
          workspaceRoot={workspaceRoot}
          onOpenFile={handleOpenFile}
          toolbar="hidden"
          onToolbarCommandsChange={setCommands}
        />
      </View>
    </View>
  );
}

/** The header's "⋯": the explorer toolbar as one menu, drawn in the lower screen's own portal. */
function FilesMenuButton({
  commands,
  open,
  onOpenChange,
}: {
  commands: FileExplorerToolbarCommands | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();

  const sortLabels = useMemo<Record<SortOption, string>>(
    () => ({
      name: t("workspace.fileExplorer.sort.name"),
      modified: t("workspace.fileExplorer.sort.modified"),
      size: t("workspace.fileExplorer.sort.size"),
    }),
    [t],
  );

  const handleOpen = useCallback(() => onOpenChange(true), [onOpenChange]);

  const pages = useMemo((): MenuPageDefinition[] => {
    if (!commands) return [];
    return [
      {
        id: SORT_PAGE_ID,
        title: t("console.files.sortBy"),
        content: (
          <>
            {SORT_OPTIONS.map((option) => (
              <SortOptionItem
                key={option}
                option={option}
                label={sortLabels[option]}
                selected={commands.sortOption === option}
                onSelect={commands.setSortOption}
              />
            ))}
          </>
        ),
      },
    ];
  }, [commands, sortLabels, t]);

  const showHiddenFiles = commands?.showHiddenFiles ?? false;
  const hiddenToggleLeading = showHiddenFiles ? SHOW_HIDDEN_LEADING : HIDE_HIDDEN_LEADING;
  const sortValue = commands ? sortLabels[commands.sortOption] : undefined;

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <PressHighlight
        accessibilityRole="button"
        accessibilityLabel={t("console.files.moreActions")}
        onPress={handleOpen}
        testID="console-more-files-menu"
        style={styles.menuButton}
        highlightStyle={styles.menuButtonHighlight}
      >
        <MoreHorizontal
          size={styles.menuIcon.width}
          color={styles.menuIcon.color}
          strokeWidth={styles.menuIcon.strokeWidth}
        />
      </PressHighlight>
      <DropdownMenuContent
        side="bottom"
        align="end"
        offset={4}
        width={220}
        pages={pages}
        testID="console-more-files-menu-content"
      >
        <DropdownMenuSubTrigger id={SORT_PAGE_ID} value={sortValue}>
          {t("console.files.sortBy")}
        </DropdownMenuSubTrigger>
        <DropdownMenuItem
          testID="console-files-new-file"
          leading={NEW_FILE_LEADING}
          disabled={!commands?.canCreateEntry}
          onSelect={commands?.createFile}
        >
          {t("workspace.fileActions.newFile")}
        </DropdownMenuItem>
        <DropdownMenuItem
          testID="console-files-new-folder"
          leading={NEW_FOLDER_LEADING}
          disabled={!commands?.canCreateEntry}
          onSelect={commands?.createFolder}
        >
          {t("workspace.fileActions.newFolder")}
        </DropdownMenuItem>
        <DropdownMenuItem
          testID="console-files-hidden-toggle"
          leading={hiddenToggleLeading}
          selected={showHiddenFiles}
          disabled={!commands}
          onSelect={commands?.toggleHiddenFiles}
        >
          {t("workspace.fileExplorer.actions.showHiddenFiles")}
        </DropdownMenuItem>
        <DropdownMenuItem
          testID="console-files-refresh"
          leading={REFRESH_LEADING}
          disabled={commands?.isRefreshing ?? true}
          onSelect={commands?.refresh}
        >
          {t("workspace.fileExplorer.actions.refresh")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One sort key. Its own component so the press handler is stable, as the menu rows require. */
function SortOptionItem({
  option,
  label,
  selected,
  onSelect,
}: {
  option: SortOption;
  label: string;
  selected: boolean;
  onSelect: (option: SortOption) => void;
}): ReactElement {
  const handleSelect = useCallback(() => onSelect(option), [onSelect, option]);
  return (
    <DropdownMenuItem
      testID={`console-files-sort-${option}`}
      selected={selected}
      onSelect={handleSelect}
    >
      {label}
    </DropdownMenuItem>
  );
}

const styles = StyleSheet.create((theme) => ({
  page: {
    flex: 1,
    minHeight: 0,
  },
  tree: {
    flex: 1,
    minHeight: 0,
  },
  menuButton: {
    width: HEADER_BUTTON_SIZE,
    height: HEADER_BUTTON_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.lg,
  },
  menuButtonHighlight: {
    backgroundColor: theme.colors.interactionHighlight,
  },
  menuIcon: {
    width: theme.iconSize.lg,
    color: theme.colors.foreground,
    strokeWidth: 1.5,
  },
}));
