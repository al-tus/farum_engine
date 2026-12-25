import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircleIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  CloseIcon,
  EditIcon,
  LoaderIcon,
  MoreIcon,
  PolishIcon,
  RegenerateIcon,
  StopIcon,
  StoryIcon,
  TypeIcon,
  UndoIcon,
  VoiceIcon,
} from "../../ui/Icons";
import { SPRING_POP, SPRING_COLLAPSE } from "../../../lib/motion";
import {
  STORY_PAGE_WIDTH_CLASS,
  type StoryPageWidth,
} from "../../../lib/storyLayout";
import type { StoryAiSpan, StoryTurnMode } from "../../../types";
import { MobileBottomSheet } from "../../mobile";
import { formatCount } from "../../../lib/format";
import { TextArea } from "../../ui";

interface StoryBeatDockProps {
  span: StoryAiSpan | null;
  pageWidth?: StoryPageWidth;
  isCompact?: boolean;
  isTouchUi?: boolean;
  isGenerating: boolean;
  generationError: string | null;
  ttsEnabled: boolean;
  isTtsActive: boolean;
  isTtsLoading: boolean;
  onCommitBeatBlur: (spanId: string, beatText: string) => void;
  onSwitchSwipe: (spanId: string, nextIndex: number) => void;
  onRewrite: (spanId: string, beatText: string, mode: StoryTurnMode) => void;
  onRevertToBeat: (spanId: string, beatText: string) => void;
  onFlattenToPlainText: (spanId: string) => void;
  onEditSpanProse?: (spanId: string) => void;
  onSpeakSpan: (span: StoryAiSpan) => void;
  onStopGeneration: () => void;
  onClearError: () => void;
  onClose: () => void;
}

function formatVariantCount(count: number): string {
  return formatCount(count, "вариант", "варианта", "вариантов");
}

