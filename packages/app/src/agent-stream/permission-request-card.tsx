import { Alert } from "@/components/ui/alert";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useCallback, useMemo, type ReactElement } from "react";
import { View, Text, type PressableStateCallbackType } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { useIsCompactFormFactor } from "@/constants/layout";
import { Check, X } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { PressHighlight } from "@/components/ui/press-highlight";
import { ScrollView } from "@/components/ui/scroll-view";
import { StatusBadge } from "@/components/ui/status-badge";
import { PlanCard } from "@/components/plan-card";
import type { PendingPermission } from "@/types/shared";
import type { AgentPermissionAction } from "@getpaseo/protocol/agent-types";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { ToolCallDetailsContent } from "@/components/tool-call-details";
import { QuestionFormCard } from "@/components/question-form-card";
import type { Theme } from "@/styles/theme";
import {
  usePermissionRequestController as usePermissionRequestControllerOwner,
  type PermissionRequestController,
} from "./permission-request-controller";

// THOR(approval-takeover): extracted from agent-stream/view.tsx so the bottom takeover and the
// upper timeline render the same card. Both use the request-scoped response owner.
const ThemedLoadingSpinner = withUnistyles(LoadingSpinner);
const ThemedCheckIcon = withUnistyles(Check);
const ThemedXIcon = withUnistyles(X);

const primaryColorMapping = (theme: Theme) => ({
  color: theme.colors.foreground,
});
const mutedColorMapping = (theme: Theme) => ({
  color: theme.colors.foregroundMuted,
});

const pressableStyle = ({
  pressed,
  hovered = false,
}: PressableStateCallbackType & { hovered?: boolean }) => [
  permissionStyles.optionButton,
  hovered ? permissionStyles.optionButtonHovered : null,
  pressed ? permissionStyles.optionButtonPressed : null,
];

interface PermissionActionButtonProps {
  action: AgentPermissionAction;
  isRespondingAction: boolean;
  isResponding: boolean;
  isPrimary: boolean;
  takeoverLayout: boolean;
  Icon: typeof ThemedCheckIcon;
  testID: string;
  onPress: (action: AgentPermissionAction) => void;
}

function PermissionActionButton({
  action,
  isRespondingAction,
  isResponding,
  isPrimary,
  takeoverLayout,
  Icon,
  testID,
  onPress,
}: PermissionActionButtonProps) {
  const handlePress = useCallback(() => onPress(action), [onPress, action]);
  const buttonStyle = useCallback(
    (state: PressableStateCallbackType & { hovered?: boolean }) => [
      pressableStyle(state),
      takeoverLayout && permissionStyles.takeoverOption,
    ],
    [takeoverLayout],
  );
  const optionTextStyle = isPrimary
    ? [permissionStyles.optionText, permissionStyles.optionTextPrimary]
    : permissionStyles.optionText;
  const colorMapping = isPrimary ? primaryColorMapping : mutedColorMapping;
  return (
    <PressHighlight
      accessibilityRole="button"
      testID={testID}
      style={buttonStyle}
      onPress={handlePress}
      disabled={isResponding}
    >
      {isRespondingAction ? (
        <ThemedLoadingSpinner size="small" uniProps={colorMapping} />
      ) : (
        <View style={permissionStyles.optionContent}>
          <Icon size={14} uniProps={colorMapping} />
          <Text style={optionTextStyle}>{action.label}</Text>
        </View>
      )}
    </PressHighlight>
  );
}

export interface PermissionRequestCardProps {
  permission: PendingPermission;
  client?: DaemonClient | null;
  serverId?: string;
  readOnly?: boolean;
  layout?: "takeover";
  /**
   * THOR(approval-takeover): the bottom host passes its view of the shared request owner.
   */
  controller?: PermissionRequestController;
  /** THOR(ux-v2/F-02): where this request sits in the queue, printed as "1/2". */
  queue?: ApprovalQueuePosition;
  /** THOR(ux-v2/F-02): gamepad letters the lower screen draws on its two end actions. */
  takeoverBadges?: ApprovalTakeoverBadges;
}

/** THOR(ux-v2/F-02): the lower screen's queue position for the request on screen. */
export interface ApprovalQueuePosition {
  position: number;
  total: number;
}

/**
 * THOR(ux-v2/F-02): the gamepad hints the lower screen prints on the ends of a card's action bar.
 * The discs are Thor components, so the lower screen builds them and hands them in as icons.
 */
export interface ApprovalTakeoverBadges {
  /** Action that dismisses the request (Ⓑ, the pad's left button). */
  deny: ReactElement;
  /** Action that accepts it (Ⓐ, the pad's right button). */
  primary: ReactElement;
}

export function PermissionRequestCard(props: PermissionRequestCardProps) {
  if (props.controller) {
    return (
      <PermissionRequestCardBody
        permission={props.permission}
        serverId={props.serverId}
        layout={props.layout}
        controller={props.controller}
        readOnly={props.readOnly}
        queue={props.queue}
        takeoverBadges={props.takeoverBadges}
      />
    );
  }
  return <OwnedPermissionRequestCard {...props} />;
}

