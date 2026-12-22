import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Feather,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { SPRING_COLLAPSE, SPRING_TAB } from "../../lib/motion";
import {
  createDefaultStoryConfig,
  createDefaultWorldState,
  type CodexEntryType,
  type NarrativePerson,
  type NarrativeTense,
  type SceneContextMode,
  type StoryConfig,
  type WorldState,
} from "../../types";
import {
  InspectorGenerationFooter,
  InspectorSectionHeader,
  InspectorTabs,
} from "../inspector";
import { SegmentedControl, TextArea, TextInput, Toggle } from "../ui";

export type StoryInspectorTab = "style" | "chapter" | "codex" | "xray";

interface InspectorStoryConsoleProps {
  activeTab: StoryInspectorTab;
  onChangeTab: (tab: StoryInspectorTab) => void;
  focusedSceneId?: string | null;
  onOpenCodex: (
    entryId?: string | null,
    createType?: CodexEntryType | null
  ) => void;
  onOpenGenerationSettings: () => void;
}

const TABS: { id: StoryInspectorTab; label: string }[] = [
  { id: "style", label: "Стиль" },
  { id: "chapter", label: "Глава" },
  { id: "codex", label: "Кодекс" },
  { id: "xray", label: "Контекст" },
];

const CODEX_TYPE_LABELS: Record<CodexEntryType, string> = {
  npc: "Персонаж",
  location: "Локация",
  faction: "Фракция",
  item: "Предмет",
  lore: "Лор",
  other: "Другое",
};

function getCodexTypeLabel(type: CodexEntryType): string {
  return CODEX_TYPE_LABELS[type] ?? type;
}

const CATEGORY_HEX: Record<string, string> = {
  system: "#8a857e",
  world_state: "#6b8cae",
  lore: "#63a696",
  lore_mentions: "#63a696",
  lore_radar: "#6e6a64",
  scenes: "#9c8459",
  pinned: "#8b7f9e",
  history: "var(--accent)",
};

