import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Editor, JSONContent } from "@tiptap/core";
import { AnimatePresence, motion } from "motion/react";
import {
  AiGenerateIcon,
  CharacterPanelIcon,
  CheckIcon,
  ChevronDownIcon,
  DeleteIcon,
  EditIcon,
  FileTextIcon,
  HideIcon,
  LoaderIcon,
  MoreIcon,
  MoveToTopIcon,
  PlusIcon,
  ShowIcon,
  UndoIcon,
} from "../../ui/Icons";
import { useChat } from "../../../context/ChatContext";
import { useSettings } from "../../../context/SettingsContext";
import { useTts } from "../../../context/TtsContext";
import { useCanHover } from "../../../hooks/useCanHover";
import { useCompactLayout } from "../../../hooks/useCompactLayout";
import { useBackHandler } from "../../../lib/backHandler";
import { LAYERS } from "../../../lib/layers";
import { SPRING_COLLAPSE, SPRING_POP } from "../../../lib/motion";
import {
  STORY_PAGE_WIDTH_CLASS,
  type StoryPageWidth,
} from "../../../lib/storyLayout";
import { isAndroidPlatform } from "../../../lib/platform";
import type {
  Scene,
  SceneContextMode,
  StoryAiSpan,
  StoryTurnMode,
} from "../../../types";
import { MobileBottomSheet } from "../../mobile";
import { TextArea } from "../../ui";
import { getAiSpanBounds } from "./AiSpanMark";
import { STREAMING_OVERLAY_KEY } from "./StreamingOverlayPlugin";
import {
  commitProseReplacement,
  extractDocPlainText,
  extractInfillContext,
  flattenAiSpanMark,
  parseDocumentJson,
  replaceAiSpanContent,
} from "./markdownToProseMirror";
import {
  StoryChapterEditor,
  type ChapterSelectionState,
} from "./StoryChapterEditor";
import { StoryBeatDock } from "./StoryBeatDock";
import { StorySelectionBar } from "./StorySelectionBar";
import {
  StoryOutlineRail,
  countRussianWords,
  formatWordCount,
} from "./StoryOutlineRail";
import { StoryDocumentIoModal } from "../StoryDocumentIoModal";

interface LastTransformAttempt {
  sceneId: string;
  from: number;
  to: number;
  spanId: string | null;
  turnMode: StoryTurnMode;
  beatText: string;
}

