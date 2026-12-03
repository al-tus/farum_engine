import { RefreshCw, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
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
          className="absolute inset-x-0 bottom-0 z-10 pt-28 px-6 flex flex-col justify-end max-h-[calc(100%-48px)]"
        >
          {/* Three-layer Radial Dome ("Black Sun Rise") spanning full chat width */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, y: "32%", scaleX: 0.84, scaleY: 0.52 }}
            animate={{
              opacity: 1,
              y: 0,
              scaleX: 1,
              scaleY: 1,
              transition: DOME_RISE_TRANSITION,
            }}
            exit={{
              opacity: 0,
              y: "28%",
              scaleX: 0.88,
              scaleY: 0.6,
              transition: DOME_EXIT_TRANSITION,
            }}
            style={{ transformOrigin: "50% 100%" }}
            className="absolute inset-0 pointer-events-none"
          >
            {/* 1. Masked blur */}
            <div
              style={{
                backdropFilter: "blur(8px)",
                WebkitBackdropFilter: "blur(8px)",
                maskImage:
                  "radial-gradient(125% 95% at 50% 100%, #000 0%, #000 54%, transparent 100%)",
                WebkitMaskImage:
                  "radial-gradient(125% 95% at 50% 100%, #000 0%, #000 54%, transparent 100%)",
              }}
              className="absolute inset-0"
            />

            {/* 2. Solid radial darkness */}
            <div
              style={{
                background:
                  "radial-gradient(125% 95% at 50% 100%, rgba(10, 10, 10, 0.99) 0%, rgba(10, 10, 10, 0.97) 52%, rgba(10, 10, 10, 0.80) 74%, rgba(10, 10, 10, 0) 100%)",
              }}
              className="absolute inset-0"
            />

            {/* 3. Subtle terracotta corona at the base */}
            <div
              style={{
                background: isLoading
                  ? "radial-gradient(58% 42% at 50% 100%, rgba(219, 90, 66, 0.095) 0%, rgba(219, 90, 66, 0) 100%)"
                  : "radial-gradient(58% 42% at 50% 100%, rgba(219, 90, 66, 0.08) 0%, rgba(219, 90, 66, 0) 100%)",
              }}
              className={[
                "absolute inset-0 transition-opacity duration-300",
                isLoading ? "animate-corona-breathe" : "opacity-100",
              ].join(" ")}
            />
          </motion.div>

          {/* Suggestions Content Column aligned to Composer width */}
          <div className="relative z-10 w-full max-w-[var(--reading-max-width)] mx-auto pb-3">
            {isLoading ? (
              <motion.div
                key="suggestions-loading-quiet"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="min-h-[112px] flex items-center justify-center"
              >
                <span className="text-[11.5px] text-muted/50 tracking-wide select-none">
                  Подбираю варианты...
                </span>
              </motion.div>
            ) : error ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="space-y-2 py-4"
              >
                <div className="flex items-center justify-end gap-1 opacity-60 hover:opacity-100 transition-opacity duration-150">
                  <button
                    type="button"
                    data-press="none"
                    onClick={onRefresh}
                    title="Повторить генерацию"
                    aria-label="Повторить генерацию"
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
              </div>
            ) : (
              <div className="space-y-1">
                {/* Quiet top-right control strip directly above first option */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center justify-end gap-1 px-1 opacity-55 hover:opacity-100 transition-opacity duration-150"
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
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
