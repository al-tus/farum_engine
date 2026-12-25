import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import {
  CloseIcon,
  ContinueIcon,
  HintIcon,
  LoaderIcon,
  PlusIcon,
  RefreshIcon,
  SendIcon,
  StopIcon,
} from "../ui/Icons";
import { AnimatePresence, motion } from "motion/react";
import { useSettings } from "../../context/SettingsContext";
import { useCanHover } from "../../hooks/useCanHover";
import { useBackHandler } from "../../lib/backHandler";
import { LAYERS } from "../../lib/layers";
import { formatRussianTurns } from "../../lib/codexLabels";
import { FADE_CRISP, SPRING_POP, SPRING_TACTILE } from "../../lib/motion";
import { isAndroidPlatform } from "../../lib/platform";
import type { MessageContextFlag, ReplySuggestion } from "../../types";
import { MobileBottomSheet, MobileSwitch } from "../mobile";
import { ComposerPersonaSwitcher } from "../personas/ComposerPersonaSwitcher";

interface ComposerProps {
  containerRef?: RefObject<HTMLDivElement | null>;
  isCompact?: boolean;
  value: string;
  placeholder?: string;
  isGenerating?: boolean;
  isGmMode?: boolean;
  isStoryMode?: boolean;
  defaultOocTtl?: number;
  isSuggestionsOpen?: boolean;
  isLoadingSuggestions?: boolean;
  suggestions?: ReplySuggestion[];
  suggestionsError?: string | null;
  hasSuggestionsFeature?: boolean;
  focusSignal?: number;
  onChange: (value: string) => void;
  onSend: (options?: {
    contextFlag?: MessageContextFlag;
    oocTtl?: number | null;
  }) => void;
  onContinueScene?: () => void;
  onToggleSuggestions?: () => void;
  onRefreshSuggestions?: () => void;
  onSelectSuggestion?: (text: string) => void;
  onCloseSuggestions?: () => void;
  onStop?: () => void;
  onCreateScene?: (title: string, autoSummarize?: boolean) => Promise<void>;
  nextSceneNumber?: number;
}

const BUTTON_MORPH_TRANSITION = {
  duration: 0.16,
  ease: [0.22, 1, 0.36, 1] as const,
};

