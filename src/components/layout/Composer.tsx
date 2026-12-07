import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { ArrowUp, FastForward, Lightbulb, Plus, Square } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useSettings } from "../../context/SettingsContext";
import { FADE_CRISP, SPRING_POP, SPRING_TACTILE } from "../../lib/motion";
import type { MessageContextFlag } from "../../types";
import { ComposerPersonaSwitcher } from "../personas/ComposerPersonaSwitcher";

interface ComposerProps {
  containerRef?: RefObject<HTMLDivElement | null>;
  value: string;
  placeholder?: string;
  isGenerating?: boolean;
  isGmMode?: boolean;
  isStoryMode?: boolean;
  defaultOocTtl?: number;
  isSuggestionsOpen?: boolean;
  isLoadingSuggestions?: boolean;
  hasSuggestionsFeature?: boolean;
  focusSignal?: number;
  onChange: (value: string) => void;
  onSend: (options?: {
    contextFlag?: MessageContextFlag;
    oocTtl?: number | null;
  }) => void;
  onContinueScene?: () => void;
  onToggleSuggestions?: () => void;
  onCloseSuggestions?: () => void;
  onStop?: () => void;
  onCreateScene?: (title: string) => Promise<void>;
}

const BUTTON_MORPH_TRANSITION = {
  duration: 0.16,
  ease: [0.22, 1, 0.36, 1] as const,
};

