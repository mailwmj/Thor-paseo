import { Alert } from "@/components/ui/alert";
import { useSystemSpeech } from "@/dual-overlays";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { ScrollView } from "@/components/ui/scroll-view";
import { useFocusScroll } from "@/components/ui/focus-scroll";
import {
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import {
  View,
  Text,
  Pressable,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextInputSelectionChangeEventData,
  type PressableStateCallbackType,
} from "react-native";
import { StyleSheet, useUnistyles } from "react-native-unistyles";
import { useIsCompactFormFactor } from "@/constants/layout";
import { Check, X } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import type { PendingPermission } from "@/types/shared";
import type { AgentPermissionResponse } from "@getpaseo/protocol/agent-types";
import { isWeb } from "@/constants/platform";
import { EditingTextInput as TextInput } from "@/components/ui/text-input";
import { EdgeFade } from "@/components/ui/edge-fade";
import type { EditingTextInputHandle } from "@/components/ui/text-input/types";
import { ScrollableCodeSurface } from "@/components/ui/scrollable-code-surface";
import { MarkdownRenderer } from "@/components/markdown/renderer";
import {
  getQuestionFormDraft,
  saveQuestionFormDraft,
  subscribeQuestionFormDraft,
  type QuestionFormDraft,
} from "./question-form-card-draft-cache";
import { permissionIdentity } from "@/agent-stream/permission-request-controller";
import {
  areQuestionsAnswered,
  buildQuestionFormAnswers,
  isQuestionAnswered,
  parseQuestionFormQuestions,
  questionShowsTextInput,
  resolveDismissLabel,
  shouldSubmitEmptyOnDismiss,
  type QuestionFormQuestion,
  type QuestionOption,
} from "./question-form-card-core";
import { wrapFocusClip, wrapFocusSlot, type FocusSlot } from "./ui/focus-slot";

// THOR(approval-takeover): Cache draft answers across container switches.
export { clearQuestionFormDraft, getQuestionFormDraft } from "./question-form-card-draft-cache";

/**
 * THOR(ux-v2) S-12: the cursor ids of everything on the lower screen's question card. The card's
 * own components draw these elements, so the ids are built here and the slot decides what to wrap.
 */
export function questionOptionFocusId(qIndex: number, optIndex: number): string {
  return `question-form-option-${qIndex}-${optIndex}`;
}

export const QUESTION_OTHER_FOCUS_ID = "question-form-other";
export const QUESTION_DISMISS_FOCUS_ID = "question-form-dismiss";
export const QUESTION_PRIMARY_FOCUS_ID = "question-form-primary";

/** THOR(ux-v2) S-12: a pagination pill's id. */
function questionNavFocusId(qIndex: number): string {
  return `question-form-nav-${qIndex}`;
}

/**
 * THOR(ux-v2/R1-03): the cursor's slot for the card's scrolling body. Every element inside it is
 * revealed whole before its ring is drawn, and its ring belongs to the body's clipped layer.
 */
function bodyFocusSlot(
  focusSlot: FocusSlot | undefined,
  reveal: (rect: { y: number; height: number }) => void,
): FocusSlot | undefined {
  if (!focusSlot) return undefined;
  return (spec, node) => focusSlot({ ...spec, clipped: true, scrollIntoView: reveal }, node);
}

interface QuestionFormCardProps {
  permission: PendingPermission;
  serverId?: string;
  layout?: "takeover";
  /** THOR(ux-v2/F-02): where this request sits in the queue, printed as "1/2". */
  queue?: { position: number; total: number };
  /** THOR(ux-v2/F-02): gamepad discs for the action bar's two ends. */
  takeoverBadges?: { deny: ReactElement; primary: ReactElement };
  onRespond: (response: AgentPermissionResponse) => void;
  isResponding: boolean;
  responseError: string | null;
  readOnly?: boolean;
  /** THOR(ux-v2) S-12: wraps this card's buttons and rows for the lower screen's cursor. */
  focusSlot?: FocusSlot;
}

const IS_WEB = isWeb;
/**
 * THOR(compact-actions) 卡 R2-03: 32dp 按钮的命中区上下各 6dp，撑满 44dp 的条高，左右各 8dp。
 * 上游文件不 import `@/dual-screen/`，所以这四个数字写在这里（与 `THOR_BOTTOM` 的同名常量一致）。
 */
const TAKEOVER_ACTION_HIT_SLOP = { top: 6, bottom: 6, left: 8, right: 8 } as const;
// Native previews are uncapped: inside the option's Pressable, Android never hands a
// drag to the preview's nested scroll, so lines past a cap would be unreachable.
const OPTION_PREVIEW_MAX_HEIGHT = IS_WEB ? 240 : undefined;
/**
 * THOR(ux-v2/R2-05): the height of the body's bottom fade. It is also the part of the body's box
 * a cursor stop must stay out of, so the ring is never drawn under the fade (card R2-06).
 */
const TAKEOVER_FADE_HEIGHT = 32;

// Links are independent actions. Ignore repeat clicks so double-click text selection
// toggles an option only once.
function isNonAnsweringClick(event: GestureResponderEvent): boolean {
  if (!IS_WEB) return false;
  const click = event.nativeEvent as unknown as MouseEvent;
  if (click.detail > 1) return true;
  const target = click.target as Element | null;
  return Boolean(target?.closest("a"));
}

function getQuestionInputPlaceholder({
  question,
  answerPlaceholder,
  otherPlaceholder,
}: {
  question: QuestionFormQuestion;
  answerPlaceholder: string;
  otherPlaceholder: string;
}): string {
  return (
    question.placeholder ?? (question.options.length === 0 ? answerPlaceholder : otherPlaceholder)
  );
}

interface QuestionOptionRowProps {
  qIndex: number;
  optIndex: number;
  option: QuestionOption;
  isSelected: boolean;
  multiSelect: boolean;
  isResponding: boolean;
  /** THOR(ux-v2/F-02): the lower screen's roomier row and its larger label. */
  takeover: boolean;
  onToggle: (qIndex: number, optIndex: number, multiSelect: boolean) => void;
  /** THOR(ux-v2) S-12: wraps the row for the lower screen's cursor. */
  focusSlot?: FocusSlot;
}

function QuestionOptionRow({
  qIndex,
  optIndex,
  option,
  isSelected,
  multiSelect,
  isResponding,
  takeover,
  onToggle,
  focusSlot,
}: QuestionOptionRowProps) {
  const { theme } = useUnistyles();

  const toggle = useCallback(
    () => onToggle(qIndex, optIndex, multiSelect),
    [onToggle, qIndex, optIndex, multiSelect],
  );
  const handlePress = useCallback(
    (event: GestureResponderEvent) => {
      if (isNonAnsweringClick(event)) return;
      toggle();
    },
    [toggle],
  );

  const pressableStyle = useCallback(
    ({ pressed, hovered }: PressableStateCallbackType & { hovered?: boolean }) => [
      styles.optionItem,
      takeover && styles.optionItemTakeover,
      (Boolean(hovered) || isSelected) && {
        backgroundColor: theme.colors.surface2,
      },
      pressed && styles.optionItemPressed,
    ],
    [isSelected, takeover, theme.colors.surface2],
  );

  const accessibilityState = useMemo(() => ({ checked: isSelected }), [isSelected]);

  // Static left-side control: square for multi-select, circle for single-select.
  // Always rendered so toggling only swaps fill/border — the row never reflows.
  const controlStyle = useMemo(
    () => [
      styles.selectionControl,
      takeover && styles.selectionControlTakeover,
      multiSelect ? styles.selectionControlCheckbox : styles.selectionControlRadio,
      {
        borderColor: isSelected ? theme.colors.accent : theme.colors.foregroundExtraMuted,
        backgroundColor: isSelected && multiSelect ? theme.colors.accent : "transparent",
      },
    ],
    [isSelected, multiSelect, takeover, theme.colors.accent, theme.colors.foregroundExtraMuted],
  );
  const radioDotStyle = useMemo(
    () => [styles.selectionRadioDot, { backgroundColor: theme.colors.accent }],
    [theme.colors.accent],
  );

  // THOR(ux-v2/R2-05): one line keeps a third option above the fold, and only the option the user
  // picked expands: picking is the action that asks for the whole description, moving the cursor
  // around is not.
  let description: ReactNode = null;
  if (option.description && takeover) {
    description = (
      <Text
        style={styles.optionDescriptionTakeover}
        numberOfLines={isSelected ? undefined : 1}
        testID="question-form-option-description"
      >
        {option.description}
      </Text>
    );
  } else if (option.description) {
    description = (
      <View testID="question-form-option-description">
        <MarkdownRenderer text={option.description} compact muted />
      </View>
    );
  }

  return wrapFocusSlot(
    focusSlot,
    {
      id: questionOptionFocusId(qIndex, optIndex),
      onActivate: toggle,
      // The first option is where a card's cursor lands; without options the "other" input is.
      initial: qIndex === 0 && optIndex === 0,
    },
    <Pressable
      style={pressableStyle}
      onPress={handlePress}
      disabled={isResponding}
      accessibilityRole={multiSelect ? "checkbox" : "radio"}
      accessibilityLabel={option.label}
      accessibilityState={accessibilityState}
      aria-checked={isSelected}
    >
      <View style={styles.optionItemContent}>
        <View style={controlStyle}>
          {isSelected && multiSelect ? (
            <Check size={12} color={theme.colors.accentForeground} />
          ) : null}
          {isSelected && !multiSelect ? <View style={radioDotStyle} /> : null}
        </View>
        <View style={[styles.optionTextBlock, takeover && styles.optionTextBlockTakeover]}>
          {takeover ? (
            // THOR(ux-v2/R1-09): an option's name is plain text on the lower screen. The markdown
            // renderer turned file-shaped labels (`rounding.ts`) into green file links the cursor
            // could not open, so the label is printed as one `lg` line of foreground text.
            <Text style={styles.optionLabelTakeover} testID="question-form-option-label">
              {option.label}
            </Text>
          ) : (
            <MarkdownRenderer text={option.label} compact muted={!isSelected} selectable={false} />
          )}
          {description}
          {option.preview ? (
            // Shown for every option at once so they can be compared before picking.
            // Long lines wrap, as in Claude Code, since most previews are prose.
            <ScrollableCodeSurface
              tone="surface0"
              maxHeight={OPTION_PREVIEW_MAX_HEIGHT}
              horizontal={false}
              selectable={false}
              textStyle={styles.optionPreviewText}
              testID="question-form-option-preview"
            >
              {option.preview}
            </ScrollableCodeSurface>
          ) : null}
        </View>
      </View>
    </Pressable>,
  );
}

interface QuestionNavButtonProps {
  index: number;
  total: number;
  header: string;
  isActive: boolean;
  isAnswered: boolean;
  isResponding: boolean;
  /** THOR(ux-v2/R1-09): the lower screen's 32dp pill. */
  takeover?: boolean;
  onSelect: (index: number) => void;
  /** THOR(ux-v2) S-12: wraps the pill for the lower screen's cursor. */
  focusSlot?: FocusSlot;
}

function QuestionNavButton({
  index,
  total,
  header,
  isActive,
  isAnswered,
  isResponding,
  takeover = false,
  onSelect,
  focusSlot,
}: QuestionNavButtonProps) {
  const { theme } = useUnistyles();
  const accessibilityState = useMemo(() => ({ selected: isActive }), [isActive]);
  const handlePress = useCallback(() => {
    onSelect(index);
  }, [index, onSelect]);
  const pressableStyle = useCallback(
    ({ pressed, hovered }: PressableStateCallbackType & { hovered?: boolean }) => {
      return [
        styles.questionNavButton,
        takeover && styles.questionNavButtonTakeover,
        {
          backgroundColor:
            isActive || Boolean(hovered) ? theme.colors.surface2 : theme.colors.surface1,
          borderColor: isActive ? theme.colors.foregroundMuted : theme.colors.border,
        },
        pressed && styles.optionItemPressed,
      ];
    },
    [
      isActive,
      takeover,
      theme.colors.border,
      theme.colors.foregroundMuted,
      theme.colors.surface1,
      theme.colors.surface2,
    ],
  );
  const textStyle = useMemo(
    () => [
      styles.questionNavText,
      { color: isActive ? theme.colors.foreground : theme.colors.foregroundMuted },
    ],
    [isActive, theme.colors.foreground, theme.colors.foregroundMuted],
  );

  return wrapFocusSlot(
    focusSlot,
    {
      id: questionNavFocusId(index),
      onActivate: handlePress,
      // R1-04 left this one out while the pill was still a rounded rectangle; R1-09's 32dp pill is
      // a capsule, so the ring is one too.
      shape: takeover ? "pill" : undefined,
    },
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={`Question ${index + 1} of ${total}`}
      accessibilityState={accessibilityState}
      aria-selected={isActive}
      testID={`question-form-question-nav-${index + 1}`}
      style={pressableStyle}
      onPress={handlePress}
      disabled={isResponding}
    >
      {isAnswered ? (
        <Check
          size={12}
          color={isActive ? theme.colors.foreground : theme.colors.foregroundMuted}
        />
      ) : null}
      <Text style={textStyle} numberOfLines={1}>
        {header}
      </Text>
    </Pressable>,
  );
}

interface QuestionNavProps {
  questions: QuestionFormQuestion[];
  activeIndex: number;
  isAnswered: (qIndex: number) => boolean;
  isResponding: boolean;
  /** THOR(ux-v2/F-02): one row of pills that scrolls sideways inside the pagination row. */
  takeover?: boolean;
  onSelect: (index: number) => void;
  /** THOR(ux-v2) S-12: wraps each pill for the lower screen's cursor. */
  focusSlot?: FocusSlot;
}

// Titled tabs (one per question header) with a check on answered ones. Hidden for
// a lone question — a single "1 of 1" tab carries no information.
function QuestionNav({
  questions,
  activeIndex,
  isAnswered,
  isResponding,
  takeover = false,
  onSelect,
  focusSlot,
}: QuestionNavProps) {
  if (questions.length <= 1) {
    return null;
  }
  const pills = questions.map((question, qIndex) => (
    <QuestionNavButton
      key={question.header}
      index={qIndex}
      total={questions.length}
      header={question.header}
      isActive={qIndex === activeIndex}
      isAnswered={isAnswered(qIndex)}
      isResponding={isResponding}
      takeover={takeover}
      onSelect={onSelect}
      focusSlot={focusSlot}
    />
  ));
  // THOR(ux-v2/F-02): the lower screen's pagination row is one fixed-height line, so the pills
  // scroll sideways rather than wrapping and pushing the badge off the row.
  if (takeover) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        style={styles.takeoverNavScroll}
        contentContainerStyle={styles.takeoverNavContent}
        testID="question-form-question-nav"
      >
        {pills}
      </ScrollView>
    );
  }
  return (
    <View
      style={styles.questionNav}
      testID="question-form-question-nav"
      accessibilityRole="tablist"
    >
      {pills}
    </View>
  );
}

