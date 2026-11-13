import { Download } from "lucide-react-native";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Button } from "@/components/ui/button";
import type { DraftConversation } from "@/composer/draft/timeline";
import {
  projectNameForWorkspace,
  workspaceBranchLabel,
} from "@/hooks/sidebar-workspaces-view-model";
import { usePaneContext } from "@/panels/pane-context";
import { buildDraftStoreKey } from "@/stores/draft-keys";
import { useDraftStore } from "@/stores/draft-store";
import { useWorkspaceFields } from "@/stores/session-store-hooks";
import {
  formatTopWorkspaceIdentity,
  resolveTopWorkspaceIdentity,
} from "./workspace-identity-model";
import { formatDraftMirrorSelection, useDraftMirrorSelection } from "./draft-mirror-store";

/** The mirror shows the tail of a long draft; the lower composer keeps the whole text. */
const VISIBLE_DRAFT_LINES = 8;

/**
 * THOR(ux-v2) U-04: the upper screen's draft tab.
 *
 * In dual-screen mode the draft's composer is on the lower screen, which left this tab blank. It
 * now names what the draft will create — workspace, provider, model, thinking level — and echoes
 * the text being typed below. Read-only: every control stays on the lower screen.
 */
export function ThorTopDraftMirror({
  serverId,
  workspaceId,
  draft,
}: {
  serverId: string;
  workspaceId: string;
  draft: DraftConversation;
}) {
  const { t } = useTranslation();
  const draftKey = buildDraftStoreKey({
    serverId,
    agentId: draft.tabId,
    draftId: draft.draftId,
  });
  // The same record the lower composer writes; both roots share this store.
  const draftText = useDraftStore((state) => {
    const record = state.drafts[draftKey];
    return record?.lifecycle === "active" ? record.input.text : "";
  });
  const selection = useDraftMirrorSelection(draftKey);
  const selectionLine = formatDraftMirrorSelection(selection);
  // R1-17: the same branch the draft tab names after its "@", so the two cannot disagree.
  const workspaceFields = useWorkspaceFields(serverId, workspaceId, (workspace) => ({
    projectName: projectNameForWorkspace(workspace),
    currentBranch: workspaceBranchLabel(workspace),
  }));
  const identity = workspaceFields ? resolveTopWorkspaceIdentity(workspaceFields) : null;
  const { openImportSheet } = usePaneContext();

  // A long draft keeps its last lines: they are the ones the next keystroke continues.
  const visibleText = useMemo(() => {
    if (draftText.trim().length === 0) return "";
    const lines = draftText.split("\n");
    return lines.slice(-VISIBLE_DRAFT_LINES).join("\n");
  }, [draftText]);

  return (
    <View style={styles.root}>
      <View style={styles.column}>
        <Text style={styles.title}>{t("panels.draft.newAgent")}</Text>
        {identity ? (
          <Text style={styles.identity} numberOfLines={1}>
            {formatTopWorkspaceIdentity(identity)}
          </Text>
        ) : null}
        {selectionLine ? (
          <Text style={styles.selection} numberOfLines={1}>
            {selectionLine}
          </Text>
        ) : null}
        {visibleText.length > 0 ? (
          <Text style={styles.draftText} numberOfLines={VISIBLE_DRAFT_LINES}>
            {visibleText}
          </Text>
        ) : null}
        {openImportSheet ? (
          <View style={styles.actions}>
            <Button variant="outline" leftIcon={Download} onPress={openImportSheet}>
              {t("importSession.title")}
            </Button>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  // The column hangs 64dp under the tab rail and keeps a fixed measure however wide the pane is.
  root: {
    flex: 1,
    alignItems: "center",
    paddingTop: theme.spacing[16],
    paddingHorizontal: theme.spacing[4],
  },
  column: {
    width: "100%",
    maxWidth: 560,
  },
  title: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize["2xl"],
    fontWeight: theme.fontWeight.normal,
  },
  identity: {
    marginTop: theme.spacing[2],
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.base,
  },
  selection: {
    marginTop: theme.spacing[1],
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.base,
  },
  draftText: {
    marginTop: theme.spacing[6],
    color: theme.colors.foreground,
    fontSize: theme.fontSize["2xl"],
    lineHeight: theme.fontSize["2xl"] * 1.4,
  },
  // 24dp below the draft text, and 24dp below the selection when there is no text yet.
  actions: {
    marginTop: theme.spacing[6],
    alignItems: "flex-start",
  },
}));