export function StoryBeatDock({
  span,
  pageWidth = "normal",
  isCompact = false,
  isTouchUi = false,
  isGenerating,
  generationError,
  ttsEnabled,
  isTtsActive,
  isTtsLoading,
  onCommitBeatBlur,
  onSwitchSwipe,
  onRewrite,
  onRevertToBeat,
  onFlattenToPlainText,
  onEditSpanProse,
  onSpeakSpan,
  onStopGeneration,
  onClearError,
  onClose,
}: StoryBeatDockProps) {
  const [beatDraft, setBeatDraft] = useState(span?.beatText ?? "");
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isDesktopExpanded, setIsDesktopExpanded] = useState(false);
  const [pendingDestructive, setPendingDestructive] = useState<
    "revert" | "flatten" | null
  >(null);

  const saveTimerRef = useRef<number | null>(null);
  const moreMenuContainerRef = useRef<HTMLDivElement | null>(null);
  const moreTriggerRef = useRef<HTMLButtonElement | null>(null);
  const latestSpanIdRef = useRef<string | null>(span?.id ?? null);
  const latestBeatDraftRef = useRef<string>(span?.beatText ?? "");
  const lastCommittedBeatRef = useRef<string>(span?.beatText ?? "");
  const onCommitBeatBlurRef = useRef(onCommitBeatBlur);
  onCommitBeatBlurRef.current = onCommitBeatBlur;

  const flushBeatSave = useCallback((spanIdOverride?: string, draftOverride?: string) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const sid = spanIdOverride ?? latestSpanIdRef.current;
    const draft = draftOverride ?? latestBeatDraftRef.current;
    if (sid && draft !== lastCommittedBeatRef.current) {
      lastCommittedBeatRef.current = draft;
      onCommitBeatBlurRef.current(sid, draft);
    }
  }, []);

  const scheduleBeatSave = useCallback((spanId: string, nextBeat: string) => {
    latestSpanIdRef.current = spanId;
    latestBeatDraftRef.current = nextBeat;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      if (latestSpanIdRef.current === spanId && nextBeat !== lastCommittedBeatRef.current) {
        lastCommittedBeatRef.current = nextBeat;
        onCommitBeatBlurRef.current(spanId, nextBeat);
      }
    }, 500);
  }, []);

  useEffect(() => {
    // Flush any pending edits for the previous span before switching
    flushBeatSave();
    const nextBeat = span?.beatText ?? "";
    latestSpanIdRef.current = span?.id ?? null;
    latestBeatDraftRef.current = nextBeat;
    lastCommittedBeatRef.current = nextBeat;
    setBeatDraft(nextBeat);
    setIsMoreOpen(false);
    setPendingDestructive(null);
    setIsDesktopExpanded(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [span?.id]);

  useEffect(() => {
    if (span?.beatText !== undefined && span.beatText !== lastCommittedBeatRef.current) {
      lastCommittedBeatRef.current = span.beatText;
      latestBeatDraftRef.current = span.beatText;
      setBeatDraft(span.beatText);
    }
  }, [span?.beatText]);

  useEffect(() => {
    const handleBeforeUnload = () => flushBeatSave();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushBeatSave();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      flushBeatSave();
    };
  }, [flushBeatSave]);

  const handleCloseDock = useCallback(() => {
    flushBeatSave();
    onClose();
  }, [flushBeatSave, onClose]);

  useEffect(() => {
    if (!isMoreOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && moreMenuContainerRef.current?.contains(target)) return;
      setIsMoreOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setIsMoreOpen(false);
        moreTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isMoreOpen]);

  useEffect(() => {
    if (generationError) {
      setIsDesktopExpanded(true);
    }
  }, [generationError]);

  const swipeCount = span?.swipes.length ?? 0;

  const runDestructive = (action: "revert" | "flatten") => {
    if (!span) return;
    setPendingDestructive(null);
    setIsMoreOpen(false);
    if (action === "revert") {
      onRevertToBeat(span.id, beatDraft);
    } else {
      onFlattenToPlainText(span.id);
    }
  };

  /** Both actions drop every saved variant, so ask first when there are several. */
  const requestDestructive = (action: "revert" | "flatten") => {
    if (swipeCount > 1) {
      setPendingDestructive(action);
      setIsMoreOpen(false);
    } else {
      runDestructive(action);
    }
  };

  const destructivePrompt =
    pendingDestructive === "revert"
      ? `Вернуть к сырому биту? Будут удалены ${formatVariantCount(swipeCount)}.`
      : `Сделать обычным текстом? Бит и ${formatVariantCount(swipeCount)} будут удалены.`;
  const destructiveLabel =
    pendingDestructive === "revert" ? "Вернуть бит" : "Сделать текстом";

  const activeSwipe = span?.activeSwipe ?? 0;
  const iconBtnSize = isTouchUi ? "w-11 h-11" : "w-7 h-7";
  const swipeBtnSize = iconBtnSize;

  // Native Mobile Bottom Sheet for Fragment Beat (Screen 8 in fatum-ui-new-14.html)
  if (isCompact) {
    return (
      <MobileBottomSheet
        isOpen={Boolean(span)}
        onClose={handleCloseDock}
        ariaLabel="Бит фрагмента"
      >
        {span && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="px-4 pt-1 pb-4 space-y-3"
          >
            {/* Header row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-[var(--radius-lg)] bg-accent-subtle text-accent flex items-center justify-center shrink-0">
                  <StoryIcon className="w-4 h-4" strokeWidth={1.6} />
                </span>
                <div className="min-w-0">
                  <div className="text-[16px] font-semibold text-primary truncate">
                    Бит фрагмента
                  </div>
                  {isGenerating && (
                    <div className="inline-flex items-center gap-1 text-[12px] text-accent">
                      <LoaderIcon className="w-3 h-3 animate-spin" />
                      <span>генерация…</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {swipeCount > 1 && !isGenerating && (
                  <div className="flex items-center gap-0.5 px-1 h-11 rounded-full bg-elevated border border-hairline">
                    <button
                      type="button"
                      disabled={activeSwipe <= 0}
                      onClick={() => onSwitchSwipe(span.id, activeSwipe - 1)}
                      aria-label="Предыдущий вариант"
                      className="w-9 h-11 flex items-center justify-center text-secondary active:text-primary disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronLeftIcon className="w-4 h-4" strokeWidth={1.6} />
                    </button>
                    <span className="text-[12px] font-mono text-primary px-1 tabular-nums">
                      {activeSwipe + 1} / {swipeCount}
                    </span>
                    <button
                      type="button"
                      disabled={activeSwipe >= swipeCount - 1}
                      onClick={() => onSwitchSwipe(span.id, activeSwipe + 1)}
                      aria-label="Следующий вариант"
                      className="w-9 h-11 flex items-center justify-center text-secondary active:text-primary disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronRightIcon className="w-4 h-4" strokeWidth={1.6} />
                    </button>
                  </div>
                )}

                {ttsEnabled && !isGenerating && (
                  <button
                    type="button"
                    onClick={() => onSpeakSpan(span)}
                    aria-label={
                      isTtsActive ? "Остановить озвучку" : "Озвучить фрагмент"
                    }
                    className={[
                      "w-10 h-10 rounded-full flex items-center justify-center cursor-pointer",
                      isTtsActive
                        ? "bg-accent-subtle text-accent"
                        : "bg-elevated text-secondary active:text-primary",
                    ].join(" ")}
                  >
                    {isTtsLoading ? (
                      <LoaderIcon className="w-4 h-4 animate-spin" />
                    ) : isTtsActive ? (
                      <StopIcon className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <VoiceIcon className="w-[18px] h-[18px]" strokeWidth={1.8} />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCloseDock}
                  aria-label="Закрыть панель бита"
                  className="w-10 h-10 rounded-full bg-elevated text-secondary active:text-primary flex items-center justify-center cursor-pointer"
                >
                  <CloseIcon className="w-5 h-5" strokeWidth={1.8} />
                </button>
              </div>
            </div>

            {/* Editable Beat textarea */}
            <TextArea
              aria-label="Исходный бит фрагмента"
              rows={3}
              value={beatDraft}
              disabled={isGenerating}
              onChange={(e) => {
                const next = e.target.value;
                setBeatDraft(next);
                scheduleBeatSave(span.id, next);
              }}
              onBlur={() => flushBeatSave(span.id, beatDraft)}
              placeholder="Опишите или отредактируйте исходный бит для этого фрагмента…"
              className="text-[16px]"
            />

            {/* Error banner */}
            {generationError && (
              <div
                role="alert"
                className="rounded-[var(--radius-touch)] bg-danger-subtle border border-danger/35 px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircleIcon className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                  <span className="text-[13px] leading-[1.4] text-danger [overflow-wrap:anywhere]">
                    {generationError}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRewrite(span.id, beatDraft, "weave")}
                    className="h-8 px-3 rounded-full bg-accent text-[12.5px] font-semibold text-on-accent cursor-pointer"
                  >
                    Повторить
                  </button>
                  <button
                    type="button"
                    onClick={onClearError}
                    aria-label="Скрыть ошибку"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-secondary hover:text-primary cursor-pointer"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Secondary Beat actions drawer */}
            <AnimatePresence initial={false}>
              {isMoreOpen && !isGenerating && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={SPRING_COLLAPSE}
                  className="overflow-hidden"
                >
                  <div className="rounded-[var(--radius-card)] bg-surface border border-hairline overflow-hidden divide-y divide-divider">
                    {onEditSpanProse && (
                      <button
                        type="button"
                        data-press="card"
                        onClick={() => {
                          setIsMoreOpen(false);
                          onEditSpanProse(span.id);
                        }}
                        className="w-full h-[48px] px-4 text-[14px] text-primary active:bg-hover flex items-center gap-3 cursor-pointer text-left"
                      >
                        <EditIcon className="w-4 h-4 text-accent" strokeWidth={1.6} />
                        <span>Править текст на листе</span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-press="card"
                      disabled={!beatDraft.trim()}
                      onClick={() => requestDestructive("revert")}
                      className="w-full h-[48px] px-4 text-[14px] text-primary active:bg-hover disabled:opacity-40 flex items-center gap-3 cursor-pointer text-left"
                    >
                      <UndoIcon className="w-4 h-4 text-accent" strokeWidth={1.6} />
                      <span>Вернуть к сырому биту</span>
                    </button>

                    <button
                      type="button"
                      data-press="card"
                      onClick={() => requestDestructive("flatten")}
                      className="w-full h-[48px] px-4 text-[14px] text-secondary active:bg-hover active:text-primary flex items-center gap-3 cursor-pointer text-left"
                    >
                      <TypeIcon className="w-4 h-4" strokeWidth={1.6} />
                      <span>Сделать обычным текстом</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence initial={false}>
              {pendingDestructive && !isGenerating && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={SPRING_COLLAPSE}
                  className="overflow-hidden"
                >
                  <div
                    role="alert"
                    className="rounded-[var(--radius-touch)] bg-surface border border-danger/35 p-3.5 space-y-3"
                  >
                    <p className="text-[14px] leading-[1.4] text-primary">
                      {destructivePrompt}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPendingDestructive(null)}
                        className="h-11 flex-1 rounded-full bg-elevated border border-hairline text-[14px] text-primary cursor-pointer"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        onClick={() => runDestructive(pendingDestructive)}
                        className="h-11 flex-1 rounded-full bg-danger text-[14px] font-semibold text-on-accent cursor-pointer"
                      >
                        {destructiveLabel}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Primary action bar */}
            <div className="flex items-center gap-2 pt-0.5">
              {isGenerating ? (
                <button
                  type="button"
                  onClick={onStopGeneration}
                  className="h-[48px] flex-1 rounded-full bg-accent text-on-accent text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <StopIcon className="w-4 h-4 fill-current" />
                  <span>Остановить</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onRewrite(span.id, beatDraft, "weave")}
                    className="h-[48px] flex-1 px-4 rounded-full bg-accent text-on-accent text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer active:opacity-90"
                  >
                    <RegenerateIcon className="w-4 h-4" strokeWidth={1.6} />
                    <span>Переписать</span>
                  </button>

                  <button
                    type="button"
                    disabled={!beatDraft.trim()}
                    onClick={() => onRewrite(span.id, beatDraft, "polish")}
                    className="h-[48px] px-4 rounded-full bg-accent-surface border border-accent/40 text-accent text-[14px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <PolishIcon className="w-4 h-4" strokeWidth={1.6} />
                    <span>Шлифовать</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsMoreOpen((v) => !v)}
                    aria-expanded={isMoreOpen}
                    aria-label="Дополнительные действия с битом"
                    className={[
                      "w-[48px] h-[48px] rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer",
                      isMoreOpen
                        ? "bg-accent-subtle border-accent text-accent"
                        : "bg-elevated border-hairline text-secondary",
                    ].join(" ")}
                  >
                    <MoreIcon className="w-5 h-5" strokeWidth={1.8} />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </MobileBottomSheet>
    );
  }

  return (
    <AnimatePresence>
      {span && (
        <motion.div
          key="story-beat-dock"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={SPRING_POP}
          onClick={(e) => e.stopPropagation()}
          className="absolute left-0 right-0 bottom-4 z-30 pointer-events-none px-12"
        >
          {!isDesktopExpanded ? (
            <div
              className={`pointer-events-auto mx-auto flex justify-center ${STORY_PAGE_WIDTH_CLASS[pageWidth]}`}
            >
              <div className="rounded-full bg-story-surface/95 backdrop-blur-md border border-story-border shadow-[var(--shadow-popover)] px-2 py-1.5 flex items-center gap-1.5 max-w-full">
                <button
                  type="button"
                  onClick={() => setIsDesktopExpanded(true)}
                  title="Раскрыть и отредактировать исходный бит"
                  className="h-7 pl-2 pr-2.5 rounded-full hover:bg-story-surface-hover text-[12px] text-story-ink inline-flex items-center gap-1.5 min-w-0 max-w-[240px] transition-colors cursor-pointer"
                >
                  <StoryIcon className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={1.6} />
                  <span className="truncate">
                    {beatDraft.trim() || "Бит фрагмента"}
                  </span>
                </button>

                {swipeCount > 1 && !isGenerating && (
                  <div className="flex items-center gap-0.5 px-1 rounded-full border border-story-border bg-story-desk shrink-0">
                    <button
                      type="button"
                      disabled={activeSwipe <= 0}
                      onClick={() => {
                        flushBeatSave();
                        onSwitchSwipe(span.id, activeSwipe - 1);
                      }}
                      title="Предыдущий вариант (Alt+←)"
                      aria-label="Предыдущий вариант"
                      className={`${swipeBtnSize} flex items-center justify-center text-story-ink-muted hover:text-story-ink disabled:opacity-30 cursor-pointer disabled:cursor-default`}
                    >
                      <ChevronLeftIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                    <span className="text-[11px] font-mono text-story-ink-muted px-0.5 tabular-nums">
                      {activeSwipe + 1} / {swipeCount}
                    </span>
                    <button
                      type="button"
                      disabled={activeSwipe >= swipeCount - 1}
                      onClick={() => {
                        flushBeatSave();
                        onSwitchSwipe(span.id, activeSwipe + 1);
                      }}
                      title="Следующий вариант (Alt+→)"
                      aria-label="Следующий вариант"
                      className={`${swipeBtnSize} flex items-center justify-center text-story-ink-muted hover:text-story-ink disabled:opacity-30 cursor-pointer disabled:cursor-default`}
                    >
                      <ChevronRightIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                  </div>
                )}

                {isGenerating ? (
                  <button
                    type="button"
                    onClick={onStopGeneration}
                    className="h-7 px-3 rounded-full bg-accent hover:bg-accent-hover text-[12px] font-semibold text-on-accent inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <StopIcon className="w-3 h-3 fill-current" strokeWidth={1.6} />
                    <span>Остановить</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      flushBeatSave(span.id, beatDraft);
                      onRewrite(span.id, beatDraft, "weave");
                    }}
                    title="Сгенерировать новый вариант по этому биту"
                    className="h-7 px-3 rounded-full bg-accent hover:bg-accent-hover text-[12px] font-semibold text-on-accent inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <RegenerateIcon className="w-3 h-3" strokeWidth={1.6} />
                    <span>Переписать</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsDesktopExpanded(true)}
                  aria-label="Раскрыть редактор бита"
                  title="Раскрыть редактор бита"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover transition-colors cursor-pointer shrink-0"
                >
                  <ChevronUpIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>

                <button
                  type="button"
                  onClick={handleCloseDock}
                  aria-label="Скрыть панель бита"
                  title="Скрыть (Esc)"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover transition-colors cursor-pointer shrink-0"
                >
                  <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
              </div>
            </div>
          ) : (
          <div
            className={[
              "pointer-events-auto mx-auto bg-story-surface/95 backdrop-blur-md border border-story-border shadow-[var(--shadow-popover)] rounded-[var(--radius-lg)] p-3.5 space-y-2.5",
              STORY_PAGE_WIDTH_CLASS[pageWidth],
            ].join(" ")}
          >
            {/* Header row: label, swipe switcher, TTS, collapse, close */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-5 h-5 rounded-[var(--radius-xs)] bg-accent-subtle text-accent flex items-center justify-center shrink-0">
                  <StoryIcon className="w-3 h-3" strokeWidth={1.6} />
                </span>
                <span className="text-[12.5px] font-medium text-story-ink truncate">
                  Бит фрагмента
                </span>
                {isGenerating && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-accent">
                    <LoaderIcon className="w-3 h-3 animate-spin" strokeWidth={1.6} />
                    <span>генерация…</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {swipeCount > 1 && !isGenerating && (
                  <div className="flex items-center gap-0.5 px-1 rounded-[var(--radius-sm)] border border-story-border bg-story-desk">
                    <button
                      type="button"
                      disabled={activeSwipe <= 0}
                      onClick={() => {
                        flushBeatSave();
                        onSwitchSwipe(span.id, activeSwipe - 1);
                      }}
                      title="Предыдущий вариант (Alt+←)"
                      aria-label="Предыдущий вариант"
                      className={[
                        swipeBtnSize,
                        "flex items-center justify-center text-story-ink-muted hover:text-story-ink disabled:opacity-30 cursor-pointer disabled:cursor-default",
                      ].join(" ")}
                    >
                      <ChevronLeftIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                    <span className="text-[11px] font-mono text-story-ink-muted px-0.5 tabular-nums">
                      {activeSwipe + 1} / {swipeCount}
                    </span>
                    <button
                      type="button"
                      disabled={activeSwipe >= swipeCount - 1}
                      onClick={() => {
                        flushBeatSave();
                        onSwitchSwipe(span.id, activeSwipe + 1);
                      }}
                      title="Следующий вариант (Alt+→)"
                      aria-label="Следующий вариант"
                      className={[
                        swipeBtnSize,
                        "flex items-center justify-center text-story-ink-muted hover:text-story-ink disabled:opacity-30 cursor-pointer disabled:cursor-default",
                      ].join(" ")}
                    >
                      <ChevronRightIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                  </div>
                )}

                {ttsEnabled && !isGenerating && (
                  <button
                    type="button"
                    onClick={() => onSpeakSpan(span)}
                    title={isTtsActive ? "Остановить озвучку" : "Озвучить фрагмент"}
                    aria-label={isTtsActive ? "Остановить озвучку" : "Озвучить фрагмент"}
                    className={[
                      iconBtnSize,
                      "rounded-[var(--radius-sm)] flex items-center justify-center transition-colors cursor-pointer",
                      isTtsActive
                        ? "text-accent bg-accent-subtle"
                        : "text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover",
                    ].join(" ")}
                  >
                    {isTtsLoading ? (
                      <LoaderIcon className="w-3.5 h-3.5 animate-spin" strokeWidth={1.6} />
                    ) : isTtsActive ? (
                      <StopIcon className="w-3 h-3 fill-current" strokeWidth={1.6} />
                    ) : (
                      <VoiceIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsDesktopExpanded(false)}
                  aria-label="Свернуть панель бита"
                  title="Свернуть"
                  className={[
                    iconBtnSize,
                    "rounded-[var(--radius-sm)] flex items-center justify-center text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover transition-colors cursor-pointer",
                  ].join(" ")}
                >
                  <ChevronDownIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>

                <button
                  type="button"
                  onClick={handleCloseDock}
                  aria-label="Скрыть панель бита"
                  title="Скрыть (Esc)"
                  className={[
                    iconBtnSize,
                    "rounded-[var(--radius-sm)] flex items-center justify-center text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover transition-colors cursor-pointer",
                  ].join(" ")}
                >
                  <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
              </div>
            </div>

            {/* Editable Beat textarea */}
            <TextArea
              autoGrow
              maxAutoHeight={168}
              aria-label="Исходный бит фрагмента"
              rows={2}
              value={beatDraft}
              disabled={isGenerating}
              onChange={(e) => {
                const next = e.target.value;
                setBeatDraft(next);
                scheduleBeatSave(span.id, next);
              }}
              onBlur={() => flushBeatSave(span.id, beatDraft)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !isGenerating) {
                  e.preventDefault();
                  flushBeatSave(span.id, beatDraft);
                  onRewrite(span.id, beatDraft, "weave");
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  handleCloseDock();
                }
              }}
              placeholder="Опишите или отредактируйте исходный бит для этого фрагмента…"
              className="bg-story-desk"
            />

            {/* Non-blocking LLM error banner */}
            {generationError && (
              <div
                role="alert"
                className="rounded-[var(--radius-md)] bg-danger-subtle border border-danger/35 px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircleIcon
                    className="w-3.5 h-3.5 text-danger shrink-0 mt-0.5"
                    strokeWidth={1.6}
                  />
                  <span className="text-[12px] leading-[1.45] text-danger [overflow-wrap:anywhere]">
                    {generationError}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRewrite(span.id, beatDraft, "weave")}
                    className="h-7 px-2.5 rounded-[var(--radius-xs)] bg-accent hover:bg-accent-hover text-[12px] font-semibold text-on-accent cursor-pointer"
                  >
                    Повторить
                  </button>
                  <button
                    type="button"
                    onClick={onClearError}
                    aria-label="Скрыть ошибку"
                    className="w-7 h-7 rounded-[var(--radius-xs)] flex items-center justify-center text-story-ink-muted hover:text-story-ink cursor-pointer"
                  >
                    <CloseIcon className="w-3 h-3" strokeWidth={1.6} />
                  </button>
                </div>
              </div>
            )}

            {/* Inline confirmation when destroying multiple swipes */}
            <AnimatePresence initial={false}>
              {pendingDestructive && !isGenerating && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={SPRING_COLLAPSE}
                  className="overflow-hidden"
                >
                  <div className="rounded-[var(--radius-md)] bg-story-desk border border-danger/35 px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[12px] text-story-ink">
                      {destructivePrompt}
                    </span>
                    <div className="flex items-center gap-1.5 ml-auto">
                      <button
                        type="button"
                        onClick={() => setPendingDestructive(null)}
                        className="h-7 px-2.5 rounded-[var(--radius-xs)] text-[12px] text-story-ink-muted hover:text-story-ink cursor-pointer"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        onClick={() => runDestructive(pendingDestructive)}
                        className="h-7 px-2.5 rounded-[var(--radius-xs)] bg-danger text-[12px] font-semibold text-on-accent cursor-pointer"
                      >
                        {destructiveLabel}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Action bar */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                {isGenerating ? (
                  <button
                    type="button"
                    onClick={onStopGeneration}
                    className="h-7 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12px] font-semibold text-on-accent inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <StopIcon className="w-3 h-3 fill-current" strokeWidth={1.6} />
                    <span>Остановить</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        flushBeatSave(span.id, beatDraft);
                        onRewrite(span.id, beatDraft, "weave");
                      }}
                      title="Сгенерировать новый вариант по этому биту (Ctrl+Enter)"
                      className="h-7 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12px] font-semibold text-on-accent inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RegenerateIcon className="w-3 h-3" strokeWidth={1.6} />
                      <span>Переписать по биту</span>
                      {!isTouchUi && (
                        <kbd className="hidden sm:inline text-[11px] font-mono font-medium opacity-75">
                          Ctrl+↵
                        </kbd>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!beatDraft.trim()}
                      onClick={() => {
                        flushBeatSave(span.id, beatDraft);
                        onRewrite(span.id, beatDraft, "polish");
                      }}
                      title="Аккуратно отшлифовать бит без додумывания новых событий"
                      className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-story-border bg-story-desk hover:bg-story-surface-hover text-[12px] text-story-ink inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <PolishIcon className="w-3 h-3 text-accent" strokeWidth={1.6} />
                      <span>Шлифовать</span>
                    </button>
                  </>
                )}
              </div>

              {!isGenerating && (
                <div ref={moreMenuContainerRef} className="relative">
                  <button
                    ref={moreTriggerRef}
                    type="button"
                    onClick={() => setIsMoreOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={isMoreOpen}
                    aria-label="Дополнительные действия с битом"
                    className={[
                      "h-7 px-2 rounded-[var(--radius-sm)] border text-[12px] inline-flex items-center gap-1 transition-colors cursor-pointer",
                      isMoreOpen
                        ? "bg-accent-subtle border-accent/40 text-accent"
                        : "border-story-border bg-transparent hover:bg-story-surface-hover text-story-ink-muted hover:text-story-ink",
                    ].join(" ")}
                  >
                    <MoreIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    <span>Ещё</span>
                  </button>

                  <AnimatePresence>
                    {isMoreOpen && (
                      <motion.div
                        role="menu"
                        aria-label="Дополнительные действия с битом"
                        initial={{ opacity: 0, y: 4, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 3, scale: 0.97 }}
                        transition={SPRING_POP}
                        className="absolute right-0 bottom-[calc(100%+6px)] w-[220px] rounded-[var(--radius-lg)] bg-story-surface border border-story-border shadow-[var(--shadow-popover)] p-1 space-y-0.5 z-40"
                      >
                        <button
                          type="button"
                          data-press="none"
                          role="menuitem"
                          disabled={!beatDraft.trim()}
                          onClick={() => requestDestructive("revert")}
                          className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] hover:bg-story-surface-hover text-[12px] text-story-ink disabled:opacity-40 flex items-center gap-2 cursor-pointer text-left"
                        >
                          <UndoIcon className="w-3.5 h-3.5 text-story-ink-muted" strokeWidth={1.6} />
                          <span>Вернуть к сырому биту</span>
                        </button>

                        <button
                          type="button"
                          data-press="none"
                          role="menuitem"
                          onClick={() => requestDestructive("flatten")}
                          className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] hover:bg-story-surface-hover text-[12px] text-story-ink flex items-center gap-2 cursor-pointer text-left"
                        >
                          <TypeIcon className="w-3.5 h-3.5 text-story-ink-muted" strokeWidth={1.6} />
                          <span>Сделать обычным текстом</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}