interface QuestionOtherInputProps {
  qIndex: number;
  inputRef: RefObject<EditingTextInputHandle | null>;
  accessibilityLabel: string;
  value: string;
  placeholder: string;
  isResponding: boolean;
  onChange: (qIndex: number, text: string) => void;
  onSubmit: () => void;
  takeover: boolean;
}

function questionInputKey(readOnly: boolean, index: number, text: string): string {
  return readOnly ? `view:${index}:${text}` : `edit:${index}`;
}

function QuestionOtherInput({
  qIndex,
  inputRef,
  accessibilityLabel,
  value,
  placeholder,
  isResponding,
  onChange,
  onSubmit,
  takeover,
}: QuestionOtherInputProps) {
  const { theme } = useUnistyles();
  const caretRef = useRef(value.length);
  const speech = useSystemSpeech({
    bottomSurface: takeover,
    readOnly: isResponding,
    read: () => ({ text: inputRef.current?.getText() ?? value, caret: caretRef.current }),
    write: (text, caret) => {
      caretRef.current = caret;
      inputRef.current?.replaceText(text, { start: caret, end: caret });
      onChange(qIndex, text);
    },
  });
  const handleSelectionChange = useCallback(
    (event: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
      caretRef.current = event.nativeEvent.selection.start;
    },
    [],
  );
  const handleChange = useCallback(
    (text: string) => {
      onChange(qIndex, text);
    },
    [onChange, qIndex],
  );
  const otherInputStyle = useMemo(
    () =>
      [
        styles.otherInput,
        {
          borderColor: value.length > 0 ? theme.colors.borderAccent : theme.colors.border,
          color: theme.colors.foreground,
          backgroundColor: theme.colors.surface2,
        },
        IS_WEB ? { outlineStyle: "none", outlineWidth: 0, outlineColor: "transparent" } : null,
      ] as const,
    [
      value.length,
      theme.colors.borderAccent,
      theme.colors.border,
      theme.colors.foreground,
      theme.colors.surface2,
    ],
  );
  return (
    <TextInput
      ref={inputRef}
      // @ts-expect-error - outlineStyle is web-only
      style={otherInputStyle}
      accessibilityLabel={accessibilityLabel}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.foregroundMuted}
      initialValue={value}
      onChangeText={handleChange}
      onFocus={speech.activate}
      onSelectionChange={handleSelectionChange}
      onSubmitEditing={onSubmit}
      editable={!isResponding}
      blurOnSubmit={false}
    />
  );
}

