import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useWorkspaceFields } from "@/stores/session-store-hooks";
import {
  projectNameForWorkspace,
  workspaceBranchLabel,
} from "@/hooks/sidebar-workspaces-view-model";
import {
  formatTopWorkspaceIdentity,
  resolveTopWorkspaceIdentity,
} from "./workspace-identity-model";

/**
 * U-03: "项目 · 分支" at the right end of the top tab rail.
 *
 * It pins the workspace, not a tab: L2/R2 swap it in place while the tabs scroll under it. The
 * project name is the part allowed to shrink, and it ellipsises through the middle so both ends of
 * a long `org/repo` stay readable; the branch keeps its full width.
 */
export function ThorTopWorkspaceIdentity({
  serverId,
  workspaceId,
}: {
  serverId: string;
  workspaceId: string;
}) {
  // R1-17: the workspace the draft will be created in, named the way its tab names it.
  const fields = useWorkspaceFields(serverId, workspaceId, (workspace) => ({
    projectName: projectNameForWorkspace(workspace),
    currentBranch: workspaceBranchLabel(workspace),
  }));
  const identity = fields ? resolveTopWorkspaceIdentity(fields) : null;
  if (!identity) {
    return null;
  }

  return (
    <View style={styles.container} accessibilityLabel={formatTopWorkspaceIdentity(identity)}>
      {identity.projectName.length > 0 ? (
        <Text style={styles.projectName} numberOfLines={1} ellipsizeMode="middle">
          {identity.projectName}
        </Text>
      ) : null}
      {identity.branch !== null ? (
        <>
          {identity.projectName.length > 0 ? <Text style={styles.label}> · </Text> : null}
          <Text style={styles.branch} numberOfLines={1}>
            {identity.branch}
          </Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flexDirection: "row",
    alignItems: "center",
    maxWidth: 240,
  },
  projectName: {
    flexShrink: 1,
    minWidth: 0,
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  label: {
    flexShrink: 0,
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  branch: {
    flexShrink: 0,
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
}));