export function Composer({
  containerRef,
  isCompact = false,
  value,
  placeholder = "Написать сообщение…",
  isGenerating = false,
  isGmMode = false,
  isStoryMode = false,
  defaultOocTtl = 2,
  isSuggestionsOpen = false,
  isLoadingSuggestions = false,
  suggestions = [],
  suggestionsError = null,
  hasSuggestionsFeature = false,
  focusSignal = 0,
  onChange,
  onSend,
  onContinueScene,
  onToggleSuggestions,
  onRefreshSuggestions,
  onSelectSuggestion,
  onCloseSuggestions,
  onStop,
  onCreateScene,
  nextSceneNumber = 2,
}: ComposerProps) {
  const { settings } = useSettings();
  const canHover = useCanHover();
  const isTouchKeyboard = !canHover || isAndroidPlatform();
  const sendShortcut = settings.general.sendShortcut;
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [isOocActive, setIsOocActive] = useState(false);
  const [isNewSceneOpen, setIsNewSceneOpen] = useState(false);
  const [newSceneTitle, setNewSceneTitle] = useState("");
  const [summarizeOnClose, setSummarizeOnClose] = useState(
    () => settings.archivist.autoSummarizeOnSceneClose
  );
  const [isCreatingScene, setIsCreatingScene] = useState(false);
  const [newSceneError, setNewSceneError] = useState<string | null>(null);
  const [sendPulseCount, setSendPulseCount] = useState(0);
  const prevHeightRef = useRef<number>(0);

  const supportsScenes = isGmMode || isStoryMode;
  // Whole lines only (5 × 23.2px, 8 × 23.25px + padding), so the last visible line is never cut.
  const maxTextareaHeight = isCompact ? 116 : 194;

  useBackHandler(isNewSceneOpen, () => setIsNewSceneOpen(false), LAYERS.sheet.backPriority);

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

    const recalc = (animate: boolean) => {
      const prev = prevHeightRef.current || el.offsetHeight;
      el.style.transition = "none";
      el.style.height = "auto";
      const next = Math.min(el.scrollHeight, maxTextareaHeight);
      if (animate && prev > 0 && Math.abs(next - prev) > 1) {
        el.style.height = `${prev}px`;
        void el.offsetHeight;
        el.style.transition = "height 140ms cubic-bezier(0.22, 1, 0.36, 1)";
      }
      el.style.height = `${next}px`;
      prevHeightRef.current = next;
    };

    recalc(true);

    if (typeof ResizeObserver === "undefined") return;
    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - lastWidth) > 2) {
        lastWidth = el.clientWidth;
        recalc(false);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [value, maxTextareaHeight]);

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
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;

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

  const handleBeforeInput = (e: FormEvent<HTMLTextAreaElement>) => {
    if (!isTouchKeyboard || sendShortcut !== "enter") return;
    const native = e.nativeEvent as InputEvent;
    if (
      native.inputType === "insertLineBreak" ||
      native.inputType === "insertParagraph"
    ) {
      e.preventDefault();
      if (value.trim()) {
        triggerSend();
      }
    }
  };

  const handleCreateScene = async () => {
    const trimmed = newSceneTitle.trim();
    if (!trimmed || !onCreateScene || isCreatingScene) return;
    setIsCreatingScene(true);
    setNewSceneError(null);
    try {
      await onCreateScene(trimmed, isCompact ? summarizeOnClose : undefined);
      setNewSceneTitle("");
      setIsNewSceneOpen(false);
    } catch (err) {
      setNewSceneError(
        err instanceof Error ? err.message : "Не удалось создать сцену"
      );
    } finally {
      setIsCreatingScene(false);
    }
  };

  const shortcutLabel = sendShortcut === "enter" ? "Enter" : "Ctrl+Enter";
  const showContinueHint = isContinueMode && Boolean(onContinueScene);
  const hintKey = isGenerating
    ? "generating"
    : isOocActive
      ? "ooc"
      : showContinueHint
        ? isStoryMode
          ? "continue-story"
          : "continue"
        : sendShortcut;
  const hintContent = isGenerating ? (
    "Идёт генерация ответа…"
  ) : isOocActive ? (
    `OOC-режим активен · сообщение учтётся на ${formatRussianTurns(defaultOocTtl)}`
  ) : showContinueHint ? (
    <span className="inline-flex items-center gap-1">
      <span>Нажмите</span>
      <ContinueIcon
        className="w-3 h-3 text-secondary shrink-0"
        strokeWidth={1.8}
        aria-hidden="true"
      />
      <span>
        {isStoryMode
          ? "чтобы продолжить главу без наброска"
          : "чтобы промолчать и продолжить сцену"}
      </span>
    </span>
  ) : sendShortcut === "enter" ? (
    "Enter — отправить · Shift+Enter — новая строка"
  ) : (
    "Ctrl+Enter — отправить · Enter — новая строка"
  );

  const showFooterRow =
    !isTouchKeyboard ||
    isGenerating ||
    isOocActive ||
    Boolean(supportsScenes && onCreateScene);

  // Mobile native pill composer + horizontal suggestion chips (Screen 2 in fatum-mobile-design.html)
  if (isCompact) {
    const showSuggestionChips =
      !isGenerating &&
      hasSuggestionsFeature &&
      isSuggestionsOpen &&
      suggestions.length > 0;

    return (
      <div
        ref={containerRef}
        className="relative z-20 shrink-0 bg-canvas pt-2 pb-[max(1rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-2"
      >
        {/* Mobile New Scene Bottom Sheet (Screen 13) */}
        {supportsScenes && (
          <MobileBottomSheet
            isOpen={isNewSceneOpen}
            onClose={() => {
              if (!isCreatingScene) setIsNewSceneOpen(false);
            }}
            ariaLabel="Новая сцена"
          >
            <div className="px-5 pt-1 pb-4 space-y-4">
              <div>
                <h2 className="text-[20px] leading-[26px] font-semibold text-primary">
                  Новая сцена
                </h2>
                <p className="mt-0.5 text-[13.5px] text-secondary">
                  Сцена {nextSceneNumber} · текущая сцена будет закрыта
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium uppercase tracking-[0.04em] text-secondary block">
                  Название сцены
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newSceneTitle}
                  onChange={(e) => setNewSceneTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleCreateScene();
                    }
                  }}
                  placeholder="Например: Зал соляных зеркал"
                  className="w-full h-[52px] px-4 rounded-[16px] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                />
              </div>

              <div className="rounded-[16px] bg-elevated border border-hairline px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[15px] font-medium text-primary">
                    Сводка текущей сцены
                  </div>
                  <div className="text-[13px] leading-[1.35] text-secondary mt-0.5">
                    Сгенерировать краткий итог перед переходом
                  </div>
                </div>
                <MobileSwitch
                  checked={summarizeOnClose}
                  onChange={setSummarizeOnClose}
                  ariaLabel="Сгенерировать сводку текущей сцены"
                />
              </div>

              <button
                type="button"
                disabled={!newSceneTitle.trim() || isCreatingScene}
                onClick={() => void handleCreateScene()}
                className="w-full h-[52px] rounded-[26px] bg-accent disabled:opacity-45 text-on-accent text-[16px] font-semibold cursor-pointer active:opacity-90 transition-opacity"
              >
                {isCreatingScene ? "Создание…" : "Начать сцену"}
              </button>
            </div>
          </MobileBottomSheet>
        )}

        {/* Quick actions & reply suggestions horizontal chip strip */}
        {!isGenerating && (
          <div className="flex items-center gap-2 overflow-x-auto px-3 scroll-px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {onContinueScene && !isOocActive && (
              <button
                type="button"
                onClick={() => {
                  onCloseSuggestions?.();
                  onContinueScene();
                }}
                className="shrink-0 h-[44px] px-4 rounded-[22px] border border-accent/35 bg-accent-surface text-accent text-[14px] font-medium inline-flex items-center gap-2 active:opacity-80 cursor-pointer"
              >
                <ContinueIcon className="w-4 h-4" strokeWidth={2} />
                <span>Дальше</span>
              </button>
            )}

            {showSuggestionChips ? (
              <>
                {suggestions.map((item, idx) => (
                  <button
                    key={`${idx}-${item.text.slice(0, 24)}`}
                    type="button"
                    onClick={() => {
                      if (onSelectSuggestion) {
                        onSelectSuggestion(item.text);
                      } else {
                        onChange(item.text);
                      }
                    }}
                    className="shrink-0 h-[44px] max-w-[260px] px-4 rounded-[22px] border border-hairline bg-surface text-primary text-[14px] truncate active:bg-hover cursor-pointer"
                  >
                    {item.text}
                  </button>
                ))}
                {onRefreshSuggestions && (
                  <button
                    type="button"
                    disabled={isLoadingSuggestions}
                    onClick={onRefreshSuggestions}
                    aria-label="Обновить подсказки"
                    className="shrink-0 w-[44px] h-[44px] rounded-[22px] border border-hairline bg-surface text-secondary active:text-primary flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <RefreshIcon
                      className={[
                        "w-4 h-4",
                        isLoadingSuggestions ? "animate-spin text-accent" : "",
                      ].join(" ")}
                      strokeWidth={1.8}
                    />
                  </button>
                )}
                {onCloseSuggestions && (
                  <button
                    type="button"
                    onClick={onCloseSuggestions}
                    aria-label="Скрыть подсказки"
                    className="shrink-0 w-[44px] h-[44px] rounded-[22px] border border-hairline bg-surface text-secondary active:text-primary flex items-center justify-center cursor-pointer"
                  >
                    <CloseIcon className="w-4 h-4" strokeWidth={1.8} />
                  </button>
                )}
              </>
            ) : (
              hasSuggestionsFeature &&
              (onRefreshSuggestions || onToggleSuggestions) && (
                <button
                  type="button"
                  disabled={isLoadingSuggestions}
                  onClick={() =>
                    onRefreshSuggestions
                      ? onRefreshSuggestions()
                      : onToggleSuggestions?.()
                  }
                  aria-label={supportsScenes ? "Подсказать ответ" : undefined}
                  className={[
                    "shrink-0 h-[44px] rounded-[22px] border border-hairline bg-surface text-primary text-[14px] inline-flex items-center justify-center gap-2 active:bg-hover cursor-pointer disabled:opacity-60",
                    // Icon-only beside OOC and «Сцена»: the whole strip fits a 360px screen.
                    supportsScenes ? "w-[44px]" : "px-4",
                  ].join(" ")}
                >
                  {isLoadingSuggestions ? (
                    <LoaderIcon
                      className="w-4 h-4 animate-spin text-accent"
                      strokeWidth={1.8}
                    />
                  ) : (
                    <HintIcon
                      className="w-4 h-4 text-accent"
                      strokeWidth={1.8}
                    />
                  )}
                  {!supportsScenes && (
                    <span>
                      {isLoadingSuggestions ? "Подсказки…" : "Подсказать ответ"}
                    </span>
                  )}
                </button>
              )
            )}

            {isGmMode && (
              <button
                type="button"
                onClick={() => setIsOocActive((v) => !v)}
                aria-pressed={isOocActive}
                className={[
                  "shrink-0 h-[44px] px-4 rounded-[22px] border text-[14px] font-medium cursor-pointer",
                  isOocActive
                    ? "border-accent bg-accent-surface text-accent"
                    : "border-hairline bg-surface text-secondary",
                ].join(" ")}
              >
                OOC
              </button>
            )}

            {supportsScenes && onCreateScene && (
              <button
                type="button"
                onClick={() => {
                  setSummarizeOnClose(
                    settings.archivist.autoSummarizeOnSceneClose
                  );
                  setIsNewSceneOpen(true);
                }}
                className="shrink-0 h-[44px] px-4 rounded-[22px] border border-hairline bg-surface text-secondary active:text-primary text-[14px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PlusIcon className="w-4 h-4" strokeWidth={1.8} />
                <span>Сцена</span>
              </button>
            )}
          </div>
        )}

        {suggestionsError && !isGenerating && (
          <div role="alert" className="mx-3 text-[12px] text-danger truncate">
            {suggestionsError}
          </div>
        )}

        {/* Pill input + 52x52 send/stop circle */}
        <div className="mx-3 flex items-end gap-2">
          <div
            className={[
              "flex-1 min-w-0 min-h-[52px] rounded-[26px] border px-5 py-2.5 flex items-center has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent)] transition-colors duration-150",
              isOocActive
                ? "bg-accent-surface border-accent"
                : "bg-elevated border-hairline focus-within:border-accent",
            ].join(" ")}
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={value}
              enterKeyHint={sendShortcut === "enter" ? "send" : "enter"}
              onChange={(e) => onChange(e.target.value)}
              onBeforeInput={handleBeforeInput}
              onKeyDown={handleKeyDown}
              placeholder={
                isOocActive
                  ? "Правка для Мастера (OOC)…"
                  : "Сообщение…"
              }
              aria-label="Сообщение"
              className="w-full bg-transparent text-[16px] leading-[1.45] text-primary placeholder:text-secondary focus:outline-none resize-none max-h-[116px]"
            />
          </div>

          {isGenerating ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Остановить генерацию"
              className="w-[52px] h-[52px] rounded-full shrink-0 border border-accent bg-accent-surface text-accent flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <StopIcon className="w-4 h-4 fill-current" strokeWidth={1.8} />
            </button>
          ) : (
            <button
              type="button"
              onClick={triggerSend}
              disabled={!canSend}
              aria-label="Отправить"
              className={[
                "w-[52px] h-[52px] rounded-full shrink-0 flex items-center justify-center transition-colors duration-150 cursor-pointer disabled:cursor-default",
                canSend
                  ? "bg-accent text-on-accent active:scale-95"
                  : "bg-elevated text-secondary",
              ].join(" ")}
            >
              <SendIcon className="w-[22px] h-[22px]" strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>
    );
  }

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
              className="mb-2 rounded-[var(--radius-md)] bg-recessed border border-hairline p-2.5 space-y-2"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  autoFocus={!isCompact}
                  value={newSceneTitle}
                  onChange={(e) => {
                    setNewSceneTitle(e.target.value);
                    if (newSceneError) setNewSceneError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleCreateScene();
                    } else if (e.key === "Escape") {
                      setIsNewSceneOpen(false);
                      setNewSceneError(null);
                    }
                  }}
                  placeholder={
                    isStoryMode
                      ? "Название новой главы (текущая закроется)…"
                      : "Название новой сцены (текущая закроется)…"
                  }
                  className="flex-1 h-7 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent text-[12.5px] text-primary placeholder:text-secondary transition-colors duration-150"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateScene()}
                  disabled={!newSceneTitle.trim() || isCreatingScene}
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-40 text-[12px] font-semibold text-on-accent cursor-pointer"
                >
                  {isCreatingScene ? "Создание…" : "Создать"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsNewSceneOpen(false);
                    setNewSceneError(null);
                  }}
                  className="h-7 px-2 rounded-[var(--radius-sm)] border border-hairline text-[12px] text-secondary hover:text-primary cursor-pointer"
                >
                  Отмена
                </button>
              </div>
              {newSceneError && (
                <div
                  role="alert"
                  className="px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-danger/35 bg-danger-subtle text-[11.5px] text-danger"
                >
                  {newSceneError}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div
          className={[
            "rounded-[12px] border p-2 flex items-end gap-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent)] transition-colors duration-150",
            isOocActive
              ? "bg-surface border-accent"
              : isSuggestionsOpen
                ? "bg-surface border-accent/45"
                : "bg-surface border-hairline focus-within:border-accent/40 focus-within:bg-input",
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
            className="flex-1 min-w-0 bg-transparent px-1.5 py-1 text-[15px] leading-[1.55] text-primary placeholder:text-secondary focus:outline-none resize-none max-h-[194px]"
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
                "w-8 h-8 rounded-[8px] border flex items-center justify-center shrink-0 active:scale-90 transition-all duration-150 cursor-pointer",
                isLoadingSuggestions
                  ? "text-accent bg-accent-surface border-accent/45 animate-pulse"
                  : isSuggestionsOpen
                    ? "text-accent bg-accent-surface border-accent/45"
                    : "border-transparent text-secondary hover:text-primary hover:bg-track",
              ].join(" ")}
            >
              <HintIcon className="w-4 h-4" strokeWidth={1.7} />
            </button>
          )}

          {isGmMode && !isGenerating && (
            <button
              type="button"
              onClick={() => setIsOocActive((v) => !v)}
              aria-pressed={isOocActive}
              title="Отправить как временную OOC-инструкцию Мастеру"
              className={[
                "h-8 px-2.5 rounded-[var(--radius-md)] border font-mono text-[11.5px] font-medium shrink-0 transition-colors duration-150 cursor-pointer",
                isOocActive
                  ? "bg-accent-surface border-accent text-accent"
                  : "bg-recessed border-hairline text-secondary hover:text-primary",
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
                className="w-8 h-8 rounded-[var(--radius-md)] bg-accent-subtle hover:bg-accent border border-accent text-accent hover:text-on-accent flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer"
              >
                <StopIcon className="w-3.5 h-3.5 fill-current" strokeWidth={1.6} />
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
                className="w-8 h-8 rounded-[8px] bg-elevated hover:bg-track border border-hairline hover:border-accent/45 text-primary/80 hover:text-accent flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-default"
              >
                <ContinueIcon className="w-4 h-4" strokeWidth={1.7} />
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
                className="w-8 h-8 rounded-[var(--radius-md)] bg-accent hover:bg-accent-hover disabled:hover:bg-accent text-on-accent flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer disabled:cursor-default"
              >
                <motion.span
                  key={sendPulseCount}
                  animate={sendPulseCount > 0 ? { y: [0, -3, 0] } : undefined}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="inline-flex items-center justify-center"
                >
                  <SendIcon className="w-4 h-4" strokeWidth={1.8} />
                </motion.span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        {showFooterRow && (
          <div className="mt-1.5 px-1 flex items-center justify-between gap-2 text-[11px] text-secondary">
            {isTouchKeyboard && !isGenerating && !isOocActive ? (
              <span />
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={hintKey}
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={FADE_CRISP}
                >
                  {hintContent}
                </motion.span>
              </AnimatePresence>
            )}

            {supportsScenes && onCreateScene ? (
              <button
                type="button"
                onClick={() => setIsNewSceneOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-secondary hover:text-primary transition-colors duration-150 cursor-pointer shrink-0"
              >
                <PlusIcon className="w-3 h-3" strokeWidth={1.6} />
                <span>{isStoryMode ? "Новая глава" : "Новая сцена"}</span>
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