function ChapterHeadingBar({
  scene,
  sceneIndex,
  canDelete,
  prevSceneTitle,
  isLocallyExpanded,
  isSummarizing,
  isTouchUi,
  isCompact = false,
  onToggleLocalExpand,
  onSummarizeScene,
  onMergeWithPrevious,
  onDeleteScene,
  onOpenChapterInspector,
  onUpdateScene,
}: {
  scene: Scene;
  sceneIndex: number;
  canDelete: boolean;
  prevSceneTitle?: string;
  isLocallyExpanded: boolean;
  isSummarizing: boolean;
  isTouchUi: boolean;
  isCompact?: boolean;
  onToggleLocalExpand: () => void;
  onSummarizeScene: () => void;
  onMergeWithPrevious: () => Promise<void>;
  onDeleteScene: () => Promise<void>;
  onOpenChapterInspector?: () => void;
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
    () => isCompact && !scene.summary.trim()
  );
  const [isSavingSummary, setIsSavingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState(scene.summary);
  const [confirmMergeOpen, setConfirmMergeOpen] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [menuConfirm, setMenuConfirm] = useState<"merge" | "delete" | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const hasSavedSummary = scene.summary.trim().length > 0;
  const isSummaryMode = scene.contextMode === "summary";
  const isMutedMode = scene.contextMode === "muted";
  const showSummaryCard = isSummaryMode || isSummaryOpen;

  useEffect(() => {
    setTitleDraft(scene.title);
  }, [scene.title]);

  useEffect(() => {
    setSummaryDraft(scene.summary);
    if (isCompact) {
      if (!showSummaryCard) {
        setIsEditingSummary(!scene.summary.trim());
      }
    } else if (!isSummaryMode) {
      setIsEditingSummary(false);
    }
  }, [scene.summary, showSummaryCard, isCompact, isSummaryMode]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setIsMenuOpen(false);
        setMenuConfirm(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMenuOpen(false);
        setMenuConfirm(null);
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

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

  const handleMerge = async () => {
    if (isMerging) return;
    setIsMerging(true);
    try {
      await onMergeWithPrevious();
      setConfirmMergeOpen(false);
      setMenuConfirm(null);
      setIsMenuOpen(false);
    } finally {
      setIsMerging(false);
    }
  };

  const handleDelete = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await onDeleteScene();
      setMenuConfirm(null);
      setIsMenuOpen(false);
    } finally {
      setIsDeleting(false);
    }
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
      <div className="mb-5 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="space-y-1.5">
          <div className="text-[11.5px] font-mono font-semibold uppercase tracking-[0.08em] text-accent">
            Глава {scene.orderIndex}
          </div>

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
              className="w-full h-11 px-3 rounded-[12px] bg-elevated border border-accent text-[18px] font-semibold text-primary"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsRenaming(true)}
              className="text-[22px] leading-[28px] font-bold tracking-tight text-primary active:text-accent text-left block w-full [overflow-wrap:anywhere] cursor-pointer"
            >
              {scene.title}
            </button>
          )}
        </div>

        {/* Single-row collapsible chapter summary pill + merge */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleSummaryButton}
            aria-expanded={showSummaryCard}
            className={[
              "h-9 px-3.5 rounded-[18px] border text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer",
              isCardOpen
                ? "bg-accent-subtle border-accent/40 text-accent"
                : "bg-surface border-hairline text-secondary active:text-primary",
            ].join(" ")}
          >
            <FileTextIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.7} />
            <span>Сводка главы · {modeLabel}</span>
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

          {sceneIndex > 0 && (
            <button
              type="button"
              disabled={isMerging}
              onClick={() => {
                if (!scene.documentText?.trim()) {
                  void handleMerge();
                } else {
                  setConfirmMergeOpen((v) => !v);
                }
              }}
              aria-label="Объединить с предыдущей главой"
              className={[
                "w-9 h-9 rounded-full border inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45",
                confirmMergeOpen
                  ? "bg-accent-subtle border-accent text-accent"
                  : "bg-surface border-hairline text-secondary active:text-primary",
              ].join(" ")}
            >
              {isMerging ? (
                <LoaderIcon className="w-4 h-4 animate-spin text-accent" />
              ) : (
                <UndoIcon className="w-4 h-4" strokeWidth={1.7} />
              )}
            </button>
          )}
        </div>

        {/* Merge confirmation */}
        <AnimatePresence initial={false}>
          {confirmMergeOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={SPRING_COLLAPSE}
              className="overflow-hidden"
            >
              <div className="rounded-[16px] bg-surface border border-hairline p-3.5 space-y-2.5">
                <p className="text-[13px] leading-[1.45] text-secondary">
                  Объединить «{scene.title}» с «{prevSceneTitle ?? "предыдущей главой"}»? Весь текст сохранится.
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

        {/* Unified Chapter Summary + Context Mode card */}
        <AnimatePresence initial={false}>
          {showSummaryCard && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={SPRING_COLLAPSE}
              className="overflow-hidden"
            >
              <div className="rounded-[18px] bg-surface border border-accent/40 p-3.5 space-y-3">
                <div
                  role="radiogroup"
                  aria-label={`Режим контекста главы ${scene.title}`}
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
                          void onUpdateScene(scene.id, { contextMode: opt.value })
                        }
                        className={[
                          "h-[36px] rounded-[9px] text-[13px] font-medium transition-colors cursor-pointer",
                          active
                            ? "bg-[var(--seg-pill-bg)] text-primary"
                            : "text-secondary",
                        ].join(" ")}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {isSummaryMode && (
                  <div className="flex items-center justify-between gap-2 text-[12.5px] text-secondary">
                    <span>Глава свёрнута в сводку</span>
                    <button
                      type="button"
                      onClick={onToggleLocalExpand}
                      className="h-8 px-3 rounded-[16px] bg-elevated border border-hairline text-[12.5px] text-primary inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShowIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.7} />
                      <span>
                        {isLocallyExpanded ? "Скрыть текст" : "Показать текст"}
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
                      placeholder="Кратко опишите ключевые события и итоги главы…"
                      className="w-full rounded-[14px] bg-recessed border border-hairline focus:border-accent px-3.5 py-2.5 text-[16px] leading-[1.45] text-primary placeholder:text-secondary resize-y"
                    />
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <button
                        type="button"
                        disabled={isSummarizing || isSavingSummary}
                        onClick={onSummarizeScene}
                        className="h-9 px-3.5 rounded-[18px] bg-accent-surface border border-accent/40 text-accent text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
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

        {/* Muted chapter notice */}
        <AnimatePresence initial={false}>
          {isMutedMode && !showSummaryCard && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={SPRING_COLLAPSE}
              className="overflow-hidden"
            >
              <div className="rounded-[14px] bg-surface border border-hairline px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-[12.5px] text-secondary">
                  Глава скрыта из контекста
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
    );
  }

  const displayTitle =
    scene.title?.trim() || `Глава ${scene.orderIndex || sceneIndex + 1}`;
  const contextModeOptions: { value: SceneContextMode; label: string }[] = [
    { value: "full", label: "Полностью" },
    { value: "summary", label: "Сводка" },
    { value: "muted", label: "Скрыто" },
  ];

  return (
    <div
      className="group/chapter mb-6 space-y-3"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="pb-3 border-b border-story-border flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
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
              className="h-9 px-2.5 rounded-[7px] bg-story-surface border border-accent font-serif text-[22px] font-semibold text-story-ink w-full max-w-[460px]"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsRenaming(true)}
              title="Нажмите, чтобы переименовать главу"
              className="group/title inline-flex items-baseline gap-2 font-serif text-[25px] sm:text-[27px] leading-[1.24] font-semibold tracking-[-0.02em] text-story-ink hover:text-accent transition-colors text-left max-w-full cursor-pointer"
            >
              <span className="[overflow-wrap:anywhere]">{displayTitle}</span>
              <EditIcon
                className="w-3.5 h-3.5 text-story-ink-muted opacity-0 group-hover/title:opacity-80 transition-opacity shrink-0 self-center"
                strokeWidth={1.6}
              />
            </button>
          )}
        </div>

        <div
          ref={menuContainerRef}
          className="relative flex items-center gap-1.5 shrink-0 pt-1"
        >
          {(isSummaryMode || isMutedMode) && (
            <button
              type="button"
              onClick={() => {
                setMenuConfirm(null);
                setIsMenuOpen((v) => !v);
              }}
              title="Режим памяти соавтора"
              className={[
                "h-6 px-2 rounded-full border text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer",
                isSummaryMode
                  ? "bg-accent-subtle border-accent/35 text-accent"
                  : "bg-story-surface border-story-border text-story-ink-muted hover:text-story-ink",
              ].join(" ")}
            >
              {isSummaryMode ? (
                <FileTextIcon className="w-3 h-3 shrink-0" strokeWidth={1.7} />
              ) : (
                <HideIcon className="w-3 h-3 shrink-0" strokeWidth={1.7} />
              )}
              <span>{isSummaryMode ? "Сводка" : "Скрыто"}</span>
            </button>
          )}

          <button
            type="button"
            aria-label={`Действия с главой ${displayTitle}`}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            onClick={() => {
              setMenuConfirm(null);
              setIsMenuOpen((v) => !v);
            }}
            className={[
              isTouchUi ? "w-8 h-8" : "w-7 h-7",
              "rounded-[var(--radius-sm)] border inline-flex items-center justify-center transition-all duration-150 cursor-pointer",
              isMenuOpen || isTouchUi
                ? "opacity-100 bg-story-surface border-story-border text-story-ink"
                : "opacity-0 group-hover/chapter:opacity-100 focus:opacity-100 border-transparent text-story-ink-muted hover:text-story-ink hover:bg-story-surface hover:border-story-border",
            ].join(" ")}
          >
            <MoreIcon className="w-4 h-4" strokeWidth={1.7} />
          </button>

          <AnimatePresence>
            {isMenuOpen && (
              <motion.div
                role="menu"
                aria-label={`Меню главы ${displayTitle}`}
                initial={{ opacity: 0, y: 4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 3, scale: 0.97 }}
                transition={SPRING_POP}
                className="absolute right-0 top-full mt-1.5 w-[228px] rounded-[10px] bg-story-surface border border-story-border shadow-[var(--shadow-popover)] p-1.5 space-y-0.5 z-40"
              >
                {menuConfirm === "merge" ? (
                  <div className="p-2 space-y-2">
                    <p className="text-[11.5px] leading-[1.45] text-story-ink">
                      Объединить «{displayTitle}» с «{prevSceneTitle ?? "предыдущей главой"}»? Весь текст сохранится.
                    </p>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={isMerging}
                        onClick={() => setMenuConfirm(null)}
                        className="h-6 px-2 rounded-[5px] text-[11px] text-story-ink-muted hover:text-story-ink cursor-pointer"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        disabled={isMerging}
                        onClick={() => void handleMerge()}
                        className="h-6 px-2.5 rounded-[5px] bg-accent hover:bg-accent-hover text-[11px] font-semibold text-on-accent cursor-pointer disabled:opacity-50"
                      >
                        {isMerging ? "Объединение…" : "Объединить"}
                      </button>
                    </div>
                  </div>
                ) : menuConfirm === "delete" ? (
                  <div className="p-2 space-y-2">
                    <p className="text-[11.5px] leading-[1.45] text-story-ink">
                      Удалить «{displayTitle}»? Текст главы будет потерян.
                    </p>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setMenuConfirm(null)}
                        className="h-6 px-2 rounded-[5px] text-[11px] text-story-ink-muted hover:text-story-ink cursor-pointer"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleDelete()}
                        className="h-6 px-2.5 rounded-[5px] bg-danger text-[11px] font-semibold text-on-accent cursor-pointer disabled:opacity-50"
                      >
                        {isDeleting ? "Удаление…" : "Удалить"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="px-2 py-1 text-[10.5px] font-medium text-story-ink-muted">
                      Память соавтора
                    </div>
                    {contextModeOptions.map((opt) => {
                      const active = scene.contextMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            setIsMenuOpen(false);
                            void onUpdateScene(scene.id, { contextMode: opt.value });
                          }}
                          className="w-full h-7 px-2 rounded-[6px] hover:bg-story-surface-hover text-[12px] text-story-ink flex items-center justify-between gap-2 cursor-pointer text-left"
                        >
                          <span>{opt.label}</span>
                          {active && (
                            <CheckIcon
                              className="w-3.5 h-3.5 text-accent shrink-0"
                              strokeWidth={2.2}
                            />
                          )}
                        </button>
                      );
                    })}

                    <div className="my-1 border-t border-story-border" />

                    <button
                      type="button"
                      role="menuitem"
                      disabled={isSummarizing}
                      onClick={() => {
                        setIsMenuOpen(false);
                        onSummarizeScene();
                      }}
                      className="w-full h-7 px-2 rounded-[6px] hover:bg-story-surface-hover text-[12px] text-story-ink flex items-center gap-2 cursor-pointer text-left disabled:opacity-50"
                    >
                      {isSummarizing ? (
                        <LoaderIcon className="w-3.5 h-3.5 animate-spin text-accent shrink-0" />
                      ) : (
                        <AiGenerateIcon className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={1.7} />
                      )}
                      <span>
                        {isSummarizing
                          ? "Генерация…"
                          : hasSavedSummary
                            ? "Обновить сводку"
                            : "Сгенерировать сводку"}
                      </span>
                    </button>

                    {onOpenChapterInspector && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onOpenChapterInspector();
                        }}
                        className="w-full h-7 px-2 rounded-[6px] hover:bg-story-surface-hover text-[12px] text-story-ink flex items-center gap-2 cursor-pointer text-left"
                      >
                        <CharacterPanelIcon
                          className="w-3.5 h-3.5 text-story-ink-muted shrink-0"
                          strokeWidth={1.7}
                        />
                        <span>Сводка в инспекторе</span>
                      </button>
                    )}

                    {(sceneIndex > 0 || canDelete) && (
                      <div className="my-1 border-t border-story-border" />
                    )}

                    {sceneIndex > 0 && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => setMenuConfirm("merge")}
                        className="w-full h-7 px-2 rounded-[6px] hover:bg-story-surface-hover text-[12px] text-story-ink flex items-center gap-2 cursor-pointer text-left"
                      >
                        <MoveToTopIcon
                          className="w-3.5 h-3.5 text-story-ink-muted shrink-0"
                          strokeWidth={1.7}
                        />
                        <span>Объединить с предыдущей</span>
                      </button>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => setMenuConfirm("delete")}
                        className="w-full h-7 px-2 rounded-[6px] hover:bg-danger/15 text-[12px] text-danger flex items-center gap-2 cursor-pointer text-left"
                      >
                        <DeleteIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.7} />
                        <span>Удалить главу</span>
                      </button>
                    )}
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Folded Summary card — shown on canvas ONLY when chapter is in Summary mode */}
      <AnimatePresence initial={false}>
        {isSummaryMode && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_COLLAPSE}
            className="overflow-hidden"
          >
            <div className="rounded-[var(--radius-md)] bg-story-surface/75 border border-story-border px-4 py-3 space-y-2.5">
              {isEditingSummary ? (
                <>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11.5px] font-medium text-story-ink-muted">
                      Сводка главы
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        disabled={isSummarizing || isSavingSummary}
                        onClick={onSummarizeScene}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-story-border bg-story-desk hover:bg-story-surface-hover text-[11.5px] text-story-ink inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isSummarizing ? (
                          <LoaderIcon className="w-3 h-3 animate-spin text-accent" />
                        ) : (
                          <AiGenerateIcon className="w-3 h-3 text-accent" strokeWidth={1.7} />
                        )}
                        <span>
                          {isSummarizing
                            ? "Генерация…"
                            : hasSavedSummary
                              ? "Обновить"
                              : "Сгенерировать"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isSavingSummary}
                        onClick={() => {
                          setSummaryDraft(scene.summary);
                          setIsEditingSummary(false);
                        }}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-story-border text-[11.5px] text-story-ink-muted hover:text-story-ink cursor-pointer"
                      >
                        Отмена
                      </button>

                      <button
                        type="button"
                        disabled={
                          isSavingSummary ||
                          (!summaryDraft.trim() && !hasSavedSummary)
                        }
                        onClick={() => void handleSaveSummary()}
                        className="h-7 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-40 text-[11.5px] font-semibold text-on-accent cursor-pointer"
                      >
                        {isSavingSummary ? "Сохранение…" : "Сохранить"}
                      </button>
                    </div>
                  </div>

                  <TextArea
                    rows={3}
                    autoGrow
                    maxAutoHeight={200}
                    value={summaryDraft}
                    onChange={(e) => setSummaryDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        (e.ctrlKey || e.metaKey) &&
                        e.key === "Enter" &&
                        summaryDraft.trim()
                      ) {
                        e.preventDefault();
                        void handleSaveSummary();
                      } else if (e.key === "Escape") {
                        setSummaryDraft(scene.summary);
                        setIsEditingSummary(false);
                      }
                    }}
                    placeholder="Кратко опишите ключевые события и итоги главы…"
                    className="text-[13px] leading-[1.55] bg-story-desk border-story-border text-story-ink"
                  />
                </>
              ) : hasSavedSummary ? (
                <>
                  <p className="text-[13.5px] leading-[1.65] text-story-ink/90 whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {scene.summary}
                  </p>
                  <div className="pt-2 border-t border-story-border/60 flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11.5px] text-story-ink-muted">
                      Сводка в памяти соавтора
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={isSummarizing}
                        onClick={onSummarizeScene}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-story-border bg-story-desk hover:bg-story-surface-hover text-[11.5px] text-story-ink inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isSummarizing ? (
                          <LoaderIcon className="w-3 h-3 animate-spin text-accent" />
                        ) : (
                          <AiGenerateIcon className="w-3 h-3 text-accent" strokeWidth={1.7} />
                        )}
                        <span>{isSummarizing ? "Генерация…" : "Обновить"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSummaryDraft(scene.summary);
                          setIsEditingSummary(true);
                        }}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-story-border bg-story-desk hover:bg-story-surface-hover text-[11.5px] text-story-ink inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <EditIcon className="w-3 h-3 text-story-ink-muted" strokeWidth={1.6} />
                        <span>Изменить</span>
                      </button>
                      <button
                        type="button"
                        onClick={onToggleLocalExpand}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-story-border bg-story-surface hover:bg-story-surface-hover text-[11.5px] text-story-ink inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShowIcon className="w-3 h-3 text-story-ink-muted" strokeWidth={1.6} />
                        <span>
                          {isLocallyExpanded ? "Скрыть текст" : "Показать текст"}
                        </span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[12.5px] leading-[1.45] text-story-ink-muted">
                    Сводки пока нет — соавтор не видит краткое содержание главы.
                  </p>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      disabled={isSummarizing}
                      onClick={onSummarizeScene}
                      className="h-7 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-50 text-[11.5px] font-semibold text-on-accent inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {isSummarizing ? (
                        <LoaderIcon className="w-3 h-3 animate-spin" />
                      ) : (
                        <AiGenerateIcon className="w-3 h-3" strokeWidth={1.8} />
                      )}
                      <span>{isSummarizing ? "Генерация…" : "Сгенерировать"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSummaryDraft("");
                        setIsEditingSummary(true);
                      }}
                      className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-story-border bg-story-desk hover:bg-story-surface-hover text-[11.5px] text-story-ink cursor-pointer"
                    >
                      Написать вручную
                    </button>
                    <button
                      type="button"
                      onClick={onToggleLocalExpand}
                      className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-story-border bg-story-surface hover:bg-story-surface-hover text-[11.5px] text-story-ink inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShowIcon className="w-3 h-3 text-story-ink-muted" strokeWidth={1.6} />
                      <span>
                        {isLocallyExpanded ? "Скрыть текст" : "Показать текст"}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Muted chapter notice */}
      <AnimatePresence initial={false}>
        {isMutedMode && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_COLLAPSE}
            className="overflow-hidden"
          >
            <div className="rounded-[var(--radius-md)] bg-story-surface border border-story-border px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap">
              <span className="text-[12px] text-story-ink-muted">
                Глава скрыта из памяти соавтора
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onToggleLocalExpand}
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-story-border bg-story-desk hover:bg-story-surface-hover text-[11.5px] text-story-ink inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShowIcon className="w-3 h-3 text-story-ink-muted" strokeWidth={1.6} />
                  <span>
                    {isLocallyExpanded ? "Скрыть текст" : "Показать текст"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateScene(scene.id, { contextMode: "full" })
                  }
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-story-border bg-story-surface hover:bg-story-surface-hover text-[11.5px] text-story-ink cursor-pointer"
                >
                  Вернуть в память
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface StoryDocumentCanvasProps {
  showAllHints?: boolean;
  onShowAllHintsChange?: (next: boolean) => void;
  openDocumentIoSignal?: number;
  openNewChapterSignal?: number;
  fontFamily?: "serif" | "sans";
  fontSize?: 16 | 18 | 20;
  pageWidth?: StoryPageWidth;
  isOutlineOpen?: boolean;
  isZenMode?: boolean;
  onActiveSceneChange?: (sceneId: string | null) => void;
  onOpenChapterInspector?: (sceneId: string) => void;
}

