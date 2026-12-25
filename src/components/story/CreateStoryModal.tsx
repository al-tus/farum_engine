import { useCallback, useEffect, useRef, useState } from "react";
import {
  AiImportIcon,
  ArrowLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  ImportIcon,
  StoryIcon,
} from "../ui/Icons";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import type { AiImportPlan } from "../../lib/aiJsonParser";
import { useBackHandler } from "../../lib/backHandler";
import {
  FADE_CRISP,
  SPRING_COLLAPSE,
  SPRING_POP,
  SPRING_TAB,
} from "../../lib/motion";
import {
  createDefaultStoryConfig,
  type NarrativePerson,
  type NarrativeTense,
  type StoryConfig,
} from "../../types";
import { AiImportModal } from "../gm";
import { MobileHeader } from "../mobile/MobileHeader";
import { SegmentedControl } from "../ui";
import { StoryDocumentIoModal } from "./StoryDocumentIoModal";

interface CreateStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function CreateStoryModal({ isOpen, onClose }: CreateStoryModalProps) {
  const isCompact = useCompactLayout();
  const { createStory, updateStoryConfig, applyAiImport } = useChat();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState("");
  const [firstChapterTitle, setFirstChapterTitle] = useState("Глава 1");
  const [storyConfig, setStoryConfig] = useState<StoryConfig>(
    createDefaultStoryConfig
  );
  const [openingPassage, setOpeningPassage] = useState("");
  const [showOpeningPassage, setShowOpeningPassage] = useState(false);
  const [desktopTab, setDesktopTab] = useState<"main" | "style">("main");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isAiImportOpen, setIsAiImportOpen] = useState(false);
  const [isFileImportOpen, setIsFileImportOpen] = useState(false);
  const [pendingAiImportPlan, setPendingAiImportPlan] =
    useState<AiImportPlan | null>(null);
  const [pendingPovName, setPendingPovName] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setTitle("");
      setFirstChapterTitle("Глава 1");
      setStoryConfig(createDefaultStoryConfig());
      setOpeningPassage("");
      setShowOpeningPassage(false);
      setDesktopTab("main");
      setErrorMsg(null);
      setIsAiImportOpen(false);
      setIsFileImportOpen(false);
      setPendingAiImportPlan(null);
      setPendingPovName(null);
      return;
    }

    const previousFocus = document.activeElement as HTMLElement | null;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isAiImportOpen || isFileImportOpen) return;
      if (e.key === "Escape") {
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
      window.removeEventListener("keydown", onKeyDown);
      if (previousFocus && typeof previousFocus.focus === "function") {
        previousFocus.focus();
      }
    };
  }, [isOpen, isCompact, isAiImportOpen, isFileImportOpen, onClose]);

  const handleAiPlanConfirm = useCallback((plan: AiImportPlan) => {
    if (plan.story) {
      if (plan.story.title.trim()) {
        setTitle(plan.story.title.trim());
      }
      if (plan.story.firstChapterTitle.trim()) {
        setFirstChapterTitle(plan.story.firstChapterTitle.trim());
      }
      setStoryConfig((prev) => ({
        ...prev,
        synopsis: plan.story?.synopsis.trim()
          ? plan.story.synopsis
          : prev.synopsis,
        stylePassport: plan.story?.stylePassport.trim()
          ? plan.story.stylePassport
          : prev.stylePassport,
        styleSample: plan.story?.styleSample.trim()
          ? plan.story.styleSample
          : prev.styleSample,
        defaultPerson: plan.story?.defaultPerson ?? prev.defaultPerson,
        defaultTense: plan.story?.defaultTense ?? prev.defaultTense,
      }));
      if (plan.story.openingPassage.trim()) {
        setOpeningPassage(plan.story.openingPassage);
        setShowOpeningPassage(true);
      }
      setPendingPovName(plan.story.povCharacterName?.trim() || null);
    }

    const hasCodexOrWorldPayload =
      plan.entities.some((e) => e.included) ||
      plan.links.some((l) => l.included) ||
      Boolean(plan.worldState?.included);

    setPendingAiImportPlan(
      hasCodexOrWorldPayload ? { ...plan, campaign: null, story: null } : null
    );
    setErrorMsg(null);
  }, []);

  const handleSubmit = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg("Введите название Истории");
      if (!isCompact) {
        if (desktopTab !== "main") {
          setDesktopTab("main");
        }
        window.requestAnimationFrame(() => {
          titleInputRef.current?.focus();
        });
      }
      return;
    }

    setIsCreating(true);
    setErrorMsg(null);
    try {
      const createdChatId = await createStory(
        trimmedTitle,
        storyConfig,
        openingPassage.trim() || null,
        firstChapterTitle.trim() || "Глава 1"
      );

      if (pendingAiImportPlan && createdChatId) {
        const summary = await applyAiImport(
          createdChatId,
          pendingAiImportPlan,
          []
        );
        if (pendingPovName && summary.resolvedNameToId) {
          const matchedId =
            summary.resolvedNameToId[pendingPovName.trim().toLowerCase()];
          if (matchedId) {
            await updateStoryConfig(createdChatId, {
              ...storyConfig,
              defaultPovEntryId: matchedId,
            });
          }
        }
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCreating(false);
    }
  };

  useBackHandler(isOpen && !isAiImportOpen && !isFileImportOpen, onClose, 60);

  if (isCompact) {
    const canCreate = Boolean(title.trim()) && !isCreating;
    return (
      <>
        <AnimatePresence>
          {isOpen && (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-story-title"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE_CRISP}
              className="fixed inset-0 z-50 bg-canvas flex flex-col overflow-hidden text-primary"
            >
              <MobileHeader
                left={
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Назад"
                    className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
                  >
                    <ArrowLeftIcon className="w-6 h-6" strokeWidth={1.8} />
                  </button>
                }
                center={
                  <h1
                    id="create-story-title"
                    className="text-[20px] leading-[26px] font-semibold truncate"
                  >
                    Новая История
                  </h1>
                }
                right={
                  <button
                    type="button"
                    onClick={() => setIsFileImportOpen(true)}
                    className="h-12 px-3 text-accent text-[15px] font-medium inline-flex items-center gap-1.5 active:opacity-75 cursor-pointer shrink-0"
                  >
                    <ImportIcon className="w-[17px] h-[17px]" strokeWidth={1.9} />
                    <span>Из файла</span>
                  </button>
                }
              />

              <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-6 flex flex-col gap-4.5">
                {/* Build via AI card */}
                <button
                  type="button"
                  onClick={() => setIsAiImportOpen(true)}
                  className="w-full min-w-0 p-4 rounded-[20px] border border-accent/40 bg-accent-surface active:opacity-90 text-left flex items-center gap-3 cursor-pointer shrink-0"
                >
                  <span className="w-11 h-11 rounded-[14px] bg-accent-subtle text-accent flex items-center justify-center shrink-0">
                    <AiImportIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="text-[16px] leading-[20px] font-semibold text-primary">
                      Собрать через ИИ
                    </span>
                    <span className="text-[13px] leading-[18px] text-secondary">
                      Импорт синопсиса, стиля и Кодекса
                    </span>
                  </span>
                  <ChevronRightIcon
                    className="w-[18px] h-[18px] text-accent shrink-0"
                    strokeWidth={2}
                  />
                </button>

                {pendingAiImportPlan && (
                  <div className="px-4 py-3 rounded-[16px] border border-success/35 bg-success-subtle flex items-center justify-between gap-2 text-[13px] text-success shrink-0">
                    <span className="min-w-0">
                      К импорту после создания:{" "}
                      {[
                        pendingAiImportPlan.entities.filter((e) => e.included)
                          .length > 0 &&
                          `${pendingAiImportPlan.entities.filter((e) => e.included).length} сущн.`,
                        pendingAiImportPlan.links.filter((l) => l.included)
                          .length > 0 &&
                          `${pendingAiImportPlan.links.filter((l) => l.included).length} связ.`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <button
                      type="button"
                      aria-label="Очистить отложенный импорт"
                      onClick={() => setPendingAiImportPlan(null)}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-success active:bg-hover cursor-pointer shrink-0"
                    >
                      <CloseIcon className="w-4 h-4" strokeWidth={1.8} />
                    </button>
                  </div>
                )}

                {/* Main fields */}
                <section className="flex flex-col gap-3.5 shrink-0">
                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-secondary">
                      Название Истории *
                    </span>
                    <input
                      type="text"
                      placeholder="Например, Пепел на причале"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        setErrorMsg(null);
                      }}
                      className="w-full h-[52px] px-4 rounded-[16px] border border-hairline bg-elevated text-[16px] text-primary placeholder:text-secondary focus:border-accent focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-secondary">
                      Первая глава
                    </span>
                    <input
                      type="text"
                      value={firstChapterTitle}
                      onChange={(e) => setFirstChapterTitle(e.target.value)}
                      className="w-full h-[52px] px-4 rounded-[16px] border border-hairline bg-elevated text-[16px] text-primary focus:border-accent focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-secondary">
                      Завязка и синопсис мира
                    </span>
                    <textarea
                      rows={3}
                      placeholder="Кратко опишите мир, эпоху, центральный конфликт и исходную точку…"
                      value={storyConfig.synopsis}
                      onChange={(e) =>
                        setStoryConfig({
                          ...storyConfig,
                          synopsis: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-3 rounded-[16px] border border-hairline bg-elevated text-[15px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent focus:outline-none"
                    />
                  </label>
                </section>

                {/* Narrative Person & Tense */}
                <section className="rounded-[20px] bg-surface px-4 py-3.5 flex flex-col gap-3.5 shrink-0">
                  <div className="flex flex-col gap-2">
                    <span className="text-[14px] font-medium text-secondary">
                      Лицо повествования
                    </span>
                    <div className="p-1 rounded-[12px] bg-input flex gap-1">
                      {(
                        [
                          { id: "third", label: "3-е лицо" },
                          { id: "first", label: "1-е лицо" },
                        ] as const
                      ).map((opt) => {
                        const active = storyConfig.defaultPerson === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setStoryConfig({
                                ...storyConfig,
                                defaultPerson: opt.id,
                              })
                            }
                            className={[
                              "flex-1 h-10 rounded-[9px] text-[14px] cursor-pointer transition-colors",
                              active
                                ? "bg-[var(--seg-pill-bg)] text-primary font-medium"
                                : "bg-transparent text-secondary",
                            ].join(" ")}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="h-[1px] bg-divider" />

                  <div className="flex flex-col gap-2">
                    <span className="text-[14px] font-medium text-secondary">
                      Время повествования
                    </span>
                    <div className="p-1 rounded-[12px] bg-input flex gap-1">
                      {(
                        [
                          { id: "past", label: "Прошедшее" },
                          { id: "present", label: "Настоящее" },
                        ] as const
                      ).map((opt) => {
                        const active = storyConfig.defaultTense === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setStoryConfig({
                                ...storyConfig,
                                defaultTense: opt.id,
                              })
                            }
                            className={[
                              "flex-1 h-10 rounded-[9px] text-[14px] cursor-pointer transition-colors",
                              active
                                ? "bg-[var(--seg-pill-bg)] text-primary font-medium"
                                : "bg-transparent text-secondary",
                            ].join(" ")}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Style passport */}
                <section className="flex flex-col gap-2.5 shrink-0">
                  <div className="px-1 flex items-baseline justify-between gap-2">
                    <h2 className="text-[14px] font-medium text-secondary">
                      Стилевой паспорт
                    </h2>
                    <span className="text-[12px] text-secondary">
                      Можно изменить позже
                    </span>
                  </div>
                  <div className="rounded-[20px] bg-surface p-4 flex flex-col gap-3.5">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[14px] font-medium text-primary/90">
                        Голос и правила стиля
                      </span>
                      <textarea
                        rows={4}
                        placeholder="Например: плотная кинематографичная проза, сдержанные диалоги с подтекстом, внимание к запахам и свету…"
                        value={storyConfig.stylePassport}
                        onChange={(e) =>
                          setStoryConfig({
                            ...storyConfig,
                            stylePassport: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-3 rounded-[14px] border border-hairline bg-input text-[15px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent focus:outline-none"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[14px] font-medium text-primary/90">
                        Образец слога (опционально)
                      </span>
                      <textarea
                        rows={3}
                        placeholder="Вставьте 1–2 абзаца прозы, на ритм и звучание которых соавтор будет ориентироваться…"
                        value={storyConfig.styleSample}
                        onChange={(e) =>
                          setStoryConfig({
                            ...storyConfig,
                            styleSample: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-3 rounded-[14px] border border-hairline bg-input text-[15px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent focus:outline-none"
                      />
                    </label>
                  </div>
                </section>

                {/* Opening passage accordion */}
                <section className="rounded-[20px] bg-surface flex flex-col overflow-hidden shrink-0">
                  <button
                    type="button"
                    aria-expanded={showOpeningPassage}
                    onClick={() => setShowOpeningPassage((v) => !v)}
                    className="min-h-[68px] px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-[16px] font-semibold text-primary">
                        Стартовый фрагмент главы
                      </span>
                      <span className="text-[13px] text-secondary">
                        Опционально · первый абзац текста
                      </span>
                    </span>
                    <span className="text-[13px] font-medium text-accent shrink-0">
                      {showOpeningPassage ? "Скрыть" : "Добавить"}
                    </span>
                  </button>

                  {showOpeningPassage && (
                    <div className="px-4 pb-4 pt-2 border-t border-hairline">
                      <textarea
                        rows={4}
                        placeholder="Начните первую главу вручную или оставьте пустым…"
                        value={openingPassage}
                        onChange={(e) => setOpeningPassage(e.target.value)}
                        className="w-full px-3.5 py-3 rounded-[14px] border border-hairline bg-input text-[15px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent focus:outline-none"
                      />
                    </div>
                  )}
                </section>

                {errorMsg && (
                  <p
                    role="alert"
                    className="rounded-[12px] border border-danger/35 bg-danger-subtle px-3.5 py-2.5 text-[13px] text-danger"
                  >
                    {errorMsg}
                  </p>
                )}
              </main>

              <footer className="shrink-0 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-hairline bg-canvas">
                <button
                  type="button"
                  disabled={!canCreate}
                  onClick={() => void handleSubmit()}
                  className={[
                    "w-full h-[52px] rounded-[26px] text-[16px] font-semibold transition-colors cursor-pointer disabled:cursor-default",
                    canCreate
                      ? "bg-accent active:opacity-90 text-on-accent"
                      : "bg-elevated text-secondary",
                  ].join(" ")}
                >
                  {isCreating ? "Создание…" : "Создать Историю"}
                </button>
              </footer>
            </motion.div>
          )}
        </AnimatePresence>

        <AiImportModal
          isOpen={isAiImportOpen}
          onClose={() => setIsAiImportOpen(false)}
          context="story_creation"
          existingEntries={[]}
          onConfirmPlan={handleAiPlanConfirm}
        />

        <StoryDocumentIoModal
          isOpen={isFileImportOpen}
          onClose={() => setIsFileImportOpen(false)}
          initialTab="import"
          newStoryOnly
          onImportedNewStory={() => {
            setIsFileImportOpen(false);
            onClose();
          }}
        />
      </>
    );
  }

  const synopsisTokens = Math.max(
    0,
    Math.ceil(storyConfig.synopsis.trim().length / 4)
  );
  const stylePassportTokens = Math.max(
    0,
    Math.ceil(storyConfig.stylePassport.trim().length / 4)
  );
  const styleSampleTokens = Math.max(
    0,
    Math.ceil(storyConfig.styleSample.trim().length / 4)
  );

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={FADE_CRISP}
            className="fixed inset-0 z-50 bg-backdrop backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-story-title"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.965, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.975, y: 4 }}
              transition={SPRING_POP}
              className="story-studio w-[680px] max-w-[92vw] max-h-[88vh] rounded-[14px] bg-story-surface border border-story-border text-story-ink shadow-[var(--shadow-modal)] overflow-hidden flex flex-col"
            >
              {/* Header */}
              <header className="px-[22px] py-[18px] border-b border-story-border flex items-center justify-between gap-3.5 shrink-0">
                <div className="flex items-center gap-[11px] min-w-0">
                  <div className="w-8 h-8 rounded-[8px] bg-accent-surface border border-accent/35 text-accent flex items-center justify-center shrink-0">
                    <StoryIcon className="w-4 h-4" strokeWidth={1.6} />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="create-story-title"
                      className="text-[15.5px] font-semibold text-story-ink leading-tight truncate"
                    >
                      Новая История
                    </h2>
                    <p className="text-[12px] text-story-ink-muted mt-px leading-snug truncate">
                      Соавторство прозы со Стилевым паспортом и Кодексом
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsFileImportOpen(true)}
                    title="Создать Историю из файла TXT, Markdown, Word (.docx) или PDF"
                    className="h-[30px] px-2.5 rounded-[8px] bg-story-desk border border-story-border hover:border-accent/45 text-[12px] text-story-ink-muted hover:text-story-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ImportIcon className="w-[14px] h-[14px]" strokeWidth={1.6} />
                    <span>Из файла</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAiImportOpen(true)}
                    title="Сгенерировать и импортировать Историю через внешнюю нейросеть"
                    className="h-[30px] px-2.5 rounded-[8px] bg-story-desk border border-story-border hover:border-accent/45 text-[12px] text-story-ink-muted hover:text-story-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <AiImportIcon className="w-[13px] h-[13px]" strokeWidth={1.6} />
                    <span>Через ИИ</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Закрыть"
                    className="w-7 h-7 rounded-[7px] flex items-center justify-center text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover transition-colors cursor-pointer shrink-0"
                  >
                    <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </button>
                </div>
              </header>

              {/* Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-[22px] pt-[18px] pb-5 flex flex-col gap-4">
                {/* 2-Tab Switcher */}
                <div className="flex items-center justify-between gap-3">
                  <SegmentedControl<"main" | "style">
                    ariaLabel="Разделы создания Истории"
                    accentActive
                    value={desktopTab}
                    options={[
                      { value: "main", label: "Основное" },
                      { value: "style", label: "Стилевой паспорт" },
                    ]}
                    onChange={setDesktopTab}
                  />
                  <span className="text-[11.5px] text-story-ink-muted truncate">
                    Стиль можно изменить позже в инспекторе
                  </span>
                </div>

                {desktopTab === "main" ? (
                  <>
                    <div className="grid grid-cols-[1.35fr_1fr] gap-3">
                      <label className="flex flex-col gap-1.5">
                        <span className="text-[11.5px] text-story-ink-muted">
                          Название Истории <span className="text-accent">*</span>
                        </span>
                        <input
                          ref={titleInputRef}
                          type="text"
                          value={title}
                          onChange={(e) => {
                            setTitle(e.target.value);
                            if (errorMsg) setErrorMsg(null);
                          }}
                          placeholder="Например, Пепел на причале"
                          autoFocus
                          aria-invalid={Boolean(errorMsg && !title.trim())}
                          className={[
                            "h-9 px-3 rounded-[8px] bg-story-desk border text-[13px] text-story-ink placeholder:text-story-ink-muted focus:outline-none transition-colors",
                            errorMsg && !title.trim()
                              ? "border-danger focus:border-danger"
                              : "border-accent/40 focus:border-accent",
                          ].join(" ")}
                        />
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className="text-[11.5px] text-story-ink-muted">
                          Первая глава
                        </span>
                        <input
                          type="text"
                          value={firstChapterTitle}
                          onChange={(e) => setFirstChapterTitle(e.target.value)}
                          placeholder="Глава 1"
                          className="h-9 px-3 rounded-[8px] bg-story-desk border border-story-border focus:border-accent/60 text-[13px] text-story-ink placeholder:text-story-ink-muted focus:outline-none transition-colors"
                        />
                      </label>
                    </div>

                    <label className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] text-story-ink-muted">
                          Завязка и синопсис мира
                        </span>
                        {synopsisTokens > 0 && (
                          <span className="text-[11px] font-mono tabular-nums text-story-ink-muted">
                            ~{synopsisTokens} ток.
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={4}
                        value={storyConfig.synopsis}
                        onChange={(e) =>
                          setStoryConfig({
                            ...storyConfig,
                            synopsis: e.target.value,
                          })
                        }
                        placeholder="Кратко опишите мир, эпоху, центральный конфликт и исходную точку истории…"
                        className="w-full min-h-[110px] px-3 py-[11px] rounded-[8px] bg-story-desk border border-story-border focus:border-accent/60 text-[13px] leading-[1.55] text-story-ink placeholder:text-story-ink-muted focus:outline-none resize-y transition-colors"
                      />
                    </label>

                    {/* POV & Tense Card */}
                    <div className="rounded-[12px] bg-story-rail border border-story-border px-4 py-3.5 grid grid-cols-2 gap-4">
                      <div className="flex flex-col gap-2">
                        <span className="text-[12px] text-story-ink-muted">
                          Лицо повествования
                        </span>
                        <SegmentedControl<NarrativePerson>
                          ariaLabel="Лицо повествования"
                          value={storyConfig.defaultPerson}
                          options={[
                            { value: "third", label: "3-е лицо" },
                            { value: "first", label: "1-е лицо" },
                          ]}
                          onChange={(val) =>
                            setStoryConfig({ ...storyConfig, defaultPerson: val })
                          }
                        />
                      </div>

                      <div className="flex flex-col gap-2">
                        <span className="text-[12px] text-story-ink-muted">
                          Время повествования
                        </span>
                        <SegmentedControl<NarrativeTense>
                          ariaLabel="Время повествования"
                          value={storyConfig.defaultTense}
                          options={[
                            { value: "past", label: "Прошедшее" },
                            { value: "present", label: "Настоящее" },
                          ]}
                          onChange={(val) =>
                            setStoryConfig({ ...storyConfig, defaultTense: val })
                          }
                        />
                      </div>
                    </div>

                    {/* Collapsible optional starter fragment */}
                    <div className="rounded-[12px] bg-story-rail border border-story-border overflow-hidden shrink-0">
                      <button
                        type="button"
                        aria-expanded={showOpeningPassage}
                        onClick={() => setShowOpeningPassage((v) => !v)}
                        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-story-surface-hover transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2 text-[13px] font-medium text-story-ink">
                          <motion.span
                            animate={{ rotate: showOpeningPassage ? 90 : 0 }}
                            transition={SPRING_TAB}
                            className="inline-flex items-center justify-center text-story-ink-muted"
                          >
                            <ChevronRightIcon
                              className="w-[13px] h-[13px]"
                              strokeWidth={1.7}
                            />
                          </motion.span>
                          <span>Стартовый фрагмент главы</span>
                        </div>
                        <span className="text-[11.5px] text-story-ink-muted">
                          {openingPassage.trim() ? "заполнен" : "опционально"}
                        </span>
                      </button>

                      <AnimatePresence initial={false}>
                        {showOpeningPassage && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={SPRING_COLLAPSE}
                            className="overflow-hidden"
                          >
                            <div className="px-4 pb-3.5 pt-2.5 border-t border-story-border">
                              <textarea
                                rows={4}
                                value={openingPassage}
                                onChange={(e) => setOpeningPassage(e.target.value)}
                                placeholder="Если у вас уже готов первый абзац книги — вставьте его сюда, иначе начните прямо в редакторе с первого наброска…"
                                className="w-full min-h-[96px] px-3 py-2.5 rounded-[8px] bg-story-desk border border-story-border focus:border-accent/60 text-[13px] leading-[1.55] text-story-ink placeholder:text-story-ink-muted focus:outline-none resize-y"
                              />
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col gap-4">
                    <label className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] text-story-ink-muted">
                          Голос и правила стиля (темп, интонация, жанр, запрет штампов)
                        </span>
                        {stylePassportTokens > 0 && (
                          <span className="text-[11px] font-mono tabular-nums text-story-ink-muted">
                            ~{stylePassportTokens} ток.
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={5}
                        value={storyConfig.stylePassport}
                        onChange={(e) =>
                          setStoryConfig({
                            ...storyConfig,
                            stylePassport: e.target.value,
                          })
                        }
                        placeholder="Например: плотная кинематографичная проза, сдержанные диалоги с подтекстом, внимание к запахам и свету; избегать канцелярита и мелодраматических штампов…"
                        className="w-full min-h-[126px] px-3 py-[11px] rounded-[8px] bg-story-desk border border-story-border focus:border-accent/60 text-[13px] leading-[1.55] text-story-ink placeholder:text-story-ink-muted focus:outline-none resize-y transition-colors"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] text-story-ink-muted">
                          Образец слога — 1–2 абзаца текста-эталона (опционально)
                        </span>
                        {styleSampleTokens > 0 && (
                          <span className="text-[11px] font-mono tabular-nums text-story-ink-muted">
                            ~{styleSampleTokens} ток.
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={5}
                        value={storyConfig.styleSample}
                        onChange={(e) =>
                          setStoryConfig({
                            ...storyConfig,
                            styleSample: e.target.value,
                          })
                        }
                        placeholder="Вставьте 1–2 абзаца прозы, на ритм и звучание которых соавтор будет ориентироваться…"
                        className="w-full min-h-[126px] px-3 py-[11px] rounded-[8px] bg-story-desk border border-story-border focus:border-accent/60 text-[13px] leading-[1.55] text-story-ink placeholder:text-story-ink-muted focus:outline-none resize-y transition-colors"
                      />
                    </label>
                  </div>
                )}

                {pendingAiImportPlan && (
                  <div className="rounded-[8px] border border-accent/35 bg-accent-surface px-3 py-2 flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="text-story-ink min-w-0 break-words">
                      К импорту в Кодекс после создания:{" "}
                      <span className="font-mono text-accent">
                        {[
                          pendingAiImportPlan.entities.filter((e) => e.included)
                            .length > 0 &&
                            `${pendingAiImportPlan.entities.filter((e) => e.included).length} сущн.`,
                          pendingAiImportPlan.links.filter((l) => l.included)
                            .length > 0 &&
                            `${pendingAiImportPlan.links.filter((l) => l.included).length} связ.`,
                          pendingAiImportPlan.worldState?.included && "локация/время",
                          pendingPovName && `POV: ${pendingPovName}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingAiImportPlan(null);
                        setPendingPovName(null);
                      }}
                      aria-label="Очистить отложенный импорт"
                      className="w-5 h-5 rounded-[5px] flex items-center justify-center text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover cursor-pointer shrink-0"
                    >
                      <CloseIcon className="w-3 h-3" strokeWidth={1.7} />
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <p
                    role="alert"
                    className="rounded-[var(--radius-sm)] border border-danger/35 bg-danger-subtle px-3 py-2 text-[12px] text-danger"
                  >
                    {errorMsg}
                  </p>
                )}
              </div>

              {/* Footer */}
              <footer className="px-[22px] py-3.5 border-t border-story-border bg-story-rail flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-[34px] px-3.5 rounded-[8px] bg-story-desk border border-story-border hover:bg-story-surface-hover text-[12.5px] text-story-ink-muted hover:text-story-ink transition-colors cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={() => void handleSubmit()}
                  className="h-[34px] px-4 rounded-[8px] bg-accent hover:bg-accent-hover text-on-accent text-[12.5px] font-semibold transition-colors cursor-pointer disabled:opacity-55"
                >
                  {isCreating ? "Создание…" : "Создать Историю"}
                </button>
              </footer>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AiImportModal
        isOpen={isAiImportOpen}
        onClose={() => setIsAiImportOpen(false)}
        context="story_creation"
        existingEntries={[]}
        onConfirmPlan={handleAiPlanConfirm}
      />

      <StoryDocumentIoModal
        isOpen={isFileImportOpen}
        onClose={() => setIsFileImportOpen(false)}
        initialTab="import"
        newStoryOnly
        onImportedNewStory={() => {
          setIsFileImportOpen(false);
          onClose();
        }}
      />
    </>
  );
}