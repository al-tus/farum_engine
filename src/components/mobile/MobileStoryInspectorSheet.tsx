import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Feather,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  UserPlus,
  X,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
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

const CATEGORY_COLOR: Record<string, string> = {
  system: "bg-zinc-400",
  world_state: "bg-sky-500",
  lore: "bg-emerald-500",
  lore_mentions: "bg-teal-400",
  scenes: "bg-amber-500",
  history: "bg-[#DB5A42]",
};

const ENTRY_TYPE_RU: Record<string, string> = {
  npc: "Персонаж",
  location: "Локация",
  faction: "Фракция",
  lore: "Лор",
  item: "Предмет",
};

function formatCompactTokens(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return k >= 100 ? `${Math.round(k)}k` : `${k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(n);
}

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
    contextPreview,
    isLoadingPreview,
    updateStoryConfig,
    updateScene,
    updateWorldState,
    saveCodexEntry,
    toggleEntryActiveInScene,
    refreshContextPreview,
  } = useChat();
  const { settings } = useSettings();
  const { generation } = settings;

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const effectiveTab: MobileStoryTab =
    activeTab === "chapter" || activeTab === "xray" ? activeTab : "style";

  const [styleDraft, setStyleDraft] = useState<StoryConfig>(
    createDefaultStoryConfig
  );
  const [styleSavedNotice, setStyleSavedNotice] = useState(false);

  const [hudDraft, setHudDraft] = useState<WorldState>(createDefaultWorldState);
  const [hudSavedNotice, setHudSavedNotice] = useState(false);

  const [showQuickChar, setShowQuickChar] = useState(false);
  const [quickCharName, setQuickCharName] = useState("");
  const [quickCharRole, setQuickCharRole] = useState("");

  const [pickerMode, setPickerMode] = useState<
    null | "defaultPov" | "chapterPov" | "location" | "addChar"
  >(null);

  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>({});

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
    window.setTimeout(() => setStyleSavedNotice(false), 1400);
  };

  const persistHud = async (next: WorldState) => {
    setHudDraft(next);
    await updateWorldState(next);
    setHudSavedNotice(true);
    window.setTimeout(() => setHudSavedNotice(false), 1400);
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

  const hasContextPreview = contextPreview !== null;
  const totalTokens = contextPreview?.totalEstimatedTokens ?? 0;
  const contextLimit =
    contextPreview?.contextLimit ?? generation.contextLength;
  const fillPct =
    contextLimit > 0
      ? Math.min(100, Math.round((totalTokens / contextLimit) * 100))
      : 0;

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
              <span className="w-9 h-9 rounded-[11px] bg-[#2A1512] border border-[#5A2A22]/70 text-[#F07A62] flex items-center justify-center shrink-0">
                <Feather className="w-5 h-5" strokeWidth={1.8} />
              </span>
              <h2 className="text-[19px] leading-[24px] font-semibold text-[#F2F2F2] truncate">
                Паспорт и главы
              </h2>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onOpenCodex()}
                aria-label="Живой Кодекс"
                className="w-11 h-11 rounded-[12px] flex items-center justify-center text-[#F07A62] active:bg-white/5 cursor-pointer"
              >
                <BookOpen className="w-[21px] h-[21px]" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть паспорт Истории"
                className="w-11 h-11 rounded-[12px] flex items-center justify-center text-[#9A9AA0] active:text-[#F2F2F2] active:bg-white/5 cursor-pointer"
              >
                <X className="w-6 h-6" strokeWidth={1.8} />
              </button>
            </div>
          </div>

          {/* 3-tab segmented switcher */}
          <div className="px-4 pb-3 shrink-0">
            <div
              role="tablist"
              aria-label="Разделы Паспорта Истории"
              className="grid grid-cols-3 gap-1 p-1 rounded-[14px] bg-[#0A0A0A] border border-[#222222]"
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
                      "h-[38px] rounded-[10px] text-[14px] font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-[#242424] text-[#F2F2F2] shadow-sm"
                        : "text-[#8E8E93] active:text-[#F2F2F2]",
                    ].join(" ")}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable tab body */}
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pb-8 space-y-4">
            {/* TAB 1: СТИЛЬ */}
            {effectiveTab === "style" && (
              <>
                <section className="rounded-[20px] bg-[#161616] border border-[#242424] p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#F07A62]">
                      Стилевой паспорт
                    </span>
                    {styleSavedNotice && (
                      <span className="text-[12px] text-[#34C759] inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                        <span>Сохранено</span>
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[13px] text-[#9A9AA0] block">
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
                      className="w-full rounded-[14px] bg-[#0E0E0E] border border-[#282828] focus:border-[#DB5A42] px-3.5 py-3 text-[16px] leading-[1.45] text-[#F2F2F2] placeholder:text-[#6E6E73] focus:outline-none resize-y"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[13px] text-[#9A9AA0] block">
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
                      className="w-full rounded-[14px] bg-[#0E0E0E] border border-[#282828] focus:border-[#DB5A42] px-3.5 py-3 text-[16px] leading-[1.45] text-[#F2F2F2] placeholder:text-[#6E6E73] focus:outline-none resize-y"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[13px] text-[#9A9AA0] block">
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
                      className="w-full rounded-[14px] bg-[#0E0E0E] border border-[#282828] focus:border-[#DB5A42] px-3.5 py-3 text-[16px] leading-[1.45] text-[#F2F2F2] placeholder:text-[#6E6E73] focus:outline-none resize-y"
                    />
                  </div>
                </section>

                {/* Default Narration POV */}
                <section className="rounded-[20px] bg-[#161616] border border-[#242424] p-4 space-y-3.5">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#8E8E93] block">
                    Повествование по умолчанию
                  </span>

                  <div className="space-y-1.5">
                    <span className="text-[13px] text-[#9A9AA0] block">
                      Фокальный персонаж (POV)
                    </span>
                    <button
                      type="button"
                      onClick={() => setPickerMode("defaultPov")}
                      className="w-full h-[48px] px-3.5 rounded-[14px] bg-[#0E0E0E] border border-[#282828] flex items-center justify-between gap-2 text-left text-[15px] text-[#F2F2F2] active:bg-[#1A1A1A] cursor-pointer"
                    >
                      <span className="truncate">{defaultPovLabel}</span>
                      <ChevronDown className="w-4 h-4 text-[#8E8E93] shrink-0" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[13px] text-[#9A9AA0] block">
                      Лицо повествования
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-[#0B0B0B] border border-[#222222]">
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
                              "h-[38px] rounded-[9px] text-[14px] font-medium transition-colors cursor-pointer",
                              active
                                ? "bg-[#262626] text-[#F2F2F2]"
                                : "text-[#8E8E93]",
                            ].join(" ")}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[13px] text-[#9A9AA0] block">
                      Время повествования
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-[#0B0B0B] border border-[#222222]">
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
                              "h-[38px] rounded-[9px] text-[14px] font-medium transition-colors cursor-pointer",
                              active
                                ? "bg-[#262626] text-[#F2F2F2]"
                                : "text-[#8E8E93]",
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
                    <div className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#8E8E93]">
                      Текущая глава
                    </div>
                    <div className="text-[16px] font-semibold text-[#F2F2F2] truncate mt-0.5">
                      {activeChapter
                        ? `Глава ${activeChapter.orderIndex} · ${activeChapter.title}`
                        : "Нет активной главы"}
                    </div>
                  </div>
                  {hudSavedNotice && (
                    <span className="text-[12px] text-[#34C759] inline-flex items-center gap-1 shrink-0">
                      <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                      <span>Сохранено</span>
                    </span>
                  )}
                </div>

                {/* Chapter POV overrides */}
                {activeChapter && (
                  <section className="rounded-[20px] bg-[#161616] border border-[#242424] p-4 space-y-3.5">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#8E8E93] block">
                      Повествование этой главы
                    </span>

                    <div className="space-y-1.5">
                      <span className="text-[13px] text-[#9A9AA0] block">
                        Фокальный персонаж (POV)
                      </span>
                      <button
                        type="button"
                        onClick={() => setPickerMode("chapterPov")}
                        className="w-full h-[48px] px-3.5 rounded-[14px] bg-[#0E0E0E] border border-[#282828] flex items-center justify-between gap-2 text-left text-[15px] text-[#F2F2F2] active:bg-[#1A1A1A] cursor-pointer"
                      >
                        <span className="truncate">{chapterPovLabel}</span>
                        <ChevronDown className="w-4 h-4 text-[#8E8E93] shrink-0" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="space-y-1.5 min-w-0 block">
                        <span className="text-[13px] text-[#9A9AA0] block">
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
                          className="w-full h-[46px] px-3 rounded-[14px] bg-[#0E0E0E] border border-[#282828] focus:border-[#DB5A42] text-[15px] text-[#F2F2F2] focus:outline-none"
                        >
                          <option value="inherit">По умолч.</option>
                          <option value="third">3-е лицо</option>
                          <option value="first">1-е лицо</option>
                        </select>
                      </label>

                      <label className="space-y-1.5 min-w-0 block">
                        <span className="text-[13px] text-[#9A9AA0] block">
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
                          className="w-full h-[46px] px-3 rounded-[14px] bg-[#0E0E0E] border border-[#282828] focus:border-[#DB5A42] text-[15px] text-[#F2F2F2] focus:outline-none"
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
                <section className="rounded-[20px] bg-[#161616] border border-[#242424] p-4 space-y-3.5">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#8E8E93] block">
                    Место и время действия
                  </span>

                  <div className="space-y-1.5">
                    <label className="text-[13px] text-[#9A9AA0] block">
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
                        className="flex-1 min-w-0 h-[48px] px-3.5 rounded-[14px] bg-[#0E0E0E] border border-[#282828] focus:border-[#DB5A42] text-[16px] text-[#F2F2F2] placeholder:text-[#6E6E73] focus:outline-none"
                      />
                      {locations.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPickerMode("location")}
                          className="h-[48px] px-3 rounded-[14px] bg-[#1E1E1E] border border-[#2C2C2C] text-[13.5px] font-medium text-[#F07A62] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <span>Кодекс</span>
                          <ChevronDown className="w-4 h-4" strokeWidth={1.8} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1.5 min-w-0">
                      <label className="text-[13px] text-[#9A9AA0] block">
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
                        className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0E0E0E] border border-[#282828] focus:border-[#DB5A42] text-[16px] text-[#F2F2F2] placeholder:text-[#6E6E73] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <label className="text-[13px] text-[#9A9AA0] block">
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
                        className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0E0E0E] border border-[#282828] focus:border-[#DB5A42] text-[16px] text-[#F2F2F2] placeholder:text-[#6E6E73] focus:outline-none"
                      />
                    </div>
                  </div>
                </section>

                {/* Active Cast in Chapter */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#8E8E93]">
                      В главе ({activeCastEntries.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuickChar((v) => !v)}
                      className="h-8 px-3 rounded-full bg-[#1E100E] border border-[#5A2A22] text-[#F07A62] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" strokeWidth={1.9} />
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
                        <div className="rounded-[18px] bg-[#161616] border border-[#2C2C2C] p-3.5 space-y-2.5">
                          <input
                            type="text"
                            autoFocus
                            value={quickCharName}
                            onChange={(e) => setQuickCharName(e.target.value)}
                            placeholder="Имя персонажа…"
                            className="w-full h-[46px] px-3.5 rounded-[12px] bg-[#0E0E0E] border border-[#282828] focus:border-[#DB5A42] text-[16px] text-[#F2F2F2] placeholder:text-[#6E6E73] focus:outline-none"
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
                            className="w-full h-[46px] px-3.5 rounded-[12px] bg-[#0E0E0E] border border-[#282828] focus:border-[#DB5A42] text-[16px] text-[#F2F2F2] placeholder:text-[#6E6E73] focus:outline-none"
                          />
                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => setShowQuickChar(false)}
                              className="flex-1 h-10 rounded-[20px] border border-[#2A2A2A] text-[14px] text-[#F2F2F2] cursor-pointer"
                            >
                              Отмена
                            </button>
                            <button
                              type="button"
                              disabled={!quickCharName.trim()}
                              onClick={() => void handleCreateQuickChar()}
                              className="flex-1 h-10 rounded-[20px] bg-[#DB5A42] disabled:opacity-45 text-[14px] font-semibold text-white cursor-pointer"
                            >
                              Добавить
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {activeCastEntries.length === 0 ? (
                    <div className="rounded-[18px] bg-[#161616] border border-[#242424] px-4 py-6 text-center text-[14px] text-[#8E8E93]">
                      Добавьте персонажей или локации в Кодекс, чтобы включить их в главу.
                    </div>
                  ) : (
                    <div className="rounded-[20px] bg-[#161616] border border-[#242424] overflow-hidden divide-y divide-[#222222]">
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
                              <div className="text-[15.5px] font-medium text-[#F2F2F2] truncate">
                                {entry.name}
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[#8E8E93]">
                                <span className="px-2 py-0.5 rounded-[6px] bg-[#242424] text-[#B8B8BE] text-[11px] font-medium">
                                  {typeLabel}
                                </span>
                                {entry.alwaysInclude && (
                                  <span className="text-[#F07A62]">Всегда</span>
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
                      className="w-full h-[48px] px-4 rounded-[16px] bg-[#161616] border border-[#242424] text-[14.5px] font-medium text-[#F07A62] flex items-center justify-between cursor-pointer active:bg-[#1E1E1E]"
                    >
                      <span>
                        Ввести персонажа из Кодекса ({inactiveCharacters.length})
                      </span>
                      <ChevronDown className="w-4 h-4" strokeWidth={1.8} />
                    </button>
                  )}
                </section>
              </>
            )}

            {/* TAB 3: КОНТЕКСТ (X-RAY) */}
            {effectiveTab === "xray" && (
              <>
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#8E8E93] inline-flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-[#F07A62]" />
                    <span>Контекст модели</span>
                  </span>

                  <button
                    type="button"
                    disabled={isLoadingPreview}
                    onClick={() => void refreshContextPreview()}
                    aria-label="Обновить контекст"
                    className="h-8 px-3 rounded-full bg-[#1A1A1A] border border-[#2C2C2C] text-[12.5px] text-[#F2F2F2] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={[
                        "w-3.5 h-3.5",
                        isLoadingPreview ? "animate-spin text-[#F07A62]" : "",
                      ].join(" ")}
                    />
                    <span>Обновить</span>
                  </button>
                </div>

                {/* Segmented Token Bar Card */}
                <section className="rounded-[20px] bg-[#161616] border border-[#242424] p-4 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[14px] text-[#B8B8BE]">
                      Собранный контекст
                    </span>
                    <span className="font-mono text-[14px] font-semibold text-[#F2F2F2]">
                      {hasContextPreview ? formatCompactTokens(totalTokens) : "—"} /{" "}
                      {formatCompactTokens(contextLimit)}
                      {hasContextPreview && (
                        <span className="text-[#8E8E93] font-normal">
                          {" "}
                          ({fillPct}%)
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-[#0A0A0A] overflow-hidden flex gap-0.5">
                    {(contextPreview?.blocks ?? []).map((block) => {
                      const widthPct =
                        contextLimit > 0
                          ? Math.max(
                              1.5,
                              (block.estimatedTokens / contextLimit) * 100
                            )
                          : 0;
                      const barColor =
                        CATEGORY_COLOR[block.category] ?? "bg-zinc-400";
                      return (
                        <div
                          key={block.id}
                          style={{ width: `${widthPct}%` }}
                          className={[barColor, "h-full rounded-full"].join(" ")}
                        />
                      );
                    })}
                  </div>
                </section>

                {/* Token Breakdown Accordions */}
                <div className="space-y-2">
                  {(contextPreview?.blocks ?? []).length === 0 ? (
                    <div className="rounded-[18px] bg-[#161616] border border-[#242424] px-4 py-6 text-center text-[14px] text-[#8E8E93]">
                      Блоки контекста пока пусты.
                    </div>
                  ) : (
                    contextPreview?.blocks.map((block) => {
                      const isExpanded = Boolean(expandedBlocks[block.id]);
                      const dotColor =
                        CATEGORY_COLOR[block.category] ?? "bg-zinc-400";
                      return (
                        <div
                          key={block.id}
                          className="rounded-[18px] bg-[#161616] border border-[#242424] overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedBlocks((prev) => ({
                                ...prev,
                                [block.id]: !prev[block.id],
                              }))
                            }
                            className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-2.5 text-left active:bg-white/5 cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span
                                className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColor}`}
                              />
                              <span className="text-[14.5px] font-medium text-[#F2F2F2] truncate">
                                {block.label}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[12.5px] font-mono text-[#9A9AA0]">
                                ~{block.estimatedTokens}
                              </span>
                              <ChevronRight
                                className={[
                                  "w-4 h-4 text-[#8E8E93] transition-transform",
                                  isExpanded ? "rotate-90" : "",
                                ].join(" ")}
                              />
                            </div>
                          </button>

                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={SPRING_COLLAPSE}
                                className="overflow-hidden border-t border-[#222222]"
                              >
                                <div className="px-4 py-3 bg-[#0E0E0E] text-[12.5px] leading-[1.55] font-mono text-[#B8B8BE] whitespace-pre-wrap [overflow-wrap:anywhere] max-h-64 overflow-y-auto">
                                  {block.content}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Model & Generation Card */}
                <section className="rounded-[20px] bg-[#161616] border border-[#242424] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#8E8E93] inline-flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#F07A62]" />
                      <span>Модель и генерация</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#2A1512] text-[#F07A62] font-mono text-[12px] font-semibold shrink-0">
                      T ={" "}
                      {generation.temperature.enabled
                        ? generation.temperature.value.toFixed(2)
                        : "—"}
                    </span>
                  </div>

                  <div className="w-full min-w-0 px-3.5 py-2.5 rounded-[12px] bg-[#0E0E0E] border border-[#242424] font-mono text-[13.5px] text-[#F2F2F2] truncate">
                    {activeProfile?.modelId || activeProfile?.name || "Не выбрана"}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenGenerationSettings();
                    }}
                    className="w-full h-[46px] rounded-[23px] bg-[#242424] border border-[#323232] text-[14.5px] font-medium text-[#F2F2F2] active:bg-[#2E2E2E] cursor-pointer"
                  >
                    Параметры генерации…
                  </button>
                </section>
              </>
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
              <h3 className="px-1 pb-1 text-[18px] font-semibold text-[#F2F2F2]">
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
                    ? "bg-[#1A100E] border-[#DB5A42] text-[#F2F2F2]"
                    : "bg-[#141414] border-[#242424] text-[#F2F2F2]",
                ].join(" ")}
              >
                <span>Всезнающий рассказчик</span>
                {!styleDraft.defaultPovEntryId && (
                  <Check className="w-4 h-4 text-[#F07A62]" />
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
                        ? "bg-[#1A100E] border-[#DB5A42] text-[#F2F2F2]"
                        : "bg-[#141414] border-[#242424] text-[#F2F2F2]",
                    ].join(" ")}
                  >
                    <span className="truncate">{ch.name}</span>
                    {selected && (
                      <Check className="w-4 h-4 text-[#F07A62] shrink-0" />
                    )}
                  </button>
                );
              })}
            </>
          )}

          {pickerMode === "chapterPov" && activeChapter && (
            <>
              <h3 className="px-1 pb-1 text-[18px] font-semibold text-[#F2F2F2]">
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
                  !activeChapter.povMode
                    ? "bg-[#1A100E] border-[#DB5A42] text-[#F2F2F2]"
                    : "bg-[#141414] border-[#242424] text-[#F2F2F2]",
                ].join(" ")}
              >
                <span>По умолчанию Истории</span>
                {!activeChapter.povMode && (
                  <Check className="w-4 h-4 text-[#F07A62]" />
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
                    ? "bg-[#1A100E] border-[#DB5A42] text-[#F2F2F2]"
                    : "bg-[#141414] border-[#242424] text-[#F2F2F2]",
                ].join(" ")}
              >
                <span>Всезнающий рассказчик</span>
                {activeChapter.povMode === "omniscient" && (
                  <Check className="w-4 h-4 text-[#F07A62]" />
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
                        ? "bg-[#1A100E] border-[#DB5A42] text-[#F2F2F2]"
                        : "bg-[#141414] border-[#242424] text-[#F2F2F2]",
                    ].join(" ")}
                  >
                    <span className="truncate">{ch.name}</span>
                    {selected && (
                      <Check className="w-4 h-4 text-[#F07A62] shrink-0" />
                    )}
                  </button>
                );
              })}
            </>
          )}

          {pickerMode === "location" && (
            <>
              <h3 className="px-1 pb-1 text-[18px] font-semibold text-[#F2F2F2]">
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
                    ? "bg-[#1A100E] border-[#DB5A42] text-[#F2F2F2]"
                    : "bg-[#141414] border-[#242424] text-[#B8B8BE]",
                ].join(" ")}
              >
                <span>Без привязки к Кодексу</span>
                {!hudDraft.currentLocationId && (
                  <Check className="w-4 h-4 text-[#F07A62]" />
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
                        ? "bg-[#1A100E] border-[#DB5A42] text-[#F2F2F2]"
                        : "bg-[#141414] border-[#242424] text-[#F2F2F2]",
                    ].join(" ")}
                  >
                    <span className="truncate">{loc.name}</span>
                    {selected && (
                      <Check className="w-4 h-4 text-[#F07A62] shrink-0" />
                    )}
                  </button>
                );
              })}
            </>
          )}

          {pickerMode === "addChar" && (
            <>
              <h3 className="px-1 pb-1 text-[18px] font-semibold text-[#F2F2F2]">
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
                  className="w-full min-h-[52px] px-4 rounded-[14px] bg-[#141414] border border-[#242424] flex items-center justify-between gap-2 text-left text-[15px] text-[#F2F2F2] active:bg-[#1E1E1E] cursor-pointer"
                >
                  <span className="truncate">{ch.name}</span>
                  <Plus className="w-4 h-4 text-[#F07A62] shrink-0" />
                </button>
              ))}
            </>
          )}
        </div>
      </MobileBottomSheet>
    </>
  );
}
