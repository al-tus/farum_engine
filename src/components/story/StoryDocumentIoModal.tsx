import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircleIcon,
  CheckCircleIcon,
  CloseIcon,
  CodexIcon,
  ExportIcon,
  FileCodeIcon,
  FilePlusIcon,
  FileTextIcon,
  FileTypeIcon,
  FolderPlusIcon,
  ImportIcon,
  LoaderIcon,
} from "../ui/Icons";
import { useChat } from "../../context/ChatContext";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { useBackHandler } from "../../lib/backHandler";
import { ACCEPT_STORY_DOCUMENT } from "../../lib/fileAccept";
import { FADE_CRISP, SPRING_POP } from "../../lib/motion";
import {
  exportStoryDocument,
  type StoryExportFormat,
  type StoryExportScope,
} from "../../lib/storyExport";
import {
  buildChapterDocFromParagraphs,
  mergeChaptersIntoSingle,
  parseStoryImportFile,
  type ParsedStoryDocument,
} from "../../lib/storyImport";
import type { JSONContent } from "@tiptap/core";
import type { Scene } from "../../types";
import { MobileBottomSheet, MobileSwitch } from "../mobile";
import { SegmentedControl, TextInput, Toggle } from "../ui";

export type StoryIoTab = "export" | "import";
type ImportDestination = "new_story" | "new_chapters" | "current_chapter";

interface StoryDocumentIoModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: StoryIoTab;
  /** When true, only Import -> New Story is shown (e.g. when launched from CreateStoryModal). */
  newStoryOnly?: boolean;
  /** Active chapter ID to pre-select for export or insert-into-current-chapter. */
  activeSceneId?: string | null;
  /** Callback invoked when inserting imported content into a chapter of the active Story. */
  onInsertIntoChapter?: (
    sceneId: string,
    paragraphs: string[],
    contentNodes: JSONContent[]
  ) => Promise<void>;
  /** Called right after a new Story has been created via import (e.g. to close parent modal). */
  onImportedNewStory?: (chatId: string) => void;
}

const FORMAT_OPTIONS: Array<{
  id: StoryExportFormat;
  label: string;
  ext: string;
  hint: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number | string }>;
}> = [
  {
    id: "docx",
    label: "Word",
    ext: ".docx",
    hint: "Главы, курсив и жирный",
    icon: FileTypeIcon,
  },
  {
    id: "pdf",
    label: "PDF",
    ext: ".pdf",
    hint: "Книжная вёрстка A4",
    icon: CodexIcon,
  },
  {
    id: "md",
    label: "Markdown",
    ext: ".md",
    hint: "Разметка и заголовки",
    icon: FileCodeIcon,
  },
  {
    id: "txt",
    label: "Текст",
    ext: ".txt",
    hint: "Чистый UTF-8 текст",
    icon: FileTextIcon,
  },
];