function resolveActiveQuestionIndex(
  questions: QuestionFormQuestion[] | null,
  activeQuestionIndex: number,
): number {
  return questions ? Math.min(activeQuestionIndex, questions.length - 1) : 0;
}

function resolveIsLastQuestion(
  questions: QuestionFormQuestion[] | null,
  activeQuestionIndex: number,
): boolean {
  return questions ? activeQuestionIndex === questions.length - 1 : true;
}

function useQuestionDraft(serverId: string | undefined, key: string, readOnly: boolean) {
  const permissionKey = permissionIdentity(serverId ?? "", key);
  const subscribe = useCallback(
    (listener: () => void) => subscribeQuestionFormDraft(permissionKey, listener),
    [permissionKey],
  );
  const getDraft = useCallback(() => getQuestionFormDraft(permissionKey), [permissionKey]);
  const { selections, otherTexts, activeQuestionIndex } = useSyncExternalStore(
    subscribe,
    getDraft,
    getDraft,
  );
  const updateDraft = useCallback(
    (update: (draft: QuestionFormDraft) => QuestionFormDraft) => {
      if (!readOnly)
        saveQuestionFormDraft(permissionKey, update(getQuestionFormDraft(permissionKey)));
    },
    [permissionKey, readOnly],
  );
  const setSelections = useCallback(
    (update: (value: QuestionFormDraft["selections"]) => QuestionFormDraft["selections"]) => {
      updateDraft((draft) => ({ ...draft, selections: update(draft.selections) }));
    },
    [updateDraft],
  );
  const setOtherTexts = useCallback(
    (update: (value: QuestionFormDraft["otherTexts"]) => QuestionFormDraft["otherTexts"]) => {
      updateDraft((draft) => ({ ...draft, otherTexts: update(draft.otherTexts) }));
    },
    [updateDraft],
  );
  const setActiveQuestionIndex = useCallback(
    (update: number | ((value: number) => number)) => {
      updateDraft((draft) => ({
        ...draft,
        activeQuestionIndex:
          typeof update === "function" ? update(draft.activeQuestionIndex) : update,
      }));
    },
    [updateDraft],
  );
  return {
    selections,
    otherTexts,
    activeQuestionIndex,
    setSelections,
    setOtherTexts,
    setActiveQuestionIndex,
  };
}

