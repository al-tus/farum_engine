import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CodexIcon,
  PlusIcon,
  StoryIcon,
  UserPlusIcon,
} from "../ui/Icons";
import { useChat } from "../../context/ChatContext";
import { useAutoDismiss } from "../../hooks/useAutoDismiss";
import { SPRING_COLLAPSE } from "../../lib/motion";
import {
  createDefaultStoryConfig,
  createDefaultWorldState,
  type CodexEntryType,
  type NarrativePerson,
  type NarrativeTense,
  type StoryConfig,
  type WorldState,
} from "../../types";
import type { StoryInspectorTab } from "../story";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { MobileContextXRay } from "./MobileContextXRay";
import { MobileSwitch } from "./MobileSwitch";

interface MobileStoryInspectorSheetProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: StoryInspectorTab;
  onChangeTab: (tab: StoryInspectorTab) => void;
  onOpenCodex: (
    entryId?: string | null,
    createType?: CodexEntryType | null
  ) => void;
  onOpenGenerationSettings: () => void;
}

type MobileStoryTab = "style" | "chapter" | "xray";

const ENTRY_TYPE_RU: Record<string, string> = {
  npc: "Персонаж",
  location: "Локация",
  faction: "Фракция",
  lore: "Лор",
  item: "Предмет",
};

/**
 * Native mobile Story Passport & Chapters Bottom Sheet (Screens 4–6 in fatum-ui-new-14.html):
 * Tabs: Стиль | Глава | Контекст, plus Живой Кодекс button in header.
 */