function formatWordCount(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  let word = "слов";
  if (mod100 < 11 || mod100 > 19) {
    if (mod10 === 1) word = "слово";
    else if (mod10 >= 2 && mod10 <= 4) word = "слова";
  }
  return `${count.toLocaleString("ru-RU")} ${word}`;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function StoryDocumentIoModal({
  isOpen,
  onClose,
  initialTab = "export",
  newStoryOnly = false,
  activeSceneId,
  onInsertIntoChapter,
  onImportedNewStory,
}: StoryDocumentIoModalProps) {
  const {
    activeChat,
    scenes,
    importStoryAsNew,
    appendChaptersToActiveStory,
  } = useChat();
  const isCompact = useCompactLayout();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const sortedScenes: Scene[] = useMemo(
    () => [...scenes].sort((a, b) => a.orderIndex - b.orderIndex),
    [scenes]
  );

  const defaultChapterId = useMemo(() => {
    if (activeSceneId && sortedScenes.some((s) => s.id === activeSceneId)) {
      return activeSceneId;
    }
    return sortedScenes[sortedScenes.length - 1]?.id ?? "";
  }, [activeSceneId, sortedScenes]);

  const canUseActiveStory =
    !newStoryOnly && activeChat?.mode === "story" && sortedScenes.length > 0;

  const [tab, setTab] = useState<StoryIoTab>(
    newStoryOnly ? "import" : initialTab
  );

  // Export state
  const [exportFormat, setExportFormat] = useState<StoryExportFormat>("docx");
  const [exportScope, setExportScope] = useState<StoryExportScope>("all");
  const [exportChapterId, setExportChapterId] = useState<string>("");
  const [includeSynopsis, setIncludeSynopsis] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  // Import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parsedDoc, setParsedDoc] = useState<ParsedStoryDocument | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [destination, setDestination] = useState<ImportDestination>(
    canUseActiveStory ? "new_chapters" : "new_story"
  );
  const [newStoryTitle, setNewStoryTitle] = useState("");
  const [targetChapterId, setTargetChapterId] = useState<string>("");
  const [mergeIntoSingle, setMergeIntoSingle] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTab(newStoryOnly ? "import" : initialTab);
    setExportChapterId(defaultChapterId);
    setTargetChapterId(defaultChapterId);
    setExportStatus(null);
    setImportError(null);
    setParsedDoc(null);
    setMergeIntoSingle(false);
    setIsDragging(false);
    setDestination(canUseActiveStory ? "new_chapters" : "new_story");
  }, [isOpen, initialTab, newStoryOnly, defaultChapterId, canUseActiveStory]);

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;

    const raf = !isCompact
      ? window.requestAnimationFrame(() => {
          const dialog = dialogRef.current;
          if (!dialog || dialog.contains(document.activeElement)) return;
          const first = dialog.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
          first?.focus();
        })
      : 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isExporting && !isImporting) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && !isCompact && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey) {
          if (!active || active === first || !dialogRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (!active || active === last || !dialogRef.current.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      if (previousFocus && typeof previousFocus.focus === "function") {
        previousFocus.focus();
      }
    };
  }, [isOpen, isCompact, isExporting, isImporting, onClose]);

  useBackHandler(
    isOpen,
    () => {
      if (!isExporting && !isImporting) {
        onClose();
      }
    },
    105
  );

  const handleExport = async () => {
    if (!canUseActiveStory || !activeChat || isExporting) return;
    setIsExporting(true);
    setExportStatus(null);
    try {
      const outcome = await exportStoryDocument({
        title: activeChat.title,
        synopsis: activeChat.storyConfig?.synopsis,
        scenes: sortedScenes,
        format: exportFormat,
        scope: exportScope,
        chapterSceneId:
          exportScope === "chapter"
            ? exportChapterId || defaultChapterId
            : undefined,
        includeSynopsis:
          exportScope === "all" &&
          includeSynopsis &&
          Boolean(activeChat.storyConfig?.synopsis?.trim()),
      });
      setExportStatus({
        kind: "success",
        text:
          outcome.result === "shared"
            ? `Открыто меню «Поделиться»: ${outcome.fileName}`
            : `Файл сохранён: ${outcome.fileName}`,
      });
    } catch (err) {
      setExportStatus({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "Не удалось экспортировать документ.",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileSelected = useCallback(async (file: File | null) => {
    if (!file) return;
    setIsParsing(true);
    setImportError(null);
    setParsedDoc(null);
    setMergeIntoSingle(false);
    try {
      const parsed = await parseStoryImportFile(file);
      setParsedDoc(parsed);
      setNewStoryTitle(parsed.title);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Не удалось прочитать файл."
      );
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }, []);

  const effectiveChapters = useMemo(() => {
    if (!parsedDoc) return [];
    if (mergeIntoSingle && parsedDoc.chapters.length > 1) {
      return [mergeChaptersIntoSingle(parsedDoc.chapters, parsedDoc.title)];
    }
    return parsedDoc.chapters;
  }, [parsedDoc, mergeIntoSingle]);

  const handleConfirmImport = async () => {
    if (!parsedDoc || effectiveChapters.length === 0 || isImporting) return;
    setIsImporting(true);
    setImportError(null);
    try {
      if (destination === "new_story" || !canUseActiveStory) {
        const prepared = effectiveChapters.map((ch) => {
          const doc = buildChapterDocFromParagraphs(ch.paragraphs);
          return {
            title: ch.title,
            documentJson: doc.documentJson,
            documentText: doc.documentText,
          };
        });
        const newId = await importStoryAsNew(
          newStoryTitle.trim() || parsedDoc.title,
          prepared
        );
        onImportedNewStory?.(newId);
        onClose();
        return;
      }

      if (destination === "new_chapters") {
        const prepared = effectiveChapters.map((ch) => {
          const doc = buildChapterDocFromParagraphs(ch.paragraphs);
          return {
            title: ch.title,
            documentJson: doc.documentJson,
            documentText: doc.documentText,
          };
        });
        await appendChaptersToActiveStory(prepared);
        onClose();
        return;
      }

      if (destination === "current_chapter") {
        const targetId = targetChapterId || defaultChapterId;
        if (!targetId || !onInsertIntoChapter) {
          throw new Error("Не выбрана целевая глава для вставки.");
        }
        const merged =
          effectiveChapters.length > 1
            ? mergeChaptersIntoSingle(effectiveChapters)
            : effectiveChapters[0];
        const built = buildChapterDocFromParagraphs(merged.paragraphs);
        await onInsertIntoChapter(targetId, merged.paragraphs, built.contentNodes);
        onClose();
      }
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Ошибка при импорте документа."
      );
    } finally {
      setIsImporting(false);
    }
  };

  const hasSynopsis = Boolean(activeChat?.storyConfig?.synopsis?.trim());
  const selectedFormatMeta =
    FORMAT_OPTIONS.find((f) => f.id === exportFormat) ?? FORMAT_OPTIONS[0];

  // Native Mobile Bottom Sheet for Story Document I/O (Screen 9 in fatum-ui-new-14.html)
  if (isCompact) {
    return (
      <MobileBottomSheet
        isOpen={isOpen}
        onClose={() => {
          if (!isExporting && !isImporting) onClose();
        }}
        ariaLabel="Документ Истории"
        backPriority={105}
      >
        <div className="px-4 pt-1 pb-4 flex flex-col gap-4 max-h-[82dvh] overflow-y-auto overflow-x-hidden">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[20px] leading-[26px] font-semibold text-primary truncate">
                {newStoryOnly
                  ? "Импорт Истории из файла"
                  : "Документ Истории"}
              </h2>
              <p className="text-[13px] text-secondary mt-0.5 truncate">
                TXT · Markdown · Word (.docx) · PDF
              </p>
            </div>
            <button
              type="button"
              disabled={isExporting || isImporting}
              onClick={onClose}
              aria-label="Закрыть"
              className="w-10 h-10 rounded-full bg-elevated text-secondary active:text-primary flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
            >
              <CloseIcon className="w-5 h-5" strokeWidth={1.8} />
            </button>
          </div>

          {/* Export / Import tabs */}
          {!newStoryOnly && canUseActiveStory && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-[14px] bg-canvas border border-hairline shrink-0">
              {(
                [
                  { value: "export", label: "Экспорт" },
                  { value: "import", label: "Импорт" },
                ] as const
              ).map((item) => {
                const active = tab === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => {
                      setTab(item.value);
                      setExportStatus(null);
                      setImportError(null);
                    }}
                    className={[
                      "h-[38px] rounded-[10px] text-[14px] font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-divider text-primary"
                        : "text-secondary",
                    ].join(" ")}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {tab === "export" && canUseActiveStory ? (
            <>
              {/* 2x2 Format Grid */}
              <div className="space-y-2">
                <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary">
                  Формат файла
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {FORMAT_OPTIONS.map((fmt) => {
                    const Icon = fmt.icon;
                    const selected = exportFormat === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => {
                          setExportFormat(fmt.id);
                          setExportStatus(null);
                        }}
                        className={[
                          "text-left p-3.5 rounded-[16px] border transition-colors cursor-pointer flex flex-col gap-1.5",
                          selected
                            ? "bg-accent-surface border-accent text-primary"
                            : "bg-elevated border-hairline text-primary",
                        ].join(" ")}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Icon
                            className={[
                              "w-5 h-5",
                              selected ? "text-accent" : "text-secondary",
                            ].join(" ")}
                            strokeWidth={1.8}
                          />
                          <span className="text-[12px] font-mono text-secondary">
                            {fmt.ext}
                          </span>
                        </div>
                        <div className="text-[15px] font-semibold">
                          {fmt.label}
                        </div>
                        <div className="text-[12px] leading-[1.3] text-secondary">
                          {fmt.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scope */}
              <div className="space-y-2">
                <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary">
                  Что экспортировать
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-recessed border border-hairline">
                  {(
                    [
                      {
                        value: "all",
                        label: `Вся история (${sortedScenes.length} гл.)`,
                      },
                      { value: "chapter", label: "Текущая глава" },
                    ] as const
                  ).map((opt) => {
                    const active = exportScope === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setExportScope(opt.value);
                          setExportStatus(null);
                        }}
                        className={[
                          "h-[38px] px-2 rounded-[9px] text-[13.5px] font-medium truncate cursor-pointer",
                          active
                            ? "bg-divider text-primary"
                            : "text-secondary",
                        ].join(" ")}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {exportScope === "chapter" && sortedScenes.length > 1 && (
                  <select
                    value={exportChapterId || defaultChapterId}
                    onChange={(e) => setExportChapterId(e.target.value)}
                    aria-label="Выберите главу для экспорта"
                    className="w-full h-[48px] px-3.5 rounded-[14px] bg-elevated border border-hairline focus:border-accent text-[15px] text-primary focus:outline-none"
                  >
                    {sortedScenes.map((s) => (
                      <option key={s.id} value={s.id}>
                        Глава {s.orderIndex}. {s.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Include Synopsis */}
              {exportScope === "all" && hasSynopsis && (
                <div className="rounded-[16px] bg-elevated border border-hairline px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium text-primary">
                      Включить синопсис
                    </div>
                    <div className="text-[12.5px] text-secondary mt-0.5">
                      Добавит завязку в начало документа
                    </div>
                  </div>
                  <MobileSwitch
                    checked={includeSynopsis}
                    onChange={setIncludeSynopsis}
                    ariaLabel="Включить синопсис в экспорт"
                  />
                </div>
              )}

              {exportStatus && (
                <div
                  className={[
                    "rounded-[14px] border px-3.5 py-3 text-[13px] flex items-start gap-2.5",
                    exportStatus.kind === "success"
                      ? "bg-accent-subtle border-accent/35 text-primary"
                      : "bg-danger-subtle border-danger/35 text-danger",
                  ].join(" ")}
                >
                  {exportStatus.kind === "success" ? (
                    <CheckCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span className="[overflow-wrap:anywhere]">
                    {exportStatus.text}
                  </span>
                </div>
              )}

              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleExport()}
                className="w-full h-[52px] rounded-[26px] bg-accent disabled:opacity-50 text-on-accent text-[16px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer active:opacity-90 shrink-0"
              >
                {isExporting ? (
                  <LoaderIcon className="w-5 h-5 animate-spin" />
                ) : (
                  <ExportIcon className="w-5 h-5" strokeWidth={2} />
                )}
                <span>
                  {isExporting
                    ? "Подготовка…"
                    : `Экспортировать ${selectedFormatMeta.ext}`}
                </span>
              </button>
            </>
          ) : (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_STORY_DOCUMENT}
                onChange={(e) =>
                  void handleFileSelected(e.target.files?.[0] ?? null)
                }
                className="hidden"
              />

              {!parsedDoc ? (
                <button
                  type="button"
                  disabled={isParsing}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded-[18px] border border-dashed border-hairline bg-surface px-5 py-9 flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer active:bg-hover disabled:opacity-60"
                >
                  {isParsing ? (
                    <>
                      <LoaderIcon className="w-7 h-7 animate-spin text-accent" />
                      <div className="text-[15px] font-medium text-primary">
                        Чтение и разбор документа…
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="w-12 h-12 rounded-full bg-accent-subtle text-accent flex items-center justify-center">
                        <ImportIcon className="w-5 h-5" strokeWidth={1.9} />
                      </span>
                      <div className="text-[15.5px] font-semibold text-primary">
                        Выбрать файл с устройства
                      </div>
                      <div className="text-[13px] text-secondary">
                        Поддерживаются .txt, .md, .docx и текстовый .pdf
                      </div>
                    </>
                  )}
                </button>
              ) : (
                <div className="space-y-3.5">
                  <div className="rounded-[16px] bg-elevated border border-hairline p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-[6px] bg-accent-subtle text-accent text-[11px] font-mono uppercase">
                            {parsedDoc.format}
                          </span>
                          <span className="text-[14.5px] font-medium text-primary truncate">
                            {parsedDoc.fileName}
                          </span>
                        </div>
                        <div className="text-[12.5px] text-secondary mt-1">
                          {effectiveChapters.length} гл. ·{" "}
                          {formatWordCount(parsedDoc.totalWords)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isImporting}
                        onClick={() => fileInputRef.current?.click()}
                        className="h-8 px-3 rounded-full bg-divider text-[12.5px] text-primary shrink-0 cursor-pointer"
                      >
                        Другой
                      </button>
                    </div>

                    {parsedDoc.chapters.length > 1 && (
                      <div className="pt-1 flex items-center justify-between gap-3">
                        <span className="text-[14px] text-secondary">
                          Объединить в одну главу
                        </span>
                        <MobileSwitch
                          checked={mergeIntoSingle}
                          onChange={setMergeIntoSingle}
                          ariaLabel="Объединить импортированные главы"
                        />
                      </div>
                    )}
                  </div>

                  {canUseActiveStory && (
                    <div className="space-y-2">
                      <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary">
                        Куда импортировать
                      </div>
                      {(
                        [
                          {
                            id: "new_chapters",
                            title: "Добавить как новые главы",
                            sub: `В конец текущей Истории (${effectiveChapters.length} гл.)`,
                          },
                          {
                            id: "current_chapter",
                            title: "Вставить в текущую главу",
                            sub: "Допишет текст в конец выбранной главы",
                          },
                          {
                            id: "new_story",
                            title: "Создать новую Историю",
                            sub: "Отдельная рукопись с разбивкой на главы",
                          },
                        ] as const
                      ).map((opt) => {
                        const selected = destination === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setDestination(opt.id)}
                            className={[
                              "w-full text-left px-4 py-3 rounded-[14px] border cursor-pointer",
                              selected
                                ? "bg-accent-surface border-accent text-primary"
                                : "bg-elevated border-hairline text-primary",
                            ].join(" ")}
                          >
                            <div className="text-[14.5px] font-medium">
                              {opt.title}
                            </div>
                            <div className="text-[12.5px] text-secondary mt-0.5">
                              {opt.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {(destination === "new_story" || !canUseActiveStory) && (
                    <div className="space-y-1.5">
                      <label className="text-[13px] text-secondary block">
                        Название новой Истории
                      </label>
                      <input
                        type="text"
                        value={newStoryTitle}
                        onChange={(e) => setNewStoryTitle(e.target.value)}
                        placeholder="Название рукописи…"
                        className="w-full h-[48px] px-4 rounded-[14px] bg-input border border-hairline focus:border-accent text-[16px] text-primary focus:outline-none"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={
                      !parsedDoc ||
                      isParsing ||
                      isImporting ||
                      ((destination === "new_story" || !canUseActiveStory) &&
                        !newStoryTitle.trim())
                    }
                    onClick={() => void handleConfirmImport()}
                    className="w-full h-[52px] rounded-[26px] bg-accent disabled:opacity-45 text-on-accent text-[16px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
                  >
                    {isImporting ? (
                      <LoaderIcon className="w-5 h-5 animate-spin" />
                    ) : (
                      <ImportIcon className="w-5 h-5" strokeWidth={2} />
                    )}
                    <span>{isImporting ? "Импорт…" : "Импортировать"}</span>
                  </button>
                </div>
              )}

              {importError && (
                <div
                  role="alert"
                  className="rounded-[14px] border border-danger/35 bg-danger-subtle px-3.5 py-3 text-[13px] text-danger flex items-start gap-2"
                >
                  <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="[overflow-wrap:anywhere]">{importError}</span>
                </div>
              )}
            </>
          )}
        </div>
      </MobileBottomSheet>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="story-io-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          onClick={() => {
            if (!isExporting && !isImporting) onClose();
          }}
          className="fixed inset-0 z-50 bg-backdrop backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            ref={dialogRef}
            key="story-io-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={SPRING_POP}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="story-io-dialog-title"
            className="story-studio w-full max-w-[540px] max-h-[88dvh] rounded-[14px] bg-story-surface border border-story-border text-story-ink shadow-[var(--shadow-modal)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-story-border flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id="story-io-dialog-title"
                  className="text-[15px] font-semibold text-story-ink truncate"
                >
                  {newStoryOnly
                    ? "Импорт Истории из файла"
                    : "Документ Истории"}
                </h2>
                <p className="text-[11.5px] text-story-ink-muted truncate">
                  TXT · Markdown · Word (.docx) · PDF
                </p>
              </div>
              <button
                type="button"
                disabled={isExporting || isImporting}
                onClick={onClose}
                aria-label="Закрыть"
                className="w-8 h-8 rounded-[var(--radius-sm)] text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            {!newStoryOnly && canUseActiveStory && (
              <div className="px-4 sm:px-5 pt-3.5 shrink-0">
                <SegmentedControl<StoryIoTab>
                  ariaLabel="Действие с документом"
                  value={tab}
                  options={[
                    { value: "export", label: "Экспорт" },
                    { value: "import", label: "Импорт" },
                  ]}
                  onChange={(next) => {
                    setTab(next);
                    setExportStatus(null);
                    setImportError(null);
                  }}
                />
              </div>
            )}

            {/* Body */}
            <div className="px-4 sm:px-5 py-4 overflow-y-auto space-y-4 flex-1 min-h-0">
              {tab === "export" && canUseActiveStory ? (
                <>
                  {/* Format cards */}
                  <div className="space-y-2">
                    <div className="text-[12px] font-medium text-story-ink-muted">
                      Формат файла
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {FORMAT_OPTIONS.map((fmt) => {
                        const Icon = fmt.icon;
                        const selected = exportFormat === fmt.id;
                        return (
                          <button
                            key={fmt.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setExportFormat(fmt.id);
                              setExportStatus(null);
                            }}
                            className={[
                              "text-left p-2.5 sm:p-3 rounded-[var(--radius-md)] border transition-colors cursor-pointer flex items-start gap-2.5",
                              selected
                                ? "bg-accent-subtle border-accent/55 text-story-ink"
                                : "bg-story-desk border-story-border text-story-ink/90 hover:border-[var(--control-border-off-hover)] hover:bg-story-surface-hover",
                            ].join(" ")}
                          >
                            <Icon
                              className={[
                                "w-4 h-4 mt-0.5 shrink-0",
                                selected ? "text-accent" : "text-story-ink-muted",
                              ].join(" ")}
                              strokeWidth={1.7}
                            />
                            <div className="min-w-0">
                              <div className="text-[13px] font-medium flex items-center gap-1.5">
                                <span>{fmt.label}</span>
                                <span className="text-[11px] font-mono text-story-ink-muted">
                                  {fmt.ext}
                                </span>
                              </div>
                              <div className="text-[11px] text-story-ink-muted mt-0.5 leading-snug">
                                {fmt.hint}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Scope selector */}
                  <div className="space-y-2">
                    <div className="text-[12px] font-medium text-story-ink-muted">
                      Что экспортировать
                    </div>
                    <SegmentedControl<StoryExportScope>
                      ariaLabel="Объём экспорта"
                      value={exportScope}
                      options={[
                        {
                          value: "all",
                          label: `Вся история (${sortedScenes.length} гл.)`,
                        },
                        { value: "chapter", label: "Одна глава" },
                      ]}
                      onChange={(next) => {
                        setExportScope(next);
                        setExportStatus(null);
                      }}
                    />

                    {exportScope === "chapter" && (
                      <div className="space-y-1">
                        <label
                          htmlFor="story-io-export-chapter"
                          className="text-[11.5px] text-story-ink-muted block"
                        >
                          Глава для экспорта
                        </label>
                        <select
                          id="story-io-export-chapter"
                          value={exportChapterId || defaultChapterId}
                          onChange={(e) => setExportChapterId(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-[var(--radius-sm)] bg-story-desk border border-story-border focus:border-accent text-[13px] text-story-ink focus:outline-none"
                        >
                          {sortedScenes.map((s) => (
                            <option key={s.id} value={s.id}>
                              Глава {s.orderIndex}. {s.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Synopsis option */}
                  {exportScope === "all" && hasSynopsis && (
                    <div className="rounded-[var(--radius-md)] bg-story-desk border border-story-border px-3 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[12.5px] text-story-ink">
                          Включить синопсис
                        </div>
                        <div className="text-[11px] text-story-ink-muted">
                          Добавит краткое описание истории в начало документа
                        </div>
                      </div>
                      <Toggle
                        checked={includeSynopsis}
                        onChange={setIncludeSynopsis}
                        ariaLabel="Включить синопсис в экспорт"
                      />
                    </div>
                  )}

                  {/* Status banner */}
                  {exportStatus && (
                    <div
                      role="status"
                      className={[
                        "rounded-[var(--radius-md)] border px-3 py-2.5 text-[12px] flex items-start gap-2",
                        exportStatus.kind === "success"
                          ? "bg-accent-subtle border-accent/35 text-story-ink"
                          : "bg-danger-subtle border-danger/35 text-danger",
                      ].join(" ")}
                    >
                      {exportStatus.kind === "success" ? (
                        <CheckCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span className="[overflow-wrap:anywhere]">
                        {exportStatus.text}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* Hidden file input */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPT_STORY_DOCUMENT}
                    onChange={(e) =>
                      void handleFileSelected(e.target.files?.[0] ?? null)
                    }
                    className="hidden"
                  />

                  {!parsedDoc ? (
                    <button
                      type="button"
                      disabled={isParsing}
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragging(false);
                        const dropped = e.dataTransfer.files?.[0] ?? null;
                        void handleFileSelected(dropped);
                      }}
                      className={[
                        "w-full rounded-[var(--radius-md)] border border-dashed px-4 py-8 flex flex-col items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60",
                        isDragging
                          ? "bg-accent-subtle border-accent text-story-ink"
                          : "bg-story-desk border-story-border hover:border-accent/45 hover:bg-story-surface-hover text-story-ink",
                      ].join(" ")}
                    >
                      {isParsing ? (
                        <>
                          <LoaderIcon className="w-6 h-6 animate-spin text-accent" />
                          <div className="text-[13px] font-medium">
                            Чтение и разбор документа…
                          </div>
                          <div className="text-[11.5px] text-story-ink-muted">
                            Определяем главы и абзацы
                          </div>
                        </>
                      ) : (
                        <>
                          <ImportIcon
                            className="w-6 h-6 text-accent"
                            strokeWidth={1.6}
                          />
                          <div className="text-[13.5px] font-medium">
                            Выберите или перетащите файл
                          </div>
                          <div className="text-[11.5px] text-story-ink-muted text-center">
                            Поддерживаются{" "}
                            <span className="font-mono text-story-ink/85">
                              .txt
                            </span>
                            ,{" "}
                            <span className="font-mono text-story-ink/85">
                              .md
                            </span>
                            ,{" "}
                            <span className="font-mono text-story-ink/85">
                              .docx
                            </span>{" "}
                            и текстовый{" "}
                            <span className="font-mono text-story-ink/85">
                              .pdf
                            </span>
                          </div>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="space-y-3.5">
                      {/* Parsed file summary */}
                      <div className="rounded-[var(--radius-md)] bg-story-desk border border-story-border p-3 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[10.5px] font-mono uppercase">
                                {parsedDoc.format}
                              </span>
                              <span className="text-[13px] font-medium text-story-ink truncate">
                                {parsedDoc.fileName}
                              </span>
                            </div>
                            <div className="text-[11.5px] text-story-ink-muted mt-1">
                              {effectiveChapters.length} гл. ·{" "}
                              {formatWordCount(parsedDoc.totalWords)}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={isImporting}
                            onClick={() => fileInputRef.current?.click()}
                            className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-story-border bg-story-surface hover:bg-story-surface-hover text-[11.5px] text-story-ink-muted hover:text-story-ink shrink-0 transition-colors cursor-pointer"
                          >
                            Другой файл
                          </button>
                        </div>

                        {/* Chapters preview */}
                        <div className="max-h-32 overflow-y-auto rounded-[var(--radius-sm)] bg-story-rail border border-story-border divide-y divide-story-border">
                          {effectiveChapters.map((ch, idx) => (
                            <div
                              key={`${ch.title}-${idx}`}
                              className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[12px]"
                            >
                              <span className="text-story-ink/90 truncate">
                                {idx + 1}. {ch.title}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-story-ink-muted shrink-0">
                                {formatWordCount(ch.wordCount)}
                              </span>
                            </div>
                          ))}
                        </div>

                        {parsedDoc.chapters.length > 1 && (
                          <div className="pt-0.5 flex items-center justify-between gap-2">
                            <span className="text-[12px] text-story-ink-muted">
                              Объединить всё в одну главу
                            </span>
                            <Toggle
                              checked={mergeIntoSingle}
                              onChange={setMergeIntoSingle}
                              ariaLabel="Объединить импортированные главы в одну"
                            />
                          </div>
                        )}
                      </div>

                      {/* Destination selector */}
                      {canUseActiveStory && (
                        <div className="space-y-1.5">
                          <div className="text-[12px] font-medium text-story-ink-muted">
                            Куда импортировать
                          </div>
                          <div className="grid grid-cols-1 gap-1.5">
                            <button
                              type="button"
                              aria-pressed={destination === "new_chapters"}
                              onClick={() => setDestination("new_chapters")}
                              className={[
                                "text-left px-3 py-2 rounded-[var(--radius-sm)] border flex items-center gap-2.5 transition-colors cursor-pointer",
                                destination === "new_chapters"
                                  ? "bg-accent-subtle border-accent/55 text-story-ink"
                                  : "bg-story-desk border-story-border text-story-ink/90 hover:bg-story-surface-hover",
                              ].join(" ")}
                            >
                              <FolderPlusIcon
                                className={[
                                  "w-4 h-4 shrink-0",
                                  destination === "new_chapters"
                                    ? "text-accent"
                                    : "text-story-ink-muted",
                                ].join(" ")}
                                strokeWidth={1.6}
                              />
                              <div className="min-w-0">
                                <div className="text-[12.5px] font-medium">
                                  Добавить как новые главы
                                </div>
                                <div className="text-[11px] text-story-ink-muted">
                                  Добавит {effectiveChapters.length} гл. в конец
                                  текущей Истории
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              aria-pressed={destination === "current_chapter"}
                              onClick={() => setDestination("current_chapter")}
                              className={[
                                "text-left px-3 py-2 rounded-[var(--radius-sm)] border flex items-center gap-2.5 transition-colors cursor-pointer",
                                destination === "current_chapter"
                                  ? "bg-accent-subtle border-accent/55 text-story-ink"
                                  : "bg-story-desk border-story-border text-story-ink/90 hover:bg-story-surface-hover",
                              ].join(" ")}
                            >
                              <FileTextIcon
                                className={[
                                  "w-4 h-4 shrink-0",
                                  destination === "current_chapter"
                                    ? "text-accent"
                                    : "text-story-ink-muted",
                                ].join(" ")}
                                strokeWidth={1.6}
                              />
                              <div className="min-w-0">
                                <div className="text-[12.5px] font-medium">
                                  Вставить в текущую главу
                                </div>
                                <div className="text-[11px] text-story-ink-muted">
                                  Допишет весь текст в конец выбранной главы
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              aria-pressed={destination === "new_story"}
                              onClick={() => setDestination("new_story")}
                              className={[
                                "text-left px-3 py-2 rounded-[var(--radius-sm)] border flex items-center gap-2.5 transition-colors cursor-pointer",
                                destination === "new_story"
                                  ? "bg-accent-subtle border-accent/55 text-story-ink"
                                  : "bg-story-desk border-story-border text-story-ink/90 hover:bg-story-surface-hover",
                              ].join(" ")}
                            >
                              <FilePlusIcon
                                className={[
                                  "w-4 h-4 shrink-0",
                                  destination === "new_story"
                                    ? "text-accent"
                                    : "text-story-ink-muted",
                                ].join(" ")}
                                strokeWidth={1.6}
                              />
                              <div className="min-w-0">
                                <div className="text-[12.5px] font-medium">
                                  Создать новую Историю
                                </div>
                                <div className="text-[11px] text-story-ink-muted">
                                  Отдельная рукопись в списке с авторазбивкой на
                                  главы
                                </div>
                              </div>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Warning when inserting multi-chapter document into a single chapter */}
                      {canUseActiveStory &&
                        destination === "current_chapter" &&
                        effectiveChapters.length > 1 && (
                          <div
                            role="status"
                            className="rounded-[var(--radius-sm)] border border-accent/40 bg-accent-subtle px-3 py-2 text-[11.5px] text-story-ink flex items-start gap-2"
                          >
                            <AlertCircleIcon className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                            <span>
                              В файле найдено {effectiveChapters.length} гл. —
                              при вставке в одну главу они будут объединены и
                              добавлены в конец выбранной главы.
                            </span>
                          </div>
                        )}

                      {/* Target chapter select */}
                      {canUseActiveStory &&
                        destination === "current_chapter" &&
                        sortedScenes.length > 1 && (
                          <div className="space-y-1.5">
                            <label
                              htmlFor="story-io-target-chapter"
                              className="text-[11.5px] text-story-ink-muted block"
                            >
                              Целевая глава
                            </label>
                            <select
                              id="story-io-target-chapter"
                              value={targetChapterId || defaultChapterId}
                              onChange={(e) =>
                                setTargetChapterId(e.target.value)
                              }
                              className="w-full h-9 px-2.5 rounded-[var(--radius-sm)] bg-story-desk border border-story-border focus:border-accent text-[13px] text-story-ink focus:outline-none"
                            >
                              {sortedScenes.map((s) => (
                                <option key={s.id} value={s.id}>
                                  Глава {s.orderIndex}. {s.title}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                      {/* New story title input */}
                      {(destination === "new_story" || !canUseActiveStory) && (
                        <div className="space-y-1.5">
                          <label
                            htmlFor="import-new-story-title"
                            className="text-[11.5px] text-story-ink-muted block"
                          >
                            Название новой Истории
                          </label>
                          <TextInput
                            id="import-new-story-title"
                            value={newStoryTitle}
                            onChange={(e) => setNewStoryTitle(e.target.value)}
                            placeholder="Название рукописи…"
                            className="bg-story-desk border-story-border text-story-ink"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {importError && (
                    <div
                      role="alert"
                      className="rounded-[var(--radius-md)] border border-danger/35 bg-danger-subtle px-3 py-2.5 text-[12px] text-danger flex items-start gap-2"
                    >
                      <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="[overflow-wrap:anywhere]">
                        {importError}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 border-t border-story-border bg-story-rail flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                disabled={isExporting || isImporting}
                onClick={onClose}
                className="h-9 sm:h-8 px-3.5 rounded-[var(--radius-sm)] border border-story-border bg-story-desk hover:bg-story-surface-hover text-[12.5px] text-story-ink-muted hover:text-story-ink transition-colors cursor-pointer disabled:opacity-40"
              >
                Закрыть
              </button>

              {tab === "export" && canUseActiveStory ? (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleExport()}
                  className="h-9 sm:h-8 px-4 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-50 text-[12.5px] font-semibold text-on-accent inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isExporting ? (
                    <LoaderIcon className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ExportIcon className="w-3.5 h-3.5" strokeWidth={1.8} />
                  )}
                  <span>{isExporting ? "Подготовка…" : "Экспортировать"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    !parsedDoc ||
                    isParsing ||
                    isImporting ||
                    ((destination === "new_story" || !canUseActiveStory) &&
                      !newStoryTitle.trim())
                  }
                  onClick={() => void handleConfirmImport()}
                  className="h-9 sm:h-8 px-4 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-40 text-[12.5px] font-semibold text-on-accent inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isImporting ? (
                    <LoaderIcon className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImportIcon className="w-3.5 h-3.5" strokeWidth={1.8} />
                  )}
                  <span>{isImporting ? "Импорт…" : "Импортировать"}</span>
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}