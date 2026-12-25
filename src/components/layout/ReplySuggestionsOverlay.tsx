import { useEffect, useRef, useState } from "react";
import {
  AlertCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  RefreshIcon,
} from "../ui/Icons";
import { AnimatePresence, motion } from "motion/react";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import type { ReplySuggestion } from "../../types";
import { SuggestionItem } from "./SuggestionItem";

interface ReplySuggestionsOverlayProps {
  isOpen: boolean;
  isLoading: boolean;
  suggestions: ReplySuggestion[];
  error: string | null;
  generationId: number;
  bottomOffset: number;
  onRefresh: () => void;
  onSelect: (text: string) => void;
  onClose: () => void;
}

const DOME_RISE_TRANSITION = {
  duration: 0.48,
  ease: [0.16, 1, 0.3, 1] as const,
};

const DOME_EXIT_TRANSITION = {
  duration: 0.22,
  ease: [0.16, 1, 0.3, 1] as const,
};

const CAROUSEL_SLIDE_TRANSITION = {
  duration: 0.18,
  ease: [0.16, 1, 0.3, 1] as const,
};

export function ReplySuggestionsOverlay({
  isOpen,
  isLoading,
  suggestions,
  error,
  generationId,
  bottomOffset,
  onRefresh,
  onSelect,
  onClose,
}: ReplySuggestionsOverlayProps) {
  const isCompact = useCompactLayout();
  const [activeIndex, setActiveIndex] = useState(0);
  const [slideDir, setSlideDir] = useState(1);
  const touchStartXRef = useRef<number | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setActiveIndex(0);
    itemRefs.current = [];
  }, [generationId, suggestions.length]);

  const count = suggestions.length;
  const safeIndex = count > 0 ? Math.min(activeIndex, count - 1) : 0;
  const currentSuggestion = suggestions[safeIndex];

  const goPrev = () => {
    if (count <= 1) return;
    setSlideDir(-1);
    setActiveIndex((prev) => (prev - 1 + count) % count);
  };

  const goNext = () => {
    if (count <= 1) return;
    setSlideDir(1);
    setActiveIndex((prev) => (prev + 1) % count);
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      if (isLoading || error || suggestions.length === 0) return;

      if (!isCompact && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        const activeEl = document.activeElement as HTMLElement | null;
        const isTypingTarget =
          activeEl &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.isContentEditable);
        if (isTypingTarget) return;

        e.preventDefault();
        const currentIdx = itemRefs.current.findIndex(
          (el) => el === document.activeElement
        );
        const dir = e.key === "ArrowDown" ? 1 : -1;
        const nextIdx =
          currentIdx === -1
            ? dir === 1
              ? 0
              : suggestions.length - 1
            : (currentIdx + dir + suggestions.length) % suggestions.length;
        itemRefs.current[nextIdx]?.focus();
        return;
      }

      if (isCompact && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        const activeEl = document.activeElement as HTMLElement | null;
        const isTypingTarget =
          activeEl &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.isContentEditable);
        if (isTypingTarget) return;

        e.preventDefault();
        if (e.key === "ArrowRight") goNext();
        else goPrev();
        return;
      }

      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === "1" || e.key === "2" || e.key === "3")
      ) {
        const activeEl = document.activeElement as HTMLElement | null;
        const isTypingTarget =
          activeEl &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.isContentEditable);
        if (isTypingTarget) return;

        const target = suggestions[Number(e.key) - 1];
        if (target) {
          e.preventDefault();
          onSelect(target.text);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isLoading, error, suggestions, isCompact, onClose, onSelect]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="black-sun-suggestions-overlay"
          role="region"
          aria-label="Варианты ответа"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.24 } }}
          exit={{ opacity: 0, transition: DOME_EXIT_TRANSITION }}
          style={{ paddingBottom: `${bottomOffset}px` }}
          className="absolute inset-x-0 bottom-0 z-10 pt-10 sm:pt-14 px-3 sm:px-6 flex flex-col justify-end max-h-[calc(100%-48px)] pointer-events-none"
        >
          {/* Seamless multi-stop radial dome ("Black Sun Rise") — zero backdrop-filter to avoid layer seams */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, y: "28%", scaleX: 0.88, scaleY: 0.56 }}
            animate={{
              opacity: 1,
              y: 0,
              scaleX: 1,
              scaleY: 1,
              transition: DOME_RISE_TRANSITION,
            }}
            exit={{
              opacity: 0,
              y: "24%",
              scaleX: 0.9,
              scaleY: 0.64,
              transition: DOME_EXIT_TRANSITION,
            }}
            style={{ transformOrigin: "50% 100%" }}
            className="absolute inset-0 pointer-events-none"
          >
            {/* 1. Deep dark radial dome fading completely to transparent before top */}
            <div
              style={{
                background: isCompact
                  ? "linear-gradient(to top, color-mix(in srgb, var(--bg-canvas) 99.5%, transparent) 0%, color-mix(in srgb, var(--bg-canvas) 98.5%, transparent) 66%, color-mix(in srgb, var(--bg-canvas) 88%, transparent) 80%, color-mix(in srgb, var(--bg-canvas) 45%, transparent) 91%, transparent 100%)"
                  : "radial-gradient(118% 82% at 50% 100%, color-mix(in srgb, var(--bg-canvas) 99.5%, transparent) 0%, color-mix(in srgb, var(--bg-canvas) 98.5%, transparent) 55%, color-mix(in srgb, var(--bg-canvas) 94%, transparent) 72%, color-mix(in srgb, var(--bg-canvas) 72%, transparent) 80%, color-mix(in srgb, var(--bg-canvas) 40%, transparent) 87%, color-mix(in srgb, var(--bg-canvas) 14%, transparent) 93%, color-mix(in srgb, var(--bg-canvas) 3%, transparent) 97%, transparent 100%)",
              }}
              className="absolute inset-0"
            />

            {/* 2. Subtle brass ambient glow at the base */}
            <div
              style={{
                background: isLoading
                  ? "radial-gradient(56% 42% at 50% 100%, color-mix(in srgb, var(--accent) 14%, transparent) 0%, transparent 100%)"
                  : "radial-gradient(56% 42% at 50% 100%, color-mix(in srgb, var(--accent) 11%, transparent) 0%, transparent 100%)",
              }}
              className={[
                "absolute inset-0 transition-opacity duration-300",
                isLoading ? "animate-corona-breathe" : "opacity-100",
              ].join(" ")}
            />
          </motion.div>

          {/* Suggestions Content Column aligned to Composer width */}
          <div className="relative z-10 w-full max-w-[var(--reading-max-width)] mx-auto pb-3 pointer-events-auto">
            <AnimatePresence mode="wait" initial={false}>
              {isLoading ? (
                <motion.div
                  key="suggestions-loading-quiet"
                  role="status"
                  aria-live="polite"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="min-h-[120px] sm:min-h-[160px] flex items-center justify-center"
                >
                  <span className="text-[11.5px] text-secondary tracking-wide select-none">
                    Подбираю варианты...
                  </span>
                </motion.div>
              ) : error ? (
                <motion.div
                  key="suggestions-error"
                  role="alert"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={(e) => e.stopPropagation()}
                  className="py-3"
                >
                  <div className="rounded-[10px] border border-danger/40 bg-danger-subtle/90 px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertCircleIcon
                        className="w-4 h-4 text-danger shrink-0 mt-0.5"
                        strokeWidth={1.7}
                      />
                      <span className="text-[12.5px] leading-snug text-primary [overflow-wrap:anywhere]">
                        {error}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={onRefresh}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-danger/45 bg-canvas/80 hover:bg-elevated text-[12px] font-medium text-danger hover:text-primary cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-accent shrink-0 transition-colors"
                      >
                        Повторить
                      </button>
                      <button
                        type="button"
                        data-press="none"
                        onClick={onClose}
                        title="Закрыть подсказки (Esc)"
                        aria-label="Закрыть подсказки"
                        className="w-7 h-7 rounded-[var(--radius-sm)] text-secondary hover:text-primary hover:bg-elevated flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-accent shrink-0 transition-colors"
                      >
                        <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                    </div>
                  </div>
                </motion.div>
              ) : isCompact && currentSuggestion ? (
                <motion.div
                  key={`suggestions-carousel-${generationId}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  onClick={(e) => e.stopPropagation()}
                  onTouchStart={(e) => {
                    touchStartXRef.current = e.touches[0]?.clientX ?? null;
                  }}
                  onTouchEnd={(e) => {
                    const startX = touchStartXRef.current;
                    touchStartXRef.current = null;
                    if (startX === null) return;
                    const endX = e.changedTouches[0]?.clientX;
                    if (typeof endX !== "number") return;
                    const delta = endX - startX;
                    if (Math.abs(delta) > 42) {
                      if (delta < 0) goNext();
                      else goPrev();
                    }
                  }}
                  className="space-y-1.5"
                >
                  {/* Mobile carousel navigation bar: chevrons + counter left, refresh + close right */}
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-press="none"
                        onClick={goPrev}
                        disabled={count <= 1}
                        aria-label="Предыдущий вариант"
                        className="w-8 h-8 rounded-md border border-hairline bg-recessed/80 text-secondary active:text-primary active:bg-elevated flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                      >
                        <ChevronLeftIcon className="w-4 h-4" strokeWidth={1.7} />
                      </button>

                      <span className="px-2 text-[11.5px] font-mono text-secondary tabular-nums select-none">
                        {safeIndex + 1} / {count}
                      </span>

                      <button
                        type="button"
                        data-press="none"
                        onClick={goNext}
                        disabled={count <= 1}
                        aria-label="Следующий вариант"
                        className="w-8 h-8 rounded-md border border-hairline bg-recessed/80 text-secondary active:text-primary active:bg-elevated flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                      >
                        <ChevronRightIcon className="w-4 h-4" strokeWidth={1.7} />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-press="none"
                        onClick={onRefresh}
                        title="Сгенерировать 3 новых варианта"
                        aria-label="Перегенерировать варианты"
                        className="w-8 h-8 rounded-md text-secondary active:text-primary active:bg-elevated flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                      >
                        <RefreshIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                      <button
                        type="button"
                        data-press="none"
                        onClick={onClose}
                        title="Закрыть подсказки"
                        aria-label="Закрыть подсказки"
                        className="w-8 h-8 rounded-md text-secondary active:text-primary active:bg-elevated flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                      >
                        <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                    </div>
                  </div>

                  {/* Single active suggestion slide */}
                  <div className="overflow-hidden max-h-[42dvh] overflow-y-auto rounded-lg border border-hairline/70 bg-recessed/70">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={`${generationId}-${safeIndex}`}
                        initial={{ opacity: 0, x: slideDir * 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: slideDir * -16 }}
                        transition={CAROUSEL_SLIDE_TRANSITION}
                      >
                        <SuggestionItem
                          suggestion={currentSuggestion}
                          index={0}
                          onSelect={onSelect}
                          disableClamp={true}
                        />
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key={`suggestions-ready-${generationId}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="space-y-1"
                >
                  {/* Quiet top-right control capsule directly above first option */}
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center justify-end pointer-events-none"
                  >
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="pointer-events-auto inline-flex items-center gap-0.5 p-0.5 rounded-[8px] bg-canvas/95 border border-hairline/80 shadow-[var(--shadow-popover)]"
                    >
                      <button
                        type="button"
                        data-press="none"
                        onClick={onRefresh}
                        title="Сгенерировать 3 новых варианта"
                        aria-label="Перегенерировать варианты"
                        className="w-6 h-6 rounded-[6px] text-secondary hover:text-primary hover:bg-surface flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                      >
                        <RefreshIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                      <button
                        type="button"
                        data-press="none"
                        onClick={onClose}
                        title="Закрыть подсказки (Esc)"
                        aria-label="Закрыть подсказки"
                        className="w-6 h-6 rounded-[6px] text-secondary hover:text-primary hover:bg-surface flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                      >
                        <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                    </div>
                  </motion.div>

                  <div
                    key={generationId}
                    className="max-h-[min(50vh,460px)] overflow-y-auto overscroll-contain pr-0.5 space-y-1.5"
                  >
                    {suggestions.map((item, idx) => (
                      <SuggestionItem
                        key={`${generationId}-${idx}`}
                        suggestion={item}
                        index={idx}
                        onSelect={onSelect}
                        buttonRef={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                      />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
