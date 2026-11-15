import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { useFetchQuery } from "@/data/query";
import { ArrowLeft } from "lucide-react-native";
import { DensityIcon } from "@/components/ui/density-icon";
import { PressHighlight } from "@/components/ui/press-highlight";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { HostStatusDot } from "@/components/host-status-dot";
import { useHostRuntimeClient, useHostRuntimeIsConnected, useHosts } from "@/runtime/host-runtime";
import { useHostFeature } from "@/runtime/host-features";
import { useCheckoutStatusQuery } from "@/git/use-status-query";
import { getHostProjectId, getWorktreeSupportForHostProject } from "@/projects/host-project-model";
import { useFormPreferences } from "@/hooks/use-form-preferences";
import { useNewWorkspaceSetupState } from "@/screens/new-workspace/setup-model";
import { FieldTrigger } from "@/screens/new-workspace/form/field-trigger";
import { branchIcon, folderIcon } from "@/screens/new-workspace/form/icons";
import {
  buildBranchPickerItems,
  defaultBasePickerItem,
  type PickerItem,
} from "@/screens/new-workspace-picker-item";
import { useThorFocusable } from "../focus/thor-focus-scope";
import { LowerScrollView } from "../keys/lower-scroll-sink";
import {
  closeBottomNewWorkspace,
  useConsoleTabStore,
  type BottomNewWorkspace,
} from "./console-tab-store";

interface Choice {
  id: string;
  label: string;
}

/** Fields with no alternative are omitted from the lower page. */
export function hasMultipleChoices(choices: readonly unknown[]): boolean {
  return choices.length > 1;
}

