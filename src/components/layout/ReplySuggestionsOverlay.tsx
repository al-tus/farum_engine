import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, X } from "lucide-react";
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

  useEffect(() => {
    setActiveIndex(0);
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

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="black-sun-suggestions-overlay"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.24 } }}
          exit={{ opacity: 0, transition: DOME_EXIT_TRANSITION }}
          style={{ paddingBottom: `${bottomOffset}px` }}
          className="absolute inset-x-0 bottom-0 z-10 pt-24 sm:pt-48 px-3 sm:px-6 flex flex-col justify-end max-h-[calc(100%-48px)]"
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
                  ? "linear-gradient(to top, rgba(10, 10, 10, 0.995) 0%, rgba(10, 10, 10, 0.985) 66%, rgba(10, 10, 10, 0.88) 80%, rgba(10, 10, 10, 0.45) 91%, rgba(10, 10, 10, 0) 100%)"
                  : "radial-gradient(118% 82% at 50% 100%, rgba(10, 10, 10, 0.995) 0%, rgba(10, 10, 10, 0.985) 55%, rgba(10, 10, 10, 0.94) 72%, rgba(10, 10, 10, 0.72) 80%, rgba(10, 10, 10, 0.40) 87%, rgba(10, 10, 10, 0.14) 93%, rgba(10, 10, 10, 0.03) 97%, rgba(10, 10, 10, 0) 100%)",
              }}
              className="absolute inset-0"
            />

            {/* 2. Subtle brass ambient glow at the base */}
            <div
              style={{
                background: isLoading
                  ? "radial-gradient(56% 42% at 50% 100%, rgba(200, 164, 100, 0.14) 0%, rgba(200, 164, 100, 0) 100%)"
                  : "radial-gradient(56% 42% at 50% 100%, rgba(200, 164, 100, 0.11) 0%, rgba(200, 164, 100, 0) 100%)",
              }}
              className={[
                "absolute inset-0 transition-opacity duration-300",
                isLoading ? "animate-corona-breathe" : "opacity-100",
              ].join(" ")}
            />
          </motion.div>

          {/* Suggestions Content Column aligned to Composer width */}
          <div className="relative z-10 w-full max-w-[var(--reading-max-width)] mx-auto pb-3">
            <AnimatePresence mode="wait" initial={false}>
              {isLoading ? (
                <motion.div
                  key="suggestions-loading-quiet"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="min-h-[120px] sm:min-h-[160px] flex items-center justify-center"
                >
                  <span className="text-[11.5px] text-muted/50 tracking-wide select-none">
                    Подбираю варианты...
                  </span>
                </motion.div>
              ) : error ? (
                <motion.div
                  key="suggestions-error"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={(e) => e.stopPropagation()}
                  className="space-y-2 py-4"
                >
                  <div className="flex items-center justify-end gap-1 opacity-60 hover:opacity-100 touch-ui:opacity-100 transition-opacity duration-150">
                    <button
                      type="button"
                      data-press="none"
                      onClick={onRefresh}
                      title="Повторить генерацию"
                      aria-label="Повторить генерацию"
                      className="w-8 h-8 sm:w-6 sm:h-6 rounded-md text-muted hover:text-primary flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                    <button
                      type="button"
                      data-press="none"
                      onClick={onClose}
                      title="Закрыть подсказки (Esc)"
                      aria-label="Закрыть подсказки"
                      className="w-8 h-8 sm:w-6 sm:h-6 rounded-md text-muted hover:text-primary flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                  </div>

                  <div className="px-3 py-1.5 flex items-center justify-between gap-3 text-[12px] text-accent">
                    <span className="[overflow-wrap:anywhere]">{error}</span>
                    <button
                      type="button"
                      onClick={onRefresh}
                      className="text-[11.5px] text-primary hover:text-accent underline underline-offset-2 shrink-0 cursor-pointer"
                    >
                      Повторить
                    </button>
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
                        className="w-8 h-8 rounded-md border border-hairline bg-recessed/80 text-muted active:text-primary active:bg-elevated flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35"
                      >
                        <ChevronLeft className="w-4 h-4" strokeWidth={1.7} />
                      </button>

                      <span className="px-2 text-[11.5px] font-mono text-muted tabular-nums select-none">
                        {safeIndex + 1} / {count}
                      </span>

                      <button
                        type="button"
                        data-press="none"
                        onClick={goNext}
                        disabled={count <= 1}
                        aria-label="Следующий вариант"
                        className="w-8 h-8 rounded-md border border-hairline bg-recessed/80 text-muted active:text-primary active:bg-elevated flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35"
                      >
                        <ChevronRight className="w-4 h-4" strokeWidth={1.7} />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-press="none"
                        onClick={onRefresh}
                        title="Сгенерировать 3 новых варианта"
                        aria-label="Перегенерировать варианты"
                        className="w-8 h-8 rounded-md text-muted active:text-primary active:bg-elevated flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                      <button
                        type="button"
                        data-press="none"
                        onClick={onClose}
                        title="Закрыть подсказки"
                        aria-label="Закрыть подсказки"
                        className="w-8 h-8 rounded-md text-muted active:text-primary active:bg-elevated flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={1.6} />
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
                  {/* Quiet top-right control strip directly above first option */}
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-end gap-1 px-1 opacity-55 hover:opacity-100 touch-ui:opacity-100 transition-opacity duration-150"
                  >
                    <button
                      type="button"
                      data-press="none"
                      onClick={onRefresh}
                      title="Сгенерировать 3 новых варианта"
                      aria-label="Перегенерировать варианты"
                      className="w-6 h-6 rounded-md text-muted hover:text-primary flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                    <button
                      type="button"
                      data-press="none"
                      onClick={onClose}
                      title="Закрыть подсказки (Esc)"
                      aria-label="Закрыть подсказки"
                      className="w-6 h-6 rounded-md text-muted hover:text-primary flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                  </motion.div>

                  <div key={generationId} className="space-y-1.5">
                    {suggestions.map((item, idx) => (
                      <SuggestionItem
                        key={`${generationId}-${idx}`}
                        suggestion={item}
                        index={idx}
                        onSelect={onSelect}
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