export function MobileStoryInspectorSheet({
  isOpen,
  onClose,
  activeTab,
  onChangeTab,
  onOpenCodex,
  onOpenGenerationSettings,
}: MobileStoryInspectorSheetProps) {
  const {
    activeChat,
    scenes,
    codexEntries,
    worldState,
    updateStoryConfig,
    updateScene,
    updateWorldState,
    saveCodexEntry,
    toggleEntryActiveInScene,
  } = useChat();

  const effectiveTab: MobileStoryTab =
    activeTab === "chapter" || activeTab === "xray" ? activeTab : "style";

  const [styleDraft, setStyleDraft] = useState<StoryConfig>(
    createDefaultStoryConfig
  );
  const [styleSavedNotice, setStyleSavedNotice] = useState(false);
  useAutoDismiss(styleSavedNotice, setStyleSavedNotice, false, 1400);

  const [hudDraft, setHudDraft] = useState<WorldState>(createDefaultWorldState);
  const [hudSavedNotice, setHudSavedNotice] = useState(false);
  useAutoDismiss(hudSavedNotice, setHudSavedNotice, false, 1400);

  const [showQuickChar, setShowQuickChar] = useState(false);
  const [quickCharName, setQuickCharName] = useState("");
  const [quickCharRole, setQuickCharRole] = useState("");

  const [pickerMode, setPickerMode] = useState<
    null | "defaultPov" | "chapterPov" | "location" | "addChar"
  >(null);


  useEffect(() => {
    setStyleDraft(activeChat?.storyConfig ?? createDefaultStoryConfig());
  }, [activeChat?.id, activeChat?.storyConfig]);

  useEffect(() => {
    setHudDraft(worldState);
  }, [activeChat?.id, worldState]);

  const activeChapter = useMemo(() => {
    const sorted = [...scenes].sort((a, b) => a.orderIndex - b.orderIndex);
    const open = sorted.filter((s) => !s.isClosed);
    return open[open.length - 1] ?? sorted[sorted.length - 1] ?? null;
  }, [scenes]);

  const characters = useMemo(
    () => codexEntries.filter((e) => e.entryType === "npc"),
    [codexEntries]
  );

  const locations = useMemo(
    () => codexEntries.filter((e) => e.entryType === "location"),
    [codexEntries]
  );

  const activeCastEntries = useMemo(
    () =>
      codexEntries.filter(
        (e) =>
          e.isActiveInScene ||
          e.alwaysInclude ||
          (worldState.currentLocationId &&
            e.id === worldState.currentLocationId)
      ),
    [codexEntries, worldState.currentLocationId]
  );

  const inactiveCharacters = useMemo(
    () => characters.filter((e) => !e.isActiveInScene),
    [characters]
  );

  const defaultPovLabel = useMemo(() => {
    if (!styleDraft.defaultPovEntryId) return "Всезнающий рассказчик";
    return (
      characters.find((c) => c.id === styleDraft.defaultPovEntryId)?.name ??
      "Всезнающий рассказчик"
    );
  }, [styleDraft.defaultPovEntryId, characters]);

  // Backend normalizes "inherit" to null; accept both representations.
  const chapterPovMode: string | null | undefined = activeChapter?.povMode;
  const inheritsPov = !chapterPovMode || chapterPovMode === "inherit";

  const chapterPovLabel = useMemo(() => {
    if (!activeChapter) return "По умолчанию Истории";
    if (activeChapter.povMode === "omniscient") return "Всезнающий рассказчик";
    if (activeChapter.povEntryId) {
      const found = characters.find((c) => c.id === activeChapter.povEntryId);
      if (found) return found.name;
    }
    return "По умолчанию Истории";
  }, [activeChapter, characters]);

  const persistStyle = async (next: StoryConfig) => {
    if (!activeChat) return;
    setStyleDraft(next);
    await updateStoryConfig(activeChat.id, next);
    setStyleSavedNotice(true);
  };

  const persistHud = async (next: WorldState) => {
    setHudDraft(next);
    await updateWorldState(next);
    setHudSavedNotice(true);
  };

  const handleCreateQuickChar = async () => {
    const name = quickCharName.trim();
    if (!name || !activeChat) return;
    await saveCodexEntry({
      id: "",
      chatId: activeChat.id,
      entryType: "npc",
      name,
      aliases: [],
      staticTraits: {
        role: quickCharRole.trim() || undefined,
        facts: [],
      },
      dynamicState: {
        currentLocationId: worldState.currentLocationId,
        relationshipTone: "neutral",
        relationshipNote: "",
        lastEncounterSummary: "",
      },
      secretNotes: "",
      avatarPath: null,
      isActiveInScene: true,
      alwaysInclude: false,
      updatedByAi: false,
      createdAt: "",
      updatedAt: "",
    });
    setQuickCharName("");
    setQuickCharRole("");
    setShowQuickChar(false);
  };


  return (
    <>
      <MobileBottomSheet
        isOpen={isOpen}
        onClose={onClose}
        ariaLabel="Паспорт и главы"
        variant="tall"
        backPriority={70}
      >
        <div className="flex flex-col h-full min-h-0 w-full min-w-0 overflow-x-hidden">
          {/* Header */}
          <div className="px-4 pt-1 pb-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-[11px] bg-accent-subtle border border-accent/40 text-accent flex items-center justify-center shrink-0">
                <StoryIcon className="w-5 h-5" strokeWidth={1.8} />
              </span>
              <h2 className="text-[19px] leading-[24px] font-semibold text-primary truncate">
                Паспорт и главы
              </h2>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onOpenCodex()}
                aria-label="Живой Кодекс"
                className="w-11 h-11 rounded-[12px] flex items-center justify-center text-accent active:bg-hover cursor-pointer"
              >
                <CodexIcon className="w-[21px] h-[21px]" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть паспорт Истории"
                className="w-11 h-11 rounded-[12px] flex items-center justify-center text-secondary active:text-primary active:bg-hover cursor-pointer"
              >
                <CloseIcon className="w-6 h-6" strokeWidth={1.8} />
              </button>
            </div>
          </div>

          {/* 3-tab segmented switcher */}
          <div className="px-4 pb-3 shrink-0">
            <div
              role="tablist"
              aria-label="Разделы Паспорта Истории"
              className="grid grid-cols-3 gap-1 p-1 rounded-[14px] bg-canvas border border-hairline"
            >
              {(
                [
                  { id: "style", label: "Стиль" },
                  { id: "chapter", label: "Глава" },
                  { id: "xray", label: "Контекст" },
                ] as const
              ).map((tab) => {
                const active = effectiveTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeTab(tab.id)}
                    className={[
                      "h-11 rounded-[10px] text-[14px] font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-divider text-primary shadow-sm"
                        : "text-secondary active:text-primary",
                    ].join(" ")}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable tab body */}
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pb-[max(2rem,env(safe-area-inset-bottom,0px))] space-y-4">
            {/* TAB 1: СТИЛЬ */}
            {effectiveTab === "style" && (
              <>
                <section className="rounded-[20px] bg-elevated border border-hairline p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-accent">
                      Стилевой паспорт
                    </span>
                    {styleSavedNotice && (
                      <span className="text-[12px] text-success inline-flex items-center gap-1">
                        <CheckIcon className="w-3.5 h-3.5" strokeWidth={2.2} />
                        <span>Сохранено</span>
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[13px] text-secondary block">
                      Завязка и синопсис мира
                    </label>
                    <textarea
                      rows={3}
                      value={styleDraft.synopsis}
                      onChange={(e) =>
                        setStyleDraft({ ...styleDraft, synopsis: e.target.value })
                      }
                      onBlur={() => void persistStyle(styleDraft)}
                      placeholder="Сеттинг, конфликт и ключевые события…"
                      className="w-full rounded-[14px] bg-input border border-hairline focus:border-accent px-3.5 py-3 text-[16px] leading-[1.45] text-primary placeholder:text-secondary resize-y"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[13px] text-secondary block">
                      Голос и правила стиля
                    </label>
                    <textarea
                      rows={4}
                      value={styleDraft.stylePassport}
                      onChange={(e) =>
                        setStyleDraft({
                          ...styleDraft,
                          stylePassport: e.target.value,
                        })
                      }
                      onBlur={() => void persistStyle(styleDraft)}
                      placeholder="Темп, интонация, жанровые правила, запрет штампов…"
                      className="w-full rounded-[14px] bg-input border border-hairline focus:border-accent px-3.5 py-3 text-[16px] leading-[1.45] text-primary placeholder:text-secondary resize-y"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[13px] text-secondary block">
                      Образец слога
                    </label>
                    <textarea
                      rows={4}
                      value={styleDraft.styleSample}
                      onChange={(e) =>
                        setStyleDraft({
                          ...styleDraft,
                          styleSample: e.target.value,
                        })
                      }
                      onBlur={() => void persistStyle(styleDraft)}
                      placeholder="1–2 абзаца эталонной прозы как ориентир звучания…"
                      className="w-full rounded-[14px] bg-input border border-hairline focus:border-accent px-3.5 py-3 text-[16px] leading-[1.45] text-primary placeholder:text-secondary resize-y"
                    />
                  </div>
                </section>

                {/* Default Narration POV */}
                <section className="rounded-[20px] bg-elevated border border-hairline p-4 space-y-3.5">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary block">
                    Повествование по умолчанию
                  </span>

                  <div className="space-y-1.5">
                    <span className="text-[13px] text-secondary block">
                      Фокальный персонаж (POV)
                    </span>
                    <button
                      type="button"
                      onClick={() => setPickerMode("defaultPov")}
                      className="w-full h-[48px] px-3.5 rounded-[14px] bg-input border border-hairline flex items-center justify-between gap-2 text-left text-[15px] text-primary active:bg-hover cursor-pointer"
                    >
                      <span className="truncate">{defaultPovLabel}</span>
                      <ChevronDownIcon className="w-4 h-4 text-secondary shrink-0" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[13px] text-secondary block">
                      Лицо повествования
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-recessed border border-hairline">
                      {(
                        [
                          { value: "third", label: "3-е лицо" },
                          { value: "first", label: "1-е лицо" },
                        ] as { value: NarrativePerson; label: string }[]
                      ).map((opt) => {
                        const active = styleDraft.defaultPerson === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              void persistStyle({
                                ...styleDraft,
                                defaultPerson: opt.value,
                              })
                            }
                            className={[
                              "h-11 rounded-[9px] text-[14px] font-medium transition-colors cursor-pointer",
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
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[13px] text-secondary block">
                      Время повествования
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-recessed border border-hairline">
                      {(
                        [
                          { value: "past", label: "Прошедшее" },
                          { value: "present", label: "Настоящее" },
                        ] as { value: NarrativeTense; label: string }[]
                      ).map((opt) => {
                        const active = styleDraft.defaultTense === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              void persistStyle({
                                ...styleDraft,
                                defaultTense: opt.value,
                              })
                            }
                            className={[
                              "h-11 rounded-[9px] text-[14px] font-medium transition-colors cursor-pointer",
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
                  </div>
                </section>
              </>
            )}

            {/* TAB 2: ГЛАВА */}
            {effectiveTab === "chapter" && (
              <>
                <div className="px-1 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-secondary">
                      Текущая глава
                    </div>
                    <div className="text-[16px] font-semibold text-primary truncate mt-0.5">
                      {activeChapter
                        ? `Глава ${activeChapter.orderIndex} · ${activeChapter.title}`
                        : "Нет активной главы"}
                    </div>
                  </div>
                  {hudSavedNotice && (
                    <span className="text-[12px] text-success inline-flex items-center gap-1 shrink-0">
                      <CheckIcon className="w-3.5 h-3.5" strokeWidth={2.2} />
                      <span>Сохранено</span>
                    </span>
                  )}
                </div>

                {/* Chapter POV overrides */}
                {activeChapter && (
                  <section className="rounded-[20px] bg-elevated border border-hairline p-4 space-y-3.5">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary block">
                      Повествование этой главы
                    </span>

                    <div className="space-y-1.5">
                      <span className="text-[13px] text-secondary block">
                        Фокальный персонаж (POV)
                      </span>
                      <button
                        type="button"
                        onClick={() => setPickerMode("chapterPov")}
                        className="w-full h-[48px] px-3.5 rounded-[14px] bg-input border border-hairline flex items-center justify-between gap-2 text-left text-[15px] text-primary active:bg-hover cursor-pointer"
                      >
                        <span className="truncate">{chapterPovLabel}</span>
                        <ChevronDownIcon className="w-4 h-4 text-secondary shrink-0" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="space-y-1.5 min-w-0 block">
                        <span className="text-[13px] text-secondary block">
                          Лицо главы
                        </span>
                        <select
                          value={activeChapter.narrativePerson ?? "inherit"}
                          onChange={(e) =>
                            void updateScene(activeChapter.id, {
                              narrativePerson: e.target.value as
                                | NarrativePerson
                                | "inherit",
                            })
                          }
                          className="w-full h-[46px] px-3 rounded-[14px] bg-input border border-hairline focus:border-accent text-[15px] text-primary"
                        >
                          <option value="inherit">По умолч.</option>
                          <option value="third">3-е лицо</option>
                          <option value="first">1-е лицо</option>
                        </select>
                      </label>

                      <label className="space-y-1.5 min-w-0 block">
                        <span className="text-[13px] text-secondary block">
                          Время главы
                        </span>
                        <select
                          value={activeChapter.narrativeTense ?? "inherit"}
                          onChange={(e) =>
                            void updateScene(activeChapter.id, {
                              narrativeTense: e.target.value as
                                | NarrativeTense
                                | "inherit",
                            })
                          }
                          className="w-full h-[46px] px-3 rounded-[14px] bg-input border border-hairline focus:border-accent text-[15px] text-primary"
                        >
                          <option value="inherit">По умолч.</option>
                          <option value="past">Прошедшее</option>
                          <option value="present">Настоящее</option>
                        </select>
                      </label>
                    </div>
                  </section>
                )}

                {/* Location & Time */}
                <section className="rounded-[20px] bg-elevated border border-hairline p-4 space-y-3.5">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary block">
                    Место и время действия
                  </span>

                  <div className="space-y-1.5">
                    <label className="text-[13px] text-secondary block">
                      Локация главы
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={hudDraft.currentLocationName}
                        onChange={(e) =>
                          setHudDraft({
                            ...hudDraft,
                            currentLocationName: e.target.value,
                          })
                        }
                        onBlur={() => void persistHud(hudDraft)}
                        placeholder="Северный причал"
                        className="flex-1 min-w-0 h-[48px] px-3.5 rounded-[14px] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                      />
                      {locations.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPickerMode("location")}
                          className="h-[48px] px-3 rounded-[14px] bg-elevated border border-hairline text-[13.5px] font-medium text-accent inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <span>Кодекс</span>
                          <ChevronDownIcon className="w-4 h-4" strokeWidth={1.8} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1.5 min-w-0">
                      <label className="text-[13px] text-secondary block">
                        Время суток
                      </label>
                      <input
                        type="text"
                        value={hudDraft.timeOfDay}
                        onChange={(e) =>
                          setHudDraft({ ...hudDraft, timeOfDay: e.target.value })
                        }
                        onBlur={() => void persistHud(hudDraft)}
                        placeholder="Сумерки"
                        className="w-full h-[46px] px-3.5 rounded-[14px] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                      />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <label className="text-[13px] text-secondary block">
                        Дата / период
                      </label>
                      <input
                        type="text"
                        value={hudDraft.dateLabel}
                        onChange={(e) =>
                          setHudDraft({ ...hudDraft, dateLabel: e.target.value })
                        }
                        onBlur={() => void persistHud(hudDraft)}
                        placeholder="14 октября"
                        className="w-full h-[46px] px-3.5 rounded-[14px] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                      />
                    </div>
                  </div>
                </section>

                {/* Active Cast in Chapter */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary">
                      В главе ({activeCastEntries.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuickChar((v) => !v)}
                      className="touch-hit h-8 px-3 rounded-full bg-accent-surface border border-accent/40 text-accent text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserPlusIcon className="w-3.5 h-3.5" strokeWidth={1.9} />
                      <span>Персонаж</span>
                    </button>
                  </div>

                  <AnimatePresence initial={false}>
                    {showQuickChar && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={SPRING_COLLAPSE}
                        className="overflow-hidden"
                      >
                        <div className="rounded-[18px] bg-elevated border border-hairline p-3.5 space-y-2.5">
                          <input
                            type="text"
                            autoFocus
                            value={quickCharName}
                            onChange={(e) => setQuickCharName(e.target.value)}
                            placeholder="Имя персонажа…"
                            className="w-full h-[46px] px-3.5 rounded-[12px] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                          />
                          <input
                            type="text"
                            value={quickCharRole}
                            onChange={(e) => setQuickCharRole(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleCreateQuickChar();
                              }
                            }}
                            placeholder="Роль (опционально)…"
                            className="w-full h-[46px] px-3.5 rounded-[12px] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                          />
                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => setShowQuickChar(false)}
                              className="flex-1 h-11 rounded-[22px] border border-hairline text-[14px] text-primary cursor-pointer"
                            >
                              Отмена
                            </button>
                            <button
                              type="button"
                              disabled={!quickCharName.trim()}
                              onClick={() => void handleCreateQuickChar()}
                              className="flex-1 h-11 rounded-[22px] bg-accent disabled:opacity-45 text-[14px] font-semibold text-on-accent cursor-pointer"
                            >
                              Добавить
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {activeCastEntries.length === 0 ? (
                    <div className="rounded-[18px] bg-elevated border border-hairline px-4 py-6 text-center text-[14px] text-secondary">
                      Добавьте персонажей или локации в Кодекс, чтобы включить их в главу.
                    </div>
                  ) : (
                    <div className="rounded-[20px] bg-elevated border border-hairline overflow-hidden divide-y divide-divider">
                      {activeCastEntries.map((entry) => {
                        const typeLabel =
                          ENTRY_TYPE_RU[entry.entryType] ?? entry.entryType;
                        return (
                          <div
                            key={entry.id}
                            className="px-4 py-3 flex items-center justify-between gap-3"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenCodex(entry.id)}
                              className="flex-1 min-w-0 text-left cursor-pointer active:opacity-80"
                            >
                              <div className="text-[15.5px] font-medium text-primary truncate">
                                {entry.name}
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 text-[12px] text-secondary">
                                <span className="px-2 py-0.5 rounded-[6px] bg-divider text-secondary text-[11px] font-medium">
                                  {typeLabel}
                                </span>
                                {entry.alwaysInclude && (
                                  <span className="text-accent">Всегда</span>
                                )}
                              </div>
                            </button>
                            <MobileSwitch
                              checked={entry.isActiveInScene}
                              onChange={(checked) =>
                                void toggleEntryActiveInScene(entry.id, checked)
                              }
                              ariaLabel={`В главе: ${entry.name}`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {inactiveCharacters.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPickerMode("addChar")}
                      className="w-full h-[48px] px-4 rounded-[16px] bg-elevated border border-hairline text-[14.5px] font-medium text-accent flex items-center justify-between cursor-pointer active:bg-hover"
                    >
                      <span>
                        Ввести персонажа из Кодекса ({inactiveCharacters.length})
                      </span>
                      <ChevronDownIcon className="w-4 h-4" strokeWidth={1.8} />
                    </button>
                  )}
                </section>
              </>
            )}

            {/* TAB 3: КОНТЕКСТ (X-RAY) */}
            {effectiveTab === "xray" && (
              <MobileContextXRay
                onOpenGenerationSettings={() => {
                  onClose();
                  onOpenGenerationSettings();
                }}
              />
            )}
          </div>
        </div>
      </MobileBottomSheet>

      {/* Shared Picker Sub-Sheet (POV / Location / Add Character) */}
      <MobileBottomSheet
        isOpen={pickerMode !== null}
        onClose={() => setPickerMode(null)}
        ariaLabel="Выбор значения"
        backPriority={85}
        zIndexClass="z-[70]"
      >
        <div className="px-4 pt-1 pb-4 space-y-2 overflow-y-auto">
          {pickerMode === "defaultPov" && (
            <>
              <h3 className="px-1 pb-1 text-[18px] font-semibold text-primary">
                POV по умолчанию
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPickerMode(null);
                  void persistStyle({ ...styleDraft, defaultPovEntryId: null });
                }}
                className={[
                  "w-full min-h-[52px] px-4 rounded-[14px] border flex items-center justify-between text-left text-[15px] cursor-pointer",
                  !styleDraft.defaultPovEntryId
                    ? "bg-accent-surface border-accent text-primary"
                    : "bg-surface border-hairline text-primary",
                ].join(" ")}
              >
                <span>Всезнающий рассказчик</span>
                {!styleDraft.defaultPovEntryId && (
                  <CheckIcon className="w-4 h-4 text-accent" />
                )}
              </button>
              {characters.map((ch) => {
                const selected = styleDraft.defaultPovEntryId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setPickerMode(null);
                      void persistStyle({
                        ...styleDraft,
                        defaultPovEntryId: ch.id,
                      });
                    }}
                    className={[
                      "w-full min-h-[52px] px-4 rounded-[14px] border flex items-center justify-between gap-2 text-left text-[15px] cursor-pointer",
                      selected
                        ? "bg-accent-surface border-accent text-primary"
                        : "bg-surface border-hairline text-primary",
                    ].join(" ")}
                  >
                    <span className="truncate">{ch.name}</span>
                    {selected && (
                      <CheckIcon className="w-4 h-4 text-accent shrink-0" />
                    )}
                  </button>
                );
              })}
            </>
          )}

          {pickerMode === "chapterPov" && activeChapter && (
            <>
              <h3 className="px-1 pb-1 text-[18px] font-semibold text-primary">
                POV этой главы
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPickerMode(null);
                  void updateScene(activeChapter.id, {
                    povMode: "inherit",
                    povEntryId: "",
                  });
                }}
                className={[
                  "w-full min-h-[52px] px-4 rounded-[14px] border flex items-center justify-between text-left text-[15px] cursor-pointer",
                  inheritsPov
                    ? "bg-accent-surface border-accent text-primary"
                    : "bg-surface border-hairline text-primary",
                ].join(" ")}
              >
                <span>По умолчанию Истории</span>
                {inheritsPov && (
                  <CheckIcon className="w-4 h-4 text-accent" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPickerMode(null);
                  void updateScene(activeChapter.id, {
                    povMode: "omniscient",
                    povEntryId: "",
                  });
                }}
                className={[
                  "w-full min-h-[52px] px-4 rounded-[14px] border flex items-center justify-between text-left text-[15px] cursor-pointer",
                  activeChapter.povMode === "omniscient"
                    ? "bg-accent-surface border-accent text-primary"
                    : "bg-surface border-hairline text-primary",
                ].join(" ")}
              >
                <span>Всезнающий рассказчик</span>
                {activeChapter.povMode === "omniscient" && (
                  <CheckIcon className="w-4 h-4 text-accent" />
                )}
              </button>
              {characters.map((ch) => {
                const selected =
                  activeChapter.povMode === "focal" &&
                  activeChapter.povEntryId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setPickerMode(null);
                      void updateScene(activeChapter.id, {
                        povMode: "focal",
                        povEntryId: ch.id,
                      });
                    }}
                    className={[
                      "w-full min-h-[52px] px-4 rounded-[14px] border flex items-center justify-between gap-2 text-left text-[15px] cursor-pointer",
                      selected
                        ? "bg-accent-surface border-accent text-primary"
                        : "bg-surface border-hairline text-primary",
                    ].join(" ")}
                  >
                    <span className="truncate">{ch.name}</span>
                    {selected && (
                      <CheckIcon className="w-4 h-4 text-accent shrink-0" />
                    )}
                  </button>
                );
              })}
            </>
          )}

          {pickerMode === "location" && (
            <>
              <h3 className="px-1 pb-1 text-[18px] font-semibold text-primary">
                Локация из Кодекса
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPickerMode(null);
                  void persistHud({ ...hudDraft, currentLocationId: null });
                }}
                className={[
                  "w-full min-h-[52px] px-4 rounded-[14px] border flex items-center justify-between text-left text-[15px] cursor-pointer",
                  !hudDraft.currentLocationId
                    ? "bg-accent-surface border-accent text-primary"
                    : "bg-surface border-hairline text-secondary",
                ].join(" ")}
              >
                <span>Без привязки к Кодексу</span>
                {!hudDraft.currentLocationId && (
                  <CheckIcon className="w-4 h-4 text-accent" />
                )}
              </button>
              {locations.map((loc) => {
                const selected = hudDraft.currentLocationId === loc.id;
                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => {
                      setPickerMode(null);
                      void persistHud({
                        ...hudDraft,
                        currentLocationId: loc.id,
                        currentLocationName: loc.name,
                      });
                    }}
                    className={[
                      "w-full min-h-[52px] px-4 rounded-[14px] border flex items-center justify-between gap-2 text-left text-[15px] cursor-pointer",
                      selected
                        ? "bg-accent-surface border-accent text-primary"
                        : "bg-surface border-hairline text-primary",
                    ].join(" ")}
                  >
                    <span className="truncate">{loc.name}</span>
                    {selected && (
                      <CheckIcon className="w-4 h-4 text-accent shrink-0" />
                    )}
                  </button>
                );
              })}
            </>
          )}

          {pickerMode === "addChar" && (
            <>
              <h3 className="px-1 pb-1 text-[18px] font-semibold text-primary">
                Ввести персонажа в главу
              </h3>
              {inactiveCharacters.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setPickerMode(null);
                    void toggleEntryActiveInScene(ch.id, true);
                  }}
                  className="w-full min-h-[52px] px-4 rounded-[14px] bg-surface border border-hairline flex items-center justify-between gap-2 text-left text-[15px] text-primary active:bg-hover cursor-pointer"
                >
                  <span className="truncate">{ch.name}</span>
                  <PlusIcon className="w-4 h-4 text-accent shrink-0" />
                </button>
              ))}
            </>
          )}
        </div>
      </MobileBottomSheet>
    </>
  );
}