function ChoiceField({
  id,
  label,
  value,
  icon,
  choices,
  onSelect,
  selectedId,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  selectedId: string;
  disabled: boolean;
  icon: ReactNode;
  choices: Choice[];
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const openMenu = useCallback(() => setOpen(true), []);
  const focus = useThorFocusable({
    id: `new-workspace:${id}`,
    onActivate: openMenu,
    radius: 8,
    enabled: hasMultipleChoices(choices) && !disabled,
  });
  if (!hasMultipleChoices(choices)) return null;
  return (
    <DropdownMenu open={open} onOpenChange={setOpen} compactMode="sheet" isCompactLayout>
      <View ref={focus.ref} onLayout={focus.onLayout}>
        <FieldTrigger
          variant="field"
          disabled={disabled}
          label={label}
          value={value}
          icon={icon}
          onPress={openMenu}
          testID={`bottom-new-workspace-${id}`}
        />
      </View>
      <DropdownMenuContent sheetTitle={label}>
        {choices.map((choice) => (
          <ChoiceItem
            key={choice.id}
            fieldId={id}
            choice={choice}
            selected={choice.id === selectedId}
            onSelect={onSelect}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ChoiceItem({
  fieldId,
  choice,
  selected,
  onSelect,
}: {
  fieldId: string;
  choice: Choice;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const select = useCallback(() => onSelect(choice.id), [choice.id, onSelect]);
  return (
    <DropdownMenuItem
      selected={selected}
      onSelect={select}
      testID={`bottom-new-workspace-${fieldId}-${choice.id}`}
    >
      {choice.label}
    </DropdownMenuItem>
  );
}

function useBranchChoices({
  client,
  connected,
  serverId,
  sourceDirectory,
}: {
  client: ReturnType<typeof useHostRuntimeClient>;
  connected: boolean;
  serverId: string;
  sourceDirectory: string;
}) {
  const branches = useFetchQuery({
    dataShape: "value",
    queryKey: ["branch-suggestions", serverId, sourceDirectory, ""],
    queryFn: () => client!.getBranchSuggestions({ cwd: sourceDirectory, limit: 20 }),
    enabled: Boolean(client && connected && sourceDirectory),
    staleTimeMs: 15_000,
  });
  const branchItems = useMemo(
    () =>
      buildBranchPickerItems(
        branches.data?.branchDetails?.length
          ? branches.data.branchDetails
          : (branches.data?.branches ?? []).map((name) => ({ name, committerDate: 0 })),
      ).filter((item): item is Extract<PickerItem, { kind: "branch" }> => item.kind === "branch"),
    [branches.data],
  );
  return branchItems;
}

export function BottomNewWorkspacePage({ entry }: { entry: BottomNewWorkspace }) {
  const { t } = useTranslation();
  const { serverId, setup } = entry;
  const hosts = useHosts();
  const client = useHostRuntimeClient(serverId);
  const connected = useHostRuntimeIsConnected(serverId);
  const supportsMultiplicity = useHostFeature(serverId, "workspaceMultiplicity");
  const supportsMetadata = useHostFeature(serverId, "entityMetadata");
  const { preferences, updatePreferences } = useFormPreferences();
  const placement = entry.project.hosts.find((host) => host.serverId === serverId);
  const sourceDirectory = placement?.iconWorkingDir ?? "";
  const canCreateWorktree =
    supportsMultiplicity &&
    getWorktreeSupportForHostProject({ project: entry.project, serverId }) !== "unsupported";
  const projectId = getHostProjectId(entry.project, serverId);
  const setupState = useNewWorkspaceSetupState(setup);
  useEffect(() => {
    setup.syncInputs({
      serverId,
      locked: entry.pending,
      project: projectId ? { id: projectId, name: entry.project.projectName } : null,
      canCreateWorktree,
      supportsMetadata,
    });
  }, [
    setup,
    serverId,
    projectId,
    entry.project.projectName,
    entry.pending,
    canCreateWorktree,
    supportsMetadata,
  ]);
  const isolation = setupState.manualIsolation ?? preferences.isolation ?? "local";
  const effectiveIsolation = isolation === "worktree" && canCreateWorktree ? "worktree" : "local";
  const { status } = useCheckoutStatusQuery({ serverId, cwd: sourceDirectory });
  const branchItems = useBranchChoices({ client, connected, serverId, sourceDirectory });
  const base =
    setupState.pickerSelection.selectedItem ?? (status ? defaultBasePickerItem(status) : null);
  const hostChoices = entry.project.hosts.map((host) => ({
    id: host.serverId,
    label: hosts.find((item) => item.serverId === host.serverId)?.label ?? host.serverId,
  }));
  const isolationChoices = canCreateWorktree
    ? [
        { id: "local", label: t("newWorkspace.isolation.local") },
        { id: "worktree", label: t("newWorkspace.isolation.worktree") },
      ]
    : [];
  const branchChoices = branchItems.map((item) => ({ id: item.refName, label: item.name }));
  const hostIcon = useMemo(() => <HostStatusDot serverId={serverId} />, [serverId]);
  const selectHost = useCallback(
    (next: string) => {
      setup.dispatchPicker({ type: "target-changed" });
      useConsoleTabStore.getState().setNewWorkspaceServerId(next);
    },
    [setup],
  );
  const selectIsolation = useCallback(
    (id: string) => {
      const nextIsolation = id === "worktree" ? "worktree" : "local";
      setup.chooseIsolation(nextIsolation);
      void updatePreferences({ isolation: nextIsolation });
    },
    [setup, updatePreferences],
  );
  const selectBranch = useCallback(
    (id: string) => {
      const item = branchItems.find((branch) => branch.refName === id);
      if (item) setup.chooseBase(item);
    },
    [branchItems, setup],
  );
  return (
    <View style={styles.page} testID="bottom-new-workspace-page">
      <View style={styles.header}>
        <PressHighlight
          accessibilityRole="button"
          accessibilityLabel={t("common.actions.back")}
          onPress={closeBottomNewWorkspace}
          style={styles.back}
        >
          <DensityIcon icon={ArrowLeft} size="md" color="foregroundMuted" />
        </PressHighlight>
        <Text style={styles.title} numberOfLines={1}>
          {t("newWorkspace.title")} · {entry.project.projectName}
        </Text>
      </View>
      <LowerScrollView contentContainerStyle={styles.fields}>
        <ChoiceField
          id="host"
          disabled={entry.pending}
          label={t("newWorkspace.fields.host")}
          value={hostChoices.find((host) => host.id === serverId)?.label ?? serverId}
          icon={hostIcon}
          selectedId={serverId}
          choices={hostChoices}
          onSelect={selectHost}
        />
        <ChoiceField
          id="isolation"
          disabled={entry.pending}
          label={t("newWorkspace.isolation.label")}
          value={t(`newWorkspace.isolation.${effectiveIsolation}`)}
          icon={effectiveIsolation === "worktree" ? branchIcon : folderIcon}
          choices={isolationChoices}
          selectedId={effectiveIsolation}
          onSelect={selectIsolation}
        />
        {(!supportsMultiplicity || effectiveIsolation === "worktree") && (
          <ChoiceField
            id="branch"
            disabled={entry.pending}
            label={t("newWorkspace.fields.branch")}
            value={base?.kind === "branch" ? base.name : ""}
            icon={branchIcon}
            choices={branchChoices}
            selectedId={base?.kind === "branch" ? base.refName : ""}
            onSelect={selectBranch}
          />
        )}
        <WorkspaceError error={entry.error} />
      </LowerScrollView>
    </View>
  );
}

function WorkspaceError({ error }: { error: string | null }) {
  return error ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {error}
    </Text>
  ) : null;
}

const styles = StyleSheet.create((theme) => ({
  page: { flex: 1, minHeight: 0 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[1.5],
  },
  back: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.lg,
  },
  title: {
    flexShrink: 1,
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
    fontWeight: theme.fontWeight.semibold,
  },
  error: { color: theme.colors.statusDanger, fontSize: theme.fontSize.sm },
  fields: {
    paddingHorizontal: theme.spacing[3],
    paddingBottom: theme.spacing[3],
    gap: theme.spacing[2],
  },
}));