export function Composer({
  containerRef,
  value,
  placeholder = "Написать сообщение…",
  isGenerating = false,
  isGmMode = false,
  isStoryMode = false,
  defaultOocTtl = 2,
  isSuggestionsOpen = false,
  isLoadingSuggestions = false,
  hasSuggestionsFeature = false,
  focusSignal = 0,
  onChange,
  onSend,
  onContinueScene,
  onToggleSuggestions,
  onCloseSuggestions,
  onStop,
  onCreateScene,
}: ComposerProps) {
  const { settings } = useSettings();
  const sendShortcut = settings.general.sendShortcut;
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [isOocActive, setIsOocActive] = useState(false);
  const [isNewSceneOpen, setIsNewSceneOpen] = useState(false);
  const [newSceneTitle, setNewSceneTitle] = useState("");
  const [sendPulseCount, setSendPulseCount] = useState(0);
  const prevHeightRef = useRef<number>(0);

  const supportsScenes = isGmMode || isStoryMode;

  useEffect(() => {
    if (!isGmMode) {
      setIsOocActive(false);
    }
    if (!supportsScenes) {
      setIsNewSceneOpen(false);
    }
  }, [isGmMode, supportsScenes]);

  useEffect(() => {
    if (focusSignal === 0) return;
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    });
  }, [focusSignal]);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const prev = prevHeightRef.current || el.offsetHeight;
    el.style.transition = "none";
    el.style.height = "auto";
    const next = Math.min(el.scrollHeight, 200);
    el.style.height = `${prev}px`;
    void el.offsetHeight;
    el.style.transition = "height 140ms cubic-bezier(0.22, 1, 0.36, 1)";
    el.style.height = `${next}px`;
    prevHeightRef.current = next;
  }, [value]);

  const canSend = value.trim().length > 0;
  const isContinueMode = !isGenerating && !isOocActive && !canSend;

  const triggerSend = () => {
    if (isGenerating || !value.trim()) return;
    onCloseSuggestions?.();
    setSendPulseCount((c) => c + 1);
    if (isGmMode && isOocActive) {
      onSend({ contextFlag: "ooc", oocTtl: defaultOocTtl });
      setIsOocActive(false);
    } else {
      onSend();
    }
  };

  const triggerContinueScene = () => {
    if (isGenerating || !isContinueMode || !onContinueScene) return;
    onCloseSuggestions?.();
    onContinueScene();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter") return;

    const shouldSend =
      sendShortcut === "enter"
        ? !e.shiftKey && !e.ctrlKey && !e.metaKey
        : e.ctrlKey || e.metaKey;

    if (shouldSend) {
      e.preventDefault();
      // Strict misclick guard: Enter on empty input never triggers Continue Scene.
      if (value.trim()) {
        triggerSend();
      }
    }
  };

  const handleCreateScene = async () => {
    const trimmed = newSceneTitle.trim();
    if (!trimmed || !onCreateScene) return;
    await onCreateScene(trimmed);
    setNewSceneTitle("");
    setIsNewSceneOpen(false);
  };

  const shortcutLabel = sendShortcut === "enter" ? "Enter" : "Ctrl+Enter";
  const hintKey = isGenerating
    ? "generating"
    : isOocActive
      ? "ooc"
      : isContinueMode
        ? "continue"
        : sendShortcut;
  const hintText = isGenerating
    ? "Идёт генерация ответа…"
    : isOocActive
      ? `OOC-режим активен · сообщение учтётся на ${defaultOocTtl} ход.`
      : sendShortcut === "enter"
        ? "Enter — отправить · Shift+Enter — новая строка"
        : "Ctrl+Enter — отправить · Enter — новая строка";

  return (
    <div
      ref={containerRef}
      className="relative z-20 shrink-0 bg-transparent px-6 pb-4 pt-2"
    >
      <div className="relative max-w-[var(--reading-max-width)] mx-auto">
        {/* Inline new scene / chapter popover */}
        <AnimatePresence>
          {supportsScenes && isNewSceneOpen && (
            <motion.div
              key="new-scene-popover"
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={SPRING_POP}
              className="mb-2 rounded-[var(--radius-md)] bg-recessed border border-hairline p-2.5 flex items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                value={newSceneTitle}
                onChange={(e) => setNewSceneTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleCreateScene();
                  } else if (e.key === "Escape") {
                    setIsNewSceneOpen(false);
                  }
                }}
                placeholder={
                  isStoryMode
                    ? "Название новой главы (текущая закроется)…"
                    : "Название новой сцены (текущая закроется)…"
                }
                className="flex-1 h-7 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent text-[12.5px] text-primary placeholder:text-muted focus:outline-none transition-colors duration-150"
              />
              <button
                type="button"
                onClick={() => void handleCreateScene()}
                disabled={!newSceneTitle.trim()}
                className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-40 text-[12px] font-medium text-primary cursor-pointer"
              >
                Создать
              </button>
              <button
                type="button"
                onClick={() => setIsNewSceneOpen(false)}
                className="h-7 px-2 rounded-[var(--radius-sm)] border border-hairline text-[12px] text-muted hover:text-primary cursor-pointer"
              >
                Отмена
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div
          className={[
            "rounded-lg border p-2 flex items-end gap-2 transition-colors duration-150",
            isOocActive
              ? "bg-elevated border-accent"
              : "bg-elevated border-hairline focus-within:border-white/22 focus-within:bg-[#191919]",
          ].join(" ")}
        >
          {!isStoryMode && <ComposerPersonaSwitcher />}

          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isOocActive
                ? "Режиссёрская правка для Мастера (OOC)…"
                : placeholder
            }
            aria-label="Поле ввода сообщения"
            className="flex-1 bg-transparent px-1.5 py-1 text-[15px] leading-[1.55] text-primary placeholder:text-muted focus:outline-none resize-none max-h-[200px]"
          />

          {!isGenerating && hasSuggestionsFeature && onToggleSuggestions && (
            <button
              type="button"
              data-press="none"
              onClick={onToggleSuggestions}
              aria-pressed={isSuggestionsOpen}
              aria-label="Подсказать 3 варианта ответа"
              title="Подсказать 3 варианта ответа (если начать писать идею — разовьёт её)"
              className={[
                "w-8 h-8 rounded-md flex items-center justify-center shrink-0 active:scale-90 transition-all duration-150 cursor-pointer",
                isLoadingSuggestions
                  ? "text-accent bg-accent-subtle/60 animate-pulse"
                  : isSuggestionsOpen
                    ? "text-accent bg-accent-subtle/60"
                    : "text-muted hover:text-primary hover:bg-white/[0.04]",
              ].join(" ")}
            >
              <Lightbulb className="w-4 h-4" strokeWidth={1.7} />
            </button>
          )}

          {isGmMode && !isGenerating && (
            <button
              type="button"
              onClick={() => setIsOocActive((v) => !v)}
              aria-pressed={isOocActive}
              title="Отправить как временную OOC-инструкцию Мастеру"
              className={[
                "h-8 px-2.5 rounded-md border font-mono text-[11.5px] font-medium shrink-0 transition-colors duration-150 cursor-pointer",
                isOocActive
                  ? "bg-accent-subtle border-accent text-accent"
                  : "bg-recessed border-hairline text-muted hover:text-primary",
              ].join(" ")}
            >
              OOC
            </button>
          )}

          <AnimatePresence mode="wait" initial={false}>
            {isGenerating ? (
              <motion.button
                key="stop"
                type="button"
                data-press="none"
                onClick={onStop}
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.88 }}
                whileTap={{ scale: 0.92 }}
                transition={SPRING_TACTILE}
                aria-label="Остановить генерацию"
                title="Остановить генерацию"
                className="w-8 h-8 rounded-md bg-accent-subtle hover:bg-accent border border-accent text-accent hover:text-primary flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" strokeWidth={1.6} />
              </motion.button>
            ) : isContinueMode ? (
              <motion.button
                key="continue"
                type="button"
                data-press="none"
                onClick={triggerContinueScene}
                disabled={!onContinueScene}
                initial={{ opacity: 0, scale: 0.86 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.86 }}
                whileTap={{ scale: 0.92 }}
                transition={BUTTON_MORPH_TRANSITION}
                aria-label={
                  isStoryMode
                    ? "Продолжить главу без наброска"
                    : "Промолчать и продолжить сцену"
                }
                title={
                  isStoryMode
                    ? "Продолжить главу без наброска"
                    : "Промолчать и продолжить сцену"
                }
                className="w-8 h-8 rounded-md bg-recessed hover:bg-elevated border border-hairline hover:border-accent/50 text-muted hover:text-accent flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-default"
              >
                <FastForward className="w-4 h-4" strokeWidth={1.7} />
              </motion.button>
            ) : (
              <motion.button
                key="send"
                type="button"
                data-press="none"
                onClick={triggerSend}
                disabled={!canSend}
                initial={{ opacity: 0, scale: 0.86 }}
                animate={{
                  opacity: canSend ? 1 : 0.35,
                  scale: 1,
                }}
                exit={{ opacity: 0, scale: 0.86 }}
                whileTap={canSend ? { scale: 0.92 } : undefined}
                transition={BUTTON_MORPH_TRANSITION}
                aria-label="Отправить сообщение"
                title={`Отправить (${shortcutLabel})`}
                className="w-8 h-8 rounded-md bg-accent hover:bg-accent-hover disabled:hover:bg-accent text-primary flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer disabled:cursor-default"
              >
                <motion.span
                  key={sendPulseCount}
                  animate={sendPulseCount > 0 ? { y: [0, -3, 0] } : undefined}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="inline-flex items-center justify-center"
                >
                  <ArrowUp className="w-4 h-4" strokeWidth={1.8} />
                </motion.span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        <div className="mt-1.5 px-1 flex items-center justify-between text-[11px] text-muted">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={hintKey}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={FADE_CRISP}
            >
              {hintText}
            </motion.span>
          </AnimatePresence>

          {supportsScenes && onCreateScene ? (
            <button
              type="button"
              onClick={() => setIsNewSceneOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
            >
              <Plus className="w-3 h-3" strokeWidth={1.6} />
              <span>{isStoryMode ? "Новая глава" : "Новая сцена"}</span>
            </button>
          ) : (
            <span>Локальный клиент</span>
          )}
        </div>
      </div>
    </div>
  );
}
