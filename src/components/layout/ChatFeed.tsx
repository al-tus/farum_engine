import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useTts } from "../../context/TtsContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { useCanHover } from "../../hooks/useCanHover";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { formatRussianTurns } from "../../lib/codexLabels";
import { copyTextToClipboard } from "../../lib/clipboard";
import { detectUnsupportedSampler } from "../../lib/errorRecovery";
import { formatShortTime, getInitials, estimateTokens } from "../../lib/format";
import { applyMessageMacros } from "../../lib/macros";
import { SPRING_COLLAPSE, SPRING_POP } from "../../lib/motion";
import { isAndroidPlatform } from "../../lib/platform";
import type {
  Character,
  Message,
  MessageContextFlag,
  SamplerKey,
  Scene,
  SceneContextMode,
} from "../../types";
import {
  AdventureIcon,
  AiGenerateIcon,
  AlertCircleIcon,
  CharacterAvatar,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  ConsoleIcon,
  CopyIcon,
  DeleteIcon,
  EditIcon,
  HideIcon,
  LoaderIcon,
  LockIcon,
  MoreIcon,
  PinIcon,
  PlayIcon,
  RegenerateIcon,
  SegmentedControl,
  ShowIcon,
  StopIcon,
  StoryIcon,
  TextArea,
  UndoIcon,
  VoiceIcon,
} from "../ui";
import { ThinkingIndicator } from "../chat/ThinkingIndicator";
import { MobileBottomSheet } from "../mobile";
import { MarkdownMessage } from "./MarkdownMessage";

function stripThinkTags(text: string): string {
  if (!text.toLowerCase().includes("<think")) {
    return text;
  }
  return text
    .replace(/<thinking>[\s\S]*?(?:<\/thinking>|$)/gi, "")
    .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, "")
    .trimStart();
}

