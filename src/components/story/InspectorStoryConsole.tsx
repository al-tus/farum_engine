import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  BookOpen,
  ChevronRight,
  Feather,
  Plus,
  RefreshCw,
  SlidersHorizontal,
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
  type StoryConfig,
  type WorldState,
} from "../../types";
import { SegmentedControl, TextArea, TextInput, Toggle } from "../ui";

export type StoryInspectorTab = "style" | "chapter" | "codex" | "xray";

interface InspectorStoryConsoleProps {
  activeTab: StoryInspectorTab;
  onChangeTab: (tab: StoryInspectorTab) => void;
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
  { id: "xray", label: "X-Ray" },
];

const CATEGORY_COLOR: Record<string, string> = {
  system: "bg-zinc-400",
  world_state: "bg-sky-500",
  lore: "bg-emerald-500",
  lore_mentions: "bg-teal-400",
  scenes: "bg-amber-500",
  history: "bg-accent",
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
    <div className="w-[340px] h-full flex flex-col bg-recessed overflow-hidden">
      {/* Top Tabs */}
      <div className="h-12 px-2.5 border-b border-hairline flex items-center gap-1 shrink-0">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={[
                "relative flex-1 h-8 rounded-[var(--radius-sm)] text-[12px] font-medium transition-colors duration-150 cursor-pointer",
                isActive ? "text-primary" : "text-muted hover:text-primary",
              ].join(" ")}
            >
              {isActive && (
                <motion.span
                  layoutId="story-inspector-tab-pill"
                  transition={SPRING_TAB}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[var(--radius-sm)] bg-elevated border border-hairline pointer-events-none"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {activeTab === "style" && (
          <div className="divide-y divide-hairline">
            <section className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-accent">
                  <Feather className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Стилевой паспорт</span>
                </div>
                {styleSavedNotice && (
                  <span className="text-[11px] font-mono text-accent">
                    Сохранено
                  </span>
                )}
              </div>

              <label className="block space-y-1">
                <span className="block text-[11px] text-muted">
                  Завязка и синопсис мира
                </span>
                <TextArea
                  rows={3}
                  autoGrow
                  maxAutoHeight={180}
                  showTokenHint
                  focusStatusText={styleSavedNotice ? "Сохранено" : undefined}
                  value={styleDraft.synopsis}
                  onChange={(e) =>
                    setStyleDraft({ ...styleDraft, synopsis: e.target.value })
                  }
                  onBlur={() => void persistStyle(styleDraft)}
                  placeholder="Сеттинг, конфликт и ключевые события…"
                  className="text-[12px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-[11px] text-muted">
                  Голос и правила стиля
                </span>
                <TextArea
                  rows={4}
                  autoGrow
                  maxAutoHeight={220}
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
                  className="text-[12px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-[11px] text-muted">
                  Образец слога (1–2 абзаца эталона)
                </span>
                <TextArea
                  rows={4}
                  autoGrow
                  maxAutoHeight={220}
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
                  className="text-[12px]"
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void persistStyle(styleDraft)}
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[11.5px] text-primary cursor-pointer"
                >
                  Сохранить паспорт
                </button>
              </div>
            </section>

            {/* Default Narrative POV */}
            <section className="p-4 space-y-3">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-muted">
                Повествование по умолчанию
              </span>

              <label className="block space-y-1">
                <span className="block text-[11px] text-muted">
                  Фокальный персонаж (POV)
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
                  className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline text-[12px] text-primary focus:outline-none focus:border-accent"
                >
                  <option value="">Всезнающий рассказчик</option>
                  {characters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1.5">
                <span className="block text-[11px] text-muted">Лицо</span>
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

              <div className="space-y-1.5">
                <span className="block text-[11px] text-muted">Время</span>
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
          <div className="divide-y divide-hairline">
            {/* Chapter POV overrides */}
            <section className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted truncate">
                  {activeChapter
                    ? `Глава #${activeChapter.orderIndex}: ${activeChapter.title}`
                    : "Текущая глава"}
                </span>
              </div>

              {activeChapter ? (
                <>
                  <label className="block space-y-1">
                    <span className="block text-[11px] text-muted">
                      POV этой главы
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
                      className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline text-[12px] text-primary focus:outline-none focus:border-accent"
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
                      <span className="block text-[11px] text-muted">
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
                        className="w-full h-8 px-2 rounded-[var(--radius-sm)] bg-canvas border border-hairline text-[12px] text-primary focus:outline-none focus:border-accent"
                      >
                        <option value="inherit">По умолч.</option>
                        <option value="third">3-е лицо</option>
                        <option value="first">1-е лицо</option>
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="block text-[11px] text-muted">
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
                        className="w-full h-8 px-2 rounded-[var(--radius-sm)] bg-canvas border border-hairline text-[12px] text-primary focus:outline-none focus:border-accent"
                      >
                        <option value="inherit">По умолч.</option>
                        <option value="past">Прошедшее</option>
                        <option value="present">Настоящее</option>
                      </select>
                    </label>
                  </div>
                </>
              ) : (
                <p className="text-[12px] text-muted">Нет активной главы.</p>
              )}
            </section>

            {/* Chapter Location & Time */}
            <section className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  Место и время действия
                </span>
                {hudSavedNotice && (
                  <span className="text-[11px] font-mono text-accent">
                    Сохранено
                  </span>
                )}
              </div>

              {locations.length > 0 && (
                <label className="block space-y-1">
                  <span className="block text-[11px] text-muted">
                    Локация из Кодекса
                  </span>
                  <select
                    value={hudDraft.currentLocationId ?? ""}
                    onChange={(e) => {
                      const locId = e.target.value || null;
                      const loc = locations.find((l) => l.id === locId);
                      void persistHud({
                        ...hudDraft,
                        currentLocationId: locId,
                        currentLocationName:
                          loc?.name ?? hudDraft.currentLocationName,
                      });
                    }}
                    className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline text-[12px] text-primary focus:outline-none focus:border-accent"
                  >
                    <option value="">Без привязки к Кодексу</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block space-y-1">
                <span className="block text-[11px] text-muted">
                  Название локации
                </span>
                <TextInput
                  value={hudDraft.currentLocationName}
                  onChange={(e) =>
                    setHudDraft({
                      ...hudDraft,
                      currentLocationName: e.target.value,
                    })
                  }
                  onBlur={() => void persistHud(hudDraft)}
                  placeholder="Например, Северный причал"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="block text-[11px] text-muted">
                    Время суток
                  </span>
                  <TextInput
                    value={hudDraft.timeOfDay}
                    onChange={(e) =>
                      setHudDraft({ ...hudDraft, timeOfDay: e.target.value })
                    }
                    onBlur={() => void persistHud(hudDraft)}
                    placeholder="Сумерки"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="block text-[11px] text-muted">
                    Дата / период
                  </span>
                  <TextInput
                    value={hudDraft.dateLabel}
                    onChange={(e) =>
                      setHudDraft({ ...hudDraft, dateLabel: e.target.value })
                    }
                    onBlur={() => void persistHud(hudDraft)}
                    placeholder="14 октября"
                  />
                </label>
              </div>
            </section>

            {/* Active Characters & Entities in Chapter */}
            <section className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  В главе ({activeCastEntries.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowQuickChar((v) => !v)}
                  className="h-6 px-2 rounded-[4px] border border-hairline bg-canvas hover:bg-elevated text-[11px] text-primary inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3 h-3 text-accent" strokeWidth={1.7} />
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
                    <div className="rounded-[var(--radius-sm)] border border-hairline bg-canvas p-2.5 space-y-2">
                      <TextInput
                        value={quickCharName}
                        onChange={(e) => setQuickCharName(e.target.value)}
                        placeholder="Имя персонажа"
                        autoFocus
                      />
                      <TextInput
                        value={quickCharRole}
                        onChange={(e) => setQuickCharRole(e.target.value)}
                        placeholder="Роль (опционально)"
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
                          className="h-6 px-2 rounded-[4px] border border-hairline text-[11px] text-muted hover:text-primary cursor-pointer"
                        >
                          Отмена
                        </button>
                        <button
                          type="button"
                          disabled={!quickCharName.trim()}
                          onClick={() => void handleCreateQuickChar()}
                          className="h-6 px-2.5 rounded-[4px] bg-accent hover:bg-accent-hover disabled:opacity-40 text-[11px] font-medium text-primary cursor-pointer"
                        >
                          Добавить
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {activeCastEntries.length === 0 ? (
                <p className="text-[12px] text-muted">
                  Добавьте персонажей или локации в Кодекс, чтобы включить их в
                  контекст главы.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {activeCastEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-[var(--radius-sm)] border border-hairline bg-canvas px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenCodex(entry.id)}
                        className="text-left min-w-0 flex-1 cursor-pointer group"
                      >
                        <div className="text-[12.5px] font-medium text-primary group-hover:text-accent truncate">
                          {entry.name}
                        </div>
                        <div className="text-[10.5px] font-mono text-muted truncate">
                          {entry.entryType === "npc"
                            ? "Персонаж"
                            : entry.entryType}
                        </div>
                      </button>
                      <Toggle
                        ariaLabel={`В главе: ${entry.name}`}
                        checked={entry.isActiveInScene}
                        onChange={(checked) =>
                          void toggleEntryActiveInScene(entry.id, checked)
                        }
                      />
                    </div>
                  ))}
                </div>
              )}

              {inactiveCharacters.length > 0 && (
                <label className="block space-y-1 pt-1">
                  <span className="block text-[11px] text-muted">
                    Быстро ввести персонажа в главу
                  </span>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        void toggleEntryActiveInScene(e.target.value, true);
                      }
                    }}
                    className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline text-[12px] text-primary focus:outline-none focus:border-accent"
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
          <div className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenCodex()}
                className="flex-1 h-8 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-white text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" strokeWidth={1.7} />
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
                className="h-8 w-8 rounded-[var(--radius-sm)] bg-elevated border border-hairline hover:border-accent text-primary inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4 text-accent" />
              </button>
            </div>

            <TextInput
              value={codexSearch}
              onChange={(e) => setCodexSearch(e.target.value)}
              placeholder="Поиск по Кодексу…"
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
                    onClick={() => setCodexFilter(id)}
                    className={[
                      "relative px-2 py-0.5 rounded-[4px] text-[11px] transition-colors duration-150 cursor-pointer",
                      isActive
                        ? "text-accent font-medium"
                        : "bg-canvas border border-hairline text-muted hover:text-primary",
                    ].join(" ")}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="story-codex-filter-pill"
                        transition={SPRING_TAB}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[4px] bg-accent-subtle border border-accent/40 pointer-events-none"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>

            {filteredCodex.length === 0 ? (
              <div className="rounded-[var(--radius-sm)] border border-hairline bg-canvas px-3 py-6 text-center text-[12px] text-muted">
                Ничего не найдено
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredCodex.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-[var(--radius-sm)] border border-hairline bg-canvas px-2.5 py-2 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenCodex(entry.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer group"
                    >
                      <div className="text-[12.5px] font-medium text-primary group-hover:text-accent truncate">
                        {entry.name}
                      </div>
                      <div className="text-[10.5px] font-mono text-muted truncate">
                        {entry.entryType === "npc" ? "Персонаж" : entry.entryType}
                        {entry.aliases.length > 0
                          ? ` · ${entry.aliases.join(", ")}`
                          : ""}
                      </div>
                    </button>

                    <Toggle
                      ariaLabel={`В главе: ${entry.name}`}
                      checked={entry.isActiveInScene}
                      onChange={(checked) =>
                        void toggleEntryActiveInScene(entry.id, checked)
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "xray" && (
          <div className="p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
                <Activity className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                <span>Context X-Ray</span>
              </div>
              <button
                type="button"
                onClick={() => void refreshContextPreview()}
                disabled={isLoadingPreview}
                className="h-6 px-2 rounded-[4px] border border-hairline bg-canvas hover:bg-elevated text-[11px] text-muted hover:text-primary inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isLoadingPreview ? "animate-spin" : ""}`}
                  strokeWidth={1.6}
                />
                <span>Обновить</span>
              </button>
            </div>

            <div className="rounded-[var(--radius-md)] border border-hairline bg-canvas p-3 space-y-2">
              <div className="flex items-baseline justify-between text-[12px]">
                <span className="text-muted">Собранный контекст</span>
                <span className="font-mono text-primary">
                  {formatCompactTokens(totalTokens)} /{" "}
                  {formatCompactTokens(contextLimit)}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-elevated overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-300"
                  style={{ width: `${usagePct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              {(contextPreview?.blocks ?? []).map((block) => {
                const isExpanded = Boolean(expandedBlocks[block.id]);
                const dotColor = CATEGORY_COLOR[block.category] ?? "bg-zinc-400";
                return (
                  <div
                    key={block.id}
                    className="rounded-[var(--radius-sm)] border border-hairline bg-canvas overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBlocks((prev) => ({
                          ...prev,
                          [block.id]: !prev[block.id],
                        }))
                      }
                      className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-elevated/50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ChevronRight
                          className={`w-3 h-3 text-muted shrink-0 transition-transform ${
                            isExpanded ? "rotate-90" : ""
                          }`}
                          strokeWidth={1.6}
                        />
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`}
                        />
                        <span className="text-[12px] text-primary truncate">
                          {block.label}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-muted shrink-0">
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
                          <div className="px-3 py-2.5 border-t border-hairline bg-recessed/60 text-[11.5px] leading-[1.55] font-mono text-muted whitespace-pre-wrap [overflow-wrap:anywhere] max-h-60 overflow-y-auto">
                            {block.content}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>

            {/* Model summary */}
            <div className="pt-2 border-t border-hairline space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
                <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Модель</span>
              </div>
              <div className="rounded-md bg-canvas border border-hairline px-2.5 py-2 flex items-center justify-between gap-2">
                <span className="text-[12px] font-mono text-primary truncate">
                  {activeProfile?.modelId || "Не выбрана"}
                </span>
                <span className="text-[11px] font-mono text-muted shrink-0">
                  T={generation.temperature.enabled ? generation.temperature.value.toFixed(2) : "—"}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenGenerationSettings}
                className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12px] font-medium text-primary transition-colors duration-150 cursor-pointer"
              >
                Параметры генерации…
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