interface QuestionFormViewProps {
  permission: PendingPermission;
  serverId?: string;
  onRespond: (response: AgentPermissionResponse) => void;
  isResponding: boolean;
  responseError: string | null;
  readOnly: boolean;
}

/**
 * Everything the two question-card layouts share: the draft answers, what the active question
 * allows, and the actions that submit or dismiss them. The layouts below only decide where the
 * pieces go, so the lower screen's card and the timeline's card answer questions identically.
 */
interface QuestionFormView {
  questions: QuestionFormQuestion[];
  activeIndex: number;
  activeQuestion: QuestionFormQuestion | undefined;
  selected: Set<number>;
  otherText: string;
  showTextInput: boolean;
  otherInputRef: RefObject<EditingTextInputHandle | null>;
  readOnly: boolean;
  isInteractionLocked: boolean;
  pendingAction: "submit" | "dismiss" | null;
  primaryDisabled: boolean;
  primaryActionLabel: string;
  dismissLabel: string;
  responseError: string | null;
  navIsAnswered: (qIndex: number) => boolean;
  onToggleOption: (qIndex: number, optIndex: number, multiSelect: boolean) => void;
  onChangeOtherText: (qIndex: number, text: string) => void;
  onSelectQuestion: (index: number) => void;
  onDismiss: () => void;
  onPrimaryAction: () => void;
}