function SceneDivider({
  scene,
  sceneIndex,
  prevSceneTitle,
  messageCount,
  hiddenCount,
  isLocallyExpanded,
  isSummarizing,
  isTouchUi,
  isCompact = false,
  onToggleLocalExpand,
  onSummarizeScene,
  onMergeWithPrevious,
  onUpdateScene,
}: {
  scene: Scene;
  sceneIndex: number;
  prevSceneTitle?: string;
  messageCount: number;
  hiddenCount: number;
  isLocallyExpanded: boolean;
  isSummarizing: boolean;
  isTouchUi: boolean;
  isCompact?: boolean;
  onToggleLocalExpand: () => void;
  onSummarizeScene: () => void;
  onMergeWithPrevious: () => Promise<void>;
  onUpdateScene: (
    sceneId: string,
    patch: {
      title?: string;
      contextMode?: SceneContextMode;
      summary?: string;
    }
  ) => Promise<void>;
}) {
  const [isRenaming, setIsRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState(scene.title);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [isEditingSummary, setIsEditingSummary] = useState(
    () => !scene.summary.trim()
  );
  const [isSavingSummary, setIsSavingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState(scene.summary);
  const [confirmMergeOpen, setConfirmMergeOpen] = useState(false);
  const [isMerging, setIsMerging] = useState(false);

  const hasSavedSummary = scene.summary.trim().length > 0;
  const isSummaryMode = scene.contextMode === "summary";
  const isMutedMode = scene.contextMode === "muted";
  const showSummaryCard = isSummaryMode || isSummaryOpen;

  useEffect(() => {
    setTitleDraft(scene.title);
  }, [scene.title]);

  useEffect(() => {
    setSummaryDraft(scene.summary);
    if (!showSummaryCard) {
      setIsEditingSummary(!scene.summary.trim());
    }
  }, [scene.summary, showSummaryCard]);

  useEffect(() => {
    if (messageCount === 0) {
      setConfirmMergeOpen(false);
    }
  }, [messageCount, scene.id]);

  const handleMerge = async () => {
    if (isMerging) return;
    setIsMerging(true);
    try {
      await onMergeWithPrevious();
      setConfirmMergeOpen(false);
    } finally {
      setIsMerging(false);
    }
  };

  const commitTitle = () => {
    setIsRenaming(false);
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== scene.title) {
      void onUpdateScene(scene.id, { title: trimmed });
    } else {
      setTitleDraft(scene.title);
    }
  };

  const handleSaveSummary = async () => {
    if (isSavingSummary) return;
    const trimmed = summaryDraft.trim();
    setIsSavingSummary(true);
    try {
      if (trimmed !== scene.summary.trim()) {
        await onUpdateScene(scene.id, { summary: trimmed });
      }
      setSummaryDraft(trimmed);
      if (trimmed.length > 0) {
        setIsEditingSummary(false);
      }
    } finally {
      setIsSavingSummary(false);
    }
  };

  const handleToggleSummaryButton = () => {
    if (isSummaryMode) {
      // In Summary mode the single card is always shown — button toggles edit mode cleanly
      if (isEditingSummary && hasSavedSummary) {
        setSummaryDraft(scene.summary);
        setIsEditingSummary(false);
      } else {
        setSummaryDraft(scene.summary);
        setIsEditingSummary(true);
      }
      return;
    }

    setIsSummaryOpen((prev) => {
      const next = !prev;
      if (next) {
        setSummaryDraft(scene.summary);
        setIsEditingSummary(!scene.summary.trim());
      }
      return next;
    });
  };

  if (isCompact) {
    const modeLabel =
      scene.contextMode === "full"
        ? "Полностью"
        : scene.contextMode === "summary"
          ? "Сводка"
          : "Скрыто";
    const isCardOpen = showSummaryCard || isMutedMode;

    return (
      <div className="my-3.5 first:mt-0 space-y-2">
        <div
          className={[
            "rounded-[18px] bg-surface border transition-colors duration-150 overflow-hidden",
            isCardOpen ? "border-accent/35" : "border-hairline",
          ].join(" ")}
        >
          {/* Compact header row */}
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="text-[12px] font-mono font-medium text-accent shrink-0">
                #{scene.orderIndex}
              </span>
              {isRenaming ? (
                <input
                  type="text"
                  value={titleDraft}
                  autoFocus
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={commitTitle}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitTitle();
                    } else if (e.key === "Escape") {
                      setTitleDraft(scene.title);
                      setIsRenaming(false);
                    }
                  }}
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-[10px] bg-input border border-accent text-[16px] text-primary"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setIsRenaming(true)}
                  className="text-[15px] font-semibold text-primary active:text-accent truncate text-left cursor-pointer min-w-0"
                >
                  {scene.title}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {sceneIndex > 0 && (
                <button
                  type="button"
                  disabled={isMerging}
                  onClick={() => {
                    if (messageCount === 0) {
                      void handleMerge();
                    } else {
                      setConfirmMergeOpen((v) => !v);
                    }
                  }}
                  aria-label="Объединить с предыдущей сценой"
                  className={[
                    "w-8 h-8 rounded-[10px] border inline-flex items-center justify-center cursor-pointer disabled:opacity-45",
                    confirmMergeOpen
                      ? "bg-accent-surface border-accent text-accent"
                      : "bg-elevated border-hairline text-secondary active:text-primary",
                  ].join(" ")}
                >
                  {isMerging ? (
                    <LoaderIcon className="w-3.5 h-3.5 animate-spin text-accent" />
                  ) : (
                    <UndoIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleSummaryButton}
                aria-expanded={showSummaryCard}
                className={[
                  "h-8 px-3 rounded-[16px] border text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors",
                  isCardOpen
                    ? "bg-accent-surface border-accent/35 text-accent"
                    : "bg-elevated border-hairline text-secondary active:text-primary",
                ].join(" ")}
              >
                <span className="truncate">Сводка · {modeLabel}</span>
                {!showSummaryCard && hasSavedSummary && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
                  />
                )}
                <ChevronDownIcon
                  className={[
                    "w-3.5 h-3.5 shrink-0 transition-transform duration-150",
                    showSummaryCard ? "rotate-180" : "",
                  ].join(" ")}
                  strokeWidth={1.8}
                />
              </button>
            </div>
          </div>

          {/* Merge confirmation banner */}
          <AnimatePresence initial={false}>
            {confirmMergeOpen && messageCount > 0 && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={SPRING_COLLAPSE}
                className="overflow-hidden border-t border-hairline"
              >
                <div className="px-3.5 py-3 space-y-2.5 bg-surface">
                  <p className="text-[13px] leading-[1.45] text-secondary">
                    Объединить «{scene.title}» с «{prevSceneTitle ?? "предыдущей сценой"}»? Все сообщения сохранятся.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isMerging}
                      onClick={() => setConfirmMergeOpen(false)}
                      className="flex-1 h-9 rounded-[18px] border border-hairline text-[13px] text-primary cursor-pointer"
                    >
                      Отмена
                    </button>
                    <button
                      type="button"
                      disabled={isMerging}
                      onClick={() => void handleMerge()}
                      className="flex-1 h-9 rounded-[18px] bg-accent text-[13px] font-semibold text-on-accent cursor-pointer"
                    >
                      {isMerging ? "Объединение…" : "Объединить"}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Expanded single unified Scene Summary + Context Mode panel (Screen 12) */}
          <AnimatePresence initial={false}>
            {showSummaryCard && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={SPRING_COLLAPSE}
                className="overflow-hidden border-t border-hairline"
              >
                <div className="px-3.5 py-3 space-y-3 bg-surface">
                  {/* 3-segment mode switcher */}
                  <div
                    role="radiogroup"
                    aria-label={`Режим контекста сцены ${scene.title}`}
                    className="grid grid-cols-3 gap-1 p-1 rounded-[12px] bg-recessed border border-hairline"
                  >
                    {(
                      [
                        { value: "full", label: "Полностью" },
                        { value: "summary", label: "Сводка" },
                        { value: "muted", label: "Скрыто" },
                      ] as const
                    ).map((opt) => {
                      const active = scene.contextMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() =>
                            void onUpdateScene(scene.id, {
                              contextMode: opt.value,
                            })
                          }
                          className={[
                            "h-[36px] rounded-[9px] text-[13px] font-medium transition-colors cursor-pointer",
                            active
                              ? "bg-[var(--seg-pill-bg)] text-primary shadow-sm"
                              : "text-secondary active:text-primary",
                          ].join(" ")}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {isSummaryMode && (
                    <div className="flex items-center justify-between gap-2 text-[12px] text-secondary">
                      <span>Скрыто сообщений: {hiddenCount}</span>
                      <button
                        type="button"
                        onClick={onToggleLocalExpand}
                        className="h-8 px-3 rounded-[16px] bg-elevated border border-hairline text-[12.5px] text-primary inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShowIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.7} />
                        <span>
                          {isLocallyExpanded ? "Скрыть чат" : "Показать чат"}
                        </span>
                      </button>
                    </div>
                  )}

                  {isEditingSummary ? (
                    <div className="space-y-2.5">
                      <textarea
                        rows={3}
                        value={summaryDraft}
                        onChange={(e) => setSummaryDraft(e.target.value)}
                        placeholder="Краткий итог сцены для памяти Мастера…"
                        className="w-full rounded-[14px] bg-recessed border border-hairline focus:border-accent px-3.5 py-2.5 text-[16px] leading-[1.45] text-primary placeholder:text-secondary resize-y"
                      />
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <button
                          type="button"
                          disabled={isSummarizing || isSavingSummary}
                          onClick={onSummarizeScene}
                          className="h-9 px-3.5 rounded-[18px] bg-accent-surface border border-accent/35 text-accent text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {isSummarizing ? (
                            <LoaderIcon className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <AiGenerateIcon className="w-3.5 h-3.5" strokeWidth={1.8} />
                          )}
                          <span>
                            {isSummarizing ? "Генерация…" : "Сгенерировать"}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={
                            isSavingSummary ||
                            (!summaryDraft.trim() && !hasSavedSummary)
                          }
                          onClick={() => void handleSaveSummary()}
                          className="h-9 px-4 rounded-[18px] bg-accent disabled:opacity-40 text-on-accent text-[13px] font-semibold cursor-pointer"
                        >
                          {isSavingSummary ? "Сохранение…" : "Сохранить"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-[14px] leading-[1.55] text-primary/90 whitespace-pre-wrap [overflow-wrap:anywhere]">
                        {scene.summary}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] text-success inline-flex items-center gap-1">
                          <CheckIcon className="w-3.5 h-3.5" strokeWidth={2.2} />
                          <span>Сохранено</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSummaryDraft(scene.summary);
                            setIsEditingSummary(true);
                          }}
                          className="h-8 px-3 rounded-[16px] bg-elevated border border-hairline text-[12.5px] text-primary inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <EditIcon className="w-3 h-3 text-accent" strokeWidth={1.7} />
                          <span>Изменить</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Muted notice */}
          <AnimatePresence initial={false}>
            {isMutedMode && !showSummaryCard && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={SPRING_COLLAPSE}
                className="overflow-hidden border-t border-hairline"
              >
                <div className="px-3.5 py-2.5 bg-surface flex items-center justify-between gap-2">
                  <span className="text-[12px] text-secondary">
                    Сцена скрыта · сообщений: {hiddenCount}
                  </span>
                  <button
                    type="button"
                    onClick={onToggleLocalExpand}
                    className="h-8 px-3 rounded-[16px] bg-elevated border border-hairline text-[12.5px] text-primary inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShowIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.7} />
                    <span>{isLocallyExpanded ? "Скрыть" : "Показать"}</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    );
  }

  return (
    <div className="my-5 first:mt-2 space-y-2.5">
      <div className="pb-3 border-b border-divider flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 rounded-[5px] bg-chip border border-hairline text-[10.5px] font-mono text-secondary shrink-0 leading-none">
            #{scene.orderIndex}
          </span>
          {isRenaming ? (
            <input
              type="text"
              value={titleDraft}
              autoFocus
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitTitle();
                } else if (e.key === "Escape") {
                  setTitleDraft(scene.title);
                  setIsRenaming(false);
                }
              }}
              className="h-7 px-2 rounded-[6px] bg-input border border-accent text-[13.5px] font-semibold text-primary"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsRenaming(true)}
              title="Нажмите, чтобы переименовать сцену"
              className="text-[13.5px] font-semibold text-primary hover:text-accent transition-colors duration-150 truncate cursor-pointer"
            >
              {scene.title}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <button
            type="button"
            onClick={handleToggleSummaryButton}
            aria-expanded={showSummaryCard}
            className={[
              isTouchUi ? "h-8 px-2.5 text-[12px]" : "h-7 px-2.5 text-[11.5px]",
              "rounded-[7px] border inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer",
              showSummaryCard
                ? "bg-accent-surface border-accent/35 text-accent"
                : hasSavedSummary
                  ? "bg-surface border-hairline text-primary hover:border-[var(--control-border-off-hover)]"
                  : "bg-surface border-hairline text-secondary hover:text-primary",
            ].join(" ")}
          >
            <span>Текст сводки</span>
            {!showSummaryCard && hasSavedSummary && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
              />
            )}
            {!isSummaryMode && (
              <ChevronDownIcon
                className={[
                  "w-[13px] h-[13px] transition-transform duration-150",
                  showSummaryCard ? "rotate-180" : "",
                ].join(" ")}
                strokeWidth={1.7}
              />
            )}
          </button>

          <SegmentedControl<SceneContextMode>
            ariaLabel={`Режим контекста сцены ${scene.title}`}
            value={scene.contextMode as SceneContextMode}
            options={[
              { value: "full", label: "Полностью" },
              { value: "summary", label: "Сводка" },
              { value: "muted", label: "Скрыто" },
            ]}
            onChange={(mode) =>
              void onUpdateScene(scene.id, { contextMode: mode })
            }
          />

          {sceneIndex > 0 && (
            <button
              type="button"
              disabled={isMerging}
              onClick={() => {
                if (messageCount === 0) {
                  void handleMerge();
                } else {
                  setConfirmMergeOpen((v) => !v);
                }
              }}
              title={
                messageCount === 0
                  ? "Отменить новую сцену и вернуться к предыдущей"
                  : "Объединить с предыдущей сценой (сообщения сохранятся)"
              }
              aria-label={
                messageCount === 0
                  ? "Отменить новую сцену и вернуться к предыдущей"
                  : "Объединить с предыдущей сценой (сообщения сохранятся)"
              }
              className={[
                "w-7 h-7 rounded-[var(--radius-sm)] border inline-flex items-center justify-center transition-colors duration-150 cursor-pointer disabled:opacity-45",
                confirmMergeOpen
                  ? "bg-accent-subtle border-accent/50 text-accent"
                  : "bg-transparent border-transparent hover:border-hairline text-secondary hover:text-accent",
              ].join(" ")}
            >
              {isMerging ? (
                <LoaderIcon
                  className="w-3.5 h-3.5 animate-spin text-accent"
                  strokeWidth={1.6}
                />
              ) : (
                <UndoIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
              )}
            </button>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {confirmMergeOpen && messageCount > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_COLLAPSE}
            className="overflow-hidden"
          >
            <div className="rounded-[var(--radius-sm)] bg-recessed border border-hairline px-3 py-2 flex items-center justify-between gap-3 flex-wrap">
              <span className="text-[12px] text-primary/90 [overflow-wrap:anywhere]">
                Объединить «{scene.title}» с предыдущей сценой? Все сообщения сохранятся и перейдут в «{prevSceneTitle ?? "предыдущую сцену"}».
              </span>
              <div className="flex items-center gap-2 shrink-0 ml-auto">
                <button
                  type="button"
                  disabled={isMerging}
                  onClick={() => setConfirmMergeOpen(false)}
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:bg-elevated text-[11.5px] text-secondary hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  disabled={isMerging}
                  onClick={() => void handleMerge()}
                  className="h-7 px-3 rounded-[7px] bg-accent hover:bg-accent-hover text-[11.5px] font-semibold text-on-accent transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isMerging ? "Объединение…" : "Объединить"}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Single unified Summary card (matches Story mode; no duplicate folded block in Summary mode) */}
      <AnimatePresence initial={false}>
        {showSummaryCard && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_COLLAPSE}
            className="overflow-hidden"
          >
            <div className="rounded-[var(--radius-md)] bg-recessed border border-hairline px-3.5 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11.5px] font-mono text-secondary">
                  {isSummaryMode
                    ? `Сцена свёрнута в сводку · скрыто сообщений: ${hiddenCount}`
                    : "Сводка сцены"}
                </span>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  {isEditingSummary ? (
                    <>
                      <button
                        type="button"
                        disabled={isSummarizing || isSavingSummary}
                        onClick={onSummarizeScene}
                        className={[
                          isTouchUi ? "h-8 px-2.5 text-[12px]" : "h-7 px-2.5 text-[11.5px]",
                          "rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:bg-elevated text-primary inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50",
                        ].join(" ")}
                      >
                        {isSummarizing ? (
                          <LoaderIcon className="w-3 h-3 animate-spin text-accent" />
                        ) : (
                          <AiGenerateIcon className="w-3 h-3 text-accent" />
                        )}
                        <span>
                          {isSummarizing ? "Генерация…" : "Сгенерировать сводку"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={
                          isSavingSummary ||
                          (!summaryDraft.trim() && !hasSavedSummary)
                        }
                        onClick={() => void handleSaveSummary()}
                        className={[
                          isTouchUi ? "h-8 px-3 text-[12px]" : "h-7 px-3 text-[11.5px]",
                          "rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-40 font-semibold text-on-accent cursor-pointer",
                        ].join(" ")}
                      >
                        {isSavingSummary ? "Сохранение…" : "Сохранить"}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSummaryDraft(scene.summary);
                        setIsEditingSummary(true);
                      }}
                      className={[
                        isTouchUi ? "h-8 px-2.5 text-[12px]" : "h-7 px-2.5 text-[11.5px]",
                        "rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:bg-elevated text-primary inline-flex items-center gap-1.5 cursor-pointer",
                      ].join(" ")}
                    >
                      <EditIcon className="w-3 h-3 text-secondary" strokeWidth={1.6} />
                      <span>Изменить</span>
                    </button>
                  )}

                  {isSummaryMode && (
                    <button
                      type="button"
                      onClick={onToggleLocalExpand}
                      className={[
                        isTouchUi ? "h-8 px-2.5 text-[12px]" : "h-7 px-2.5 text-[11.5px]",
                        "rounded-[var(--radius-sm)] border border-hairline bg-elevated hover:bg-elevated/80 text-primary inline-flex items-center gap-1.5 shrink-0 transition-colors duration-150 cursor-pointer",
                      ].join(" ")}
                    >
                      <ShowIcon className="w-3 h-3 text-secondary" strokeWidth={1.6} />
                      <span>
                        {isLocallyExpanded
                          ? "Скрыть сообщения"
                          : "Показать сообщения"}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {isEditingSummary ? (
                <TextArea
                  rows={3}
                  autoGrow
                  maxAutoHeight={220}
                  value={summaryDraft}
                  onChange={(e) => setSummaryDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      (e.ctrlKey || e.metaKey) &&
                      e.key === "Enter" &&
                      (summaryDraft.trim() || hasSavedSummary)
                    ) {
                      e.preventDefault();
                      void handleSaveSummary();
                    }
                  }}
                  placeholder="Кратко опишите ключевые события и итоги сцены…"
                  className="text-[16px] sm:text-[13px] leading-[1.55]"
                />
              ) : (
                <p className="text-[13px] leading-[1.6] text-primary/90 whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {scene.summary}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Muted scene notice (only when Muted — never duplicates Summary card) */}
      <AnimatePresence initial={false}>
        {isMutedMode && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_COLLAPSE}
            className="overflow-hidden"
          >
            <div className="rounded-[var(--radius-md)] bg-recessed border border-hairline px-3.5 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[11.5px] font-mono text-secondary">
                Сцена заглушена (Muted) · скрыто сообщений: {hiddenCount}
              </span>
              <button
                type="button"
                onClick={onToggleLocalExpand}
                className={[
                  isTouchUi ? "h-8 px-2.5 text-[12px]" : "h-7 px-2.5 text-[11.5px]",
                  "rounded-[var(--radius-sm)] border border-hairline bg-elevated hover:bg-elevated/80 text-primary inline-flex items-center gap-1.5 shrink-0 transition-colors duration-150 cursor-pointer",
                ].join(" ")}
              >
                <ShowIcon className="w-3 h-3 text-secondary" strokeWidth={1.6} />
                <span>
                  {isLocallyExpanded ? "Скрыть сообщения" : "Показать сообщения"}
                </span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function EmptyCharacterStartCard({
  character,
  personaName,
  isGenerating,
  getDisplayText,
  onStartScene,
}: {
  character: Character | null;
  personaName: string;
  isGenerating: boolean;
  getDisplayText: (raw: string) => string;
  onStartScene: () => void;
}) {
  const [isBioExpanded, setIsBioExpanded] = useState(false);
  const avatarUrl = useAvatarUrl(character?.avatarPath ?? null);
  const displayName = character?.name ?? "Новый чат";
  const tagline = character?.tagline?.trim() ?? "";
  const description = character?.description
    ? getDisplayText(character.description).trim()
    : "";
  const scenario = character?.scenario
    ? getDisplayText(character.scenario).trim()
    : "";
  const hasFirstMessage = Boolean(character?.firstMessage?.trim());
  const isLongBio =
    description.length > 220 || description.split(/\r?\n/).length > 4;
  const showScenarioPreview = Boolean(scenario && scenario !== description);
  const effectivePersona = personaName.trim() || "Вы";

  return (
    <div className="py-10 sm:py-14 min-w-0">
      <div className="rounded-[14px] border border-hairline bg-surface p-5 sm:p-6">
        <div className="flex items-start gap-4 sm:gap-5 min-w-0">
          <div className="w-[76px] sm:w-[92px] aspect-[3/4] rounded-[10px] overflow-hidden border border-hairline bg-recessed shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="w-full h-full object-cover object-top select-none"
                draggable={false}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-canvas font-serif text-[26px] text-secondary select-none">
                {getInitials(displayName)}
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 flex flex-col gap-2">
            <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] leading-tight text-primary [overflow-wrap:anywhere]">
              {displayName}
            </h2>
            {tagline && (
              <p className="text-[13.5px] leading-[1.45] text-secondary [overflow-wrap:anywhere]">
                {tagline}
              </p>
            )}
            <div className="pt-0.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-recessed border border-hairline text-[12px] text-secondary max-w-full">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
                />
                <span className="shrink-0">Вы играете за:</span>
                <span className="text-primary font-medium truncate">
                  {effectivePersona}
                </span>
              </span>
            </div>
          </div>
        </div>

        {(description || showScenarioPreview) && (
          <div className="mt-4 pt-4 border-t border-hairline space-y-3">
            {description && (
              <div>
                <p
                  className={[
                    "text-[14.5px] leading-[1.6] text-primary/85 whitespace-pre-wrap [overflow-wrap:anywhere]",
                    !isBioExpanded && isLongBio ? "line-clamp-4" : "",
                  ].join(" ")}
                >
                  {description}
                </p>
                {isLongBio && (
                  <button
                    type="button"
                    onClick={() => setIsBioExpanded((v) => !v)}
                    aria-expanded={isBioExpanded}
                    className="mt-1.5 text-[12.5px] font-medium text-accent hover:text-accent-hover transition-colors duration-150 cursor-pointer"
                  >
                    {isBioExpanded ? "Свернуть" : "Показать полностью"}
                  </button>
                )}
              </div>
            )}

            {showScenarioPreview && (
              <p className="text-[13.5px] leading-[1.55] text-secondary whitespace-pre-wrap [overflow-wrap:anywhere]">
                <span className="font-medium text-primary/80 mr-1.5">
                  Сценарий:
                </span>
                {scenario}
              </p>
            )}
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-hairline flex items-center justify-between gap-3 flex-wrap">
          <p className="text-[12.5px] leading-[1.45] text-secondary">
            {character && !hasFirstMessage
              ? "Напишите сообщение ниже или дайте персонажу начать сцену."
              : "Напишите первое сообщение ниже, чтобы начать диалог."}
          </p>

          {character && !hasFirstMessage && (
            <button
              type="button"
              disabled={isGenerating}
              onClick={onStartScene}
              className="h-8 px-3.5 rounded-[var(--radius-md)] border border-accent/40 bg-accent-surface hover:bg-accent/20 text-[12.5px] font-medium text-accent inline-flex items-center gap-1.5 shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-default"
            >
              <PlayIcon className="w-3.5 h-3.5" strokeWidth={1.8} />
              <span>Начать сцену</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface ChatFeedProps {
  /** Height covered by an overlay at the bottom of the feed (reply suggestions). */
  bottomInset?: number;
}

export function ChatFeed({ bottomInset = 0 }: ChatFeedProps) {
  const { settings, updateSettingsImmediate } = useSettings();
  const { showTimestamps, showTokenCount } = settings.appearance;
  const { autoScroll } = settings.general;
  const tts = useTts();
  const stopTts = tts.stop;

  const {
    activeChatId,
    activeChat,
    activeCharacter,
    scenes,
    messages,
    isLoading,
    isGenerating,
    streamingMessageId,
    newlyAddedMessageId,
    isStreamingReasoning,
    isStreamingGmSecret,
    generationError,
    clearGenerationError,
    retryLastGeneration,
    generateReply,
    editMessage,
    removeMessage,
    switchSwipe,
    updateScene,
    mergeSceneWithPrevious,
    summarizeSceneAction,
    summarizingSceneIds,
    activePersonaName,
    setMessageContextFlag,
  } = useChat();

  const canHover = useCanHover();
  const isCompact = useCompactLayout();
  const isTouchUi = !canHover || isAndroidPlatform();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const insetRef = useRef(0);
  const insetScrollAtRef = useRef(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [openActionsId, setOpenActionsId] = useState<string | null>(null);
  const [sheetMessageId, setSheetMessageId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [sheetConfirmDelete, setSheetConfirmDelete] = useState(false);
  const [draftContent, setDraftContent] = useState("");
  const [expandedFoldedScenes, setExpandedFoldedScenes] = useState<
    Record<string, boolean>
  >({});
  const [expandedDrafts, setExpandedDrafts] = useState<Record<string, boolean>>(
    {}
  );

  const isGmMode = activeChat?.mode === "gm";
  const isStoryMode = activeChat?.mode === "story";
  const hasChapters = isGmMode || isStoryMode;
  const personaName = activePersonaName;
  const effectiveCharName = isGmMode
    ? activeChat?.title || "ГМ"
    : activeCharacter?.name;

  const streamingMsg = streamingMessageId
    ? messages.find((m) => m.id === streamingMessageId)
    : undefined;
  const activeStreamingText = streamingMsg
    ? (streamingMsg.swipes[streamingMsg.activeSwipe] ?? streamingMsg.swipes[0] ?? "")
    : "";

  useEffect(() => {
    setExpandedFoldedScenes({});
    setExpandedDrafts({});
    setOpenActionsId(null);
    setSheetMessageId(null);
    setConfirmDeleteId(null);
    setSheetConfirmDelete(false);
    stopTts();
  }, [activeChatId, stopTts]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = window.setTimeout(() => {
      setConfirmDeleteId((prev) => (prev === confirmDeleteId ? null : prev));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteId]);

  useEffect(() => {
    setSheetConfirmDelete(false);
  }, [sheetMessageId]);

  useEffect(() => {
    return () => {
      stopTts();
    };
  }, [stopTts]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    let prevHeight = container.clientHeight;
    const observer = new ResizeObserver(() => {
      const nextHeight = container.clientHeight;
      // When viewport shrinks (e.g. Android soft keyboard opens), keep pinned to bottom if user was near bottom
      if (nextHeight < prevHeight) {
        const distFromBottom =
          container.scrollHeight - (container.scrollTop + prevHeight);
        if (distFromBottom < 140) {
          bottomRef.current?.scrollIntoView({ behavior: "auto" });
        }
      }
      prevHeight = nextHeight;
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!autoScroll) return;
    bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [
    messages.length,
    activeChatId,
    autoScroll,
    activeStreamingText.length,
    isStreamingReasoning,
  ]);

  // Keep the last lines above the overlay when the reader is at the end of the feed.
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    const grownBy = bottomInset - insetRef.current;
    insetRef.current = bottomInset;
    if (!container || grownBy <= 0) return;

    const distBefore =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight -
      grownBy;
    const isStillScrolling = Date.now() - insetScrollAtRef.current < 600;
    if (distBefore > 140 && !isStillScrolling) return;

    insetScrollAtRef.current = Date.now();
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [bottomInset]);

  const getMessageText = (msg: Message): string => {
    return msg.swipes[msg.activeSwipe] ?? msg.swipes[0] ?? "";
  };

  const getDisplayText = (raw: string): string => {
    const clean = stripThinkTags(raw);
    if (isStoryMode) {
      return clean;
    }
    return applyMessageMacros(clean, effectiveCharName, personaName);
  };

  const getAuthorName = (msg: Message): string => {
    if (msg.role === "user") {
      return personaName.trim() || "Вы";
    }
    if (msg.role === "system") {
      return "Система";
    }
    if (isStoryMode) {
      return activeChat?.title || "История";
    }
    if (isGmMode) {
      return activeChat?.title || "Мастер";
    }
    return activeCharacter?.name ?? "Ассистент";
  };

  const handleCopy = async (message: Message) => {
    const ok = await copyTextToClipboard(getDisplayText(getMessageText(message)));
    if (ok) {
      setCopiedId(message.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === message.id ? null : prev));
      }, 1500);
    }
  };

  const startEditing = (message: Message) => {
    setEditingId(message.id);
    setDraftContent(getMessageText(message));
  };

  const commitEdit = async (messageId: string) => {
    const trimmed = draftContent.trim();
    setEditingId(null);
    if (trimmed) {
      await editMessage(messageId, trimmed);
    }
  };

  const toggleFlag = async (
    message: Message,
    targetFlag: MessageContextFlag
  ) => {
    const nextFlag: MessageContextFlag =
      message.contextFlag === targetFlag ? "normal" : targetFlag;
    await setMessageContextFlag(message.id, nextFlag);
  };

  const lastMessageId = messages[messages.length - 1]?.id;
  const lastAssistantId = [...messages]
    .reverse()
    .find((m) => m.role === "assistant")?.id;

  const unsupportedSampler = generationError
    ? detectUnsupportedSampler(generationError, settings.generation)
    : null;

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const handleDisableSamplerAndRetry = async (samplerKey: SamplerKey) => {
    const modelId = activeProfile?.modelId.trim();
    await updateSettingsImmediate((prev) => {
      const currentExcluded =
        modelId && prev.generation.excludedByModel?.[modelId]
          ? prev.generation.excludedByModel[modelId]
          : [];
      const nextExcluded =
        modelId && !currentExcluded.includes(samplerKey)
          ? [...currentExcluded, samplerKey]
          : currentExcluded;

      return {
        ...prev,
        generation: {
          ...prev.generation,
          activePresetId: "custom",
          [samplerKey]: {
            ...prev.generation[samplerKey],
            enabled: false,
          },
          excludedByModel: modelId
            ? {
                ...prev.generation.excludedByModel,
                [modelId]: nextExcluded,
              }
            : prev.generation.excludedByModel,
        },
      };
    });
    await retryLastGeneration();
  };

  const renderMessageItem = (
    message: Message,
    index: number,
    list: Message[]
  ) => {
    const isUser = message.role === "user";
    const isAssistant = message.role === "assistant";
    const isEditing = editingId === message.id;
    const isStreamingThis = isGenerating && streamingMessageId === message.id;
    const content = getMessageText(message);
    const displayContent = getDisplayText(content);
    const hasVisibleContent = displayContent.trim().length > 0;
    const showThinkingIndicator =
      isAssistant && isStreamingThis && (isStreamingReasoning || !hasVisibleContent);
    const swipeCount = message.swipes.length;
    const isLastMessage = message.id === lastMessageId;
    const isLastAssistant = isAssistant && message.id === lastAssistantId;
    const isTtsActiveHere =
      tts.activeMessageId === message.id && tts.status !== "idle";
    const isTtsLoadingHere = isTtsActiveHere && tts.status === "loading";
    const isTouchActionsOpen =
      !canHover && (isLastMessage || isTtsActiveHere || openActionsId === message.id);

    const prevMsg = index > 0 ? list[index - 1] : undefined;
    const nextMsg = index + 1 < list.length ? list[index + 1] : undefined;

    // Independent Story Beat (`role === "user"` in Story mode):
    // Lives completely separately from the LLM response so deleting the response or an LLM
    // failure/empty reply never destroys the author's Beat.
    if (isStoryMode && isUser) {
      const isBeatExpanded = Boolean(expandedDrafts[message.id]) || isEditing;
      const hasFollowingAssistant = Boolean(nextMsg && nextMsg.role === "assistant");
      const isOrphanedBeat = !hasFollowingAssistant;
      const shouldAnimateBeat = message.id === newlyAddedMessageId;

      const showBeatTouchActions = !canHover && (isBeatExpanded || isOrphanedBeat);

      return (
        <motion.div
          key={message.id}
          initial={shouldAnimateBeat ? { opacity: 0, y: 8 } : false}
          animate={{ opacity: message.contextFlag === "muted" ? 0.45 : 1, y: 0 }}
          transition={SPRING_POP}
          className={[
            "group/beat min-w-0",
            hasFollowingAssistant
              ? "pt-4 pb-1"
              : "py-4 border-b border-hairline last:border-b-0",
          ].join(" ")}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
            <button
              type="button"
              onClick={() =>
                setExpandedDrafts((prev) => ({
                  ...prev,
                  [message.id]: !prev[message.id],
                }))
              }
              aria-expanded={isBeatExpanded}
              className={[
                "inline-flex items-center gap-1.5 text-[12px] text-secondary hover:text-primary active:text-primary transition-colors duration-150 cursor-pointer select-none",
                !canHover ? "min-h-[32px] py-1" : "py-0.5",
              ].join(" ")}
            >
              <span>Набросок</span>
              <ChevronDownIcon
                className={[
                  "w-3.5 h-3.5 transition-transform duration-150",
                  isBeatExpanded ? "rotate-180 text-primary" : "text-secondary",
                ].join(" ")}
                strokeWidth={1.7}
              />
            </button>

            {!isEditing && (canHover || showBeatTouchActions) && (
              <div
                className={[
                  "flex items-center gap-0.5 transition-opacity duration-150",
                  isOrphanedBeat || !canHover
                    ? "opacity-100"
                    : "opacity-0 group-hover/beat:opacity-100 focus-within:opacity-100",
                ].join(" ")}
              >
                {isOrphanedBeat && (
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() =>
                      void generateReply({
                        mode: "storyTurn",
                        turnMode:
                          message.turnMode === "polish" ? "polish" : "weave",
                        draft: content,
                        beatMessageId: message.id,
                      })
                    }
                    title="Сгенерировать ответ по этому наброску"
                    className={[
                      !canHover ? "h-8 px-2.5 text-[12px]" : "h-6 px-2 text-[11.5px]",
                      "mr-1 rounded-[4px] border border-hairline bg-recessed hover:bg-elevated active:bg-elevated text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer disabled:opacity-40",
                    ].join(" ")}
                  >
                    <RegenerateIcon className="w-3 h-3 text-accent" strokeWidth={1.7} />
                    <span>Сгенерировать</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleCopy(message)}
                  aria-label="Копировать набросок"
                  title="Копировать набросок"
                  className={[
                    !canHover ? "w-8 h-8" : "w-6 h-6",
                    "rounded-md flex items-center justify-center text-secondary hover:text-primary active:text-primary hover:bg-elevated active:bg-elevated transition-colors duration-150 cursor-pointer",
                  ].join(" ")}
                >
                  {copiedId === message.id ? (
                    <CheckIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                  ) : (
                    <CopyIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setExpandedDrafts((prev) => ({
                      ...prev,
                      [message.id]: true,
                    }));
                    startEditing(message);
                  }}
                  aria-label="Редактировать набросок"
                  title="Редактировать набросок"
                  className={[
                    !canHover ? "w-8 h-8" : "w-6 h-6",
                    "rounded-md flex items-center justify-center text-secondary hover:text-primary active:text-primary hover:bg-elevated active:bg-elevated transition-colors duration-150 cursor-pointer",
                  ].join(" ")}
                >
                  <EditIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>

                <button
                  type="button"
                  onClick={() => void removeMessage(message.id, false)}
                  aria-label="Удалить набросок"
                  title="Удалить набросок"
                  className={[
                    !canHover ? "w-8 h-8" : "w-6 h-6",
                    "rounded-md flex items-center justify-center text-secondary hover:text-accent active:text-accent hover:bg-elevated active:bg-elevated transition-colors duration-150 cursor-pointer",
                  ].join(" ")}
                >
                  <DeleteIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
              </div>
            )}
          </div>

          <AnimatePresence initial={false}>
            {isBeatExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={SPRING_COLLAPSE}
                className="overflow-hidden"
              >
                <div className="mt-2 mb-1">
                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        value={draftContent}
                        onChange={(e) => setDraftContent(e.target.value)}
                        rows={3}
                        className="w-full rounded-md bg-elevated border border-hairline focus:border-accent p-2.5 text-[16px] sm:text-[13px] leading-[1.55] text-primary resize-y"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="h-7 px-2.5 rounded-md border border-hairline text-[12px] text-secondary hover:text-primary hover:bg-elevated flex items-center gap-1 transition-colors duration-150 cursor-pointer"
                        >
                          <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                          <span>Отмена</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void commitEdit(message.id)}
                          className="h-7 px-3 rounded-md bg-accent hover:bg-accent-hover text-[12px] font-semibold text-on-accent transition-colors duration-150 cursor-pointer"
                        >
                          Сохранить
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-[var(--radius-sm)] border border-hairline/70 bg-recessed/70 px-3 py-2 text-[13px] leading-[1.55] text-primary/80 whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {displayContent}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      );
    }

    const renderActionButtons = (touchMode: boolean) => (
      <>
        {isGmMode && (
          <>
            <button
              type="button"
              onClick={() => void toggleFlag(message, "pinned")}
              aria-label="Закрепить в контексте"
              title={isPinned ? "Открепить" : "Закрепить в контексте"}
              className={[
                touchMode ? "w-8 h-8" : "w-7 h-7",
                "rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer",
                isPinned
                  ? "text-accent bg-accent-subtle"
                  : "text-secondary hover:text-primary hover:bg-elevated",
              ].join(" ")}
            >
              <PinIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>

            <button
              type="button"
              onClick={() => void toggleFlag(message, "muted")}
              aria-label="Исключить из контекста"
              title={isMuted ? "Вернуть в контекст" : "Исключить из контекста"}
              className={[
                touchMode ? "w-8 h-8" : "w-7 h-7",
                "rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer",
                isMuted
                  ? "text-primary bg-elevated"
                  : "text-secondary hover:text-primary hover:bg-elevated",
              ].join(" ")}
            >
              <HideIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>

            <button
              type="button"
              onClick={() => void toggleFlag(message, "ooc")}
              aria-label="Отметить как OOC"
              title={isOoc ? "Убрать метку OOC" : "Отметить как OOC"}
              className={[
                touchMode ? "w-8 h-8" : "w-7 h-7",
                "rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer",
                isOoc
                  ? "text-accent bg-accent-subtle"
                  : "text-secondary hover:text-primary hover:bg-elevated",
              ].join(" ")}
            >
              <ConsoleIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>
          </>
        )}

        {settings.tts.enabled && hasVisibleContent && (
          <button
            type="button"
            onClick={() =>
              void tts.speakMessage({
                messageId: message.id,
                swipeIndex: message.activeSwipe,
                speakerName: getAuthorName(message),
                rawText: displayContent,
              })
            }
            aria-label={
              isTtsActiveHere ? "Остановить озвучку" : "Озвучить сообщение"
            }
            title={isTtsActiveHere ? "Остановить озвучку" : "Озвучить сообщение"}
            className={[
              touchMode ? "w-8 h-8" : "w-7 h-7",
              "rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer",
              isTtsActiveHere
                ? "text-accent bg-accent-subtle"
                : "text-secondary hover:text-primary hover:bg-elevated",
            ].join(" ")}
          >
            {isTtsLoadingHere ? (
              <LoaderIcon className="w-3.5 h-3.5 animate-spin" strokeWidth={1.6} />
            ) : isTtsActiveHere ? (
              <StopIcon className="w-3 h-3 fill-current" strokeWidth={1.6} />
            ) : (
              <VoiceIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleCopy(message)}
          aria-label="Копировать сообщение"
          title="Копировать"
          className={[
            touchMode ? "w-8 h-8" : "w-7 h-7",
            "rounded-md flex items-center justify-center text-secondary hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer",
          ].join(" ")}
        >
          {copiedId === message.id ? (
            <CheckIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
          ) : (
            <CopyIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
          )}
        </button>

        <button
          type="button"
          onClick={() => startEditing(message)}
          aria-label="Редактировать сообщение"
          title="Редактировать"
          className={[
            touchMode ? "w-8 h-8" : "w-7 h-7",
            "rounded-md flex items-center justify-center text-secondary hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer",
          ].join(" ")}
        >
          <EditIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
        </button>

        {(isLastAssistant || (isStoryMode && isAssistant)) && (
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => {
              if (isTtsActiveHere) {
                tts.stop();
              }
              void generateReply({
                mode: "regenerate",
                messageId: message.id,
              });
            }}
            aria-label="Регенерировать ответ"
            title={
              isStoryMode
                ? "Переписать фрагмент по исходному наброску (новый свайп)"
                : "Регенерировать (новый свайп)"
            }
            className={[
              touchMode ? "w-8 h-8" : "w-7 h-7",
              "rounded-md flex items-center justify-center text-secondary hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer disabled:opacity-40",
            ].join(" ")}
          >
            <RegenerateIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
          </button>
        )}

        {confirmDeleteId === message.id ? (
          <div className="inline-flex items-center gap-1 ml-0.5">
            <span className="text-[11px] text-secondary hidden sm:inline">
              Удалить?
            </span>
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="h-6 px-2 rounded-[var(--radius-sm)] border border-hairline bg-recessed text-[11px] text-secondary hover:text-primary transition-colors duration-150 cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={() => {
                if (isTtsActiveHere) {
                  tts.stop();
                }
                setConfirmDeleteId(null);
                void removeMessage(message.id, false);
              }}
              className="h-6 px-2 rounded-[var(--radius-sm)] bg-danger-subtle border border-danger/45 text-[11px] font-medium text-danger hover:bg-danger/25 transition-colors duration-150 cursor-pointer"
            >
              Удалить
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDeleteId(message.id)}
            aria-label="Удалить сообщение"
            title="Удалить"
            className={[
              touchMode ? "w-8 h-8" : "w-7 h-7",
              "rounded-md flex items-center justify-center text-secondary hover:text-danger hover:bg-elevated transition-colors duration-150 cursor-pointer",
            ].join(" ")}
          >
            <DeleteIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
          </button>
        )}
      </>
    );

    const flag = message.contextFlag;
    const isPinned = isGmMode && flag === "pinned";
    const isMuted = hasChapters && flag === "muted";
    const isOoc = isGmMode && flag === "ooc";
    const isOocExpired = isOoc && (message.oocTtl ?? 0) <= 0;
    const isPrecededByBeat = Boolean(
      isStoryMode && isAssistant && prevMsg && prevMsg.role === "user"
    );
    const hasLegacyAuthorDraft = Boolean(
      isStoryMode &&
        !isPrecededByBeat &&
        message.authorDraft?.trim()
    );
    const isDraftExpanded = Boolean(expandedDrafts[message.id]);

    const shouldAnimateEntry = message.id === newlyAddedMessageId;

    return (
      <motion.article
        key={message.id}
        initial={shouldAnimateEntry ? { opacity: 0, y: 12 } : false}
        animate={{ opacity: isMuted || isOocExpired ? 0.45 : 1, y: 0 }}
        transition={SPRING_POP}
        className={[
          "group min-w-0 border-b border-hairline last:border-b-0",
          isPrecededByBeat ? "pt-1.5 pb-5" : "py-5",
          isPinned ? "border-l-2 border-l-accent pl-3.5" : "",
        ].join(" ")}
      >
        {/* Backward-compatible disclosure for legacy Story messages that stored authorDraft inline */}
        {hasLegacyAuthorDraft && (
          <div className="mb-2.5">
            <button
              type="button"
              onClick={() =>
                setExpandedDrafts((prev) => ({
                  ...prev,
                  [message.id]: !prev[message.id],
                }))
              }
              aria-expanded={isDraftExpanded}
              className="inline-flex items-center gap-1.5 text-[12px] text-secondary hover:text-primary transition-colors duration-150 cursor-pointer select-none py-0.5"
            >
              <span>Набросок</span>
              <ChevronDownIcon
                className={[
                  "w-3.5 h-3.5 transition-transform duration-150",
                  isDraftExpanded ? "rotate-180 text-primary" : "text-secondary",
                ].join(" ")}
                strokeWidth={1.7}
              />
            </button>
            <AnimatePresence initial={false}>
              {isDraftExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={SPRING_COLLAPSE}
                  className="overflow-hidden"
                >
                  <div className="mt-2 rounded-[var(--radius-sm)] border border-hairline/70 bg-recessed/70 px-3 py-2 text-[13px] leading-[1.55] text-primary/80 whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {message.authorDraft}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Editorial message header (on mobile 1-on-1 assistant prose omits repeated character header) */}
        {!(isCompact && !isGmMode && !isStoryMode && !isUser && !isStreamingThis) && (
        <div className="flex items-center justify-between gap-3 mb-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
            {isUser ? (
              <span
                aria-hidden="true"
                className="w-[3px] h-[13px] rounded-full bg-accent shrink-0"
              />
            ) : isGmMode ? (
              <span className="w-5 h-5 rounded-[4px] bg-recessed border border-hairline flex items-center justify-center text-accent shrink-0">
                <AdventureIcon className="w-3 h-3" strokeWidth={1.6} />
              </span>
            ) : isStoryMode ? (
              <span className="w-5 h-5 rounded-[4px] bg-recessed border border-hairline flex items-center justify-center text-accent shrink-0">
                <StoryIcon className="w-3 h-3" strokeWidth={1.6} />
              </span>
            ) : (
              <CharacterAvatar
                name={activeCharacter?.name ?? "Ассистент"}
                avatarPath={activeCharacter?.avatarPath}
                size="xs"
              />
            )}

            <span className="text-[13px] font-medium text-primary truncate max-w-full">
              {getAuthorName(message)}
            </span>

            {!isCompact && showTimestamps && (
              <span className="text-[11.5px] font-mono text-secondary tabular-nums">
                {formatShortTime(message.createdAt)}
              </span>
            )}

            {isPinned && (
              <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[10.5px] font-mono">
                Закреплено
              </span>
            )}

            {isMuted && (
              <span className="px-1.5 py-0.5 rounded-[4px] bg-elevated border border-hairline text-secondary text-[10.5px] font-mono">
                Исключено
              </span>
            )}

            {isOoc && (
              <span className="px-1.5 py-0.5 rounded-[4px] bg-recessed border border-hairline text-secondary text-[10.5px] font-mono">
                {isOocExpired
                  ? "OOC · истёк"
                  : `OOC · ещё ${formatRussianTurns(message.oocTtl ?? 0)}`}
              </span>
            )}

            {isStreamingThis && !showThinkingIndicator && (
              <span className="text-[11px] font-mono text-accent">
                генерация…
              </span>
            )}
          </div>

          {/* Quiet hover actions (desktop) or compact swipe + toggle (non-compact touch) */}
          {!isCompact && !isEditing && !isStreamingThis && (
            canHover ? (
              <div className="flex items-center gap-1 shrink-0">
                <div
                  className={[
                    "flex items-center gap-0.5 transition-opacity duration-150",
                    isTtsActiveHere ||
                    copiedId === message.id ||
                    confirmDeleteId === message.id
                      ? "opacity-100"
                      : "opacity-0 group-hover:opacity-100 focus-within:opacity-100",
                  ].join(" ")}
                >
                  {renderActionButtons(false)}
                </div>

                {isAssistant && swipeCount > 1 && (
                  <div
                    className="flex items-center gap-0.5 px-1 rounded-[4px] border border-hairline bg-recessed opacity-100"
                    aria-label={`Вариант ответа ${message.activeSwipe + 1} из ${swipeCount}`}
                  >
                    <button
                      type="button"
                      disabled={message.activeSwipe === 0}
                      onClick={() => {
                        if (isTtsActiveHere) tts.stop();
                        void switchSwipe(message.id, message.activeSwipe - 1);
                      }}
                      aria-label="Предыдущий вариант"
                      className="w-5 h-6 flex items-center justify-center text-secondary hover:text-primary disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    >
                      <ChevronLeftIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                    <span className="text-[11px] font-mono text-secondary tabular-nums px-0.5">
                      {message.activeSwipe + 1} / {swipeCount}
                    </span>
                    <button
                      type="button"
                      disabled={message.activeSwipe >= swipeCount - 1}
                      onClick={() => {
                        if (isTtsActiveHere) tts.stop();
                        void switchSwipe(message.id, message.activeSwipe + 1);
                      }}
                      aria-label="Следующий вариант"
                      className="w-5 h-6 flex items-center justify-center text-secondary hover:text-primary disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    >
                      <ChevronRightIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1 shrink-0">
                {isAssistant && swipeCount > 1 && (
                  <div className="flex items-center gap-0.5 px-1 rounded-[4px] border border-hairline bg-recessed">
                    <button
                      type="button"
                      disabled={message.activeSwipe === 0}
                      onClick={() => {
                        if (isTtsActiveHere) tts.stop();
                        void switchSwipe(message.id, message.activeSwipe - 1);
                      }}
                      aria-label="Предыдущий вариант"
                      className="w-7 h-7 flex items-center justify-center text-secondary active:text-primary disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    >
                      <ChevronLeftIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                    <span className="text-[11px] font-mono text-secondary px-0.5">
                      {message.activeSwipe + 1}/{swipeCount}
                    </span>
                    <button
                      type="button"
                      disabled={message.activeSwipe >= swipeCount - 1}
                      onClick={() => {
                        if (isTtsActiveHere) tts.stop();
                        void switchSwipe(message.id, message.activeSwipe + 1);
                      }}
                      aria-label="Следующий вариант"
                      className="w-7 h-7 flex items-center justify-center text-secondary active:text-primary disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    >
                      <ChevronRightIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                  </div>
                )}

                {!isLastMessage && (
                  <button
                    type="button"
                    onClick={() =>
                      setOpenActionsId((prev) =>
                        prev === message.id ? null : message.id
                      )
                    }
                    aria-expanded={openActionsId === message.id}
                    aria-label="Действия с сообщением"
                    className={[
                      "w-8 h-8 rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer",
                      openActionsId === message.id
                        ? "bg-accent-subtle text-accent"
                        : "text-secondary active:bg-elevated active:text-primary",
                    ].join(" ")}
                  >
                    <MoreIcon className="w-4 h-4" strokeWidth={1.6} />
                  </button>
                )}
              </div>
            )
          )}
        </div>
        )}

        {/* Editorial content or inline editor */}
        {isEditing ? (
          <div className="space-y-2">
            <textarea
              autoFocus
              aria-label="Редактирование сообщения"
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  setEditingId(null);
                } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void commitEdit(message.id);
                }
              }}
              rows={5}
              className="w-full rounded-md bg-elevated border border-hairline focus:border-accent p-3 text-[length:var(--text-body-size)] leading-[var(--text-body-leading)] text-primary resize-y"
            />
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] text-secondary hidden sm:inline">
                Esc — отмена · Ctrl+Enter — сохранить
              </span>
              <div className="flex items-center justify-end gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="h-7 px-2.5 rounded-md border border-hairline text-[12px] text-secondary hover:text-primary hover:bg-elevated flex items-center gap-1 transition-colors duration-150 cursor-pointer"
                >
                  <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Отмена</span>
                </button>
                <button
                  type="button"
                  onClick={() => void commitEdit(message.id)}
                  className="h-7 px-3 rounded-md bg-accent hover:bg-accent-hover text-[12px] font-semibold text-on-accent transition-colors duration-150 cursor-pointer"
                >
                  Сохранить
                </button>
              </div>
            </div>
          </div>
        ) : isOoc ? (
          <div className="rounded-[var(--radius-sm)] bg-recessed border border-hairline px-3 py-2 font-mono text-[13px] leading-[1.55] text-primary whitespace-pre-wrap [overflow-wrap:anywhere]">
            {displayContent}
          </div>
        ) : (
          <>
            {hasVisibleContent && (
              <MarkdownMessage
                content={displayContent}
                isStreaming={isStreamingThis}
              />
            )}
            {showThinkingIndicator && (
              <div className={hasVisibleContent ? "mt-2" : ""}>
                <ThinkingIndicator
                  modelId={message.model ?? activeProfile?.modelId}
                />
              </div>
            )}
            {isStreamingThis && isStreamingGmSecret && (
              <div className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] font-mono text-secondary">
                <LockIcon className="w-3 h-3 text-accent" strokeWidth={1.6} />
                <span>Мастер делает заметку за ширмой…</span>
              </div>
            )}
            {!isCompact && showTokenCount && !isStreamingThis && hasVisibleContent && (
              <div className="mt-2 text-[11px] font-mono text-secondary">
                ~{message.tokenCount ?? estimateTokens(displayContent)} ток.
              </div>
            )}
          </>
        )}

        {/* Mobile bottom 48x48 action strip + timestamp (Screen 2 in fatum-mobile-design.html) */}
        {isCompact && !isEditing && !isStreamingThis && (
          <div className="mt-1 -ml-3 flex items-center">
            {settings.tts.enabled && hasVisibleContent && (
              <button
                type="button"
                onClick={() =>
                  void tts.speakMessage({
                    messageId: message.id,
                    swipeIndex: message.activeSwipe,
                    speakerName: getAuthorName(message),
                    rawText: displayContent,
                  })
                }
                aria-label={
                  isTtsActiveHere ? "Остановить озвучку" : "Озвучить сообщение"
                }
                title={
                  isTtsActiveHere ? "Остановить озвучку" : "Озвучить сообщение"
                }
                className={[
                  "w-12 h-12 flex items-center justify-center transition-colors cursor-pointer",
                  isTtsActiveHere
                    ? "text-accent"
                    : "text-secondary active:text-primary",
                ].join(" ")}
              >
                {isTtsLoadingHere ? (
                  <LoaderIcon className="w-5 h-5 animate-spin" strokeWidth={1.8} />
                ) : isTtsActiveHere ? (
                  <StopIcon className="w-4 h-4 fill-current" strokeWidth={1.8} />
                ) : (
                  <VoiceIcon className="w-5 h-5" strokeWidth={1.8} />
                )}
              </button>
            )}

            {isLastAssistant && (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => {
                  if (isTtsActiveHere) tts.stop();
                  void generateReply({
                    mode: "regenerate",
                    messageId: message.id,
                  });
                }}
                aria-label="Другой вариант ответа"
                className="w-12 h-12 flex items-center justify-center text-secondary active:text-primary disabled:opacity-40 cursor-pointer"
              >
                <RegenerateIcon className="w-5 h-5" strokeWidth={1.8} />
              </button>
            )}

            {isAssistant && swipeCount > 1 && (
              <div className="flex items-center h-8 px-1 rounded-[14px] border border-hairline bg-surface mx-1">
                <button
                  type="button"
                  disabled={message.activeSwipe === 0}
                  onClick={() => {
                    if (isTtsActiveHere) tts.stop();
                    void switchSwipe(message.id, message.activeSwipe - 1);
                  }}
                  aria-label="Предыдущий вариант"
                  className="w-7 h-7 flex items-center justify-center text-secondary active:text-primary disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeftIcon className="w-4 h-4" strokeWidth={1.8} />
                </button>
                <span className="text-[12px] font-mono text-secondary px-1">
                  {message.activeSwipe + 1}/{swipeCount}
                </span>
                <button
                  type="button"
                  disabled={message.activeSwipe >= swipeCount - 1}
                  onClick={() => {
                    if (isTtsActiveHere) tts.stop();
                    void switchSwipe(message.id, message.activeSwipe + 1);
                  }}
                  aria-label="Следующий вариант"
                  className="w-7 h-7 flex items-center justify-center text-secondary active:text-primary disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRightIcon className="w-4 h-4" strokeWidth={1.8} />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSheetMessageId(message.id)}
              aria-label="Действия с сообщением"
              className="w-12 h-12 flex items-center justify-center text-secondary active:text-primary cursor-pointer"
            >
              <MoreIcon className="w-5 h-5" strokeWidth={1.8} />
            </button>

            <div className="ml-auto flex items-center gap-2 text-[12px] text-secondary shrink-0">
              {showTokenCount && hasVisibleContent && (
                <span>
                  ~{message.tokenCount ?? estimateTokens(displayContent)} ток.
                </span>
              )}
              {showTimestamps && <span>{formatShortTime(message.createdAt)}</span>}
            </div>
          </div>
        )}

        {/* Touch-friendly message action bar (non-compact touch fallback) */}
        {!isCompact && !isEditing && !isStreamingThis && isTouchActionsOpen && (
          <div className="mt-2.5 pt-2 border-t border-hairline/60 flex items-center flex-wrap gap-1">
            {renderActionButtons(true)}
          </div>
        )}
      </motion.article>
    );
  };

  const renderGmFeed = () => {
    const sortedScenes = [...scenes].sort(
      (a, b) => a.orderIndex - b.orderIndex
    );
    const knownSceneIds = new Set(sortedScenes.map((s) => s.id));
    const unlinkedMessages = messages.filter(
      (m) => !m.sceneId || !knownSceneIds.has(m.sceneId)
    );

    return (
      <div>
        {sortedScenes.map((scene, sceneIdx) => {
          const sceneMessages = messages.filter((m) => m.sceneId === scene.id);
          const isFolded = scene.contextMode !== "full";
          const isLocallyExpanded = Boolean(expandedFoldedScenes[scene.id]);
          const showMessages = !isFolded || isLocallyExpanded;
          const prevScene = sceneIdx > 0 ? sortedScenes[sceneIdx - 1] : undefined;

          return (
            <div key={scene.id}>
              <SceneDivider
                scene={scene}
                sceneIndex={sceneIdx}
                prevSceneTitle={prevScene?.title}
                messageCount={sceneMessages.length}
                hiddenCount={sceneMessages.length}
                isLocallyExpanded={isLocallyExpanded}
                isSummarizing={Boolean(summarizingSceneIds[scene.id])}
                isTouchUi={isTouchUi}
                isCompact={isCompact}
                onToggleLocalExpand={() =>
                  setExpandedFoldedScenes((prev) => ({
                    ...prev,
                    [scene.id]: !prev[scene.id],
                  }))
                }
                onSummarizeScene={() => void summarizeSceneAction(scene.id)}
                onMergeWithPrevious={() => mergeSceneWithPrevious(scene.id)}
                onUpdateScene={updateScene}
              />
              <AnimatePresence initial={false}>
                {showMessages && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING_COLLAPSE}
                    className="overflow-hidden"
                  >
                    {sceneMessages.map(renderMessageItem)}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}

        {unlinkedMessages.length > 0 && (
          <div>{unlinkedMessages.map(renderMessageItem)}</div>
        )}
      </div>
    );
  };

  const sheetMessage = sheetMessageId
    ? messages.find((m) => m.id === sheetMessageId) ?? null
    : null;

  return (
    <div
      ref={scrollContainerRef}
      className={[
        "flex-1 overflow-y-auto overflow-x-hidden",
        isCompact
          ? "px-5 pt-4 pb-2 bg-canvas"
          : "px-6 py-6 [scrollbar-gutter:stable_both-edges]",
      ].join(" ")}
    >
      <div className="max-w-[var(--reading-max-width)] mx-auto min-w-0">
        {isLoading ? (
          <div className="py-16 text-[13px] text-secondary">
            Загрузка истории…
          </div>
        ) : hasChapters ? (
          messages.length === 0 && scenes.length <= 1 ? (
            <>
              {scenes.length > 0 && renderGmFeed()}
              <div className="py-12 border-b border-hairline min-w-0">
                <div className="flex items-center gap-2.5 mb-2 min-w-0">
                  {isStoryMode ? (
                    <StoryIcon
                      className="w-4 h-4 text-accent shrink-0"
                      strokeWidth={1.6}
                    />
                  ) : (
                    <AdventureIcon
                      className="w-4 h-4 text-accent shrink-0"
                      strokeWidth={1.6}
                    />
                  )}
                  <span className="text-[14px] font-medium text-primary [overflow-wrap:anywhere] min-w-0">
                    {activeChat?.title}
                  </span>
                </div>
                <p className="text-[length:var(--text-body-size)] leading-[var(--text-body-leading)] text-secondary whitespace-pre-wrap [overflow-wrap:anywhere] max-w-full">
                  {isStoryMode
                    ? activeChat?.storyConfig?.synopsis?.trim() ||
                      "Напишите набросок или бит сцены ниже — соавтор вплетёт его в художественный текст и продолжит главу."
                    : activeChat?.gmConfig?.systemPrompt
                      ? getDisplayText(activeChat.gmConfig.systemPrompt)
                      : "Опишите первое действие игрока ниже, чтобы Мастер начал сцену."}
                </p>
              </div>
            </>
          ) : (
            renderGmFeed()
          )
        ) : messages.length === 0 ? (
          <EmptyCharacterStartCard
            character={activeCharacter}
            personaName={personaName}
            isGenerating={isGenerating}
            getDisplayText={getDisplayText}
            onStartScene={() => void generateReply({ mode: "continueScene" })}
          />
        ) : (
          <div className="min-w-0">{messages.map(renderMessageItem)}</div>
        )}

        {/* Inline non-blocking API error banner */}
        {generationError && (
          <div
            role="alert"
            className="mt-4 rounded-[var(--radius-md)] bg-danger-subtle border border-danger/35 px-3.5 py-2.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircleIcon
                className="w-4 h-4 text-danger shrink-0 mt-0.5"
                strokeWidth={1.6}
              />
              <span className="text-[12.5px] leading-[1.45] text-danger [overflow-wrap:anywhere]">
                {generationError}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
              {unsupportedSampler && (
                <button
                  type="button"
                  onClick={() =>
                    void handleDisableSamplerAndRetry(unsupportedSampler)
                  }
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12px] font-semibold text-on-accent transition-colors duration-150 cursor-pointer"
                >
                  Отключить {unsupportedSampler} и повторить
                </button>
              )}
              <button
                type="button"
                onClick={() => void retryLastGeneration()}
                className={[
                  "h-7 px-2.5 rounded-[var(--radius-sm)] text-[12px] font-medium transition-colors duration-150 cursor-pointer",
                  unsupportedSampler
                    ? "bg-elevated hover:bg-elevated/80 border border-hairline text-primary"
                    : "bg-danger-subtle hover:bg-danger/25 border border-danger/45 text-danger",
                ].join(" ")}
              >
                Повторить
              </button>
              <button
                type="button"
                onClick={clearGenerationError}
                aria-label="Скрыть ошибку"
                className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-danger/80 hover:text-primary transition-colors duration-150 cursor-pointer"
              >
                <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
        <div
          aria-hidden="true"
          style={{ height: bottomInset }}
          className={
            bottomInset > 0
              ? undefined
              : "transition-[height] duration-200 motion-reduce:transition-none"
          }
        />
      </div>

      {/* Screen 3: Mobile Message Actions Bottom Sheet */}
      <MobileBottomSheet
        isOpen={Boolean(sheetMessage)}
        onClose={() => setSheetMessageId(null)}
        ariaLabel="Действия с сообщением"
      >
        {sheetMessage && (
          <div className="px-2 flex flex-col">
            <button
              type="button"
              onClick={() => {
                const target = sheetMessage;
                setSheetMessageId(null);
                void handleCopy(target);
              }}
              className="h-[56px] px-4 text-primary text-[16px] flex items-center gap-4 active:bg-hover rounded-[14px] cursor-pointer"
            >
              <CopyIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
              <span>Копировать</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const target = sheetMessage;
                setSheetMessageId(null);
                startEditing(target);
              }}
              className="h-[56px] px-4 text-primary text-[16px] flex items-center gap-4 active:bg-hover rounded-[14px] cursor-pointer"
            >
              <EditIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
              <span>Редактировать</span>
            </button>

            {isGmMode && (
              <>
                <div className="h-px mx-4 my-2 bg-divider" />
                <button
                  type="button"
                  onClick={() => {
                    const target = sheetMessage;
                    setSheetMessageId(null);
                    void toggleFlag(target, "pinned");
                  }}
                  className="h-[56px] px-4 text-primary text-[16px] flex items-center justify-between gap-4 active:bg-hover rounded-[14px] cursor-pointer"
                >
                  <span className="flex items-center gap-4">
                    <PinIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                    <span>
                      {sheetMessage.contextFlag === "pinned"
                        ? "Открепить из контекста"
                        : "Закрепить в контексте"}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = sheetMessage;
                    setSheetMessageId(null);
                    void toggleFlag(target, "muted");
                  }}
                  className="h-[56px] px-4 text-primary text-[16px] flex items-center gap-4 active:bg-hover rounded-[14px] cursor-pointer"
                >
                  <HideIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                  <span>
                    {sheetMessage.contextFlag === "muted"
                      ? "Вернуть в контекст"
                      : "Скрыть из контекста"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = sheetMessage;
                    setSheetMessageId(null);
                    void toggleFlag(target, "ooc");
                  }}
                  className="h-[56px] px-4 text-primary text-[16px] flex items-center gap-4 active:bg-hover rounded-[14px] cursor-pointer"
                >
                  <ConsoleIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                  <span>
                    {sheetMessage.contextFlag === "ooc"
                      ? "Убрать метку OOC"
                      : "Отметить как OOC"}
                  </span>
                </button>
              </>
            )}

            <div className="h-px mx-4 my-2 bg-divider" />

            {sheetConfirmDelete ? (
              <div className="px-2 py-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSheetConfirmDelete(false)}
                  className="flex-1 h-[48px] px-4 rounded-[14px] border border-hairline bg-recessed text-[15px] font-medium text-primary cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = sheetMessage;
                    setSheetConfirmDelete(false);
                    setSheetMessageId(null);
                    if (
                      tts.activeMessageId === target.id &&
                      tts.status !== "idle"
                    ) {
                      tts.stop();
                    }
                    void removeMessage(target.id, false);
                  }}
                  className="flex-1 h-[48px] px-4 rounded-[14px] bg-danger-subtle border border-danger/45 text-[15px] font-medium text-danger active:bg-danger/25 cursor-pointer"
                >
                  Удалить сообщение
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSheetConfirmDelete(true)}
                className="h-[56px] px-4 text-danger text-[16px] flex items-center gap-4 active:bg-hover rounded-[14px] cursor-pointer"
              >
                <DeleteIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                <span>Удалить</span>
              </button>
            )}
          </div>
        )}
      </MobileBottomSheet>
    </div>
  );
}