function OwnedPermissionRequestCard({
  permission,
  client,
  serverId,
  readOnly,
  layout,
  queue,
  takeoverBadges,
}: PermissionRequestCardProps) {
  const controller = usePermissionRequestControllerOwner({
    permission,
    client: client ?? null,
    serverId,
  });
  return (
    <PermissionRequestCardBody
      permission={permission}
      serverId={serverId}
      layout={layout}
      controller={controller}
      readOnly={readOnly}
      queue={queue}
      takeoverBadges={takeoverBadges}
    />
  );
}

function PermissionRequestCardBody({
  permission,
  serverId,
  layout,
  controller,
  readOnly = false,
  queue,
  takeoverBadges,
}: {
  permission: PendingPermission;
  serverId?: string;
  layout?: "takeover";
  controller: PermissionRequestController;
  readOnly?: boolean;
  queue?: ApprovalQueuePosition;
  takeoverBadges?: ApprovalTakeoverBadges;
}) {
  const { t } = useTranslation();
  const isMobile = useIsCompactFormFactor();
  const { isResponding, respondingActionId } = controller;

  const { request } = permission;
  const isPlanRequest = request.kind === "plan";
  const title = isPlanRequest
    ? t("agentStream.permission.plan")
    : (request.title ?? request.name ?? t("agentStream.permission.required"));
  const description = request.description ?? "";
  const resolvedToolCallDetail = useMemo(
    () =>
      request.detail ?? {
        type: "unknown" as const,
        input: request.input ?? null,
        output: null,
      },
    [request.detail, request.input],
  );
  const resolvedActions = useMemo((): AgentPermissionAction[] => {
    if (request.kind === "question") {
      return [];
    }
    if (Array.isArray(request.actions) && request.actions.length > 0) {
      return request.actions;
    }
    return [
      {
        id: "reject",
        label: t("agentStream.permission.deny"),
        behavior: "deny",
        variant: "danger",
        intent: "dismiss",
      },
      {
        id: "accept",
        label: isPlanRequest
          ? t("agentStream.permission.implement")
          : t("agentStream.permission.accept"),
        behavior: "allow",
        variant: "primary",
      },
    ];
  }, [isPlanRequest, request, t]);

  const planMarkdown = useMemo(() => {
    if (!request) {
      return undefined;
    }
    const planFromMetadata =
      typeof request.metadata?.planText === "string" ? request.metadata.planText : undefined;
    if (planFromMetadata) {
      return planFromMetadata;
    }
    const candidate = request.input?.["plan"];
    if (typeof candidate === "string") {
      return candidate;
    }
    return undefined;
  }, [request]);

  const optionsContainerStyle = useMemo(
    () => [
      permissionStyles.optionsContainer,
      (!isMobile || layout === "takeover") && permissionStyles.optionsContainerDesktop,
    ],
    [isMobile, layout],
  );

  // THOR(ux-v2/F-02): the queue position the lower screen shows above the card's body. It replaces
  // the card's own title row, which repeated the agent name the page header already carries.
  const queueBadge =
    queue && queue.total > 1 ? (
      <View testID="approval-takeover-queue-badge">
        <StatusBadge variant="warning" size="sm" label={`${queue.position}/${queue.total}`} />
      </View>
    ) : null;

  const responseError = controller.isError ? (
    <Alert
      variant="error"
      title={controller.errorMessage || t("message.question.responseFailed")}
      testID="permission-response-error"
    />
  ) : null;

  const actionButtons = resolvedActions.map((action) => {
    const isPrimary = action.variant === "primary";
    const isRespondingAction = respondingActionId === action.id;
    const Icon = action.behavior === "allow" ? ThemedCheckIcon : ThemedXIcon;
    let testID: string;
    if (action.behavior === "deny") testID = "permission-request-deny";
    else if (action.id === "accept" || action.id === "implement")
      testID = "permission-request-accept";
    else testID = `permission-request-action-${action.id}`;

    return (
      <PermissionActionButton
        key={action.id}
        action={action}
        isRespondingAction={isRespondingAction}
        isResponding={isResponding}
        isPrimary={isPrimary}
        takeoverLayout={layout === "takeover"}
        Icon={Icon}
        testID={testID}
        onPress={controller.respondToAction}
      />
    );
  });

  const actionOptions = <View style={optionsContainerStyle}>{actionButtons}</View>;

  function renderFooter() {
    if (readOnly && !controller.isError) return null;
    if (readOnly)
      return (
        <Alert
          variant="error"
          title={controller.errorMessage || t("message.question.responseFailed")}
          testID="permission-response-error"
        />
      );
    return (
      <>
        <Text testID="permission-request-question" style={permissionStyles.question}>
          {t("agentStream.permission.question")}
        </Text>

        {responseError}

        {actionOptions}
      </>
    );
  }

  const footer = renderFooter();

  if (request.kind === "question") {
    return (
      <QuestionFormCard
        permission={permission}
        serverId={serverId}
        layout={layout}
        queue={queue}
        takeoverBadges={takeoverBadges}
        onRespond={controller.respond}
        isResponding={isResponding}
        responseError={controller.responseError}
        readOnly={readOnly}
      />
    );
  }

  if (isPlanRequest && planMarkdown) {
    return (
      <PlanCard
        title={title}
        description={description}
        text={planMarkdown}
        outcome="pending"
        footer={footer}
        testID="permission-plan-card"
        disableOuterSpacing
      />
    );
  }

  const toolBody = (
    <>
      {description ? <Text style={permissionStyles.description}>{description}</Text> : null}

      {planMarkdown ? (
        <PlanCard
          title={t("agentStream.permission.proposedPlan")}
          text={planMarkdown}
          testID="permission-plan-card"
          disableOuterSpacing
        />
      ) : null}

      {!isPlanRequest ? (
        <ToolCallDetailsContent detail={resolvedToolCallDetail} maxHeight={200} />
      ) : null}
    </>
  );

  // THOR(ux-v2/F-02): on the lower screen the tool request shares the question card's frame — the
  // body scrolls, the provider's actions stay pinned under it. The card's own title row is gone:
  // the page header already names the agent, so the queue position sits beside the tool name.
  if (layout === "takeover" && !readOnly) {
    return (
      <View style={permissionStyles.takeoverCard} testID="permission-takeover-card">
        <ScrollView
          style={permissionStyles.takeoverBody}
          contentContainerStyle={permissionStyles.takeoverBodyContent}
          keyboardShouldPersistTaps="handled"
          testID="approval-takeover-scroll"
        >
          <View style={permissionStyles.takeoverTitleRow}>
            <Text style={permissionStyles.takeoverTitle}>{title}</Text>
            {queueBadge}
          </View>
          {toolBody}
        </ScrollView>
        <View style={permissionStyles.takeoverActions} testID="approval-takeover-actions">
          {responseError}
          {actionOptions}
        </View>
      </View>
    );
  }

  return (
    <View style={permissionStyles.container}>
      <Text style={permissionStyles.title}>{title}</Text>

      {toolBody}

      {footer}
    </View>
  );
}

