import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ChevronRight, Feather, Sparkles, Upload, X } from "lucide-react";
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
import { AiImportModal, AiImportTriggerButton } from "../gm";
import { MobileHeader } from "../mobile/MobileHeader";
import { SegmentedControl, TextArea, TextInput } from "../ui";
import { StoryDocumentIoModal } from "./StoryDocumentIoModal";

interface CreateStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CreateStoryModal({ isOpen, onClose }: CreateStoryModalProps) {
  const isCompact = useCompactLayout();
  const { createStory, updateStoryConfig, applyAiImport } = useChat();

  const [title, setTitle] = useState("");
  const [firstChapterTitle, setFirstChapterTitle] = useState("Глава 1");
  const [storyConfig, setStoryConfig] = useState<StoryConfig>(
    createDefaultStoryConfig
  );
  const [openingPassage, setOpeningPassage] = useState("");
  const [showOpeningPassage, setShowOpeningPassage] = useState(false);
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
      setErrorMsg(null);
      setIsAiImportOpen(false);
      setIsFileImportOpen(false);
      setPendingAiImportPlan(null);
      setPendingPovName(null);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (isAiImportOpen || isFileImportOpen) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isAiImportOpen, isFileImportOpen, onClose]);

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
              className="fixed inset-0 z-50 bg-[#0A0A0A] flex flex-col overflow-hidden text-[#F2F2F2]"
            >
              <MobileHeader
                left={
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Назад"
                    className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 cursor-pointer"
                  >
                    <ArrowLeft className="w-6 h-6" strokeWidth={1.8} />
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
                    className="h-12 px-3 text-[#F07A62] text-[15px] font-medium inline-flex items-center gap-1.5 active:opacity-75 cursor-pointer shrink-0"
                  >
                    <Upload className="w-[17px] h-[17px]" strokeWidth={1.9} />
                    <span>Из файла</span>
                  </button>
                }
              />

              <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-6 flex flex-col gap-4.5">
                {/* Build via AI card */}
                <button
                  type="button"
                  onClick={() => setIsAiImportOpen(true)}
                  className="w-full min-w-0 p-4 rounded-[20px] border border-[#5A2A22] bg-[#1A100E] active:opacity-90 text-left flex items-center gap-3 cursor-pointer shrink-0"
                >
                  <span className="w-11 h-11 rounded-[14px] bg-[#2A1512] text-[#F07A62] flex items-center justify-center shrink-0">
                    <Sparkles className="w-[22px] h-[22px]" strokeWidth={1.8} />
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="text-[16px] leading-[20px] font-semibold text-[#F2F2F2]">
                      Собрать через ИИ
                    </span>
                    <span className="text-[13px] leading-[18px] text-[#B8B8BE]">
                      Импорт синопсиса, стиля и Кодекса
                    </span>
                  </span>
                  <ChevronRight
                    className="w-[18px] h-[18px] text-[#F07A62] shrink-0"
                    strokeWidth={2}
                  />
                </button>

                {pendingAiImportPlan && (
                  <div className="px-4 py-3 rounded-[16px] border border-[#284631] bg-[#111F16] flex items-center justify-between gap-2 text-[13px] text-[#8FD6A0] shrink-0">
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
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[#8FD6A0] active:bg-white/10 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" strokeWidth={1.8} />
                    </button>
                  </div>
                )}

                {/* Main fields */}
                <section className="flex flex-col gap-3.5 shrink-0">
                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-[#9A9AA0]">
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
                      className="w-full h-[52px] px-4 rounded-[16px] border border-[#2A2A2A] bg-[#161616] text-[16px] text-[#F2F2F2] placeholder:text-[#8E8E93] focus:border-[#DB5A42] focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-[#9A9AA0]">
                      Первая глава
                    </span>
                    <input
                      type="text"
                      value={firstChapterTitle}
                      onChange={(e) => setFirstChapterTitle(e.target.value)}
                      className="w-full h-[52px] px-4 rounded-[16px] border border-[#2A2A2A] bg-[#161616] text-[16px] text-[#F2F2F2] focus:border-[#DB5A42] focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-[#9A9AA0]">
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
                      className="w-full px-3.5 py-3 rounded-[16px] border border-[#2A2A2A] bg-[#161616] text-[15px] leading-[1.5] text-[#F2F2F2] placeholder:text-[#8E8E93] resize-none focus:border-[#DB5A42] focus:outline-none"
                    />
                  </label>
                </section>

                {/* Narrative Person & Tense */}
                <section className="rounded-[20px] bg-[#141414] px-4 py-3.5 flex flex-col gap-3.5 shrink-0">
                  <div className="flex flex-col gap-2">
                    <span className="text-[14px] font-medium text-[#9A9AA0]">
                      Лицо повествования
                    </span>
                    <div className="p-1 rounded-[12px] bg-[#0E0E0E] flex gap-1">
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
                                ? "bg-[#2E2E2E] text-[#F2F2F2] font-medium"
                                : "bg-transparent text-[#9A9AA0]",
                            ].join(" ")}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="h-[1px] bg-[#242424]" />

                  <div className="flex flex-col gap-2">
                    <span className="text-[14px] font-medium text-[#9A9AA0]">
                      Время повествования
                    </span>
                    <div className="p-1 rounded-[12px] bg-[#0E0E0E] flex gap-1">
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
                                ? "bg-[#2E2E2E] text-[#F2F2F2] font-medium"
                                : "bg-transparent text-[#9A9AA0]",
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
                    <h2 className="text-[14px] font-medium text-[#9A9AA0]">
                      Стилевой паспорт
                    </h2>
                    <span className="text-[12px] text-[#6E6E73]">
                      Можно изменить позже
                    </span>
                  </div>
                  <div className="rounded-[20px] bg-[#141414] p-4 flex flex-col gap-3.5">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[14px] font-medium text-[#D0D0D6]">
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
                        className="w-full px-3.5 py-3 rounded-[14px] border border-[#2A2A2A] bg-[#0E0E0E] text-[15px] leading-[1.5] text-[#F2F2F2] placeholder:text-[#6E6E73] resize-none focus:border-[#DB5A42] focus:outline-none"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[14px] font-medium text-[#D0D0D6]">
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
                        className="w-full px-3.5 py-3 rounded-[14px] border border-[#2A2A2A] bg-[#0E0E0E] text-[15px] leading-[1.5] text-[#F2F2F2] placeholder:text-[#6E6E73] resize-none focus:border-[#DB5A42] focus:outline-none"
                      />
                    </label>
                  </div>
                </section>

                {/* Opening passage accordion */}
                <section className="rounded-[20px] bg-[#141414] flex flex-col overflow-hidden shrink-0">
                  <button
                    type="button"
                    aria-expanded={showOpeningPassage}
                    onClick={() => setShowOpeningPassage((v) => !v)}
                    className="min-h-[68px] px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-[16px] font-semibold text-[#F2F2F2]">
                        Стартовый фрагмент главы
                      </span>
                      <span className="text-[13px] text-[#9A9AA0]">
                        Опционально · первый абзац текста
                      </span>
                    </span>
                    <span className="text-[13px] font-medium text-[#F07A62] shrink-0">
                      {showOpeningPassage ? "Скрыть" : "Добавить"}
                    </span>
                  </button>

                  {showOpeningPassage && (
                    <div className="px-4 pb-4 pt-2 border-t border-[#242424]">
                      <textarea
                        rows={4}
                        placeholder="Начните первую главу вручную или оставьте пустым…"
                        value={openingPassage}
                        onChange={(e) => setOpeningPassage(e.target.value)}
                        className="w-full px-3.5 py-3 rounded-[14px] border border-[#2A2A2A] bg-[#0E0E0E] text-[15px] leading-[1.5] text-[#F2F2F2] placeholder:text-[#6E6E73] resize-none focus:border-[#DB5A42] focus:outline-none"
                      />
                    </div>
                  )}
                </section>

                {errorMsg && (
                  <p className="px-1 text-[13px] text-[#F07A62]">{errorMsg}</p>
                )}
              </main>

              <footer className="shrink-0 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-[#1F1F1F] bg-[#0A0A0A]">
                <button
                  type="button"
                  disabled={!canCreate}
                  onClick={() => void handleSubmit()}
                  className={[
                    "w-full h-[52px] rounded-[26px] text-[16px] font-semibold transition-colors cursor-pointer disabled:cursor-default",
                    canCreate
                      ? "bg-[#DB5A42] active:opacity-90 text-white"
                      : "bg-[#1C1C1C] text-[#8E8E93]",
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

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-story-title"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={FADE_CRISP}
            className="fixed inset-0 z-50 bg-[rgba(0,0,0,0.72)] flex items-center justify-center p-0 md:p-4"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.965, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.975, y: 4 }}
              transition={SPRING_POP}
              className="w-full h-full max-w-none max-h-none rounded-none border-0 md:w-[700px] md:h-auto md:max-w-[92vw] md:max-h-[88vh] md:rounded-[var(--radius-lg)] md:border md:border-hairline bg-canvas overflow-hidden flex flex-col"
            >
              <header className="px-4 sm:px-5 py-3.5 border-b border-hairline bg-recessed flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 shrink-0">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Feather className="w-4 h-4 text-accent shrink-0 mt-0.5" strokeWidth={1.6} />
                    <div className="min-w-0">
                      <h2
                        id="create-story-title"
                        className="text-[14.5px] font-medium text-primary truncate"
                      >
                        Новая История
                      </h2>
                      <p className="text-[11.5px] text-muted leading-snug">
                        Соавторство прозы со Стилевым паспортом, главами и Кодексом
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Закрыть"
                    className="sm:hidden w-8 h-8 -mr-1 -mt-0.5 rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" strokeWidth={1.6} />
                  </button>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsFileImportOpen(true)}
                    title="Создать Историю из файла TXT, Markdown, Word (.docx) или PDF"
                    className="h-8 sm:h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:bg-elevated text-[11.5px] text-muted hover:text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                    <span>Из файла</span>
                  </button>
                  <AiImportTriggerButton
                    compact
                    onClick={() => setIsAiImportOpen(true)}
                  />
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Закрыть"
                    className="hidden sm:flex w-7 h-7 rounded-[var(--radius-sm)] items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
                  >
                    <X className="w-4 h-4" strokeWidth={1.6} />
                  </button>
                </div>
              </header>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="block text-[11.5px] text-muted">
                      Название Истории *
                    </span>
                    <TextInput
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Например, Пепел на причале"
                      autoFocus
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[11.5px] text-muted">
                      Первая глава
                    </span>
                    <TextInput
                      value={firstChapterTitle}
                      onChange={(e) => setFirstChapterTitle(e.target.value)}
                      placeholder="Глава 1"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="block text-[11.5px] text-muted">
                    Завязка и синопсис мира
                  </span>
                  <TextArea
                    rows={3}
                    autoGrow
                    maxAutoHeight={200}
                    showTokenHint
                    value={storyConfig.synopsis}
                    onChange={(e) =>
                      setStoryConfig({
                        ...storyConfig,
                        synopsis: e.target.value,
                      })
                    }
                    placeholder="Кратко опишите мир, эпоху, центральный конфликт и исходную точку истории…"
                  />
                </label>

                {/* Base narrative parameters (Person & Tense) */}
                <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-3.5 grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="block text-[11.5px] text-muted">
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

                  <div className="space-y-1.5">
                    <span className="block text-[11.5px] text-muted">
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

                {/* Style Passport */}
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-medium uppercase tracking-wider text-muted">
                      Стилевой паспорт
                    </span>
                    <span className="text-[11px] text-muted">
                      Можно изменить позже в инспекторе
                    </span>
                  </div>

                  <label className="block space-y-1">
                    <span className="block text-[11.5px] text-muted">
                      Голос и правила стиля (темп, интонация, жанр, запрет штампов)
                    </span>
                    <TextArea
                      rows={3}
                      autoGrow
                      maxAutoHeight={220}
                      showTokenHint
                      value={storyConfig.stylePassport}
                      onChange={(e) =>
                        setStoryConfig({
                          ...storyConfig,
                          stylePassport: e.target.value,
                        })
                      }
                      placeholder="Например: плотная кинематографичная проза, сдержанные диалоги с подтекстом, внимание к запахам и свету; избегать канцелярита и мелодраматических штампов…"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="block text-[11.5px] text-muted">
                      Образец слога — 1–2 абзаца текста-эталона (опционально)
                    </span>
                    <TextArea
                      rows={3}
                      autoGrow
                      maxAutoHeight={220}
                      showTokenHint
                      value={storyConfig.styleSample}
                      onChange={(e) =>
                        setStoryConfig({
                          ...storyConfig,
                          styleSample: e.target.value,
                        })
                      }
                      placeholder="Вставьте 1–2 абзаца прозы, на ритм и звучание которых соавтор будет ориентироваться…"
                    />
                  </label>
                </div>

                {/* Collapsible optional opening passage */}
                <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowOpeningPassage((v) => !v)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-elevated/60 transition-colors duration-150 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <motion.span
                        animate={{ rotate: showOpeningPassage ? 90 : 0 }}
                        transition={SPRING_TAB}
                        className="inline-flex items-center justify-center"
                      >
                        <ChevronRight
                          className="w-3.5 h-3.5 text-muted"
                          strokeWidth={1.6}
                        />
                      </motion.span>
                      <span className="text-[12.5px] font-medium text-primary">
                        Стартовый фрагмент главы
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-muted">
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
                        <div className="p-3.5 pt-2 border-t border-hairline">
                          <TextArea
                            rows={3}
                            autoGrow
                            maxAutoHeight={200}
                            value={openingPassage}
                            onChange={(e) => setOpeningPassage(e.target.value)}
                            placeholder="Если у вас уже готов первый абзац книги — вставьте его сюда, иначе начните прямо в редакторе с первого наброска…"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {pendingAiImportPlan && (
                  <div className="rounded-[var(--radius-sm)] border border-accent/35 bg-accent-subtle/40 px-3 py-2 flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="text-primary min-w-0 break-words">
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
                      className="w-5 h-5 rounded-[4px] flex items-center justify-center text-muted hover:text-primary hover:bg-canvas/60 cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" strokeWidth={1.7} />
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <p className="text-[12px] text-accent">{errorMsg}</p>
                )}
              </div>

              <footer className="px-5 py-3 border-t border-hairline bg-recessed flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 px-3 rounded-[var(--radius-sm)] border border-hairline bg-elevated hover:bg-elevated/80 text-[12.5px] text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={() => void handleSubmit()}
                  className="h-8 px-4 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12.5px] font-medium text-primary transition-colors duration-150 cursor-pointer disabled:opacity-60"
                >
                  Создать Историю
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
