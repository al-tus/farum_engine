import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  FileType2,
  FolderPlus,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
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
  icon: typeof FileText;
}> = [
  {
    id: "docx",
    label: "Word",
    ext: ".docx",
    hint: "Главы, курсив и жирный",
    icon: FileType2,
  },
  {
    id: "pdf",
    label: "PDF",
    ext: ".pdf",
    hint: "Книжная вёрстка A4",
    icon: BookOpen,
  },
  {
    id: "md",
    label: "Markdown",
    ext: ".md",
    hint: "Разметка и заголовки",
    icon: FileCode2,
  },
  {
    id: "txt",
    label: "Текст",
    ext: ".txt",
    hint: "Чистый UTF-8 текст",
    icon: FileText,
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isExporting && !isImporting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isExporting, isImporting, onClose]);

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
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            key="story-io-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={SPRING_POP}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Экспорт и импорт документа Истории"
            className="w-full max-w-[540px] max-h-[88dvh] rounded-[var(--radius-lg)] bg-canvas border border-hairline shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-primary truncate">
                  {newStoryOnly
                    ? "Импорт Истории из файла"
                    : "Документ Истории"}
                </h2>
                <p className="text-[11.5px] text-muted truncate">
                  TXT · Markdown · Word (.docx) · PDF
                </p>
              </div>
              <button
                type="button"
                disabled={isExporting || isImporting}
                onClick={onClose}
                aria-label="Закрыть"
                className="w-8 h-8 rounded-[var(--radius-sm)] text-muted hover:text-primary hover:bg-elevated inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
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
                    <div className="text-[11.5px] font-mono uppercase tracking-wider text-muted">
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
                            onClick={() => {
                              setExportFormat(fmt.id);
                              setExportStatus(null);
                            }}
                            className={[
                              "text-left p-2.5 sm:p-3 rounded-[var(--radius-md)] border transition-colors cursor-pointer flex items-start gap-2.5",
                              selected
                                ? "bg-accent-subtle border-accent/55 text-primary"
                                : "bg-recessed border-hairline text-primary/90 hover:border-white/20 hover:bg-elevated",
                            ].join(" ")}
                          >
                            <Icon
                              className={[
                                "w-4 h-4 mt-0.5 shrink-0",
                                selected ? "text-accent" : "text-muted",
                              ].join(" ")}
                              strokeWidth={1.7}
                            />
                            <div className="min-w-0">
                              <div className="text-[13px] font-medium flex items-center gap-1.5">
                                <span>{fmt.label}</span>
                                <span className="text-[11px] font-mono text-muted">
                                  {fmt.ext}
                                </span>
                              </div>
                              <div className="text-[11px] text-muted mt-0.5 leading-snug">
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
                    <div className="text-[11.5px] font-mono uppercase tracking-wider text-muted">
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
                      <select
                        value={exportChapterId || defaultChapterId}
                        onChange={(e) => setExportChapterId(e.target.value)}
                        aria-label="Выберите главу для экспорта"
                        className="w-full h-9 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent text-[13px] text-primary focus:outline-none"
                      >
                        {sortedScenes.map((s) => (
                          <option key={s.id} value={s.id}>
                            Глава {s.orderIndex}. {s.title}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Synopsis option */}
                  {exportScope === "all" && hasSynopsis && (
                    <div className="rounded-[var(--radius-md)] bg-recessed border border-hairline px-3 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[12.5px] text-primary">
                          Включить синопсис
                        </div>
                        <div className="text-[11px] text-muted">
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
                      className={[
                        "rounded-[var(--radius-md)] border px-3 py-2.5 text-[12px] flex items-start gap-2",
                        exportStatus.kind === "success"
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-red-500/10 border-red-500/30 text-red-300",
                      ].join(" ")}
                    >
                      {exportStatus.kind === "success" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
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
                          ? "bg-accent-subtle border-accent text-primary"
                          : "bg-recessed border-hairline hover:border-white/25 hover:bg-elevated text-primary",
                      ].join(" ")}
                    >
                      {isParsing ? (
                        <>
                          <Loader2 className="w-6 h-6 animate-spin text-accent" />
                          <div className="text-[13px] font-medium">
                            Чтение и разбор документа…
                          </div>
                          <div className="text-[11.5px] text-muted">
                            Определяем главы и абзацы
                          </div>
                        </>
                      ) : (
                        <>
                          <Upload
                            className="w-6 h-6 text-accent"
                            strokeWidth={1.6}
                          />
                          <div className="text-[13.5px] font-medium">
                            Выберите или перетащите файл
                          </div>
                          <div className="text-[11.5px] text-muted text-center">
                            Поддерживаются{" "}
                            <span className="font-mono text-primary/80">
                              .txt
                            </span>
                            ,{" "}
                            <span className="font-mono text-primary/80">
                              .md
                            </span>
                            ,{" "}
                            <span className="font-mono text-primary/80">
                              .docx
                            </span>{" "}
                            и текстовый{" "}
                            <span className="font-mono text-primary/80">
                              .pdf
                            </span>
                          </div>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="space-y-3.5">
                      {/* Parsed file summary */}
                      <div className="rounded-[var(--radius-md)] bg-recessed border border-hairline p-3 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[10.5px] font-mono uppercase">
                                {parsedDoc.format}
                              </span>
                              <span className="text-[13px] font-medium text-primary truncate">
                                {parsedDoc.fileName}
                              </span>
                            </div>
                            <div className="text-[11.5px] text-muted mt-1">
                              {effectiveChapters.length} гл. ·{" "}
                              {formatWordCount(parsedDoc.totalWords)}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={isImporting}
                            onClick={() => fileInputRef.current?.click()}
                            className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:bg-elevated text-[11.5px] text-muted hover:text-primary shrink-0 cursor-pointer"
                          >
                            Другой файл
                          </button>
                        </div>

                        {/* Chapters preview */}
                        <div className="max-h-32 overflow-y-auto rounded-[var(--radius-sm)] bg-canvas border border-hairline divide-y divide-hairline">
                          {effectiveChapters.map((ch, idx) => (
                            <div
                              key={`${ch.title}-${idx}`}
                              className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[12px]"
                            >
                              <span className="text-primary/90 truncate">
                                {idx + 1}. {ch.title}
                              </span>
                              <span className="text-[11px] font-mono text-muted shrink-0">
                                {formatWordCount(ch.wordCount)}
                              </span>
                            </div>
                          ))}
                        </div>

                        {parsedDoc.chapters.length > 1 && (
                          <div className="pt-0.5 flex items-center justify-between gap-2">
                            <span className="text-[12px] text-muted">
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
                          <div className="text-[11.5px] font-mono uppercase tracking-wider text-muted">
                            Куда импортировать
                          </div>
                          <div className="grid grid-cols-1 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDestination("new_chapters")}
                              className={[
                                "text-left px-3 py-2 rounded-[var(--radius-sm)] border flex items-center gap-2.5 transition-colors cursor-pointer",
                                destination === "new_chapters"
                                  ? "bg-accent-subtle border-accent/55 text-primary"
                                  : "bg-recessed border-hairline text-primary/90 hover:bg-elevated",
                              ].join(" ")}
                            >
                              <FolderPlus
                                className={[
                                  "w-4 h-4 shrink-0",
                                  destination === "new_chapters"
                                    ? "text-accent"
                                    : "text-muted",
                                ].join(" ")}
                                strokeWidth={1.6}
                              />
                              <div className="min-w-0">
                                <div className="text-[12.5px] font-medium">
                                  Добавить как новые главы
                                </div>
                                <div className="text-[11px] text-muted">
                                  Добавит {effectiveChapters.length} гл. в конец
                                  текущей Истории
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => setDestination("current_chapter")}
                              className={[
                                "text-left px-3 py-2 rounded-[var(--radius-sm)] border flex items-center gap-2.5 transition-colors cursor-pointer",
                                destination === "current_chapter"
                                  ? "bg-accent-subtle border-accent/55 text-primary"
                                  : "bg-recessed border-hairline text-primary/90 hover:bg-elevated",
                              ].join(" ")}
                            >
                              <FileText
                                className={[
                                  "w-4 h-4 shrink-0",
                                  destination === "current_chapter"
                                    ? "text-accent"
                                    : "text-muted",
                                ].join(" ")}
                                strokeWidth={1.6}
                              />
                              <div className="min-w-0">
                                <div className="text-[12.5px] font-medium">
                                  Вставить в текущую главу
                                </div>
                                <div className="text-[11px] text-muted">
                                  Допишет весь текст в конец выбранной главы
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => setDestination("new_story")}
                              className={[
                                "text-left px-3 py-2 rounded-[var(--radius-sm)] border flex items-center gap-2.5 transition-colors cursor-pointer",
                                destination === "new_story"
                                  ? "bg-accent-subtle border-accent/55 text-primary"
                                  : "bg-recessed border-hairline text-primary/90 hover:bg-elevated",
                              ].join(" ")}
                            >
                              <FilePlus2
                                className={[
                                  "w-4 h-4 shrink-0",
                                  destination === "new_story"
                                    ? "text-accent"
                                    : "text-muted",
                                ].join(" ")}
                                strokeWidth={1.6}
                              />
                              <div className="min-w-0">
                                <div className="text-[12.5px] font-medium">
                                  Создать новую Историю
                                </div>
                                <div className="text-[11px] text-muted">
                                  Отдельная рукопись в списке с авторазбивкой на
                                  главы
                                </div>
                              </div>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Target chapter select */}
                      {canUseActiveStory &&
                        destination === "current_chapter" &&
                        sortedScenes.length > 1 && (
                          <div className="space-y-1.5">
                            <div className="text-[11.5px] text-muted">
                              Целевая глава
                            </div>
                            <select
                              value={targetChapterId || defaultChapterId}
                              onChange={(e) =>
                                setTargetChapterId(e.target.value)
                              }
                              className="w-full h-9 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent text-[13px] text-primary focus:outline-none"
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
                            className="text-[11.5px] text-muted block"
                          >
                            Название новой Истории
                          </label>
                          <TextInput
                            id="import-new-story-title"
                            value={newStoryTitle}
                            onChange={(e) => setNewStoryTitle(e.target.value)}
                            placeholder="Название рукописи…"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {importError && (
                    <div className="rounded-[var(--radius-md)] border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-[12px] text-red-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="[overflow-wrap:anywhere]">
                        {importError}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 border-t border-hairline bg-recessed/60 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                disabled={isExporting || isImporting}
                onClick={onClose}
                className="h-9 sm:h-8 px-3.5 rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:bg-elevated text-[12.5px] text-muted hover:text-primary transition-colors cursor-pointer disabled:opacity-40"
              >
                Закрыть
              </button>

              {tab === "export" && canUseActiveStory ? (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleExport()}
                  className="h-9 sm:h-8 px-4 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-50 text-[12.5px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isExporting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" strokeWidth={1.8} />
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
                  className="h-9 sm:h-8 px-4 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-40 text-[12.5px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isImporting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" strokeWidth={1.8} />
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