const permissionStyles = StyleSheet.create((theme) => ({
  container: {
    marginVertical: theme.spacing[3],
    padding: theme.spacing[3],
    borderRadius: theme.spacing[2],
    borderWidth: 1,
    gap: theme.spacing[2],
    backgroundColor: theme.colors.surface1,
    borderColor: theme.colors.border,
  },
  title: {
    fontSize: theme.fontSize.base,
    lineHeight: 22,
    color: theme.colors.foreground,
  },
  // THOR(ux-v2/F-02): the lower screen's card fills the page below its header, so it carries no
  // border or fill of its own and lets the body scroll between the title row and the action bar.
  takeoverCard: {
    flex: 1,
    minHeight: 0,
  },
  takeoverBody: {
    flex: 1,
    minHeight: 0,
  },
  takeoverBodyContent: {
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[3],
    gap: theme.spacing[3],
  },
  takeoverTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing[2],
    minHeight: 28,
  },
  takeoverTitle: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: theme.fontSize.lg,
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.foreground,
  },
  takeoverActions: {
    flexShrink: 0,
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[3],
    borderTopWidth: theme.borderWidth[1],
    borderTopColor: theme.colors.border,
  },
  description: {
    fontSize: theme.fontSize.base,
    lineHeight: 20,
    color: theme.colors.foregroundMuted,
  },
  section: {
    gap: theme.spacing[2],
  },
  sectionTitle: {
    fontSize: theme.fontSize.sm,
  },
  question: {
    fontSize: theme.fontSize.base,
    marginTop: theme.spacing[1],
    marginBottom: theme.spacing[1],
    color: theme.colors.foregroundMuted,
  },
  optionsContainer: {
    gap: theme.spacing[2],
  },
  optionsContainerDesktop: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    alignItems: "center",
    width: "100%",
  },
  optionButton: {
    paddingVertical: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    borderRadius: theme.borderRadius.md,
    alignItems: "center",
    borderWidth: theme.borderWidth[1],
    backgroundColor: theme.colors.surface1,
    borderColor: theme.colors.borderAccent,
  },
  takeoverOption: {
    minHeight: theme.spacing[12],
    flexGrow: 1,
    flexBasis: "40%",
    justifyContent: "center",
  },
  optionButtonHovered: {
    backgroundColor: theme.colors.surface2,
  },
  optionButtonPressed: {
    opacity: 0.9,
  },
  optionContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  optionText: {
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foregroundMuted,
  },
  optionTextPrimary: {
    color: theme.colors.foreground,
  },
}));