function useQuestionFormView({
  permission,
  serverId,
  onRespond,
  isResponding,
  responseError,
  readOnly,
}: QuestionFormViewProps): QuestionFormView | null {
  const { t } = useTranslation();
  const questions = useMemo(
    () => parseQuestionFormQuestions(permission.request.input),
    [permission.request.input],
  );

  const {
    selections,
    otherTexts,
    activeQuestionIndex,
    setSelections,
    setOtherTexts,
    setActiveQuestionIndex,
  } = useQuestionDraft(serverId, permission.key, readOnly);
  const otherInputRef = useRef<EditingTextInputHandle | null>(null);
  const [respondingAction, setRespondingAction] = useState<"submit" | "dismiss" | null>(null);

  const toggleOption = useCallback(
    (qIndex: number, optIndex: number, multiSelect: boolean) => {
      const current = selections[qIndex] ?? new Set<number>();
      const next = new Set(current);
      if (multiSelect) {
        if (next.has(optIndex)) {
          next.delete(optIndex);
        } else {
          next.add(optIndex);
        }
      } else if (next.has(optIndex)) {
        next.clear();
      } else {
        next.clear();
        next.add(optIndex);
      }

      setSelections((prev) => ({ ...prev, [qIndex]: next }));

      // Single-select: an option and a custom answer replace each other, as in Claude Code.
      // Multi-select keeps both. The editing surface owns its text and never replays state
      // (docs/forms.md), so clearing state alone would leave stale text on screen that
      // submit ignores; clear the surface explicitly.
      if (!multiSelect && otherTexts[qIndex]) {
        setOtherTexts((prev) => {
          const nextTexts = { ...prev };
          delete nextTexts[qIndex];
          return nextTexts;
        });
        otherInputRef.current?.replaceText("");
      }
    },
    [otherTexts, selections, setOtherTexts, setSelections],
  );

  const setOtherText = useCallback(
    (qIndex: number, text: string) => {
      setOtherTexts((prev) => ({ ...prev, [qIndex]: text }));
      const multiSelect = questions?.[qIndex]?.multiSelect ?? false;
      if (!multiSelect && text.length > 0) {
        setSelections((prev) => {
          if (!prev[qIndex] || prev[qIndex].size === 0) return prev;
          return { ...prev, [qIndex]: new Set<number>() };
        });
      }
    },
    [questions, setOtherTexts, setSelections],
  );

  const allAnswered = areQuestionsAnswered(questions, selections, otherTexts);
  const resolvedActiveQuestionIndex = resolveActiveQuestionIndex(questions, activeQuestionIndex);
  const activeQuestion = questions?.[resolvedActiveQuestionIndex];
  const activeQuestionAnswered = activeQuestion
    ? isQuestionAnswered(activeQuestion, resolvedActiveQuestionIndex, selections, otherTexts)
    : false;
  const isLastQuestion = resolveIsLastQuestion(questions, resolvedActiveQuestionIndex);

  const handleSubmit = useCallback(() => {
    if (!questions || !allAnswered || isResponding) return;
    setRespondingAction("submit");
    onRespond({
      behavior: "allow",
      updatedInput: {
        ...permission.request.input,
        answers: buildQuestionFormAnswers(questions, selections, otherTexts),
      },
    });
  }, [
    questions,
    allAnswered,
    isResponding,
    selections,
    otherTexts,
    onRespond,
    permission.request.input,
  ]);

  const handleDeny = useCallback(() => {
    if (!questions || isResponding) return;
    setRespondingAction("dismiss");
    if (shouldSubmitEmptyOnDismiss(questions)) {
      onRespond({
        behavior: "allow",
        updatedInput: {
          ...permission.request.input,
          answers: buildQuestionFormAnswers(questions, selections, otherTexts),
        },
      });
      return;
    }
    onRespond({
      behavior: "deny",
      message: "Dismissed by user",
    });
  }, [questions, isResponding, onRespond, otherTexts, permission.request.input, selections]);

  const handleSelectQuestion = useCallback(
    (index: number) => {
      setActiveQuestionIndex(index);
    },
    [setActiveQuestionIndex],
  );

  const navIsAnswered = useCallback(
    (qIndex: number) =>
      questions ? isQuestionAnswered(questions[qIndex], qIndex, selections, otherTexts) : false,
    [questions, selections, otherTexts],
  );

  const handlePrimaryAction = useCallback(() => {
    if (!isLastQuestion) {
      if (!activeQuestionAnswered || isResponding) return;
      setActiveQuestionIndex((index) => Math.min(index + 1, (questions?.length ?? 1) - 1));
      return;
    }
    handleSubmit();
  }, [
    activeQuestionAnswered,
    handleSubmit,
    isLastQuestion,
    isResponding,
    questions?.length,
    setActiveQuestionIndex,
  ]);

  if (!questions) {
    return null;
  }

  return {
    questions,
    activeIndex: resolvedActiveQuestionIndex,
    activeQuestion,
    selected: selections[resolvedActiveQuestionIndex] ?? new Set<number>(),
    otherText: otherTexts[resolvedActiveQuestionIndex] ?? "",
    showTextInput: questionShowsTextInput(questions[resolvedActiveQuestionIndex]),
    otherInputRef,
    readOnly,
    isInteractionLocked: isResponding || readOnly,
    pendingAction: isResponding ? respondingAction : null,
    primaryDisabled: isResponding || (isLastQuestion ? !allAnswered : !activeQuestionAnswered),
    primaryActionLabel: isLastQuestion ? t("message.question.submit") : t("message.question.next"),
    dismissLabel: resolveDismissLabel(questions, t("common.actions.dismiss")),
    responseError,
    navIsAnswered,
    onToggleOption: toggleOption,
    onChangeOtherText: setOtherText,
    onSelectQuestion: handleSelectQuestion,
    onDismiss: handleDeny,
    onPrimaryAction: handlePrimaryAction,
  };
}

export function QuestionFormCard({
  permission,
  serverId,
  layout,
  queue,
  takeoverBadges,
  onRespond,
  isResponding,
  responseError,
  readOnly = false,
  focusSlot,
}: QuestionFormCardProps) {
  const view = useQuestionFormView({
    permission,
    serverId,
    onRespond,
    isResponding,
    responseError,
    readOnly,
  });
  if (!view) {
    return null;
  }
  if (layout === "takeover") {
    return (
      <TakeoverQuestionCard
        view={view}
        queue={queue}
        badges={takeoverBadges}
        focusSlot={focusSlot}
      />
    );
  }
  return <InlineQuestionCard view={view} />;
}

/** The pagination pills. The lower screen puts them on one row that scrolls sideways. */
function QuestionNavRow({
  view,
  takeover,
  focusSlot,
}: {
  view: QuestionFormView;
  takeover: boolean;
  focusSlot?: FocusSlot;
}) {
  return (
    <QuestionNav
      questions={view.questions}
      activeIndex={view.activeIndex}
      isAnswered={view.navIsAnswered}
      isResponding={view.isInteractionLocked}
      takeover={takeover}
      onSelect={view.onSelectQuestion}
      focusSlot={focusSlot}
    />
  );
}

function QuestionPrompt({ view, takeover }: { view: QuestionFormView; takeover: boolean }) {
  return (
    <View
      testID="question-form-current-question"
      style={[styles.questionText, takeover && styles.questionTextTakeover]}
    >
      {/* The lower screen has room for the regular step, not the compact one. */}
      <MarkdownRenderer text={view.questions[view.activeIndex].question} compact={!takeover} />
    </View>
  );
}

/** The active question's option rows and its "other" input. */
function QuestionAnswers({
  view,
  takeover,
  focusSlot,
}: {
  view: QuestionFormView;
  takeover: boolean;
  focusSlot?: FocusSlot;
}) {
  const { t } = useTranslation();
  const activeQuestion = view.activeQuestion;
  if (!activeQuestion) {
    return null;
  }
  // Single-select radios need a group; checkboxes are valid standalone.
  const groupAccessibility = activeQuestion.multiSelect
    ? {}
    : ({
        accessibilityRole: "radiogroup",
        accessibilityLabel: activeQuestion.question,
      } as const);
  return (
    <View key={activeQuestion.question} style={styles.questionBlock}>
      {activeQuestion.options.length > 0 ? (
        <View
          style={[styles.optionsWrap, takeover && styles.optionsWrapTakeover]}
          {...groupAccessibility}
        >
          {activeQuestion.options.map((option, optIndex) => (
            <QuestionOptionRow
              key={option.label}
              qIndex={view.activeIndex}
              optIndex={optIndex}
              option={option}
              isSelected={view.selected.has(optIndex)}
              multiSelect={activeQuestion.multiSelect}
              isResponding={view.isInteractionLocked}
              takeover={takeover}
              onToggle={view.onToggleOption}
              focusSlot={focusSlot}
            />
          ))}
        </View>
      ) : null}
      {view.showTextInput
        ? wrapFocusSlot(
            focusSlot,
            {
              id: `${QUESTION_OTHER_FOCUS_ID}-${view.activeIndex}`,
              onActivate: () => view.otherInputRef.current?.focus(),
            },
            <QuestionOtherInput
              key={questionInputKey(view.readOnly, view.activeIndex, view.otherText)}
              qIndex={view.activeIndex}
              inputRef={view.otherInputRef}
              accessibilityLabel={activeQuestion.question}
              value={view.otherText}
              placeholder={getQuestionInputPlaceholder({
                question: activeQuestion,
                answerPlaceholder: t("message.question.answerPlaceholder"),
                otherPlaceholder: t("message.question.otherPlaceholder"),
              })}
              isResponding={view.isInteractionLocked}
              onChange={view.onChangeOtherText}
              onSubmit={view.onPrimaryAction}
              takeover={takeover}
            />,
          )
        : null}
    </View>
  );
}

