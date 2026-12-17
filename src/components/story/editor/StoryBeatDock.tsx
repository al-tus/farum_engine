import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Feather,
  Loader2,
  MoreHorizontal,
  Pencil,
  RotateCw,
  Sparkles,
  Square,
  Type,
  Undo2,
  Volume2,
  X,
} from "lucide-react";
import { SPRING_POP } from "../../../lib/motion";
import type { StoryAiSpan, StoryTurnMode } from "../../../types";
import { MobileBottomSheet } from "../../mobile";

interface StoryBeatDockProps {
  span: StoryAiSpan | null;
  isWidePage?: boolean;
  isCompact?: boolean;
  isTouchUi?: boolean;
  isGenerating: boolean;
  generationError: string | null;
  ttsEnabled: boolean;
  isTtsActive: boolean;
  isTtsLoading: boolean;
  onBeatChange: (spanId: string, nextBeat: string) => void;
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

export function StoryBeatDock({
  span,
  isWidePage = false,
  isCompact = false,
  isTouchUi = false,
  isGenerating,
  generationError,
  ttsEnabled,
  isTtsActive,
  isTtsLoading,
  onBeatChange,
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

  useEffect(() => {
    setBeatDraft(span?.beatText ?? "");
    setIsMoreOpen(false);
  }, [span?.id, span?.beatText]);

  const swipeCount = span?.swipes.length ?? 0;
  const activeSwipe = span?.activeSwipe ?? 0;
  const iconBtnSize = isTouchUi ? "w-8 h-8" : "w-7 h-7";
  const swipeBtnSize = isTouchUi ? "w-7 h-7" : "w-5 h-6";

  // Native Mobile Bottom Sheet for Fragment Beat (Screen 8 in fatum-ui-new-14.html)
  if (isCompact) {
    return (
      <MobileBottomSheet
        isOpen={Boolean(span)}
        onClose={onClose}
        ariaLabel="Бит фрагмента"
        backPriority={80}
      >
        {span && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="px-4 pt-1 pb-4 space-y-3"
          >
            {/* Header row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-[10px] bg-[#2A1512] text-[#F07A62] flex items-center justify-center shrink-0">
                  <Feather className="w-4 h-4" strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <div className="text-[16px] font-semibold text-[#F2F2F2] truncate">
                    Бит фрагмента
                  </div>
                  {isGenerating && (
                    <div className="inline-flex items-center gap-1 text-[12px] text-[#F07A62]">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>генерация…</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {swipeCount > 1 && !isGenerating && (
                  <div className="flex items-center gap-0.5 px-1.5 h-9 rounded-full bg-[#1C1C1C] border border-[#2C2C2C]">
                    <button
                      type="button"
                      disabled={activeSwipe <= 0}
                      onClick={() => onSwitchSwipe(span.id, activeSwipe - 1)}
                      aria-label="Предыдущий вариант"
                      className="w-7 h-7 flex items-center justify-center text-[#B8B8BE] active:text-[#F2F2F2] disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" strokeWidth={1.8} />
                    </button>
                    <span className="text-[12px] font-mono text-[#F2F2F2] px-1 tabular-nums">
                      {activeSwipe + 1}/{swipeCount}
                    </span>
                    <button
                      type="button"
                      disabled={activeSwipe >= swipeCount - 1}
                      onClick={() => onSwitchSwipe(span.id, activeSwipe + 1)}
                      aria-label="Следующий вариант"
                      className="w-7 h-7 flex items-center justify-center text-[#B8B8BE] active:text-[#F2F2F2] disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" strokeWidth={1.8} />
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
                        ? "bg-[#2A1512] text-[#F07A62]"
                        : "bg-[#1C1C1C] text-[#B8B8BE] active:text-[#F2F2F2]",
                    ].join(" ")}
                  >
                    {isTtsLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isTtsActive ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Volume2 className="w-[18px] h-[18px]" strokeWidth={1.8} />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть панель бита"
                  className="w-10 h-10 rounded-full bg-[#1C1C1C] text-[#9A9AA0] active:text-[#F2F2F2] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" strokeWidth={1.8} />
                </button>
              </div>
            </div>

            {/* Editable Beat textarea */}
            <textarea
              rows={3}
              value={beatDraft}
              disabled={isGenerating}
              onChange={(e) => {
                const next = e.target.value;
                setBeatDraft(next);
                onBeatChange(span.id, next);
              }}
              onBlur={() => onCommitBeatBlur(span.id, beatDraft)}
              placeholder="Опишите или отредактируйте исходный бит для этого фрагмента…"
              className="w-full rounded-[16px] bg-[#0E0E0E] border border-[#282828] focus:border-[#DB5A42] px-4 py-3 text-[16px] leading-[1.45] text-[#F2F2F2] placeholder:text-[#6E6E73] focus:outline-none resize-y disabled:opacity-60"
            />

            {/* Error banner */}
            {generationError && (
              <div className="rounded-[14px] bg-[#1E100E] border border-[#DB5A42]/50 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-[#F07A62] shrink-0 mt-0.5" />
                  <span className="text-[13px] leading-[1.4] text-[#F2F2F2] [overflow-wrap:anywhere]">
                    {generationError}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRewrite(span.id, beatDraft, "weave")}
                    className="h-8 px-3 rounded-full bg-[#DB5A42] text-[12.5px] font-semibold text-white cursor-pointer"
                  >
                    Повторить
                  </button>
                  <button
                    type="button"
                    onClick={onClearError}
                    aria-label="Скрыть ошибку"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#9A9AA0] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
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
                  transition={SPRING_POP}
                  className="overflow-hidden"
                >
                  <div className="rounded-[16px] bg-[#141414] border border-[#262626] overflow-hidden divide-y divide-[#222222]">
                    {onEditSpanProse && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMoreOpen(false);
                          onEditSpanProse(span.id);
                        }}
                        className="w-full h-[48px] px-4 text-[14.5px] text-[#F2F2F2] active:bg-white/5 flex items-center gap-3 cursor-pointer text-left"
                      >
                        <Pencil className="w-4 h-4 text-[#F07A62]" strokeWidth={1.8} />
                        <span>Править текст на листе</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!beatDraft.trim()}
                      onClick={() => {
                        setIsMoreOpen(false);
                        onRevertToBeat(span.id, beatDraft);
                      }}
                      className="w-full h-[48px] px-4 text-[14.5px] text-[#F2F2F2] active:bg-white/5 disabled:opacity-40 flex items-center gap-3 cursor-pointer text-left"
                    >
                      <Undo2 className="w-4 h-4 text-[#F07A62]" strokeWidth={1.8} />
                      <span>Вернуть к сырому биту</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreOpen(false);
                        onFlattenToPlainText(span.id);
                      }}
                      className="w-full h-[48px] px-4 text-[14.5px] text-[#9A9AA0] active:bg-white/5 active:text-[#F2F2F2] flex items-center gap-3 cursor-pointer text-left"
                    >
                      <Type className="w-4 h-4" strokeWidth={1.8} />
                      <span>Сделать обычным текстом</span>
                    </button>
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
                  className="h-[48px] flex-1 rounded-[24px] bg-[#DB5A42] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>Остановить</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onRewrite(span.id, beatDraft, "weave")}
                    className="h-[48px] flex-1 px-4 rounded-[24px] bg-[#DB5A42] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer active:opacity-90"
                  >
                    <RotateCw className="w-4 h-4" strokeWidth={2} />
                    <span>Переписать</span>
                  </button>

                  <button
                    type="button"
                    disabled={!beatDraft.trim()}
                    onClick={() => onRewrite(span.id, beatDraft, "polish")}
                    className="h-[48px] px-4 rounded-[24px] bg-[#1E100E] border border-[#5A2A22] text-[#F07A62] text-[14.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Sparkles className="w-4 h-4" strokeWidth={1.8} />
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
                        ? "bg-[#2A1512] border-[#DB5A42] text-[#F07A62]"
                        : "bg-[#1C1C1C] border-[#2C2C2C] text-[#B8B8BE]",
                    ].join(" ")}
                  >
                    <MoreHorizontal className="w-5 h-5" strokeWidth={1.8} />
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
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 14 }}
          transition={SPRING_POP}
          onClick={(e) => e.stopPropagation()}
          className={[
            "absolute left-0 right-0 z-30 pointer-events-none",
            isCompact ? "bottom-0 px-0" : "bottom-4 px-4 sm:px-6",
          ].join(" ")}
        >
          <div
            className={[
              "pointer-events-auto mx-auto bg-elevated/95 backdrop-blur-md border border-hairline shadow-[0_14px_38px_rgba(0,0,0,0.5)] space-y-2.5 transition-[max-width] duration-200 ease-out",
              isCompact
                ? "w-full rounded-t-[18px] rounded-b-none border-x-0 border-b-0 px-3.5 pt-2.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))]"
                : [
                    "rounded-[var(--radius-lg)] p-3.5",
                    isWidePage
                      ? "max-w-[1120px]"
                      : "max-w-[var(--reading-max-width)]",
                  ].join(" "),
            ].join(" ")}
          >
            {isCompact && (
              <div
                aria-hidden="true"
                className="w-9 h-1 rounded-full bg-white/15 mx-auto mb-1"
              />
            )}

            {/* Header row: label, swipe switcher, TTS, close */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-5 h-5 rounded-[4px] bg-accent-subtle text-accent flex items-center justify-center shrink-0">
                  <Feather className="w-3 h-3" strokeWidth={1.7} />
                </span>
                <span className="text-[12.5px] font-medium text-primary truncate">
                  {isCompact ? "Бит фрагмента" : "Бит выделенной области"}
                </span>
                {isGenerating && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-accent">
                    <Loader2 className="w-3 h-3 animate-spin" strokeWidth={1.8} />
                    <span>генерация…</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {swipeCount > 1 && !isGenerating && (
                  <div className="flex items-center gap-0.5 px-1 rounded-[4px] border border-hairline bg-recessed">
                    <button
                      type="button"
                      disabled={activeSwipe <= 0}
                      onClick={() => onSwitchSwipe(span.id, activeSwipe - 1)}
                      aria-label="Предыдущий вариант"
                      className={[
                        swipeBtnSize,
                        "flex items-center justify-center text-muted hover:text-primary active:text-primary disabled:opacity-30 cursor-pointer disabled:cursor-default",
                      ].join(" ")}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.7} />
                    </button>
                    <span className="text-[11px] font-mono text-muted px-0.5 tabular-nums">
                      {activeSwipe + 1} / {swipeCount}
                    </span>
                    <button
                      type="button"
                      disabled={activeSwipe >= swipeCount - 1}
                      onClick={() => onSwitchSwipe(span.id, activeSwipe + 1)}
                      aria-label="Следующий вариант"
                      className={[
                        swipeBtnSize,
                        "flex items-center justify-center text-muted hover:text-primary active:text-primary disabled:opacity-30 cursor-pointer disabled:cursor-default",
                      ].join(" ")}
                    >
                      <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.7} />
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
                        : "text-muted hover:text-primary hover:bg-recessed",
                    ].join(" ")}
                  >
                    {isTtsLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.6} />
                    ) : isTtsActive ? (
                      <Square className="w-3 h-3 fill-current" strokeWidth={1.6} />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Скрыть панель бита"
                  title={isTouchUi ? "Скрыть" : "Скрыть (Esc)"}
                  className={[
                    iconBtnSize,
                    "rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary hover:bg-recessed transition-colors cursor-pointer",
                  ].join(" ")}
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.7} />
                </button>
              </div>
            </div>

            {/* Editable Beat textarea (`16px` on mobile to prevent Android WebView auto-zoom) */}
            <textarea
              rows={2}
              value={beatDraft}
              disabled={isGenerating}
              onChange={(e) => {
                const next = e.target.value;
                setBeatDraft(next);
                onBeatChange(span.id, next);
              }}
              onBlur={() => onCommitBeatBlur(span.id, beatDraft)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !isGenerating) {
                  e.preventDefault();
                  onRewrite(span.id, beatDraft, "weave");
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  onClose();
                }
              }}
              placeholder="Опишите или отредактируйте исходный бит для этого фрагмента…"
              className="w-full rounded-[var(--radius-sm)] bg-recessed border border-hairline focus:border-accent px-3 py-2 text-[16px] sm:text-[13px] leading-[1.5] text-primary placeholder:text-muted focus:outline-none resize-y disabled:opacity-60"
            />

            {/* Non-blocking LLM error banner (Beat & previous swipes remain intact) */}
            {generationError && (
              <div className="rounded-[var(--radius-sm)] bg-accent-subtle border border-accent/35 px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle
                    className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5"
                    strokeWidth={1.7}
                  />
                  <span className="text-[12px] leading-[1.45] text-primary [overflow-wrap:anywhere]">
                    {generationError}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRewrite(span.id, beatDraft, "weave")}
                    className={[
                      isTouchUi ? "h-8 px-3" : "h-6 px-2.5",
                      "rounded-[4px] bg-accent hover:bg-accent-hover text-[11.5px] font-medium text-primary cursor-pointer",
                    ].join(" ")}
                  >
                    Повторить
                  </button>
                  <button
                    type="button"
                    onClick={onClearError}
                    aria-label="Скрыть ошибку"
                    className={[
                      isTouchUi ? "w-8 h-8" : "w-6 h-6",
                      "rounded-[4px] flex items-center justify-center text-muted hover:text-primary cursor-pointer",
                    ].join(" ")}
                  >
                    <X className="w-3 h-3" strokeWidth={1.7} />
                  </button>
                </div>
              </div>
            )}

            {/* Compact mobile overflow menu for secondary Beat actions */}
            <AnimatePresence initial={false}>
              {isCompact && isMoreOpen && !isGenerating && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={SPRING_POP}
                  className="overflow-hidden"
                >
                  <div className="rounded-[var(--radius-sm)] bg-recessed border border-hairline p-1.5 grid grid-cols-1 gap-1">
                    {onEditSpanProse && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMoreOpen(false);
                          onEditSpanProse(span.id);
                        }}
                        className="h-9 px-2.5 rounded-[var(--radius-sm)] text-[12.5px] text-primary active:bg-elevated flex items-center gap-2 cursor-pointer text-left"
                      >
                        <Pencil className="w-3.5 h-3.5 text-muted" strokeWidth={1.7} />
                        <span>Править текст на листе</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!beatDraft.trim()}
                      onClick={() => {
                        setIsMoreOpen(false);
                        onRevertToBeat(span.id, beatDraft);
                      }}
                      className="h-9 px-2.5 rounded-[var(--radius-sm)] text-[12.5px] text-primary active:bg-elevated disabled:opacity-40 flex items-center gap-2 cursor-pointer text-left"
                    >
                      <Undo2 className="w-3.5 h-3.5 text-muted" strokeWidth={1.7} />
                      <span>Вернуть к сырому биту</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreOpen(false);
                        onFlattenToPlainText(span.id);
                      }}
                      className="h-9 px-2.5 rounded-[var(--radius-sm)] text-[12.5px] text-muted active:bg-elevated active:text-primary flex items-center gap-2 cursor-pointer text-left"
                    >
                      <Type className="w-3.5 h-3.5" strokeWidth={1.7} />
                      <span>Сделать обычным текстом</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Action bar */}
            {isCompact ? (
              <div className="flex items-center gap-2">
                {isGenerating ? (
                  <button
                    type="button"
                    onClick={onStopGeneration}
                    className="h-9 flex-1 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[13px] font-medium text-primary inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" strokeWidth={1.7} />
                    <span>Остановить</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onRewrite(span.id, beatDraft, "weave")}
                      className="h-9 flex-1 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12.5px] font-medium text-primary inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" strokeWidth={1.8} />
                      <span>Переписать</span>
                    </button>

                    <button
                      type="button"
                      disabled={!beatDraft.trim()}
                      onClick={() => onRewrite(span.id, beatDraft, "polish")}
                      className="h-9 px-3 rounded-[var(--radius-sm)] border border-hairline bg-recessed active:bg-canvas text-[12.5px] text-primary inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-accent" strokeWidth={1.7} />
                      <span>Шлифовать</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsMoreOpen((v) => !v)}
                      aria-expanded={isMoreOpen}
                      aria-label="Дополнительные действия с битом"
                      className={[
                        "w-9 h-9 rounded-[var(--radius-sm)] border flex items-center justify-center shrink-0 transition-colors cursor-pointer",
                        isMoreOpen
                          ? "bg-accent-subtle border-accent/40 text-accent"
                          : "bg-recessed border-hairline text-muted active:text-primary",
                      ].join(" ")}
                    >
                      <MoreHorizontal className="w-4 h-4" strokeWidth={1.7} />
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {isGenerating ? (
                    <button
                      type="button"
                      onClick={onStopGeneration}
                      className="h-7 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12px] font-medium text-primary inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" strokeWidth={1.7} />
                      <span>Остановить</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onRewrite(span.id, beatDraft, "weave")}
                        title="Сгенерировать новый вариант по этому биту (Ctrl+Enter)"
                        className="h-7 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12px] font-medium text-primary inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCw className="w-3 h-3" strokeWidth={1.8} />
                        <span>Переписать по биту</span>
                      </button>

                      <button
                        type="button"
                        disabled={!beatDraft.trim()}
                        onClick={() => onRewrite(span.id, beatDraft, "polish")}
                        title="Аккуратно отшлифовать бит без додумывания новых событий"
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-canvas text-[12px] text-primary inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <Sparkles className="w-3 h-3 text-accent" strokeWidth={1.7} />
                        <span>Шлифовать</span>
                      </button>

                      <button
                        type="button"
                        disabled={!beatDraft.trim()}
                        onClick={() => onRevertToBeat(span.id, beatDraft)}
                        title="Убрать сгенерированный текст и вернуть в документ сырой бит"
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-transparent hover:bg-recessed text-[12px] text-muted hover:text-primary inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <Undo2 className="w-3 h-3" strokeWidth={1.7} />
                        <span>Вернуть к биту</span>
                      </button>
                    </>
                  )}
                </div>

                {!isGenerating && (
                  <button
                    type="button"
                    onClick={() => onFlattenToPlainText(span.id)}
                    title="Отвязать фрагмент от бита и оставить обычным текстом документа"
                    className="h-7 px-2.5 rounded-[var(--radius-sm)] text-[11.5px] text-muted hover:text-primary hover:bg-recessed inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Type className="w-3 h-3" strokeWidth={1.7} />
                    <span>Сделать обычным текстом</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