function formatCompactTokens(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return k >= 100 ? `${Math.round(k)}k` : `${k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(n);
}

export function InspectorStoryConsole({
  activeTab,
  onChangeTab,
  focusedSceneId = null,
  onOpenCodex,
  onOpenGenerationSettings,
}: InspectorStoryConsoleProps) {
  const {
    activeChat,
    scenes,
    codexEntries,
    worldState,
    contextPreview,
    isLoadingPreview,
    updateStoryConfig,
    updateScene,
    summarizeSceneAction,
    summarizingSceneIds,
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

  const [styleDraft, setStyleDraft] = useState<StoryConfig>(
    createDefaultStoryConfig
  );
  const [styleSavedNotice, setStyleSavedNotice] = useState(false);

  const [hudDraft, setHudDraft] = useState<WorldState>(createDefaultWorldState);
  const [hudSavedNotice, setHudSavedNotice] = useState(false);
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
  const [chapterSummaryDraft, setChapterSummaryDraft] = useState("");
  const [chapterSummarySavedNotice, setChapterSummarySavedNotice] =
    useState(false);

  const [showQuickChar, setShowQuickChar] = useState(false);
  const [quickCharName, setQuickCharName] = useState("");
  const [quickCharRole, setQuickCharRole] = useState("");

  const [codexSearch, setCodexSearch] = useState("");
  const [codexFilter, setCodexFilter] = useState<"all" | CodexEntryType>("all");

  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>(
    {}
  );

  useEffect(() => {
    setStyleDraft(activeChat?.storyConfig ?? createDefaultStoryConfig());
  }, [activeChat?.id, activeChat?.storyConfig]);

  useEffect(() => {
    setHudDraft(worldState);
    setIsLocationPickerOpen(false);
  }, [activeChat?.id, worldState]);

  const activeChapter = useMemo(() => {
    const sorted = [...scenes].sort((a, b) => a.orderIndex - b.orderIndex);
    if (focusedSceneId) {
      const focused = sorted.find((s) => s.id === focusedSceneId);
      if (focused) return focused;
    }
    const open = sorted.filter((s) => !s.isClosed);
    return open[open.length - 1] ?? sorted[sorted.length - 1] ?? null;
  }, [scenes, focusedSceneId]);

  useEffect(() => {
    setChapterSummaryDraft(activeChapter?.summary ?? "");
  }, [activeChapter?.id, activeChapter?.summary]);

  const persistChapterSummary = async () => {
    if (!activeChapter) return;
    const trimmed = chapterSummaryDraft.trim();
    if (trimmed === activeChapter.summary.trim()) return;
    await updateScene(activeChapter.id, { summary: trimmed });
    setChapterSummaryDraft(trimmed);
    setChapterSummarySavedNotice(true);
    window.setTimeout(() => setChapterSummarySavedNotice(false), 1200);
  };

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

  const filteredCodex = useMemo(() => {
    const q = codexSearch.trim().toLowerCase();
    return codexEntries.filter((e) => {
      if (codexFilter !== "all" && e.entryType !== codexFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [codexEntries, codexFilter, codexSearch]);

  const persistStyle = async (next: StoryConfig) => {
    if (!activeChat) return;
    setStyleDraft(next);
    await updateStoryConfig(activeChat.id, next);
    setStyleSavedNotice(true);
    window.setTimeout(() => setStyleSavedNotice(false), 1200);
  };

  const persistHud = async (next: WorldState) => {
    setHudDraft(next);
    await updateWorldState(next);
    setHudSavedNotice(true);
    window.setTimeout(() => setHudSavedNotice(false), 1200);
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

  const chapterPovSelectValue = useMemo(() => {
    if (!activeChapter) return "inherit";
    if (activeChapter.povMode === "omniscient") return "omniscient";
    if (activeChapter.povEntryId) {
      const exists = characters.some((c) => c.id === activeChapter.povEntryId);
      return exists ? `char:${activeChapter.povEntryId}` : "inherit";
    }
    return "inherit";
  }, [activeChapter, characters]);

  const defaultPovExists = useMemo(() => {
    if (!styleDraft.defaultPovEntryId) return false;
    return characters.some((c) => c.id === styleDraft.defaultPovEntryId);
  }, [styleDraft.defaultPovEntryId, characters]);

  const totalTokens = contextPreview?.totalEstimatedTokens ?? 0;
  const contextLimit =
    contextPreview?.contextLimit ?? settings.generation.contextLength;
  const usagePct =
    contextLimit > 0 ? Math.min(100, (totalTokens / contextLimit) * 100) : 0;

  return (
    <div className="story-studio w-full h-full flex flex-col bg-story-rail text-story-ink overflow-hidden">
      {/* Top Tabs */}
      <InspectorTabs
        tabs={TABS}
        activeTab={activeTab}
        onChangeTab={onChangeTab}
        ariaLabel="Разделы инспектора Истории"
        idPrefix="story-inspector"
        layoutId="story-inspector-tab-pill"
      />

      {/* Tab Body */}
      <div
        role="tabpanel"
        id={`story-inspector-panel-${activeTab}`}
        aria-labelledby={`story-inspector-tab-${activeTab}`}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden"
      >
        {activeTab === "style" && (
          <div className="divide-y divide-story-border">
            <section className="px-3.5 py-3 space-y-2.5">
              <InspectorSectionHeader
                tone="accent"
                icon={<Feather className="w-3.5 h-3.5" strokeWidth={1.6} />}
                title="Стилевой паспорт"
                action={
                  styleSavedNotice ? (
                    <span className="text-[11px] text-accent">Сохранено</span>
                  ) : undefined
                }
              />

              <label className="block space-y-1">
                <span className="block text-[11px] text-story-ink-muted">
                  Завязка и синопсис мира
                </span>
                <TextArea
                  rows={2}
                  autoGrow
                  maxAutoHeight={148}
                  showTokenHint
                  focusStatusText={styleSavedNotice ? "Сохранено" : undefined}
                  value={styleDraft.synopsis}
                  onChange={(e) =>
                    setStyleDraft({ ...styleDraft, synopsis: e.target.value })
                  }
                  onBlur={() => void persistStyle(styleDraft)}
                  placeholder="Сеттинг, конфликт и ключевые события…"
                  className="text-[12px] bg-story-desk border-story-border text-story-ink"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-[11px] text-story-ink-muted">
                  Голос и правила стиля
                </span>
                <TextArea
                  rows={3}
                  autoGrow
                  maxAutoHeight={168}
                  showTokenHint
                  focusStatusText={styleSavedNotice ? "Сохранено" : undefined}
                  value={styleDraft.stylePassport}
                  onChange={(e) =>
                    setStyleDraft({
                      ...styleDraft,
                      stylePassport: e.target.value,
                    })
                  }
                  onBlur={() => void persistStyle(styleDraft)}
                  placeholder="Темп, интонация, жанровые правила, запрет штампов…"
                  className="text-[12px] bg-story-desk border-story-border text-story-ink"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-[11px] text-story-ink-muted">
                  Образец слога (1–2 абзаца эталона)
                </span>
                <TextArea
                  rows={2}
                  autoGrow
                  maxAutoHeight={148}
                  showTokenHint
                  focusStatusText={styleSavedNotice ? "Сохранено" : undefined}
                  value={styleDraft.styleSample}
                  onChange={(e) =>
                    setStyleDraft({
                      ...styleDraft,
                      styleSample: e.target.value,
                    })
                  }
                  onBlur={() => void persistStyle(styleDraft)}
                  placeholder="Опциональный отрывок прозы как ориентир звучания…"
                  className="text-[12px] bg-story-desk border-story-border text-story-ink"
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void persistStyle(styleDraft)}
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-story-surface hover:bg-story-surface-hover border border-story-border text-[11.5px] text-story-ink transition-colors cursor-pointer"
                >
                  Сохранить паспорт
                </button>
              </div>
            </section>

            {/* Default Narrative POV */}
            <section className="px-3.5 py-3 space-y-2.5">
              <InspectorSectionHeader title="Повествование по умолчанию" />

              <label className="block space-y-1">
                <span className="block text-[11px] text-story-ink-muted">
                  Фокальный персонаж
                </span>
                <select
                  value={defaultPovExists ? (styleDraft.defaultPovEntryId ?? "") : ""}
                  onChange={(e) => {
                    const nextId = e.target.value || null;
                    void persistStyle({
                      ...styleDraft,
                      defaultPovEntryId: nextId,
                    });
                  }}
                  className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-story-desk border border-story-border text-[12px] text-story-ink focus:outline-none focus:border-accent"
                >
                  <option value="">Всезнающий рассказчик</option>
                  {characters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1">
                <span className="block text-[11px] text-story-ink-muted">
                  Лицо
                </span>
                <SegmentedControl<NarrativePerson>
                  ariaLabel="Лицо повествования Истории"
                  value={styleDraft.defaultPerson}
                  options={[
                    { value: "third", label: "3-е лицо" },
                    { value: "first", label: "1-е лицо" },
                  ]}
                  onChange={(val) =>
                    void persistStyle({ ...styleDraft, defaultPerson: val })
                  }
                />
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] text-story-ink-muted">
                  Время
                </span>
                <SegmentedControl<NarrativeTense>
                  ariaLabel="Время повествования Истории"
                  value={styleDraft.defaultTense}
                  options={[
                    { value: "past", label: "Прошедшее" },
                    { value: "present", label: "Настоящее" },
                  ]}
                  onChange={(val) =>
                    void persistStyle({ ...styleDraft, defaultTense: val })
                  }
                />
              </div>
            </section>
          </div>
        )}

        {activeTab === "chapter" && (
          <div className="divide-y divide-story-border">
            {/* Chapter POV overrides */}
            <section className="px-3.5 py-3 space-y-2.5">
              <InspectorSectionHeader
                title={
                  activeChapter
                    ? `Глава ${activeChapter.orderIndex} · ${activeChapter.title}`
                    : "Текущая глава"
                }
              />

              {activeChapter ? (
                <>
                  <label className="block space-y-1">
                    <span className="block text-[11px] text-story-ink-muted">
                      Фокальный персонаж главы
                    </span>
                    <select
                      value={chapterPovSelectValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "inherit") {
                          void updateScene(activeChapter.id, {
                            povMode: "inherit",
                            povEntryId: "",
                          });
                        } else if (val === "omniscient") {
                          void updateScene(activeChapter.id, {
                            povMode: "omniscient",
                            povEntryId: "",
                          });
                        } else if (val.startsWith("char:")) {
                          void updateScene(activeChapter.id, {
                            povMode: "focal",
                            povEntryId: val.slice(5),
                          });
                        }
                      }}
                      className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-story-desk border border-story-border text-[12px] text-story-ink focus:outline-none focus:border-accent"
                    >
                      <option value="inherit">По умолчанию Истории</option>
                      <option value="omniscient">Всезнающий рассказчик</option>
                      {characters.map((ch) => (
                        <option key={ch.id} value={`char:${ch.id}`}>
                          {ch.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="block text-[11px] text-story-ink-muted">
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
                        className="w-full h-8 px-2 rounded-[var(--radius-sm)] bg-story-desk border border-story-border text-[12px] text-story-ink focus:outline-none focus:border-accent"
                      >
                        <option value="inherit">По умолч.</option>
                        <option value="third">3-е лицо</option>
                        <option value="first">1-е лицо</option>
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="block text-[11px] text-story-ink-muted">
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
                        className="w-full h-8 px-2 rounded-[var(--radius-sm)] bg-story-desk border border-story-border text-[12px] text-story-ink focus:outline-none focus:border-accent"
                      >
                        <option value="inherit">По умолч.</option>
                        <option value="past">Прошедшее</option>
                        <option value="present">Настоящее</option>
                      </select>
                    </label>
                  </div>
                </>
              ) : (
                <p className="text-[12px] text-story-ink-muted">
                  Нет активной главы.
                </p>
              )}
            </section>

            {/* Chapter Memory & Summary */}
            {activeChapter && (
              <section className="px-3.5 py-3 space-y-2.5">
                <InspectorSectionHeader
                  title="Память и сводка"
                  action={
                    chapterSummarySavedNotice ? (
                      <span className="text-[11px] text-accent">Сохранено</span>
                    ) : undefined
                  }
                />

                <SegmentedControl<SceneContextMode>
                  ariaLabel={`Режим памяти главы ${activeChapter.title}`}
                  value={activeChapter.contextMode as SceneContextMode}
                  options={[
                    { value: "full", label: "Полностью" },
                    { value: "summary", label: "Сводка" },
                    { value: "muted", label: "Скрыто" },
                  ]}
                  onChange={(mode) =>
                    void updateScene(activeChapter.id, { contextMode: mode })
                  }
                />

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-story-ink-muted">
                      Сводка главы
                    </span>
                    <button
                      type="button"
                      disabled={Boolean(summarizingSceneIds[activeChapter.id])}
                      onClick={() => void summarizeSceneAction(activeChapter.id)}
                      className="h-6 px-2 rounded-[5px] border border-story-border bg-story-surface hover:bg-story-surface-hover text-[11px] text-story-ink inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {summarizingSceneIds[activeChapter.id] ? (
                        <Loader2 className="w-3 h-3 animate-spin text-accent" />
                      ) : (
                        <Sparkles className="w-3 h-3 text-accent" strokeWidth={1.7} />
                      )}
                      <span>
                        {summarizingSceneIds[activeChapter.id]
                          ? "Генерация…"
                          : activeChapter.summary.trim()
                            ? "Обновить"
                            : "Сгенерировать"}
                      </span>
                    </button>
                  </div>

                  <TextArea
                    rows={3}
                    autoGrow
                    maxAutoHeight={180}
                    showTokenHint
                    focusStatusText={
                      chapterSummarySavedNotice ? "Сохранено" : undefined
                    }
                    value={chapterSummaryDraft}
                    onChange={(e) => setChapterSummaryDraft(e.target.value)}
                    onBlur={() => void persistChapterSummary()}
                    placeholder="Краткие события и итоги главы для памяти соавтора…"
                    className="text-[12px] bg-story-desk border-story-border text-story-ink"
                  />
                </div>
              </section>
            )}

            {/* Chapter Location & Time */}
            <section className="px-3.5 py-3 space-y-2.5">
              <InspectorSectionHeader
                title="Место и время действия"
                action={
                  hudSavedNotice ? (
                    <span className="text-[11px] text-accent">Сохранено</span>
                  ) : undefined
                }
              />

              <div className="rounded-[var(--radius-md)] bg-story-desk border border-story-border px-3 py-2.5 flex flex-col gap-2">
                <div>
                  <button
                    type="button"
                    aria-expanded={isLocationPickerOpen}
                    onClick={() => setIsLocationPickerOpen((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <div className="text-[10.5px] text-story-ink-muted">
                        Локация
                      </div>
                      <div className="text-[12.5px] font-medium text-story-ink group-hover:text-accent transition-colors truncate mt-px">
                        {hudDraft.currentLocationName.trim() || "Не указана"}
                      </div>
                    </div>
                    <ChevronDown
                      className={[
                        "w-3.5 h-3.5 text-story-ink-muted shrink-0 transition-transform duration-150",
                        isLocationPickerOpen ? "rotate-180 text-accent" : "",
                      ].join(" ")}
                      strokeWidth={1.7}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isLocationPickerOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={SPRING_COLLAPSE}
                        className="overflow-hidden"
                      >
                        <div className="pt-2 space-y-1.5">
                          {locations.length > 0 && (
                            <select
                              value={hudDraft.currentLocationId ?? ""}
                              onChange={(e) => {
                                const locId = e.target.value || null;
                                const loc = locations.find(
                                  (l) => l.id === locId
                                );
                                void persistHud({
                                  ...hudDraft,
                                  currentLocationId: locId,
                                  currentLocationName:
                                    loc?.name ?? hudDraft.currentLocationName,
                                });
                              }}
                              className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-story-surface border border-story-border text-[12px] text-story-ink focus:outline-none focus:border-accent"
                            >
                              <option value="">Без привязки к Кодексу</option>
                              {locations.map((loc) => (
                                <option key={loc.id} value={loc.id}>
                                  {loc.name}
                                </option>
                              ))}
                            </select>
                          )}
                          <TextInput
                            value={hudDraft.currentLocationName}
                            onChange={(e) =>
                              setHudDraft({
                                ...hudDraft,
                                currentLocationName: e.target.value,
                              })
                            }
                            onBlur={() => void persistHud(hudDraft)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void persistHud(hudDraft);
                                setIsLocationPickerOpen(false);
                              }
                            }}
                            placeholder="Например, Северный причал"
                            className="bg-story-surface border-story-border text-story-ink"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="h-px bg-story-border" />

                <div className="grid grid-cols-2 gap-2">
                  <label className="block min-w-0">
                    <span className="block text-[10.5px] text-story-ink-muted">
                      Время суток
                    </span>
                    <input
                      type="text"
                      value={hudDraft.timeOfDay}
                      onChange={(e) =>
                        setHudDraft({ ...hudDraft, timeOfDay: e.target.value })
                      }
                      onBlur={() => void persistHud(hudDraft)}
                      placeholder="Сумерки"
                      className="w-full bg-transparent text-[12px] text-story-ink placeholder:text-story-ink-muted/70 focus:outline-none mt-px truncate"
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="block text-[10.5px] text-story-ink-muted">
                      Дата / период
                    </span>
                    <input
                      type="text"
                      value={hudDraft.dateLabel}
                      onChange={(e) =>
                        setHudDraft({ ...hudDraft, dateLabel: e.target.value })
                      }
                      onBlur={() => void persistHud(hudDraft)}
                      placeholder="14 октября"
                      className="w-full bg-transparent text-[12px] text-story-ink placeholder:text-story-ink-muted/70 focus:outline-none mt-px truncate"
                    />
                  </label>
                </div>
              </div>
            </section>

            {/* Active Characters & Entities in Chapter */}
            <section className="px-3.5 py-3 space-y-2.5">
              <InspectorSectionHeader
                title={`В главе (${activeCastEntries.length})`}
                action={
                  <button
                    type="button"
                    onClick={() => setShowQuickChar((v) => !v)}
                    className="h-6 px-2 rounded-[5px] border border-story-border bg-story-surface hover:bg-story-surface-hover text-[11px] text-story-ink inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-3 h-3 text-accent" strokeWidth={1.7} />
                    <span>Персонаж</span>
                  </button>
                }
              />

              <AnimatePresence initial={false}>
                {showQuickChar && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING_COLLAPSE}
                    className="overflow-hidden"
                  >
                    <div className="rounded-[var(--radius-sm)] border border-story-border bg-story-desk p-2.5 space-y-2">
                      <TextInput
                        value={quickCharName}
                        onChange={(e) => setQuickCharName(e.target.value)}
                        placeholder="Имя персонажа"
                        autoFocus
                        className="bg-story-surface border-story-border text-story-ink"
                      />
                      <TextInput
                        value={quickCharRole}
                        onChange={(e) => setQuickCharRole(e.target.value)}
                        placeholder="Роль (опционально)"
                        className="bg-story-surface border-story-border text-story-ink"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleCreateQuickChar();
                          }
                        }}
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowQuickChar(false)}
                          className="h-6 px-2 rounded-[5px] border border-story-border text-[11px] text-story-ink-muted hover:text-story-ink cursor-pointer"
                        >
                          Отмена
                        </button>
                        <button
                          type="button"
                          disabled={!quickCharName.trim()}
                          onClick={() => void handleCreateQuickChar()}
                          className="h-6 px-2.5 rounded-[5px] bg-accent hover:bg-accent-hover disabled:opacity-40 text-[11px] font-semibold text-on-accent cursor-pointer"
                        >
                          Добавить
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {activeCastEntries.length === 0 ? (
                <p className="text-[12px] text-story-ink-muted">
                  Добавьте персонажей или локации в Кодекс, чтобы включить их в
                  контекст главы.
                </p>
              ) : (
                <div className="rounded-[var(--radius-md)] border border-story-border bg-story-desk divide-y divide-story-border overflow-hidden">
                  {activeCastEntries.map((entry) => {
                    const isPinnedAlways = entry.alwaysInclude;
                    const isCurrentLocOnly =
                      !isPinnedAlways &&
                      !entry.isActiveInScene &&
                      worldState.currentLocationId === entry.id;
                    return (
                      <div
                        key={entry.id}
                        className="px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenCodex(entry.id)}
                          className="text-left min-w-0 flex-1 cursor-pointer group"
                        >
                          <div className="text-[12.5px] font-medium text-story-ink group-hover:text-accent truncate transition-colors">
                            {entry.name}
                          </div>
                          <div className="text-[11px] text-story-ink-muted truncate">
                            {getCodexTypeLabel(entry.entryType)}
                          </div>
                        </button>
                        {isPinnedAlways ? (
                          <button
                            type="button"
                            onClick={() => onOpenCodex(entry.id)}
                            title="Всегда включено в контекст. Изменить можно в Кодексе."
                            className="px-2 py-0.5 rounded-[5px] bg-accent-subtle border border-accent/35 text-[10.5px] font-medium text-accent shrink-0 cursor-pointer hover:bg-accent-surface transition-colors"
                          >
                            Всегда
                          </button>
                        ) : isCurrentLocOnly ? (
                          <span
                            title="Включено как текущая локация главы"
                            className="px-2 py-0.5 rounded-[5px] bg-story-surface border border-story-border text-[10.5px] text-story-ink-muted shrink-0"
                          >
                            Локация
                          </span>
                        ) : (
                          <Toggle
                            ariaLabel={`В главе: ${entry.name}`}
                            checked={entry.isActiveInScene}
                            onChange={(checked) =>
                              void toggleEntryActiveInScene(entry.id, checked)
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {inactiveCharacters.length > 0 && (
                <label className="block space-y-1 pt-1">
                  <span className="block text-[11px] text-story-ink-muted">
                    Быстро ввести персонажа в главу
                  </span>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        void toggleEntryActiveInScene(e.target.value, true);
                      }
                    }}
                    className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-story-desk border border-story-border text-[12px] text-story-ink focus:outline-none focus:border-accent"
                  >
                    <option value="">Выбрать персонажа из Кодекса…</option>
                    {inactiveCharacters.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </section>
          </div>
        )}

        {activeTab === "codex" && (
          <div className="px-3.5 py-3 space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenCodex()}
                className="flex-1 h-8 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-on-accent text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span>Открыть Кодекс</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenCodex(
                    null,
                    codexFilter === "all" ? "npc" : codexFilter
                  )
                }
                title="Создать запись"
                aria-label="Создать запись в Кодексе"
                className="h-8 w-8 rounded-[var(--radius-sm)] bg-story-surface border border-story-border hover:border-accent/50 text-story-ink inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4 text-accent" />
              </button>
            </div>

            <TextInput
              value={codexSearch}
              onChange={(e) => setCodexSearch(e.target.value)}
              placeholder="Поиск по Кодексу…"
              className="bg-story-desk border-story-border text-story-ink"
            />

            <div className="flex flex-wrap gap-1">
              {(
                [
                  ["all", "Все"],
                  ["npc", "Персонажи"],
                  ["location", "Локации"],
                  ["faction", "Фракции"],
                  ["lore", "Лор"],
                ] as ["all" | CodexEntryType, string][]
              ).map(([id, label]) => {
                const isActive = codexFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setCodexFilter(id)}
                    className={[
                      "relative px-2 py-0.5 rounded-[5px] text-[11px] transition-colors duration-150 cursor-pointer",
                      isActive
                        ? "text-accent font-medium"
                        : "bg-story-desk border border-story-border text-story-ink-muted hover:text-story-ink",
                    ].join(" ")}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="story-codex-filter-pill"
                        transition={SPRING_TAB}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[5px] bg-accent-subtle border border-accent/40 pointer-events-none"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>

            {filteredCodex.length === 0 ? (
              <div className="rounded-[var(--radius-sm)] border border-story-border bg-story-desk px-3 py-6 text-center space-y-2">
                {codexEntries.length === 0 ? (
                  <>
                    <div className="text-[12.5px] font-medium text-story-ink">
                      Пока нет записей в Кодексе
                    </div>
                    <p className="text-[11.5px] text-story-ink-muted">
                      Добавьте персонажей, локации или заметки о мире, чтобы
                      соавтор помнил детали.
                    </p>
                  </>
                ) : codexSearch.trim() ? (
                  <>
                    <div className="text-[12.5px] font-medium text-story-ink">
                      Ничего не найдено по запросу
                    </div>
                    <button
                      type="button"
                      onClick={() => setCodexSearch("")}
                      className="text-[11.5px] text-accent hover:underline cursor-pointer"
                    >
                      Сбросить поиск
                    </button>
                  </>
                ) : (
                  <div className="text-[12px] text-story-ink-muted">
                    Нет записей в этой категории
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-[var(--radius-md)] border border-story-border bg-story-desk divide-y divide-story-border overflow-hidden">
                {filteredCodex.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenCodex(entry.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer group"
                    >
                      <div className="text-[12.5px] font-medium text-story-ink group-hover:text-accent truncate transition-colors">
                        {entry.name}
                      </div>
                      <div className="text-[11px] text-story-ink-muted truncate">
                        {getCodexTypeLabel(entry.entryType)}
                        {entry.aliases.length > 0
                          ? ` · ${entry.aliases.join(", ")}`
                          : ""}
                      </div>
                    </button>

                    {entry.alwaysInclude ? (
                      <button
                        type="button"
                        onClick={() => onOpenCodex(entry.id)}
                        title="Всегда включено в контекст. Изменить можно в Кодексе."
                        className="px-2 py-0.5 rounded-[5px] bg-accent-subtle border border-accent/35 text-[10.5px] font-medium text-accent shrink-0 cursor-pointer hover:bg-accent-surface transition-colors"
                      >
                        Всегда
                      </button>
                    ) : (
                      <Toggle
                        ariaLabel={`В главе: ${entry.name}`}
                        checked={entry.isActiveInScene}
                        onChange={(checked) =>
                          void toggleEntryActiveInScene(entry.id, checked)
                        }
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "xray" && (
          <div className="min-h-full px-3.5 py-3 flex flex-col gap-3">
            <InspectorSectionHeader
              icon={
                <Activity
                  className="w-3.5 h-3.5 text-accent"
                  strokeWidth={1.6}
                />
              }
              title="Состав контекста"
              action={
                <button
                  type="button"
                  onClick={() => void refreshContextPreview()}
                  disabled={isLoadingPreview}
                  className="h-6 px-2 rounded-[5px] border border-story-border bg-story-surface hover:bg-story-surface-hover text-[11px] text-story-ink-muted hover:text-story-ink inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isLoadingPreview ? "animate-spin" : ""}`}
                    strokeWidth={1.6}
                  />
                  <span>Обновить</span>
                </button>
              }
            />

            <div className="rounded-[var(--radius-md)] border border-story-border bg-story-desk p-3 space-y-2">
              <div className="flex items-baseline justify-between gap-2 text-[12px]">
                <span className="text-story-ink-muted">Собранный контекст</span>
                <span className="font-mono tabular-nums text-story-ink">
                  {formatCompactTokens(totalTokens)} /{" "}
                  {formatCompactTokens(contextLimit)}
                  <span className="text-story-ink-muted">
                    {" "}
                    ({Math.round(usagePct)}%)
                  </span>
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-story-surface overflow-hidden flex gap-[2px]">
                {(contextPreview?.blocks ?? []).map((block) => {
                  const widthPct =
                    contextLimit > 0
                      ? Math.max(
                          1.5,
                          (block.estimatedTokens / contextLimit) * 100
                        )
                      : 0;
                  const barBg = CATEGORY_HEX[block.category] ?? "#8a857e";
                  return (
                    <div
                      key={block.id}
                      style={{
                        width: `${widthPct}%`,
                        background: barBg,
                      }}
                      title={`${block.label}: ~${block.estimatedTokens} tok`}
                      className="h-full transition-all duration-300"
                    />
                  );
                })}
              </div>
            </div>

            {(contextPreview?.blocks ?? []).length > 0 && (
              <div className="rounded-[var(--radius-md)] border border-story-border bg-story-desk divide-y divide-story-border overflow-hidden">
                {contextPreview?.blocks.map((block) => {
                  const isExpanded = Boolean(expandedBlocks[block.id]);
                  const dotBg = CATEGORY_HEX[block.category] ?? "#8a857e";
                  return (
                    <div key={block.id}>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedBlocks((prev) => ({
                            ...prev,
                            [block.id]: !prev[block.id],
                          }))
                        }
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-story-surface transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ChevronRight
                            className={`w-3 h-3 text-story-ink-muted shrink-0 transition-transform ${
                              isExpanded ? "rotate-90" : ""
                            }`}
                            strokeWidth={1.6}
                          />
                          <span
                            style={{ background: dotBg }}
                            className="w-2 h-2 rounded-full shrink-0"
                          />
                          <span className="text-[12px] text-story-ink truncate">
                            {block.label}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-story-ink-muted shrink-0">
                          ~{block.estimatedTokens}
                        </span>
                      </button>

                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={SPRING_COLLAPSE}
                            className="overflow-hidden"
                          >
                            <div className="px-3 py-2.5 border-t border-story-border bg-story-rail/70 text-[11.5px] leading-[1.55] font-mono text-story-ink-muted whitespace-pre-wrap [overflow-wrap:anywhere] max-h-60 overflow-y-auto">
                              {block.content}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        )}
      </div>

      <InspectorGenerationFooter
        modelId={activeProfile?.modelId}
        temperature={generation.temperature}
        onOpenSettings={onOpenGenerationSettings}
      />
    </div>
  );
}