/**
 * THOR(ux-v2/R1-09): whether the body still has content below its fold.
 *
 * The fade is painted from measured heights rather than from a guess, so it disappears exactly
 * when the last line reaches the fold. The measurements live in a ref: only the boolean that the
 * fade draws is state, so scrolling re-renders the card only when that boolean flips.
 */
function useScrollOverflow() {
  const [overflowing, setOverflowing] = useState(false);
  const measurements = useRef({ offset: 0, content: 0, viewport: 0 });
  const report = useCallback(() => {
    const { offset, content, viewport } = measurements.current;
    setOverflowing(content - viewport - offset > 1);
  }, []);
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      measurements.current.offset = event.nativeEvent.contentOffset.y;
      report();
    },
    [report],
  );
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      measurements.current.viewport = event.nativeEvent.layout.height;
      report();
    },
    [report],
  );
  const onContentSizeChange = useCallback(
    (_width: number, height: number) => {
      measurements.current.content = height;
      report();
    },
    [report],
  );
  return { overflowing, onScroll, onLayout, onContentSizeChange };
}

/**
 * THOR(ux-v2/F-02): the lower screen's question card. Three fixed bands — an optional pagination
 * row with the queue position, the body that takes whatever is left, and the action bar — so the
 * question and its options get the room the transcript had (16: a page of text, not a sliver).
 *
 * Layout only: `useQuestionFormView` owns the answers and the two actions.
 */
function TakeoverQuestionCard({
  view,
  queue,
  badges,
  focusSlot,
}: {
  view: QuestionFormView;
  queue?: { position: number; total: number };
  badges?: { deny: ReactElement; primary: ReactElement };
  focusSlot?: FocusSlot;
}) {
  const paginated = view.questions.length > 1;
  // THOR(ux-v2/R1-03): the body is the card's one scrolling region, so it is also what reveals the
  // cursor's stop and what clips its ring.
  // Card R2-06: the body's fade is drawn over its last 32dp, so that band is not part of what the
  // cursor may land in: a row revealed there would have its ring painted under the fade.
  const { scrollRef, scrollProps, reveal, scrollToTop } = useFocusScroll({
    bottomInset: TAKEOVER_FADE_HEIGHT,
  });
  const scrolledBodySlot = useMemo(() => bodyFocusSlot(focusSlot, reveal), [focusSlot, reveal]);
  const { overflowing, onScroll, onLayout, onContentSizeChange } = useScrollOverflow();
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollProps.onScroll?.(event);
      onScroll(event);
    },
    [onScroll, scrollProps],
  );
  const handleBodyLayout = useCallback(
    (event: LayoutChangeEvent) => {
      // The body's box is both what the fade measures and what the cursor has to fit a row into.
      scrollProps.onLayout?.(event);
      onLayout(event);
    },
    [onLayout, scrollProps],
  );
  const handleContentSizeChange = useCallback(
    (width: number, height: number) => {
      // The content's height is what the cursor's region clamps a stick step against.
      scrollProps.onContentSizeChange?.(width, height);
      onContentSizeChange(width, height);
    },
    [onContentSizeChange, scrollProps],
  );
  // THOR(ux-v2/R1-09): a question opens at its own top line, and so does the next one after a
  // pagination jump: the body never starts mid-question.
  useEffect(() => {
    scrollToTop();
  }, [scrollToTop, view.activeIndex]);
  // THOR(ux-v2/F-02): the queue position replaces the card's own title row, which repeated the
  // agent name the page header already carries. With several questions it sits on the pagination
  // row; with one there is no such row, so it moves left of the action bar's dismiss button.
  const queueBadge =
    queue && queue.total > 1 ? (
      <View style={styles.takeoverQueueBadge} testID="approval-takeover-queue-badge">
        <StatusBadge variant="warning" size="sm" label={`${queue.position}/${queue.total}`} />
      </View>
    ) : null;
  return (
    <View style={styles.takeoverCard} testID="question-form-card">
      {paginated ? (
        <View style={styles.takeoverNavRow} testID="question-form-nav-row">
          <QuestionNavRow view={view} takeover focusSlot={focusSlot} />
          {queueBadge}
        </View>
      ) : null}

      {wrapFocusClip(
        focusSlot,
        <View style={styles.takeoverBodyWrap} onLayout={handleBodyLayout}>
          <ScrollView
            ref={scrollRef}
            style={styles.takeoverBody}
            contentContainerStyle={styles.takeoverBodyContent}
            keyboardShouldPersistTaps="handled"
            onScroll={handleScroll}
            onContentSizeChange={handleContentSizeChange}
            scrollEventThrottle={16}
            testID="question-form-scroll"
          >
            <QuestionPrompt view={view} takeover />
            <QuestionAnswers view={view} takeover focusSlot={scrolledBodySlot} />
          </ScrollView>
          {overflowing ? (
            // THOR(ux-v2/R1-09): the body dissolves into the page where more rows wait below it.
            <View
              pointerEvents="none"
              style={styles.takeoverFade}
              testID="question-form-scroll-fade"
            >
              <EdgeFade
                edge="bottom"
                backdrop="surface0"
                solidFraction={0}
                style={styles.fadeFill}
              />
            </View>
          ) : null}
        </View>,
      )}

      {view.responseError ? (
        <Alert variant="error" description={view.responseError} size="sm" />
      ) : null}

      {view.readOnly ? null : (
        <View style={styles.takeoverActions} testID="question-form-actions">
          {paginated ? null : queueBadge}
          {wrapFocusSlot(
            focusSlot,
            {
              id: QUESTION_DISMISS_FOCUS_ID,
              onActivate: view.onDismiss,
              shape: "pill",
              // Card R1-03: a button the pad cannot press is not a stop either.
              disabled: view.pendingAction === "dismiss",
            },
            <Button
              // THOR(compact-actions): the dismiss-shaped action is the lightest one on the bar.
              variant="ghost"
              leftIcon={badges?.deny}
              hitSlop={TAKEOVER_ACTION_HIT_SLOP}
              onPress={view.onDismiss}
              disabled={view.pendingAction === "dismiss"}
              loading={view.pendingAction === "dismiss"}
              accessibilityLabel={view.dismissLabel}
              testID="question-form-dismiss"
              style={styles.takeoverAction}
            >
              {view.dismissLabel}
            </Button>,
          )}
          {wrapFocusSlot(
            focusSlot,
            {
              id: QUESTION_PRIMARY_FOCUS_ID,
              onActivate: view.onPrimaryAction,
              shape: "pill",
              // Card R1-03: ↓ from the last option has to reach the Ⓐ action, which shares its row
              // with Ⓑ. Unanswered it is a disabled stop instead, which leaves that press to Ⓑ.
              preferred: true,
              disabled: view.primaryDisabled,
            },
            <Button
              variant="default"
              leftIcon={badges?.primary}
              hitSlop={TAKEOVER_ACTION_HIT_SLOP}
              onPress={view.onPrimaryAction}
              disabled={view.primaryDisabled}
              loading={view.pendingAction === "submit"}
              accessibilityLabel={view.primaryActionLabel}
              testID="question-form-primary-action"
              style={styles.takeoverAction}
            >
              {view.primaryActionLabel}
            </Button>,
          )}
        </View>
      )}
    </View>
  );
}

