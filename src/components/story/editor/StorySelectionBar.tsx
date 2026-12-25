import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircleIcon,
  BoldIcon,
  CloseIcon,
  ContinueIcon,
  ItalicIcon,
  LoaderIcon,
  PolishIcon,
  QuoteIcon,
  StopIcon,
  StoryIcon,
  VoiceIcon,
} from "../../ui/Icons";
import { SPRING_POP } from "../../../lib/motion";
import {
  STORY_PAGE_WIDTH_CLASS,
  type StoryPageWidth,
} from "../../../lib/storyLayout";
import type { StoryTurnMode } from "../../../types";
import type { ChapterSelectionState } from "./StoryChapterEditor";

interface StorySelectionBarProps {
  visible: boolean;
  isCompact?: boolean;
  isTouchUi?: boolean;
  pageWidth?: StoryPageWidth;
  selection: ChapterSelectionState | null;
  isGenerating: boolean;
  generationError: string | null;
  ttsEnabled: boolean;
  activeFormats?: {
    bold: boolean;
    italic: boolean;
    blockquote: boolean;
  };
  onToggleFormat?: (format: "bold" | "italic" | "blockquote") => void;
  onTransformSelection: (mode: StoryTurnMode) => void;
  onContinueFromCursor: () => void;
  onSpeakSelection: (text: string) => void;
  onStopGeneration: () => void;
  onRetryError: () => void;
  onClearError: () => void;
}