export function StoryDocumentCanvas({
  showAllHints: controlledShowAllHints,
  onShowAllHintsChange,
  openDocumentIoSignal = 0,
  openNewChapterSignal = 0,
  fontFamily = "serif",
  fontSize = 18,
  pageWidth = "normal",
  isOutlineOpen = false,
  isZenMode = false,
  onActiveSceneChange,
  onOpenChapterInspector,
}: StoryDocumentCanvasProps = {}) {
  const { settings } = useSettings();
  const tts = useTts();
  const isCompact = useCompactLayout();
  const canHover = useCanHover();
  const isTouchUi = !canHover || isAndroidPlatform();
  const {
    activeChatId,
    activeChat,
    scenes,
    storySpans,
    isLoading,
    isGenerating,
    generationError,
    clearGenerationError,
    stopGeneration,
    createScene,
    updateScene,
    deleteScene,
    mergeSceneWithPrevious,
    summarizeSceneAction,
    summarizingSceneIds,
    saveStoryChapterDoc,
    upsertStorySpan,
    switchStorySpanSwipe,
    deleteStorySpan,
    transformStorySpan,
  } = useChat();

  const editorsRef = useRef<Map<string, Editor>>(new Map());
  const sectionRefs = useRef<Map<string, HTMLElement>>(new Map());
  const allowEditSpanIdRef = useRef<string | null>(null);
  const lastValidSelectionRef = useRef<ChapterSelectionState | null>(null);
  const [activeSpanId, setActiveSpanId] = useState<string | null>(null);
  const [selection, setSelection] = useState<ChapterSelectionState | null>(null);
  const [focusedOutlineSceneId, setFocusedOutlineSceneId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("saved");
  const lastFailedSaveRef = useRef<{ sceneId: string; json: string; text: string } | null>(null);
  const newChapterFormRef = useRef<HTMLDivElement | null>(null);
  const [generatingSceneId, setGeneratingSceneId] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const showAllHints = controlledShowAllHints ?? false;
  void onShowAllHintsChange;
  const [expandedFoldedScenes, setExpandedFoldedScenes] = useState<
    Record<string, boolean>
  >({});
  const [isNewChapterOpen, setIsNewChapterOpen] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState("");
  const [isDocumentIoOpen, setIsDocumentIoOpen] = useState(false);
  const lastAttemptRef = useRef<LastTransformAttempt | null>(null);

  useEffect(() => {
    if (openDocumentIoSignal > 0) {
      setIsDocumentIoOpen(true);
    }
  }, [openDocumentIoSignal]);

  useEffect(() => {
    if (openNewChapterSignal > 0) {
      setIsNewChapterOpen(true);
    }
  }, [openNewChapterSignal]);

  useEffect(() => {
    if (isNewChapterOpen && !isCompact) {
      const raf = window.requestAnimationFrame(() => {
        newChapterFormRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [isNewChapterOpen, isCompact]);

  const sortedScenes = useMemo(
    () => [...scenes].sort((a, b) => a.orderIndex - b.orderIndex),
    [scenes]
  );

  const activeSpan: StoryAiSpan | null = useMemo(
    () => (activeSpanId ? storySpans.find((s) => s.id === activeSpanId) ?? null : null),
    [activeSpanId, storySpans]
  );

  // Reset local editor focus state when switching chats
  useEffect(() => {
    setActiveSpanId(null);
    setSelection(null);
    setFocusedOutlineSceneId(null);
    setGeneratingSceneId(null);
    setLiveAnnouncement("");
    setExpandedFoldedScenes({});
    setIsNewChapterOpen(false);
    setNewChapterTitle("");
    setIsDocumentIoOpen(false);
    lastAttemptRef.current = null;
    lastValidSelectionRef.current = null;
    allowEditSpanIdRef.current = null;
    tts.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChatId]);

  // Android hardware/gesture Back navigation hierarchy
  useBackHandler(isNewChapterOpen, () => setIsNewChapterOpen(false), LAYERS.sheet.backPriority);
  // Below any drawer or sheet that covers the text.
  useBackHandler(Boolean(activeSpanId), () => setActiveSpanId(null), LAYERS.drawer.backPriority - 5);

  // Only scroll the highlighted AI span into view on mobile if it would actually be covered by the Bottom Sheet
  useEffect(() => {
    if (!activeSpanId || !isCompact) return;
    const raf = window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-span-id="${CSS.escape(activeSpanId)}"]`
      );
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const safeBottom = window.innerHeight - 230;
      if (rect.bottom > safeBottom || rect.top < 64) {
        el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeSpanId, isCompact]);

  const registerEditor = useCallback((sceneId: string, editor: Editor | null) => {
    if (editor) {
      editorsRef.current.set(sceneId, editor);
    } else {
      editorsRef.current.delete(sceneId);
    }
  }, []);

  const persistEditorImmediately = useCallback(
    (sceneId: string, editor: Editor) => {
      const json = JSON.stringify(editor.getJSON());
      const text = extractDocPlainText(editor.state.doc);
      void saveStoryChapterDoc(sceneId, json, text);
    },
    [saveStoryChapterDoc]
  );

  const handleTouchTapAiSpan = useCallback(
    (_sceneId: string, spanId: string) => {
      setActiveSpanId((prev) => (prev === spanId ? null : spanId));
    },
    []
  );

  const handleSelectionChange = useCallback((sel: ChapterSelectionState) => {
    setSelection(sel);
    if (!sel.isEmpty || sel.paragraphText.length > 0 || sel.activeSpanId) {
      lastValidSelectionRef.current = sel;
    }
    setActiveSpanId(sel.activeSpanId);
  }, []);

  const runTransformOnRange = useCallback(
    async (attempt: LastTransformAttempt) => {
      const editor = editorsRef.current.get(attempt.sceneId);
      if (!editor || editor.isDestroyed) return;

      lastAttemptRef.current = attempt;
      setGeneratingSceneId(attempt.sceneId);
      setLiveAnnouncement("Соавтор пишет фрагмент…");
      const { prefixText, suffixText } = extractInfillContext(
        editor.state.doc,
        attempt.from,
        attempt.to
      );

      // Show non-destructive streaming overlay over [from, to]
      editor.view.dispatch(
        editor.state.tr.setMeta(STREAMING_OVERLAY_KEY, {
          from: attempt.from,
          to: attempt.to,
          text: "",
          isThinking: true,
        })
      );

      let savedSpan: StoryAiSpan | null = null;
      try {
        savedSpan = await transformStorySpan(
          {
            sceneId: attempt.sceneId,
            spanId: attempt.spanId,
            turnMode: attempt.turnMode,
            beatText: attempt.beatText,
            prefixText,
            suffixText,
          },
          {
            onDelta: (accumulatedText, isThinking) => {
              if (editor.isDestroyed) return;
              editor.view.dispatch(
                editor.state.tr.setMeta(STREAMING_OVERLAY_KEY, {
                  from: attempt.from,
                  to: attempt.to,
                  text: accumulatedText,
                  isThinking,
                })
              );
            },
          }
        );
      } finally {
        setGeneratingSceneId(null);
      }

      if (editor.isDestroyed) return;

      // Always clear streaming overlay first
      editor.view.dispatch(
        editor.state.tr.setMeta(STREAMING_OVERLAY_KEY, null)
      );

      if (!savedSpan) {
        // Error or empty output -> original text/Beat stays untouched!
        setLiveAnnouncement("Генерация остановлена или завершилась ошибкой.");
        return;
      }

      const generatedProse =
        savedSpan.swipes[savedSpan.activeSwipe] ?? savedSpan.swipes[0] ?? "";
      if (!generatedProse.trim()) return;

      // Single atomic replacement transaction -> 1 Ctrl+Z undoes cleanly
      commitProseReplacement(
        editor,
        attempt.from,
        attempt.to,
        generatedProse,
        savedSpan.id
      );
      persistEditorImmediately(attempt.sceneId, editor);
      setActiveSpanId(savedSpan.id);
      setLiveAnnouncement("Фрагмент готов и вставлен в главу.");
    },
    [transformStorySpan, persistEditorImmediately]
  );

  const handleTransformFromSelection = useCallback(
    (mode: StoryTurnMode, selOverride?: ChapterSelectionState | null) => {
      const targetSel =
        selOverride ??
        (selection && (!selection.isEmpty || selection.paragraphText.length > 0)
          ? selection
          : lastValidSelectionRef.current ?? selection);
      if (!targetSel) return;

      // If cursor is inside an existing AI span, rewrite that span
      if (targetSel.activeSpanId) {
        const span = storySpans.find((s) => s.id === targetSel.activeSpanId);
        const editor = editorsRef.current.get(targetSel.sceneId);
        if (span && editor) {
          const bounds = getAiSpanBounds(editor.state.doc, span.id);
          if (bounds) {
            void runTransformOnRange({
              sceneId: targetSel.sceneId,
              from: bounds.from,
              to: bounds.to,
              spanId: span.id,
              turnMode: mode,
              beatText: span.beatText,
            });
            return;
          }
        }
      }

      const hasExplicit = !targetSel.isEmpty && targetSel.selectedText.length > 0;
      const from = hasExplicit ? targetSel.from : targetSel.paragraphFrom;
      const to = hasExplicit ? targetSel.to : targetSel.paragraphTo;
      const beatText = hasExplicit
        ? targetSel.selectedText
        : targetSel.paragraphText;

      if (!beatText.trim()) {
        // Empty paragraph -> continue chapter at cursor
        void runTransformOnRange({
          sceneId: targetSel.sceneId,
          from: targetSel.from,
          to: targetSel.from,
          spanId: null,
          turnMode: "continue",
          beatText: "",
        });
        return;
      }

      void runTransformOnRange({
        sceneId: targetSel.sceneId,
        from,
        to,
        spanId: null,
        turnMode: mode,
        beatText,
      });
    },
    [selection, storySpans, runTransformOnRange]
  );

  const handleContinueFromCursor = useCallback(() => {
    const targetSceneId =
      selection?.sceneId ?? sortedScenes[sortedScenes.length - 1]?.id;
    if (!targetSceneId) return;
    const editor = editorsRef.current.get(targetSceneId);
    if (!editor || editor.isDestroyed) return;

    const insertPos =
      selection?.sceneId === targetSceneId
        ? selection.to
        : editor.state.doc.content.size;

    void runTransformOnRange({
      sceneId: targetSceneId,
      from: insertPos,
      to: insertPos,
      spanId: null,
      turnMode: "continue",
      beatText: "",
    });
  }, [selection, sortedScenes, runTransformOnRange]);

  const handleRewriteSpan = useCallback(
    (spanId: string, beatText: string, mode: StoryTurnMode) => {
      const span = storySpans.find((s) => s.id === spanId);
      if (!span) return;
      const editor = editorsRef.current.get(span.sceneId);
      if (!editor || editor.isDestroyed) return;
      const bounds = getAiSpanBounds(editor.state.doc, span.id);
      if (!bounds) return;

      void runTransformOnRange({
        sceneId: span.sceneId,
        from: bounds.from,
        to: bounds.to,
        spanId: span.id,
        turnMode: mode,
        beatText,
      });
    },
    [storySpans, runTransformOnRange]
  );

  const handleSwitchSwipe = useCallback(
    async (spanId: string, nextIndex: number) => {
      const updated = await switchStorySpanSwipe(spanId, nextIndex);
      if (!updated) return;
      const editor = editorsRef.current.get(updated.sceneId);
      if (!editor || editor.isDestroyed) return;
      const nextText =
        updated.swipes[updated.activeSwipe] ?? updated.swipes[0] ?? "";
      if (nextText && replaceAiSpanContent(editor, updated.id, nextText, true)) {
        persistEditorImmediately(updated.sceneId, editor);
        setLiveAnnouncement(
          `Выбран вариант ${updated.activeSwipe + 1} из ${updated.swipes.length}.`
        );
      }
    },
    [switchStorySpanSwipe, persistEditorImmediately]
  );

  const handleRevertToBeat = useCallback(
    async (spanId: string, beatText: string) => {
      const span = storySpans.find((s) => s.id === spanId);
      if (!span) return;
      const editor = editorsRef.current.get(span.sceneId);
      const rawBeat = beatText.trim() || span.beatText.trim();
      if (!rawBeat) return;

      if (editor && !editor.isDestroyed) {
        if (replaceAiSpanContent(editor, span.id, rawBeat, false)) {
          persistEditorImmediately(span.sceneId, editor);
        }
      }
      await deleteStorySpan(span.id);
      setActiveSpanId(null);
    },
    [storySpans, deleteStorySpan, persistEditorImmediately]
  );

  const handleFlattenSpan = useCallback(
    async (spanId: string) => {
      const span = storySpans.find((s) => s.id === spanId);
      if (!span) return;
      const editor = editorsRef.current.get(span.sceneId);
      if (editor && !editor.isDestroyed) {
        if (flattenAiSpanMark(editor, span.id)) {
          persistEditorImmediately(span.sceneId, editor);
        }
      }
      await deleteStorySpan(span.id);
      setActiveSpanId(null);
    },
    [storySpans, deleteStorySpan, persistEditorImmediately]
  );

  const handleCommitBeatBlur = useCallback(
    (spanId: string, beatText: string) => {
      const span = storySpans.find((s) => s.id === spanId);
      if (!span || span.beatText === beatText) return;
      void upsertStorySpan({
        sceneId: span.sceneId,
        spanId: span.id,
        beatText,
        turnMode: span.turnMode,
        swipes: span.swipes,
        activeSwipe: span.activeSwipe,
        model: span.model,
      });
    },
    [storySpans, upsertStorySpan]
  );

  const handleEditSpanProse = useCallback(
    (spanId: string) => {
      const span = storySpans.find((s) => s.id === spanId);
      if (!span) return;
      const editor = editorsRef.current.get(span.sceneId);
      if (!editor || editor.isDestroyed) return;
      const bounds = getAiSpanBounds(editor.state.doc, span.id);
      allowEditSpanIdRef.current = span.id;
      setActiveSpanId(null);
      if (bounds) {
        editor.chain().focus().setTextSelection(bounds.to).run();
      } else {
        editor.commands.focus();
      }
    },
    [storySpans]
  );

  const handleCreateChapter = async () => {
    const trimmed = newChapterTitle.trim();
    if (!trimmed) return;
    await createScene(trimmed, true);
    setNewChapterTitle("");
    setIsNewChapterOpen(false);
  };

  const handleInsertIntoChapter = useCallback(
    async (
      sceneId: string,
      paragraphs: string[],
      contentNodes: JSONContent[]
    ) => {
      const editor = editorsRef.current.get(sceneId);
      if (editor && !editor.isDestroyed) {
        const existingText = extractDocPlainText(editor.state.doc);
        if (!existingText) {
          editor.commands.setContent(
            { type: "doc", content: contentNodes },
            { emitUpdate: false }
          );
        } else {
          editor
            .chain()
            .focus("end")
            .insertContentAt(editor.state.doc.content.size, contentNodes)
            .run();
        }
        persistEditorImmediately(sceneId, editor);
        return;
      }

      // Chapter is currently folded (editor not mounted) -> merge JSON directly & persist
      const targetScene = sortedScenes.find((s) => s.id === sceneId);
      if (!targetScene) return;
      const existingDoc = parseDocumentJson(targetScene.documentJson);
      const existingNodes = Array.isArray(existingDoc.content)
        ? existingDoc.content
        : [];
      const hasExistingText = Boolean(targetScene.documentText?.trim());
      const mergedNodes = hasExistingText
        ? [...existingNodes, ...contentNodes]
        : contentNodes;
      const mergedJson = JSON.stringify({ type: "doc", content: mergedNodes });
      const appendedPlain = paragraphs
        .map((p) => p.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*(.+?)\*/g, "$1"))
        .join("\n\n")
        .trim();
      const mergedText = hasExistingText
        ? `${targetScene.documentText?.trim() ?? ""}\n\n${appendedPlain}`.trim()
        : appendedPlain;
      await saveStoryChapterDoc(sceneId, mergedJson, mergedText);
    },
    [persistEditorImmediately, saveStoryChapterDoc, sortedScenes]
  );

  const handleSpeakSpan = useCallback(
    (span: StoryAiSpan) => {
      const text = span.swipes[span.activeSwipe] ?? span.swipes[0] ?? "";
      if (!text.trim()) return;
      void tts.speakMessage({
        messageId: span.id,
        swipeIndex: span.activeSwipe,
        speakerName: activeChat?.title || "История",
        rawText: text,
      });
    },
    [tts, activeChat?.title]
  );

  const handleSpeakSelection = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      void tts.speakMessage({
        messageId: `story-selection-${Date.now()}`,
        swipeIndex: 0,
        speakerName: activeChat?.title || "История",
        rawText: text,
      });
    },
    [tts, activeChat?.title]
  );

  const isTtsActiveForSpan = Boolean(
    activeSpan &&
      tts.activeMessageId === activeSpan.id &&
      tts.status !== "idle"
  );
  const isTtsLoadingForSpan = isTtsActiveForSpan && tts.status === "loading";

  const activeSceneIdForOutline =
    selection?.sceneId ??
    focusedOutlineSceneId ??
    sortedScenes[sortedScenes.length - 1]?.id ??
    null;

  useEffect(() => {
    onActiveSceneChange?.(activeSceneIdForOutline);
  }, [activeSceneIdForOutline, onActiveSceneChange]);

  const totalManuscriptWords = useMemo(
    () =>
      sortedScenes.reduce(
        (sum, s) => sum + countRussianWords(s.documentText),
        0
      ),
    [sortedScenes]
  );

  const handleSaveChapterWithStatus = useCallback(
    async (sid: string, json: string, text: string) => {
      setSaveState("saving");
      try {
        await saveStoryChapterDoc(sid, json, text);
        lastFailedSaveRef.current = null;
        setSaveState("saved");
      } catch {
        lastFailedSaveRef.current = { sceneId: sid, json, text };
        setSaveState("error");
        setLiveAnnouncement("Не удалось сохранить изменения. Повторите попытку.");
      }
    },
    [saveStoryChapterDoc]
  );

  const handleRetrySave = useCallback(() => {
    const pending = lastFailedSaveRef.current;
    if (!pending) return;
    void handleSaveChapterWithStatus(pending.sceneId, pending.json, pending.text);
  }, [handleSaveChapterWithStatus]);

  // Global keyboard shortcuts for active AI span: Esc to close, Alt+Left/Right to switch swipes
  useEffect(() => {
    if (!activeSpan) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveSpanId(null);
        return;
      }
      if (
        !isGenerating &&
        activeSpan.swipes.length > 1 &&
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey
      ) {
        if (e.key === "ArrowLeft" && activeSpan.activeSwipe > 0) {
          e.preventDefault();
          void handleSwitchSwipe(activeSpan.id, activeSpan.activeSwipe - 1);
        } else if (
          e.key === "ArrowRight" &&
          activeSpan.activeSwipe < activeSpan.swipes.length - 1
        ) {
          e.preventDefault();
          void handleSwitchSwipe(activeSpan.id, activeSpan.activeSwipe + 1);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSpan, isGenerating, handleSwitchSwipe]);

  const handleScrollToScene = useCallback((sceneId: string) => {
    setFocusedOutlineSceneId(sceneId);
    const el = sectionRefs.current.get(sceneId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    const ed = editorsRef.current.get(sceneId);
    if (ed && !ed.isDestroyed) {
      ed.commands.focus();
    }
  }, []);

  const activeEditor = selection?.sceneId
    ? editorsRef.current.get(selection.sceneId) ?? null
    : null;

  const activeFormats = {
    bold: activeEditor?.isActive("bold") ?? false,
    italic: activeEditor?.isActive("italic") ?? false,
    blockquote: activeEditor?.isActive("blockquote") ?? false,
  };

  const handleToggleFormat = useCallback(
    (format: "bold" | "italic" | "blockquote") => {
      const sid = selection?.sceneId;
      if (!sid) return;
      const ed = editorsRef.current.get(sid);
      if (!ed || ed.isDestroyed) return;
      if (format === "bold") {
        ed.chain().focus().toggleBold().run();
      } else if (format === "italic") {
        ed.chain().focus().toggleItalic().run();
      } else {
        ed.chain().focus().toggleBlockquote().run();
      }
    },
    [selection?.sceneId]
  );

  const storyStyleVars: CSSProperties = !isCompact
    ? ({
        "--story-font-family":
          fontFamily === "sans" ? "var(--font-sans)" : "var(--font-serif)",
        "--story-font-size": `${fontSize}px`,
        "--story-line-height": fontFamily === "sans" ? "1.68" : "1.78",
        "--story-letter-spacing": fontFamily === "sans" ? "0em" : "-0.004em",
      } as CSSProperties)
    : ({
        // Phones ignore the desktop «Вид» settings and read like the chat feed.
        "--story-font-family": "var(--font-sans)",
        "--story-font-size": "max(16px, var(--text-body-size))",
        "--story-line-height": "var(--text-body-leading)",
      } as CSSProperties);

  return (
    <div
      style={storyStyleVars}
      className={[
        "relative flex-1 min-h-0 flex overflow-hidden",
        !isCompact ? "story-studio bg-story-desk" : "",
      ].join(" ")}
    >
      {/* Screen-reader live status announcements */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {liveAnnouncement}
      </div>
      {/* Desktop Manuscript Outline Rail */}
      {!isCompact && (
        <StoryOutlineRail
          isOpen={isOutlineOpen && !isZenMode}
          scenes={sortedScenes}
          activeSceneId={activeSceneIdForOutline}
          saveState={saveState}
          onRetrySave={handleRetrySave}
          onSelectScene={handleScrollToScene}
          onCreateChapterClick={() => setIsNewChapterOpen(true)}
          onUpdateSceneMode={(sceneId, mode) =>
            updateScene(sceneId, { contextMode: mode })
          }
          onMergeWithPrevious={mergeSceneWithPrevious}
          onDeleteScene={deleteScene}
        />
      )}

      <div className="relative flex-1 min-w-0 flex flex-col overflow-hidden">
      <div
        className={[
          "flex-1 overflow-y-auto overflow-x-hidden",
          isCompact
            ? "px-3.5 pt-4 pb-[calc(13rem+env(safe-area-inset-bottom,0px))]"
            : isZenMode
              ? "px-8 sm:px-14 pt-14 pb-44"
              : "px-6 sm:px-12 pt-10 pb-44",
        ].join(" ")}
        onClick={() => {
          if (activeSpanId) {
            setActiveSpanId(null);
            return;
          }
          // Clicking the empty sheet below the last chapter focuses the trailing manual paragraph
          const lastScene = sortedScenes[sortedScenes.length - 1];
          if (!lastScene || lastScene.contextMode !== "full") return;
          const ed = editorsRef.current.get(lastScene.id);
          if (
            ed &&
            !ed.isDestroyed &&
            (!isGenerating || generatingSceneId !== lastScene.id)
          ) {
            ed.chain().focus("end").run();
          }
        }}
      >
      <div
        className={[
          "mx-auto min-w-0 transition-[max-width] duration-200 motion-reduce:transition-none",
          isCompact
            ? "max-w-[var(--reading-max-width)]"
            : STORY_PAGE_WIDTH_CLASS[pageWidth],
        ].join(" ")}
      >
        {/* Chapters Document Flow */}
        {isLoading ? (
          <div className="py-16 text-[13px] text-story-ink-muted">
            Загрузка документа…
          </div>
        ) : (
          <div className="space-y-14">
            {sortedScenes.map((scene, idx) => {
              const isFolded = scene.contextMode !== "full";
              const isLocallyExpanded = Boolean(expandedFoldedScenes[scene.id]);
              const showEditor = !isFolded || isLocallyExpanded;
              const prevScene = idx > 0 ? sortedScenes[idx - 1] : undefined;

              return (
                <section
                  key={scene.id}
                  ref={(el) => {
                    if (el) {
                      sectionRefs.current.set(scene.id, el);
                    } else {
                      sectionRefs.current.delete(scene.id);
                    }
                  }}
                  className="min-w-0 scroll-mt-10"
                >
                  <ChapterHeadingBar
                    scene={scene}
                    sceneIndex={idx}
                    canDelete={sortedScenes.length > 1}
                    prevSceneTitle={prevScene?.title}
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
                    onDeleteScene={() => deleteScene(scene.id)}
                    onOpenChapterInspector={
                      onOpenChapterInspector
                        ? () => onOpenChapterInspector(scene.id)
                        : undefined
                    }
                    onUpdateScene={updateScene}
                  />

                  <AnimatePresence initial={false}>
                    {showEditor && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={SPRING_COLLAPSE}
                        className="overflow-hidden"
                      >
                        <StoryChapterEditor
                          scene={scene}
                          isFirstChapter={idx === 0}
                          synopsisHint={activeChat?.storyConfig?.synopsis}
                          activeSpanId={activeSpanId}
                          showAllHints={showAllHints}
                          isGenerating={isGenerating}
                          isLocked={isGenerating && generatingSceneId === scene.id}
                          isTouchUi={isTouchUi}
                          allowEditSpanIdRef={allowEditSpanIdRef}
                          onRegisterEditor={registerEditor}
                          onSelectionChange={handleSelectionChange}
                          onTouchTapAiSpan={handleTouchTapAiSpan}
                          onSaveDoc={(sid, json, text) =>
                            void handleSaveChapterWithStatus(sid, json, text)
                          }
                          onQuickTransformShortcut={(sel) =>
                            handleTransformFromSelection("weave", sel)
                          }
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>
              );
            })}

            {!isCompact && (
              <div
                ref={newChapterFormRef}
                className="pt-4 border-t border-story-border/60"
                onClick={(e) => e.stopPropagation()}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isNewChapterOpen ? (
                    <motion.div
                      key="new-chapter-inline"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={SPRING_POP}
                      className="rounded-[12px] bg-story-surface border border-story-border p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <input
                          type="text"
                          autoFocus
                          value={newChapterTitle}
                          onChange={(e) => setNewChapterTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleCreateChapter();
                            } else if (e.key === "Escape") {
                              setIsNewChapterOpen(false);
                            }
                          }}
                          placeholder="Название новой главы…"
                          className="flex-1 min-w-[180px] h-8 px-3 rounded-[7px] bg-story-desk border border-story-border focus:border-accent text-[13px] text-story-ink placeholder:text-story-ink-muted"
                        />
                        <button
                          type="button"
                          disabled={!newChapterTitle.trim()}
                          onClick={() => void handleCreateChapter()}
                          className="h-8 px-3.5 rounded-[7px] bg-accent hover:bg-accent-hover disabled:opacity-40 text-[12px] font-semibold text-on-accent cursor-pointer"
                        >
                          Создать
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsNewChapterOpen(false)}
                          className="h-8 px-2.5 rounded-[7px] border border-story-border text-[12px] text-story-ink-muted hover:text-story-ink cursor-pointer"
                        >
                          Отмена
                        </button>
                      </div>
                      <p className="text-[11.5px] text-story-ink-muted">
                        Предыдущая глава останется на листе и всегда доступна для правки или сворачивания в сводку.
                      </p>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="new-chapter-trigger"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => setIsNewChapterOpen(true)}
                        className="h-8 px-3 rounded-[8px] border border-story-border bg-transparent hover:bg-story-surface text-[12px] text-story-ink-muted hover:text-story-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <PlusIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.8} />
                        <span>Новая глава</span>
                      </button>

                      {(!isOutlineOpen || isZenMode) && (
                        <span className="text-[11.5px] text-story-ink-muted tabular-nums inline-flex items-center gap-1.5">
                          <span>{formatWordCount(totalManuscriptWords)}</span>
                          <span>·</span>
                          {saveState === "error" ? (
                            <button
                              type="button"
                              onClick={handleRetrySave}
                              className="text-danger hover:underline cursor-pointer"
                            >
                              Ошибка · Повторить
                            </button>
                          ) : (
                            <span>
                              {saveState === "saving" ? "Сохранение…" : "Сохранено"}
                            </span>
                          )}
                        </span>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {isCompact && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsNewChapterOpen(true);
                }}
                className="w-full h-[54px] rounded-[18px] border border-dashed border-hairline bg-surface active:bg-hover text-[15px] font-medium text-secondary inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <PlusIcon className="w-4 h-4 text-accent" strokeWidth={2} />
                <span>Начать новую главу</span>
              </button>
            )}
          </div>
        )}
      </div>
      </div>

      {/* Mobile New Chapter Bottom Sheet */}
      {isCompact && (
        <MobileBottomSheet
          isOpen={isNewChapterOpen}
          onClose={() => setIsNewChapterOpen(false)}
          ariaLabel="Новая глава"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="px-5 pt-1 pb-4 space-y-4"
          >
            <div>
              <h2 className="text-[20px] leading-[26px] font-semibold text-primary">
                Новая глава
              </h2>
              <p className="mt-0.5 text-[13.5px] text-secondary">
                Глава {sortedScenes.length + 1} · текущая глава будет закрыта
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium uppercase tracking-[0.04em] text-secondary block">
                Название главы
              </label>
              <input
                type="text"
                autoFocus
                value={newChapterTitle}
                onChange={(e) => setNewChapterTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleCreateChapter();
                  }
                }}
                placeholder="Например: Берег соляных туманов"
                className="w-full h-[52px] px-4 rounded-[16px] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
              />
            </div>

            <button
              type="button"
              disabled={!newChapterTitle.trim()}
              onClick={() => void handleCreateChapter()}
              className="w-full h-[52px] rounded-[26px] bg-accent disabled:opacity-45 text-on-accent text-[16px] font-semibold cursor-pointer active:opacity-90"
            >
              Начать главу
            </button>
          </div>
        </MobileBottomSheet>
      )}

      {/* Contextual Bottom Beat Dock (floating on desktop, Bottom Sheet on mobile) */}
      <StoryBeatDock
        span={activeSpan}
        pageWidth={pageWidth}
        isCompact={isCompact}
        isTouchUi={isTouchUi}
        isGenerating={isGenerating}
        generationError={activeSpan ? generationError : null}
        ttsEnabled={settings.tts.enabled}
        isTtsActive={isTtsActiveForSpan}
        isTtsLoading={isTtsLoadingForSpan}
        onBeatChange={() => {}}
        onCommitBeatBlur={handleCommitBeatBlur}
        onSwitchSwipe={(sid, idx) => void handleSwitchSwipe(sid, idx)}
        onRewrite={handleRewriteSpan}
        onRevertToBeat={(sid, beat) => void handleRevertToBeat(sid, beat)}
        onFlattenToPlainText={(sid) => void handleFlattenSpan(sid)}
        onEditSpanProse={handleEditSpanProse}
        onSpeakSpan={handleSpeakSpan}
        onStopGeneration={() => void stopGeneration()}
        onClearError={clearGenerationError}
        onClose={() => setActiveSpanId(null)}
      />

      {/* Contextual Selection / Transform Bar (shown when no AI Beat Dock is open) */}
      <StorySelectionBar
        visible={!activeSpan}
        pageWidth={pageWidth}
        isCompact={isCompact}
        isTouchUi={isTouchUi}
        selection={selection}
        isGenerating={isGenerating}
        generationError={!activeSpan ? generationError : null}
        ttsEnabled={settings.tts.enabled}
        activeFormats={activeFormats}
        onToggleFormat={handleToggleFormat}
        onTransformSelection={(mode) => handleTransformFromSelection(mode)}
        onContinueFromCursor={handleContinueFromCursor}
        onSpeakSelection={handleSpeakSelection}
        onStopGeneration={() => void stopGeneration()}
        onRetryError={() => {
          if (lastAttemptRef.current) {
            void runTransformOnRange(lastAttemptRef.current);
          }
        }}
        onClearError={clearGenerationError}
      />
      </div>
      <StoryDocumentIoModal
        isOpen={isDocumentIoOpen}
        onClose={() => setIsDocumentIoOpen(false)}
        initialTab="export"
        activeSceneId={
          selection?.sceneId ?? sortedScenes[sortedScenes.length - 1]?.id ?? null
        }
        onInsertIntoChapter={handleInsertIntoChapter}
      />
    </div>
  );
}