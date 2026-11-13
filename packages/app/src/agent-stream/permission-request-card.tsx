import { Alert } from "@/components/ui/alert";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useCallback, useMemo, type ReactElement } from "react";
import { View, Text, type PressableStateCallbackType } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { useIsCompactFormFactor } from "@/constants/layout";
import { wrapFocusSlot, type FocusSlot } from "@/components/ui/focus-slot";
import { Check, X } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { PressHighlight } from "@/components/ui/press-highlight";
import { ScrollableCodeSurface } from "@/components/ui/scrollable-code-surface";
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
  Icon: typeof ThemedCheckIcon;
  testID: string;
  onPress: (action: AgentPermissionAction) => void;
}

function PermissionActionButton({
  action,
  isRespondingAction,
  isResponding,
  isPrimary,
  Icon,
  testID,
  onPress,
}: PermissionActionButtonProps) {
  const handlePress = useCallback(() => onPress(action), [onPress, action]);
  const buttonStyle = useCallback(pressableStyle, []);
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
  /**
   * THOR(ux-v2/R1-10): the tool's name as the lower screen prints it above a tool request. The
   * upper screen keeps the provider's own title.
   */
  takeoverTitle?: string | null;
  /** THOR(ux-v2) S-12: wraps the card's actions for the lower screen's cursor. */
  focusSlot?: FocusSlot;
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
        takeoverTitle={props.takeoverTitle}
        focusSlot={props.focusSlot}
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
  takeoverTitle,
  focusSlot,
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
      focusSlot={focusSlot}
      takeoverBadges={takeoverBadges}
      takeoverTitle={takeoverTitle}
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
  takeoverTitle,
  focusSlot,
}: {
  permission: PendingPermission;
  serverId?: string;
  layout?: "takeover";
  controller: PermissionRequestController;
  readOnly?: boolean;
  queue?: ApprovalQueuePosition;
  takeoverBadges?: ApprovalTakeoverBadges;
  takeoverTitle?: string | null;
  focusSlot?: FocusSlot;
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

  // THOR(ux-v2/F-03): the lower screen's body is the tool's name and its arguments, not the
  // transcript's structured detail view.
  const preview = useMemo(
    () => (isPlanRequest ? null : formatTakeoverPreview(request.input)),
    [isPlanRequest, request.input],
  );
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

  const errorMessage = controller.isError
    ? controller.errorMessage || t("message.question.responseFailed")
    : null;
  const responseError = errorMessage ? (
    <Alert variant="error" title={errorMessage} testID="permission-response-error" />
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
        focusSlot={focusSlot}
        responseError={controller.responseError}
        readOnly={readOnly}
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

  // THOR(ux-v2/F-02/F-03): on the lower screen a tool request shares the question card's frame —
  // the body scrolls, the provider's own actions stay pinned under it as an action bar. That frame
  // lives in its own component; everything above it is what both screens share.
  if (layout === "takeover" && !readOnly) {
    return (
      <TakeoverPermissionCard
        title={title}
        toolTitle={takeoverTitle}
        description={description}
        preview={preview}
        queue={queue}
        planMarkdown={isPlanRequest ? (planMarkdown ?? null) : null}
        actions={resolvedActions}
        badges={takeoverBadges}
        isResponding={isResponding}
        respondingActionId={respondingActionId}
        errorMessage={errorMessage}
        onRespond={controller.respondToAction}
        focusSlot={focusSlot}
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

  return (
    <View style={permissionStyles.container}>
      <Text style={permissionStyles.title}>{title}</Text>

      {toolBody}

      {footer}
    </View>
  );
}

/** THOR(ux-v2/R1-10): six lines of `fontSize.code` text (line height 18) plus 12dp padding. */
export const TAKEOVER_PREVIEW_MAX_HEIGHT = 6 * 18 + 24;

/**
 * THOR(compact-actions) 卡 R2-03: 32dp 按钮的命中区上下各 6dp，撑满 44dp 的条高，左右各 8dp。
 * 上游文件不 import `@/dual-screen/`，所以这四个数字写在这里（与 `THOR_BOTTOM` 的同名常量一致）。
 */
const TAKEOVER_ACTION_HIT_SLOP = { top: 6, bottom: 6, left: 8, right: 8 } as const;

/**
 * THOR(ux-v2/F-03): the tool's arguments as the provider passed them, printed as text. A tool with
 * no arguments has nothing to preview, and neither does an empty object.
 */
export function formatPermissionPreview(
  input: Record<string, unknown> | null | undefined,
): string | null {
  if (input == null) return null;
  const text = JSON.stringify(input, null, 2);
  if (!text || text === "{}") return null;
  return text;
}

/**
 * THOR(ux-v2/R1-10): what the lower screen prints in the preview box.
 *
 * A command tool's arguments are the command; printing them as JSON wrapped the command in a
 * `{ "command": … }` shell the user had to read past. Everything else keeps the JSON.
 */
export function formatTakeoverPreview(
  input: Record<string, unknown> | null | undefined,
): string | null {
  return resolveCommandPreview(input) ?? formatPermissionPreview(input);
}

/** The command a tool is about to run, when its arguments carry one. */
function resolveCommandPreview(input: Record<string, unknown> | null | undefined): string | null {
  if (input == null) return null;
  for (const key of ["command", "cmd"]) {
    const value = input[key];
    if (typeof value === "string" && value.trim().length > 0) return value;
  }
  return null;
}

interface TakeoverActionButton {
  action: AgentPermissionAction;
  testID: string;
  /** The gamepad disc to print on this button, if the lower screen gave one. */
  badge?: ReactElement;
  /** The one filled button: the first allow-shaped action. */
  isPrimary: boolean;
}

/**
 * THOR(ux-v2/F-03): the action bar's order, left to right.
 *
 * Providers list their actions in their own order, and the card keeps that order — except for the
 * two ends, which belong to the pad: the deny-shaped actions come first (Ⓑ is the leftmost), and
 * the first allow-shaped one goes last (Ⓐ is the rightmost), so "dismiss" is never under the A
 * thumb. Everything else keeps the provider's sequence between them.
 */
export function orderTakeoverActions(
  actions: readonly AgentPermissionAction[],
  badges?: ApprovalTakeoverBadges,
): TakeoverActionButton[][] {
  const deny = actions.filter((action) => action.behavior === "deny");
  const allow = actions.filter((action) => action.behavior === "allow");
  const other = actions.filter(
    (action) => action.behavior !== "deny" && action.behavior !== "allow",
  );
  const primary = allow.find(() => true);
  const firstDeny = deny.find(() => true);
  const secondaryAllows = allow.filter((action) => action !== primary);
  const ordered = [...deny, ...other, ...secondaryAllows, ...(primary ? [primary] : [])];
  const buttons = ordered.map((action): TakeoverActionButton => {
    const isPrimary = action === primary;
    let testID: string;
    if (action.behavior === "deny") testID = "permission-request-deny";
    else if (action.id === "accept" || action.id === "implement") {
      testID = "permission-request-accept";
    } else testID = `permission-request-action-${action.id}`;
    let badge: ReactElement | undefined;
    if (isPrimary) badge = badges?.primary;
    else if (action === firstDeny) badge = badges?.deny;
    return { action, testID, badge, isPrimary };
  });
  // Up to two actions share one 44dp line; a third makes a second line instead of squeezing the
  // labels.
  if (buttons.length <= 2) return buttons.length > 0 ? [buttons] : [];
  const rows: TakeoverActionButton[][] = [];
  for (let index = 0; index < buttons.length; index += 2) {
    rows.push(buttons.slice(index, index + 2));
  }
  return rows;
}

/**
 * THOR(ux-v2/F-03): the lower screen's tool request. It shares the question card's frame — a title
 * row with the queue position, a body that takes what is left, an action bar pinned under it — and
 * prints the tool's arguments on a code surface instead of the transcript's detail view.
 *
 * The action bar keeps the provider's own actions; only their order and the pad's letters are the
 * card's (see `orderTakeoverActions`).
 */
function TakeoverPermissionCard({
  title,
  toolTitle,
  description,
  preview,
  queue,
  planMarkdown,
  actions,
  badges,
  isResponding,
  respondingActionId,
  errorMessage,
  onRespond,
  focusSlot,
}: {
  title: string;
  toolTitle?: string | null;
  description: string;
  preview: string | null;
  queue?: ApprovalQueuePosition;
  planMarkdown: string | null;
  actions: readonly AgentPermissionAction[];
  badges?: ApprovalTakeoverBadges;
  isResponding: boolean;
  respondingActionId: string | null;
  errorMessage: string | null;
  onRespond: (action: AgentPermissionAction) => void;
  focusSlot?: FocusSlot;
}) {
  const rows = useMemo(() => orderTakeoverActions(actions, badges), [actions, badges]);
  return (
    <View style={permissionStyles.takeoverCard} testID="permission-takeover-card">
      <ScrollView
        style={permissionStyles.takeoverBody}
        contentContainerStyle={permissionStyles.takeoverBodyContent}
        keyboardShouldPersistTaps="handled"
        testID="approval-takeover-scroll"
      >
        <View style={permissionStyles.takeoverTitleRow}>
          {/* R1-10: one line naming the tool, so the body starts with the arguments themselves. */}
          <Text
            style={permissionStyles.takeoverTitle}
            numberOfLines={1}
            testID="approval-takeover-tool"
          >
            {toolTitle ?? title}
          </Text>
          {queue && queue.total > 1 ? (
            <View testID="approval-takeover-queue-badge">
              <StatusBadge variant="warning" size="sm" label={`${queue.position}/${queue.total}`} />
            </View>
          ) : null}
        </View>
        {description ? (
          <Text style={permissionStyles.description} numberOfLines={3}>
            {description}
          </Text>
        ) : null}
        {preview ? (
          <ScrollableCodeSurface
            tone="surface2"
            bordered={false}
            horizontal={false}
            maxHeight={TAKEOVER_PREVIEW_MAX_HEIGHT}
            style={permissionStyles.takeoverPreview}
            contentContainerStyle={permissionStyles.takeoverPreviewContent}
            testID="approval-takeover-preview"
          >
            {preview}
          </ScrollableCodeSurface>
        ) : null}
        {planMarkdown ? (
          <PlanCard
            title={title}
            text={planMarkdown}
            outcome="pending"
            testID="permission-plan-card"
            disableOuterSpacing
          />
        ) : null}
      </ScrollView>

      <View style={permissionStyles.takeoverActions} testID="approval-takeover-actions">
        {errorMessage ? (
          <Alert variant="error" title={errorMessage} testID="permission-response-error" />
        ) : null}
        {rows.map((row) => (
          <View key={row[0].action.id} style={permissionStyles.takeoverActionRow}>
            {row.map((button) => (
              <TakeoverActionButton
                key={button.action.id}
                button={button}
                isResponding={isResponding}
                respondingActionId={respondingActionId}
                onRespond={onRespond}
                focusSlot={focusSlot}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

function TakeoverActionButton({
  button,
  isResponding,
  respondingActionId,
  onRespond,
  focusSlot,
}: {
  button: TakeoverActionButton;
  isResponding: boolean;
  respondingActionId: string | null;
  onRespond: (action: AgentPermissionAction) => void;
  focusSlot?: FocusSlot;
}) {
  const { action } = button;
  const handlePress = useCallback(() => onRespond(action), [onRespond, action]);
  // THOR(ux-v2) S-12: the Ⓐ action is the card's first stop, so the cursor lands on the button the
  // pad's A presses.
  return wrapFocusSlot(
    focusSlot,
    {
      id: takeOverActionFocusId(button),
      onActivate: handlePress,
      initial: button.isPrimary,
      // THOR(ux-v2) R1-04: a `Button` is drawn as a pill, so the ring is one too.
      shape: "pill",
    },
    <Button
      // THOR(compact-actions): the dismiss-shaped actions are the lightest ones on the bar; the
      // provider's primary action keeps the accent.
      variant={button.isPrimary ? "default" : "ghost"}
      leftIcon={button.badge}
      hitSlop={TAKEOVER_ACTION_HIT_SLOP}
      onPress={handlePress}
      disabled={isResponding}
      loading={respondingActionId === action.id}
      accessibilityLabel={action.label}
      testID={button.testID}
      style={permissionStyles.takeoverAction}
    >
      {action.label}
    </Button>,
  );
}

/** THOR(ux-v2) S-12: the cursor id of one action-bar button. */
function takeOverActionFocusId(button: TakeoverActionButton): string {
  return `permission-action-focus-${button.action.id}`;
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
  // THOR(ux-v2/F-03, compact-actions): the action bar grows with its rows instead of squeezing a
  // third action onto the first line: 6 + 32 + 6 = 44dp for one row, two rows add another 40.
  takeoverActions: {
    flexShrink: 0,
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    paddingVertical: 6,
    borderTopWidth: theme.borderWidth[1],
    borderTopColor: theme.colors.border,
  },
  // THOR(compact-actions): the buttons sit on the bar's right end, 8dp apart, as wide as their
  // labels; they no longer divide the row between them.
  takeoverActionRow: {
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "flex-end",
    gap: theme.spacing[2],
  },
  takeoverAction: {
    height: 32,
    minHeight: 32,
    minWidth: 72,
    paddingHorizontal: theme.spacing[3],
  },
  takeoverPreviewContent: {
    padding: theme.spacing[3],
  },
  // THOR(ux-v2/R1-10): a rounded box on `surface2`, without the border the shared surface adds.
  takeoverPreview: {
    borderRadius: theme.borderRadius.lg,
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