/** The timeline's card: a padded box with the actions directly under the answers. */
function InlineQuestionCard({ view }: { view: QuestionFormView }) {
  const { theme } = useUnistyles();
  const isMobile = useIsCompactFormFactor();
  const dismissButtonStyle = useCallback(
    ({ pressed, hovered }: PressableStateCallbackType & { hovered?: boolean }) => [
      styles.actionButton,
      {
        backgroundColor: hovered ? theme.colors.surface2 : theme.colors.surface1,
        borderColor: theme.colors.borderAccent,
      },
      pressed && styles.optionItemPressed,
    ],
    [theme.colors.surface2, theme.colors.surface1, theme.colors.borderAccent],
  );
  const submitButtonStyle = useCallback(
    ({ pressed }: PressableStateCallbackType & { hovered?: boolean }) => [
      styles.actionButton,
      {
        backgroundColor: theme.colors.accent,
        borderColor: theme.colors.accent,
        opacity: view.primaryDisabled ? 0.5 : 1,
      },
      pressed && !view.primaryDisabled ? styles.optionItemPressed : null,
    ],
    [view.primaryDisabled, theme.colors.accent],
  );
  const containerStyle = useMemo(
    () => [
      styles.container,
      { backgroundColor: theme.colors.surface1, borderColor: theme.colors.border },
    ],
    [theme.colors.surface1, theme.colors.border],
  );
  const actionsContainerStyle = useMemo(
    () => [styles.actionsContainer, !isMobile && styles.actionsContainerDesktop],
    [isMobile],
  );
  const dismissActionTextStyle = useMemo(
    () => [styles.actionText, { color: theme.colors.foregroundMuted }],
    [theme.colors.foregroundMuted],
  );
  const submitActionTextColor = theme.colors.accentForeground;
  const submitActionTextStyle = useMemo(
    () => [styles.actionText, { color: submitActionTextColor }],
    [submitActionTextColor],
  );
  return (
    <View style={containerStyle} testID="question-form-card">
      <QuestionNavRow view={view} takeover={false} />
      <View style={styles.questionHeader}>
        <QuestionPrompt view={view} takeover={false} />
      </View>
      <QuestionAnswers view={view} takeover={false} />

      {view.responseError ? (
        <Alert variant="error" description={view.responseError} size="sm" />
      ) : null}

      {view.readOnly ? null : (
        <View style={actionsContainerStyle}>
          <Pressable
            style={dismissButtonStyle}
            onPress={view.onDismiss}
            disabled={view.pendingAction === "dismiss"}
            accessibilityRole="button"
            accessibilityLabel={view.dismissLabel}
            testID="question-form-dismiss"
          >
            {view.pendingAction === "dismiss" ? (
              <LoadingSpinner size="small" color={theme.colors.foregroundMuted} />
            ) : (
              <View style={styles.actionContent}>
                <X size={14} color={theme.colors.foregroundMuted} />
                <Text style={dismissActionTextStyle}>{view.dismissLabel}</Text>
              </View>
            )}
          </Pressable>

          <Pressable
            style={submitButtonStyle}
            onPress={view.onPrimaryAction}
            disabled={view.primaryDisabled}
            accessibilityRole="button"
            accessibilityLabel={view.primaryActionLabel}
            testID="question-form-primary-action"
          >
            {view.pendingAction === "submit" ? (
              <LoadingSpinner size="small" color={theme.colors.accentForeground} />
            ) : (
              <View style={styles.actionContent}>
                <Check size={14} color={submitActionTextColor} />
                <Text style={submitActionTextStyle}>{view.primaryActionLabel}</Text>
              </View>
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    padding: theme.spacing[3],
    borderRadius: theme.spacing[2],
    borderWidth: 1,
    gap: theme.spacing[3],
  },
  pinnedContainer: {
    flex: 1,
    minHeight: 0,
  },
  // A bounded body makes the card content-sized: it must not claim a share of a parent height
  // nothing defines.
  pinnedContainerBounded: {
    minHeight: 0,
  },
  // THOR(ux-v2/F-02): the lower screen's card owns the page, so the body takes what the
  // pagination row and the action bar leave over, and only it scrolls.
  takeoverCard: {
    flex: 1,
    minHeight: 0,
  },
  takeoverNavRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    // THOR(ux-v2/R1-09): a 32dp pill on a 40dp row frees 8dp of body.
    height: 40,
    paddingHorizontal: theme.spacing[3],
  },
  takeoverNavScroll: {
    flex: 1,
    minWidth: 0,
  },
  takeoverNavContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    paddingRight: theme.spacing[2],
  },
  // THOR(ux-v2/R1-09): the body wrapper owns the fade that floats over the last line.
  takeoverBodyWrap: {
    flex: 1,
    minHeight: 0,
  },
  takeoverFade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: TAKEOVER_FADE_HEIGHT,
  },
  fadeFill: {
    flex: 1,
  },
  takeoverBody: {
    flex: 1,
    minHeight: 0,
  },
  takeoverBodyContent: {
    // THOR(ux-v2/R2-05): the question owns its own 8dp above and below, so the body adds none at
    // the top; the 8dp gap is the room between the question and its first option.
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    paddingTop: 0,
    paddingBottom: theme.spacing[1],
  },
  // THOR(compact-actions): 32dp buttons on a 44dp bar, hung on the right instead of dividing it,
  // so the card's body keeps the height the full-width buttons used to take.
  takeoverActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: theme.spacing[2],
    height: 44,
    paddingHorizontal: theme.spacing[3],
    borderTopWidth: theme.borderWidth[1],
    borderTopColor: theme.colors.border,
  },
  // The queue position keeps the bar's left end while the buttons cluster on its right.
  takeoverQueueBadge: {
    marginRight: "auto",
  },
  // As wide as its label (12dp either side of it), 32dp tall, on the bar's own 6dp of padding.
  takeoverAction: {
    height: 32,
    minHeight: 32,
    minWidth: 72,
    paddingHorizontal: theme.spacing[3],
  },
  pinnedScroll: {
    flex: 1,
    minHeight: 0,
  },
  pinnedScrollContent: {
    gap: theme.spacing[3],
  },
  questionBlock: {
    gap: theme.spacing[2],
  },
  questionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    paddingBottom: theme.spacing[1],
    flex: 1,
  },
  questionText: {
    flex: 1,
  },
  // THOR(ux-v2/R2-05): the question's own 8dp above and below; at `content` size one line is 22dp
  // tall, so the block is 38dp.
  questionTextTakeover: {
    paddingVertical: theme.spacing[2],
  },
  optionsWrap: {
    gap: theme.spacing[1],
  },
  // THOR(ux-v2/R1-09): rows sit back to back, so the row's own height is the whole row.
  optionsWrapTakeover: {
    gap: 0,
  },
  questionNav: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: theme.spacing[1],
    paddingHorizontal: theme.spacing[3],
  },
  questionNavButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    minHeight: 28,
    paddingHorizontal: theme.spacing[2],
    paddingVertical: theme.spacing[1],
    borderRadius: theme.borderRadius.md,
    borderWidth: theme.borderWidth[1],
  },
  // THOR(ux-v2/R1-09, R1-03): the lower screen's pill — 32dp tall and fully rounded, so the
  // cursor's ring can be a pill too.
  questionNavButtonTakeover: {
    minHeight: 32,
    borderRadius: theme.borderRadius.full,
  },
  questionNavText: {
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.normal,
  },
  optionItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[2],
    borderRadius: theme.borderRadius.md,
  },
  // THOR(ux-v2/R2-05): 54dp per option — 6 + a 24dp title line + an 18dp description line + 6.
  // Three of them fit above the fold; the row is still taller than the 48dp target.
  optionItemTakeover: {
    minHeight: 54,
    paddingVertical: 6,
  },
  // Title and description sit on their own lines with nothing between them (R2-05).
  optionTextBlockTakeover: {
    gap: 0,
  },
  optionItemPressed: {
    opacity: 0.9,
  },
  optionItemContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: theme.spacing[2],
  },
  optionTextBlock: {
    flex: 1,
    gap: theme.spacing[1],
  },
  // THOR(ux-v2/R1-09): the option's name, at the lower screen's own step.
  optionLabelTakeover: {
    fontSize: theme.fontSize.lg,
    lineHeight: 24,
    color: theme.colors.foreground,
  },
  // THOR(ux-v2/R2-05): the description is the shared `sm`/muted step on one 18dp line; the picked
  // option's own description is the only one allowed to wrap.
  optionDescriptionTakeover: {
    fontSize: theme.fontSize.sm,
    lineHeight: 18,
    color: theme.colors.foregroundMuted,
  },
  optionPreviewText: {
    lineHeight: 20,
    ...(isWeb ? { whiteSpace: "pre-wrap", overflowWrap: "break-word" } : null),
  },
  selectionControl: {
    width: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: theme.borderWidth[1],
    marginTop: 2, // optical-align 18px control to the 22px label first line
  },
  // THOR(ux-v2/F-02): 20dp on the lower screen, where the label is a step larger.
  selectionControlTakeover: {
    width: 20,
    height: 20,
    marginTop: 2,
  },
  selectionControlCheckbox: {
    borderRadius: theme.borderRadius.base,
  },
  selectionControlRadio: {
    borderRadius: 999,
  },
  selectionRadioDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  otherInput: {
    borderWidth: 1,
    borderRadius: theme.borderRadius.lg,
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[3],
    fontSize: theme.fontSize.base,
  },
  actionsContainer: {
    gap: theme.spacing[2],
  },
  actionsContainerDesktop: {
    flexDirection: "row",
    justifyContent: "flex-start",
    alignItems: "center",
  },
  actionButton: {
    paddingVertical: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    borderRadius: theme.borderRadius.md,
    alignItems: "center",
    borderWidth: theme.borderWidth[1],
  },
  actionContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  actionText: {
    fontSize: theme.fontSize.base,
  },
}));