export function StorySelectionBar({
  visible,
  isCompact = false,
  isTouchUi = false,
  pageWidth = "normal",
  selection,
  isGenerating,
  generationError,
  ttsEnabled,
  activeFormats,
  onToggleFormat,
  onTransformSelection,
  onContinueFromCursor,
  onSpeakSelection,
  onStopGeneration,
  onRetryError,
  onClearError,
}: StorySelectionBarProps) {
  const hasExplicitSelection = Boolean(
    selection && !selection.isEmpty && selection.selectedText.length > 0
  );
  const hasParagraphText = Boolean(
    selection && selection.isEmpty && selection.paragraphText.length > 0
  );

  const shouldShow =
    visible &&
    (isGenerating ||
      Boolean(generationError) ||
      hasExplicitSelection ||
      hasParagraphText ||
      Boolean(selection));

  // Prevent Android WebView / touch tap from stealing focus and clearing the editor selection before onClick fires
  const preserveSelection = (e: React.SyntheticEvent) => {
    e.preventDefault();
  };

  const pillBtnHeight = isCompact ? "h-[42px]" : isTouchUi ? "h-9" : "h-7";
  // With Sidebar, outline and inspector open the canvas is narrow: secondary labels collapse to icons.
  const secondaryLabelClass = isCompact ? "" : "sr-only @[27rem]:not-sr-only";
  const primaryLabelClass = isCompact ? "" : "sr-only @[20rem]:not-sr-only";
  const iconBtnSize = isCompact ? "w-[42px] h-[42px]" : isTouchUi ? "w-9 h-9" : "w-7 h-7";

  return (
    <AnimatePresence>
      {shouldShow && (
        <motion.div
          key="story-selection-bar"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={SPRING_POP}
          onClick={(e) => e.stopPropagation()}
          className={[
            "absolute left-0 right-0 z-30 pointer-events-none",
            isCompact
              ? "px-3.5 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))]"
              : "px-12 bottom-4",
          ].join(" ")}
        >
          <div
            className={[
              "@container pointer-events-auto mx-auto flex flex-col items-center gap-2",
              isCompact
                ? "max-w-[var(--reading-max-width)]"
                : STORY_PAGE_WIDTH_CLASS[pageWidth],
            ].join(" ")}
          >
            {/* Inline error toast (never erases author text on the canvas) */}
            {generationError && !isGenerating && (
              <div
                role="alert"
                className={[
                  "w-full rounded-[12px] backdrop-blur-md border border-danger/45 shadow-[var(--shadow-popover)] px-3.5 py-2.5 flex items-center justify-between gap-3",
                  isCompact
                    ? "bg-[color-mix(in_srgb,var(--danger)_10%,var(--bg-surface))]"
                    : "bg-[color-mix(in_srgb,var(--danger)_10%,var(--story-surface))]",
                ].join(" ")}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircleIcon
                    className="w-4 h-4 text-danger shrink-0 mt-0.5"
                    strokeWidth={1.7}
                  />
                  <span
                    className={[
                      "text-[12.5px] leading-[1.45] [overflow-wrap:anywhere]",
                      isCompact ? "text-primary" : "text-story-ink",
                    ].join(" ")}
                  >
                    {generationError}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onPointerDown={preserveSelection}
                    onMouseDown={preserveSelection}
                    onClick={onRetryError}
                    className={[
                      pillBtnHeight,
                      "px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12px] font-semibold text-on-accent cursor-pointer",
                    ].join(" ")}
                  >
                    Повторить
                  </button>
                  <button
                    type="button"
                    onClick={onClearError}
                    aria-label="Скрыть ошибку"
                    className={[
                      iconBtnSize,
                      "rounded-[var(--radius-sm)] flex items-center justify-center cursor-pointer",
                      isCompact
                        ? "text-secondary hover:text-primary"
                        : "text-story-ink-muted hover:text-story-ink",
                    ].join(" ")}
                  >
                    <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </button>
                </div>
              </div>
            )}

            {/* Compact floating action pill */}
            <div
              className={[
                "rounded-[26px] backdrop-blur-md flex flex-wrap items-center justify-center max-w-full",
                isCompact
                  ? "bg-elevated/95 border border-hairline shadow-[var(--shadow-popover)] p-1.5 gap-1.5"
                  : "bg-story-surface/95 border border-story-border shadow-[var(--shadow-popover)] px-1.5 py-1.5 gap-1",
              ].join(" ")}
            >
              {isGenerating ? (
                <>
                  <span
                    className={[
                      "pl-2 pr-1 text-[12px] inline-flex items-center gap-1.5",
                      isCompact ? "text-secondary" : "text-story-ink-muted",
                    ].join(" ")}
                  >
                    <LoaderIcon
                      className="w-3.5 h-3.5 animate-spin text-accent"
                      strokeWidth={1.8}
                    />
                    <span>Соавтор пишет…</span>
                  </span>
                  <button
                    type="button"
                    onClick={onStopGeneration}
                    className={[
                      pillBtnHeight,
                      "px-3 rounded-full bg-accent hover:bg-accent-hover text-[12px] font-semibold text-on-accent inline-flex items-center gap-1.5 cursor-pointer",
                    ].join(" ")}
                  >
                    <StopIcon className="w-3 h-3 fill-current" strokeWidth={1.7} />
                    <span>Остановить</span>
                  </button>
                </>
              ) : hasExplicitSelection ? (
                <>
                  {!isCompact && onToggleFormat && (
                    <>
                      <div className="flex items-center gap-0.5 pl-0.5">
                        <button
                          type="button"
                          onPointerDown={preserveSelection}
                          onMouseDown={preserveSelection}
                          onClick={() => onToggleFormat("bold")}
                          aria-pressed={activeFormats?.bold}
                          title="Полужирный (Ctrl+B)"
                          aria-label="Полужирный"
                          className={[
                            iconBtnSize,
                            "rounded-full flex items-center justify-center transition-colors cursor-pointer",
                            activeFormats?.bold
                              ? "bg-accent-subtle text-accent"
                              : "text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover",
                          ].join(" ")}
                        >
                          <BoldIcon className="w-3.5 h-3.5" strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          onPointerDown={preserveSelection}
                          onMouseDown={preserveSelection}
                          onClick={() => onToggleFormat("italic")}
                          aria-pressed={activeFormats?.italic}
                          title="Курсив (Ctrl+I)"
                          aria-label="Курсив"
                          className={[
                            iconBtnSize,
                            "rounded-full flex items-center justify-center transition-colors cursor-pointer",
                            activeFormats?.italic
                              ? "bg-accent-subtle text-accent"
                              : "text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover",
                          ].join(" ")}
                        >
                          <ItalicIcon className="w-3.5 h-3.5" strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          onPointerDown={preserveSelection}
                          onMouseDown={preserveSelection}
                          onClick={() => onToggleFormat("blockquote")}
                          aria-pressed={activeFormats?.blockquote}
                          title="Цитата"
                          aria-label="Цитата"
                          className={[
                            iconBtnSize,
                            "rounded-full flex items-center justify-center transition-colors cursor-pointer",
                            activeFormats?.blockquote
                              ? "bg-accent-subtle text-accent"
                              : "text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover",
                          ].join(" ")}
                        >
                          <QuoteIcon className="w-3.5 h-3.5" strokeWidth={1.8} />
                        </button>
                      </div>
                      <span
                        aria-hidden="true"
                        className="w-px h-4 bg-story-border mx-0.5"
                      />
                    </>
                  )}

                  <button
                    type="button"
                    onPointerDown={preserveSelection}
                    onMouseDown={preserveSelection}
                    onClick={() => onTransformSelection("weave")}
                    title={
                      isTouchUi
                        ? "Преобразовать выделенный текст в прозу"
                        : "Преобразовать выделенный текст/бит в прозу (Ctrl+Enter)"
                    }
                    className={[
                      pillBtnHeight,
                      "px-3 rounded-full bg-accent hover:bg-accent-hover text-[12.5px] sm:text-[12px] font-semibold text-on-accent inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0",
                    ].join(" ")}
                  >
                    <StoryIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
                    <span className={primaryLabelClass}>Преобразовать</span>
                    {!isCompact && !isTouchUi && (
                      <kbd className="hidden @[34rem]:inline text-[10px] font-mono font-medium opacity-75">
                        Ctrl+↵
                      </kbd>
                    )}
                  </button>

                  <button
                    type="button"
                    onPointerDown={preserveSelection}
                    onMouseDown={preserveSelection}
                    onClick={() => onTransformSelection("polish")}
                    title="Отшлифовать слог выделенного фрагмента без новых событий"
                    className={[
                      pillBtnHeight,
                      "px-2.5 rounded-full border text-[12.5px] sm:text-[12px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0",
                      isCompact
                        ? "border-hairline bg-surface hover:bg-elevated text-primary"
                        : "border-story-border bg-story-desk hover:bg-story-surface-hover text-story-ink",
                    ].join(" ")}
                  >
                    <PolishIcon className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={1.7} />
                    <span className={secondaryLabelClass}>Шлифовать</span>
                  </button>

                  {ttsEnabled && selection && (
                    <button
                      type="button"
                      onPointerDown={preserveSelection}
                      onMouseDown={preserveSelection}
                      onClick={() => onSpeakSelection(selection.selectedText)}
                      title="Озвучить выделенный текст"
                      aria-label="Озвучить выделенный текст"
                      className={[
                        iconBtnSize,
                        "rounded-full flex items-center justify-center cursor-pointer shrink-0",
                        isCompact
                          ? "text-secondary hover:text-primary hover:bg-surface"
                          : "text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover",
                      ].join(" ")}
                    >
                      <VoiceIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
                    </button>
                  )}
                </>
              ) : hasParagraphText ? (
                <>
                  <button
                    type="button"
                    onPointerDown={preserveSelection}
                    onMouseDown={preserveSelection}
                    onClick={() => onTransformSelection("weave")}
                    title={
                      isTouchUi
                        ? "Преобразовать текущий абзац как бит сцены"
                        : "Преобразовать текущий абзац как бит сцены (Ctrl+Enter)"
                    }
                    className={[
                      pillBtnHeight,
                      "px-3 rounded-full bg-accent hover:bg-accent-hover text-[12.5px] sm:text-[12px] font-semibold text-on-accent inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0",
                    ].join(" ")}
                  >
                    <StoryIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
                    <span className={primaryLabelClass}>
                      {isCompact ? "Преобразовать" : "Преобразовать абзац"}
                    </span>
                    {!isCompact && !isTouchUi && (
                      <kbd className="hidden @[34rem]:inline text-[10px] font-mono font-medium opacity-75">
                        Ctrl+↵
                      </kbd>
                    )}
                  </button>

                  <button
                    type="button"
                    onPointerDown={preserveSelection}
                    onMouseDown={preserveSelection}
                    onClick={() => onTransformSelection("polish")}
                    title="Отшлифовать текущий абзац"
                    className={[
                      pillBtnHeight,
                      "px-2.5 rounded-full border text-[12.5px] sm:text-[12px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0",
                      isCompact
                        ? "border-hairline bg-surface hover:bg-elevated text-primary"
                        : "border-story-border bg-story-desk hover:bg-story-surface-hover text-story-ink",
                    ].join(" ")}
                  >
                    <PolishIcon className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={1.7} />
                    <span className={secondaryLabelClass}>Шлифовать</span>
                  </button>

                  <button
                    type="button"
                    onPointerDown={preserveSelection}
                    onMouseDown={preserveSelection}
                    onClick={onContinueFromCursor}
                    title="Продолжить главу с позиции курсора"
                    aria-label="Продолжить текст"
                    className={[
                      isCompact
                        ? "w-[42px] h-[42px] rounded-full bg-accent-surface border border-accent/40 text-accent flex items-center justify-center cursor-pointer shrink-0"
                        : `${pillBtnHeight} px-2.5 rounded-full text-[12.5px] sm:text-[12px] text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0`,
                    ].join(" ")}
                  >
                    <ContinueIcon className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                    {!isCompact && (
                      <span className={secondaryLabelClass}>Продолжить</span>
                    )}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onPointerDown={preserveSelection}
                  onMouseDown={preserveSelection}
                  onClick={onContinueFromCursor}
                  title="Попросить соавтора продолжить главу"
                  className={[
                    pillBtnHeight,
                    "px-3.5 rounded-full text-[12.5px] sm:text-[12px] inline-flex items-center gap-1.5 cursor-pointer",
                    isCompact
                      ? "text-secondary hover:text-primary hover:bg-surface"
                      : "text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover",
                  ].join(" ")}
                >
                  <ContinueIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.7} />
                  <span>Продолжить главу</span>
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
