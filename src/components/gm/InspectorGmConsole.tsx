import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  Anchor,
  BookMarked,
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { applyMessageMacros } from "../../lib/macros";
import { SPRING_COLLAPSE, SPRING_POP, SPRING_TAB } from "../../lib/motion";
import {
  createDefaultGmConfig,
  createDefaultWorldState,
  formatEffectiveNpcStatus,
  type CodexEntryType,
  type ContextPreviewBlock,
  type GmConfig,
  type NpcDynamicState,
  type WorldState,
} from "../../types";
import { SecretField, TextArea, TextInput, Toggle } from "../ui";

export type GmInspectorTab = "scene" | "codex" | "screen" | "xray";

interface InspectorGmConsoleProps {
  activeTab: GmInspectorTab;
  onChangeTab: (tab: GmInspectorTab) => void;
  onOpenCodex: (
    entryId?: string | null,
    createType?: CodexEntryType | null
  ) => void;
  onOpenArchivistReview?: () => void;
  onOpenArchivistSettings?: () => void;
  onOpenGenerationSettings: () => void;
}

const TABS: { id: GmInspectorTab; label: string }[] = [
  { id: "scene", label: "Сцена" },
  { id: "codex", label: "Кодекс" },
  { id: "screen", label: "Ширма" },
  { id: "xray", label: "X-Ray" },
];

const CATEGORY_COLOR: Record<string, string> = {
  system: "bg-zinc-400",
  world_state: "bg-sky-500",
  lore: "bg-emerald-500",
  lore_mentions: "bg-teal-400",
  lore_radar: "bg-zinc-500",
  scenes: "bg-amber-500",
  pinned: "bg-violet-400",
  history: "bg-accent",
  scratchpad: "bg-rose-400",
};

const SECRET_TOKEN = "__FATUM_SECRET_PLACEHOLDER__";

function maskSecretsForXRay(block: ContextPreviewBlock): string[] {
  if (block.category === "scratchpad") {
    return ["### За ширмой Мастера\n", SECRET_TOKEN];
  }

  let text = block.content;
  text = text.replace(
    /### Внутренние режиссёрские приёмы Мастера[\s\S]*?(?=\n\n---|\n###|$)/gi,
    `### Внутренние режиссёрские приёмы Мастера\n${SECRET_TOKEN}`
  );
  text = text.replace(
    /### Несинхронизированные тайны недавних ходов[\s\S]*?(?=\n\n---|\n###|$)/gi,
    `### За ширмой Мастера\n${SECRET_TOKEN}`
  );
  text = text.replace(
    /### Скрытые правила Мастера[\s\S]*?(?=\n\n---|\n###|$)/gi,
    `### Скрытые правила Мастера\n${SECRET_TOKEN}`
  );
  text = text.replace(
    /\|\s*\[GM SECRET\]:[^\n]*/gi,
    `| ${SECRET_TOKEN}`
  );
  text = text.replace(
    /(?:-\s*)?\[GM SECRET[^\]]*\]:[^\n]*/gi,
    SECRET_TOKEN
  );

  return text.split(SECRET_TOKEN);
}

function formatCompactTokens(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return k >= 100 ? `${Math.round(k)}k` : `${k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(n);
}

export function InspectorGmConsole({
  activeTab,
  onChangeTab,
  onOpenCodex,
  onOpenArchivistReview,
  onOpenArchivistSettings,
  onOpenGenerationSettings,
}: InspectorGmConsoleProps) {
  const {
    activeChat,
    codexEntries,
    worldState,
    gmScratchpad,
    contextPreview,
    isLoadingPreview,
    isArchivingActiveChat,
    pendingPatchesCount,
    archivistError,
    clearArchivistError,
    runArchivist,
    updateWorldState,
    updateGmScratchpad,
    updateGmConfig,
    saveCodexEntry,
    toggleEntryActiveInScene,
    createCodexLink,
    refreshContextPreview,
    activePersonaName,
  } = useChat();
  const { settings } = useSettings();
  const { generation } = settings;
  const displayUserName = activePersonaName;

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  // Local drafts synced with store
  const [hudDraft, setHudDraft] = useState<WorldState>(createDefaultWorldState);
  const [newItemInput, setNewItemInput] = useState("");
  const [newQuestInput, setNewQuestInput] = useState("");
  const [hudSavedNotice, setHudSavedNotice] = useState(false);

  // Quick NPC creation inside Scene tab
  const [showQuickNpc, setShowQuickNpc] = useState(false);
  const [quickNpcName, setQuickNpcName] = useState("");
  const [quickNpcRole, setQuickNpcRole] = useState("");

  // Codex mini tab search & filter
  const [codexSearch, setCodexSearch] = useState("");
  const [codexFilter, setCodexFilter] = useState<"all" | CodexEntryType>("all");

  // GM Screen (Scratchpad + Hidden rules)
  const [scratchDraft, setScratchDraft] = useState("");
  const [scratchSavedNotice, setScratchSavedNotice] = useState(false);
  const [gmDraft, setGmDraft] = useState<GmConfig>(createDefaultGmConfig);
  const [gmSavedNotice, setGmSavedNotice] = useState(false);

  // X-Ray expanded blocks & spoiler shield
  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>(
    {}
  );
  const [hideSecretsInXRay, setHideSecretsInXRay] = useState(true);

  useEffect(() => {
    setHudDraft(worldState);
  }, [activeChat?.id, worldState]);

  useEffect(() => {
    setScratchDraft(gmScratchpad);
  }, [activeChat?.id, gmScratchpad]);

  useEffect(() => {
    setGmDraft(activeChat?.gmConfig ?? createDefaultGmConfig());
  }, [activeChat?.id, activeChat?.gmConfig]);

  const locations = useMemo(
    () => codexEntries.filter((e) => e.entryType === "location"),
    [codexEntries]
  );

  const npcs = useMemo(
    () => codexEntries.filter((e) => e.entryType === "npc"),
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

  const inactiveNpcs = useMemo(
    () => npcs.filter((e) => !e.isActiveInScene),
    [npcs]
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

  const persistHud = async (next: WorldState) => {
    setHudDraft(next);
    await updateWorldState(next);
    setHudSavedNotice(true);
    window.setTimeout(() => setHudSavedNotice(false), 1200);
  };

  const persistScratchpad = async (value: string) => {
    await updateGmScratchpad(value);
    setScratchSavedNotice(true);
    window.setTimeout(() => setScratchSavedNotice(false), 1200);
  };

  const persistGmConfig = async (nextConfig: GmConfig) => {
    if (!activeChat) return;
    setGmDraft(nextConfig);
    await updateGmConfig(activeChat.id, nextConfig);
    setGmSavedNotice(true);
    window.setTimeout(() => setGmSavedNotice(false), 1200);
  };

  const handleCreateQuickNpc = async () => {
    const name = quickNpcName.trim();
    if (!name || !activeChat) return;
    const saved = await saveCodexEntry({
      id: "",
      chatId: activeChat.id,
      entryType: "npc",
      name,
      aliases: [],
      staticTraits: {
        role: quickNpcRole.trim() || undefined,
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
    if (worldState.currentLocationId) {
      try {
        await createCodexLink(
          saved.id,
          worldState.currentLocationId,
          "located_in",
          ""
        );
      } catch {
        // ignore if link fails
      }
    }
    setQuickNpcName("");
    setQuickNpcRole("");
    setShowQuickNpc(false);
  };

  const handleAddRule = () => {
    const nextRule = {
      id: `rule_${Date.now()}`,
      title: "Новое правило",
      content: "",
      enabled: true,
      builtin: false,
    };
    void persistGmConfig({
      ...gmDraft,
      hiddenRules: [...gmDraft.hiddenRules, nextRule],
    });
  };

  const toggleBlock = (id: string) => {
    setExpandedBlocks((prev) => ({ ...prev, [id]: !prev[id] }));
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
    <div className="w-[340px] h-full flex flex-col bg-recessed overflow-hidden">
      {/* Top Tabs — unified pill style aligned with h-12 ChatHeader */}
      <nav
        aria-label="Консоль Мастера"
        className="h-12 px-2.5 border-b border-hairline flex items-center gap-1 shrink-0"
      >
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
                  layoutId="gm-inspector-tab-pill"
                  transition={SPRING_TAB}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[var(--radius-sm)] bg-elevated border border-hairline pointer-events-none"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Archivist Memory Sync Bar */}
      <div className="px-3 py-2 border-b border-hairline bg-recessed flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          disabled={isArchivingActiveChat}
          onClick={() => void runArchivist({ type: "sinceLastSync" })}
          className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:bg-elevated text-[11.5px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer disabled:opacity-60"
        >
          {isArchivingActiveChat ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" strokeWidth={1.6} />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
          )}
          <span>
            {isArchivingActiveChat ? "Синхронизация…" : "Синхронизировать память"}
          </span>
        </button>

        <AnimatePresence>
          {pendingPatchesCount > 0 && onOpenArchivistReview && (
            <motion.button
              key="gm-console-archivist-badge"
              type="button"
              data-press="none"
              onClick={onOpenArchivistReview}
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.88 }}
              whileTap={{ scale: 0.95 }}
              transition={SPRING_POP}
              className="h-7 px-2 rounded-[var(--radius-sm)] border border-accent/40 bg-accent-subtle text-accent text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <BookMarked className="w-3 h-3" strokeWidth={1.6} />
              <span>Память: +{pendingPatchesCount}</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {archivistError && (activeTab === "scene" || activeTab === "codex") && (
          <div className="m-3 mb-0 rounded-[var(--radius-sm)] border border-accent/40 bg-accent-subtle p-2.5 space-y-2">
            <div className="text-[11.5px] text-primary leading-snug">
              {archivistError}
            </div>
            <div className="flex items-center gap-2">
              {onOpenArchivistSettings && (
                <button
                  type="button"
                  onClick={onOpenArchivistSettings}
                  className="h-6 px-2 rounded-[4px] bg-canvas border border-hairline text-[11px] text-accent hover:border-accent cursor-pointer"
                >
                  Настроить Архивариуса
                </button>
              )}
              <button
                type="button"
                onClick={clearArchivistError}
                className="h-6 px-2 rounded-[4px] text-[11px] text-muted hover:text-primary cursor-pointer"
              >
                Скрыть
              </button>
            </div>
          </div>
        )}
        {activeTab === "scene" && (
          <div className="divide-y divide-hairline">
            {/* World State HUD */}
            <section className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
                  <Compass className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                  <span>World State HUD</span>
                </div>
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
                      const locObj = locations.find((l) => l.id === locId);
                      void persistHud({
                        ...hudDraft,
                        currentLocationId: locId,
                        currentLocationName: locObj
                          ? locObj.name
                          : hudDraft.currentLocationName,
                      });
                    }}
                    className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline focus:border-accent text-[12px] text-primary focus:outline-none"
                  >
                    <option value="">Без привязки</option>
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
                  Название текущей локации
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
                  placeholder="Напр.: Таверна «Старый маяк»"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="block text-[11px] text-muted">Дата / день</span>
                  <TextInput
                    value={hudDraft.dateLabel}
                    onChange={(e) =>
                      setHudDraft({ ...hudDraft, dateLabel: e.target.value })
                    }
                    onBlur={() => void persistHud(hudDraft)}
                    placeholder="День 1"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="block text-[11px] text-muted">Время суток</span>
                  <TextInput
                    value={hudDraft.timeOfDay}
                    onChange={(e) =>
                      setHudDraft({ ...hudDraft, timeOfDay: e.target.value })
                    }
                    onBlur={() => void persistHud(hudDraft)}
                    placeholder="Поздний вечер"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="block text-[11px] text-muted">
                  Состояние протагониста
                </span>
                <TextInput
                  value={hudDraft.protagonistStatus}
                  onChange={(e) =>
                    setHudDraft({
                      ...hudDraft,
                      protagonistStatus: e.target.value,
                    })
                  }
                  onBlur={() => void persistHud(hudDraft)}
                  placeholder="Здоров, уставший, скрытный…"
                />
              </label>

              {/* Inventory chips */}
              <div className="space-y-1.5">
                <span className="block text-[11px] text-muted">Инвентарь</span>
                {hudDraft.inventory.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {hudDraft.inventory.map((item, idx) => (
                      <span
                        key={`${item}-${idx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-canvas border border-hairline text-[11.5px] text-primary"
                      >
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void persistHud({
                              ...hudDraft,
                              inventory: hudDraft.inventory.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="text-muted hover:text-accent cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex gap-1.5">
                  <TextInput
                    value={newItemInput}
                    onChange={(e) => setNewItemInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newItemInput.trim()) {
                        e.preventDefault();
                        const val = newItemInput.trim();
                        setNewItemInput("");
                        void persistHud({
                          ...hudDraft,
                          inventory: [...hudDraft.inventory, val],
                        });
                      }
                    }}
                    placeholder="Добавить предмет…"
                  />
                  <button
                    type="button"
                    disabled={!newItemInput.trim()}
                    onClick={() => {
                      if (!newItemInput.trim()) return;
                      const val = newItemInput.trim();
                      setNewItemInput("");
                      void persistHud({
                        ...hudDraft,
                        inventory: [...hudDraft.inventory, val],
                      });
                    }}
                    className="h-8 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline text-primary disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Active Quests */}
              <div className="space-y-1.5">
                <span className="block text-[11px] text-muted">
                  Активные цели / квесты
                </span>
                {hudDraft.activeQuests.length > 0 && (
                  <div className="space-y-1">
                    {hudDraft.activeQuests.map((quest, idx) => (
                      <div
                        key={`${quest}-${idx}`}
                        className="px-2.5 py-1 rounded-[var(--radius-sm)] bg-canvas border border-hairline flex items-center justify-between gap-2 text-[11.5px] text-primary"
                      >
                        <span className="truncate">{quest}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void persistHud({
                              ...hudDraft,
                              activeQuests: hudDraft.activeQuests.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="text-muted hover:text-accent cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-1.5">
                  <TextInput
                    value={newQuestInput}
                    onChange={(e) => setNewQuestInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newQuestInput.trim()) {
                        e.preventDefault();
                        const val = newQuestInput.trim();
                        setNewQuestInput("");
                        void persistHud({
                          ...hudDraft,
                          activeQuests: [...hudDraft.activeQuests, val],
                        });
                      }
                    }}
                    placeholder="Добавить цель…"
                  />
                  <button
                    type="button"
                    disabled={!newQuestInput.trim()}
                    onClick={() => {
                      if (!newQuestInput.trim()) return;
                      const val = newQuestInput.trim();
                      setNewQuestInput("");
                      void persistHud({
                        ...hudDraft,
                        activeQuests: [...hudDraft.activeQuests, val],
                      });
                    }}
                    className="h-8 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline text-primary disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </section>

            {/* Active Cast ("Who is in the room") */}
            <section className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
                  <Eye className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                  <span>В сцене ({activeCastEntries.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickNpc((v) => !v)}
                  className="h-6 px-2 rounded-[4px] border border-hairline bg-canvas hover:bg-elevated text-[11px] text-primary inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer"
                >
                  <UserPlus className="w-3 h-3 text-accent" strokeWidth={1.7} />
                  <span>NPC</span>
                </button>
              </div>

              <AnimatePresence initial={false}>
                {showQuickNpc && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING_COLLAPSE}
                    className="overflow-hidden"
                  >
                    <div className="rounded-[var(--radius-sm)] border border-hairline bg-canvas p-2.5 space-y-2">
                      <TextInput
                        value={quickNpcName}
                        onChange={(e) => setQuickNpcName(e.target.value)}
                        placeholder="Имя NPC…"
                        autoFocus
                      />
                      <TextInput
                        value={quickNpcRole}
                        onChange={(e) => setQuickNpcRole(e.target.value)}
                        placeholder="Роль (опционально)…"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleCreateQuickNpc();
                          }
                        }}
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowQuickNpc(false)}
                          className="h-6 px-2 rounded-[4px] border border-hairline text-[11px] text-muted hover:text-primary cursor-pointer"
                        >
                          Отмена
                        </button>
                        <button
                          type="button"
                          disabled={!quickNpcName.trim()}
                          onClick={() => void handleCreateQuickNpc()}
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
                <div className="rounded-[var(--radius-sm)] border border-hairline bg-canvas px-3 py-4 text-center text-[12px] text-muted">
                  В текущей сцене никого из Кодекса нет.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {activeCastEntries.map((entry) => {
                    const npcDyn =
                      entry.entryType === "npc"
                        ? (entry.dynamicState as Partial<NpcDynamicState>)
                        : null;
                    const isAnchored =
                      npcDyn?.statusPersistence === "anchored" &&
                      Boolean((npcDyn.status ?? "").trim());
                    const effectiveStatus = npcDyn
                      ? formatEffectiveNpcStatus(npcDyn)
                      : "";

                    return (
                      <div
                        key={entry.id}
                        className="rounded-[var(--radius-sm)] border border-hairline bg-canvas px-2.5 py-2 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenCodex(entry.id)}
                          className="text-left min-w-0 flex-1 cursor-pointer group"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-[12.5px] font-medium text-primary group-hover:text-accent truncate">
                              {entry.name}
                            </span>
                            {entry.updatedByAi && (
                              <Sparkles className="w-3 h-3 text-accent shrink-0" />
                            )}
                          </div>
                          <div className="text-[10.5px] font-mono text-muted flex items-center gap-1 truncate">
                            <span className="shrink-0">
                              {entry.entryType}
                              {entry.alwaysInclude ? " · всегда" : ""}
                            </span>
                            {entry.entryType === "npc" && (
                              <>
                                <span>·</span>
                                {isAnchored && (
                                  <Anchor
                                    className="w-[11px] h-[11px] text-muted shrink-0"
                                    strokeWidth={1.7}
                                  />
                                )}
                                <span className="truncate">
                                  {applyMessageMacros(
                                    effectiveStatus,
                                    entry.name,
                                    displayUserName
                                  )}
                                </span>
                              </>
                            )}
                          </div>
                        </button>

                        <Toggle
                          ariaLabel={`В сцене: ${entry.name}`}
                          checked={entry.isActiveInScene}
                          onChange={(checked) =>
                            void toggleEntryActiveInScene(entry.id, checked)
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {inactiveNpcs.length > 0 && (
                <label className="block space-y-1 pt-1">
                  <span className="block text-[11px] text-muted">
                    Быстро ввести NPC в сцену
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
                    <option value="">Выбрать NPC из Кодекса…</option>
                    {inactiveNpcs.map((npc) => (
                      <option key={npc.id} value={npc.id}>
                        {npc.name}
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
                  ["npc", "NPC"],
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
                        layoutId="gm-codex-filter-pill"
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
                {filteredCodex.map((entry) => {
                  const npcDyn =
                    entry.entryType === "npc"
                      ? (entry.dynamicState as Partial<NpcDynamicState>)
                      : null;
                  const isAnchored =
                    npcDyn?.statusPersistence === "anchored" &&
                    Boolean((npcDyn.status ?? "").trim());
                  const effectiveStatus = npcDyn
                    ? formatEffectiveNpcStatus(npcDyn)
                    : "";

                  return (
                    <div
                      key={entry.id}
                      className="rounded-[var(--radius-sm)] border border-hairline bg-canvas px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenCodex(entry.id)}
                        className="text-left min-w-0 flex-1 cursor-pointer group"
                      >
                        <div className="flex items-center gap-1.5">
                          {entry.updatedByAi && (
                            <span
                              title="Обновлено Архивариусом"
                              className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
                            />
                          )}
                          <span className="text-[12.5px] font-medium text-primary group-hover:text-accent truncate">
                            {entry.name}
                          </span>
                        </div>
                        <div className="text-[10.5px] font-mono text-muted flex items-center gap-1 truncate">
                          <span className="shrink-0">
                            {entry.entryType}
                            {entry.aliases.length > 0
                              ? ` · ${entry.aliases.join(", ")}`
                              : ""}
                          </span>
                          {entry.entryType === "npc" && (
                            <>
                              <span>·</span>
                              {isAnchored && (
                                <Anchor
                                  className="w-[11px] h-[11px] text-muted shrink-0"
                                  strokeWidth={1.7}
                                />
                              )}
                              <span className="truncate">
                                {applyMessageMacros(
                                  effectiveStatus,
                                  entry.name,
                                  displayUserName
                                )}
                              </span>
                            </>
                          )}
                        </div>
                      </button>

                      <Toggle
                        ariaLabel={`В сцене: ${entry.name}`}
                        checked={entry.isActiveInScene}
                        onChange={(checked) =>
                          void toggleEntryActiveInScene(entry.id, checked)
                        }
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "screen" && (
          <div className="divide-y divide-hairline">
            {/* Fog of War / GM Scratchpad */}
            <section className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-accent">
                  <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Ширма ГМа (Fog of War)</span>
                </div>
                {scratchSavedNotice && (
                  <span className="text-[11px] font-mono text-accent">
                    Сохранено
                  </span>
                )}
              </div>

              <p className="text-[11px] text-muted leading-snug">
                Секретный блокнот Мастера. Подставляется последним системным блоком перед ответом LLM и скрыт от игрока.
              </p>

              <SecretField
                rows={7}
                showTokenHint
                focusStatusText={scratchSavedNotice ? "Сохранено" : undefined}
                value={scratchDraft}
                onChange={setScratchDraft}
                onBlur={() => void persistScratchpad(scratchDraft)}
                resetKey={`${activeChat?.id}:${activeTab}`}
                placeholder="Тайные мотивы, предстоящие засады, триггеры, секреты сцены…"
                className="border-accent/30"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void persistScratchpad(scratchDraft)}
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[11.5px] text-primary cursor-pointer"
                >
                  Сохранить заметки
                </button>
              </div>
            </section>

            {/* Campaign Prompt & Hidden Rules */}
            <section className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  Директивы кампании
                </span>
                {gmSavedNotice && (
                  <span className="text-[11px] font-mono text-accent">
                    Сохранено
                  </span>
                )}
              </div>

              <label className="block space-y-1">
                <span className="block text-[11px] text-muted">
                  Системный промпт Мастера
                </span>
                <TextArea
                  rows={4}
                  autoGrow
                  maxAutoHeight={200}
                  showTokenHint
                  focusStatusText={gmSavedNotice ? "Сохранено" : undefined}
                  value={gmDraft.systemPrompt}
                  onChange={(e) =>
                    setGmDraft({ ...gmDraft, systemPrompt: e.target.value })
                  }
                  onBlur={() => void persistGmConfig(gmDraft)}
                  placeholder="Сеттинг, тон, формат…"
                  className="text-[12px]"
                />
              </label>

              <label className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-muted">
                  TTL OOC (ходов)
                </span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={gmDraft.defaultOocTtl}
                  onChange={(e) => {
                    const nextTtl = Math.max(
                      1,
                      Math.min(20, Number(e.target.value) || 2)
                    );
                    void persistGmConfig({
                      ...gmDraft,
                      defaultOocTtl: nextTtl,
                    });
                  }}
                  className="w-16 h-7 px-2 rounded-[var(--radius-sm)] bg-canvas border border-hairline focus:border-accent font-mono text-[12px] text-primary text-right focus:outline-none"
                />
              </label>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  Скрытые правила
                </span>
                <button
                  type="button"
                  onClick={handleAddRule}
                  className="h-6 px-2 rounded-[4px] border border-hairline bg-elevated text-[11px] text-primary inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Добавить</span>
                </button>
              </div>

              <div className="space-y-2">
                {gmDraft.hiddenRules.map((rule, idx) => (
                  <div
                    key={rule.id}
                    className="rounded-[var(--radius-sm)] bg-canvas border border-hairline p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      {rule.builtin ? (
                        <span className="text-[12px] font-medium text-primary truncate">
                          {rule.title}
                        </span>
                      ) : (
                        <TextInput
                          value={rule.title}
                          onChange={(e) => {
                            const next = [...gmDraft.hiddenRules];
                            next[idx] = { ...rule, title: e.target.value };
                            setGmDraft({ ...gmDraft, hiddenRules: next });
                          }}
                          onBlur={() => void persistGmConfig(gmDraft)}
                          className="h-6 px-1.5 text-[12px]"
                        />
                      )}

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!rule.builtin && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = gmDraft.hiddenRules.filter(
                                (r) => r.id !== rule.id
                              );
                              void persistGmConfig({
                                ...gmDraft,
                                hiddenRules: next,
                              });
                            }}
                            aria-label="Удалить правило"
                            className="text-muted hover:text-accent cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                        <Toggle
                          ariaLabel={`Включить ${rule.title}`}
                          checked={rule.enabled}
                          onChange={(checked) => {
                            const next = [...gmDraft.hiddenRules];
                            next[idx] = { ...rule, enabled: checked };
                            void persistGmConfig({
                              ...gmDraft,
                              hiddenRules: next,
                            });
                          }}
                        />
                      </div>
                    </div>

                    <TextArea
                      rows={2}
                      autoGrow
                      maxAutoHeight={120}
                      value={rule.content}
                      onChange={(e) => {
                        const next = [...gmDraft.hiddenRules];
                        next[idx] = { ...rule, content: e.target.value };
                        setGmDraft({ ...gmDraft, hiddenRules: next });
                      }}
                      onBlur={() => void persistGmConfig(gmDraft)}
                      className="text-[11.5px]"
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Quick Generation Summary */}
            <section className="p-4 space-y-2.5">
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
            </section>
          </div>
        )}

        {activeTab === "xray" && (
          <div className="p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
                <Activity className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                <span>Context X-Ray</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={hideSecretsInXRay}
                  onClick={() => setHideSecretsInXRay((v) => !v)}
                  title="Скрывать [GM SECRET] и блок За ширмой Мастера"
                  className="h-6 px-2 rounded-[4px] border border-hairline bg-canvas hover:bg-elevated text-[11px] text-muted hover:text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer select-none"
                >
                  <span
                    aria-hidden="true"
                    className={[
                      "w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center transition-colors duration-150",
                      hideSecretsInXRay
                        ? "bg-accent border-accent text-primary"
                        : "bg-recessed border-hairline",
                    ].join(" ")}
                  >
                    {hideSecretsInXRay ? (
                      <Check className="w-2.5 h-2.5" strokeWidth={2.2} />
                    ) : (
                      <EyeOff className="w-2.5 h-2.5 text-muted" />
                    )}
                  </span>
                  <span>Скрывать секреты</span>
                </button>
                <button
                  type="button"
                  disabled={isLoadingPreview}
                  onClick={() => void refreshContextPreview()}
                  className="h-6 px-2 rounded-[4px] border border-hairline bg-canvas hover:bg-elevated text-[11px] text-muted hover:text-primary inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={[
                      "w-3 h-3",
                      isLoadingPreview ? "animate-spin" : "",
                    ].join(" ")}
                    strokeWidth={1.6}
                  />
                  <span>Обновить</span>
                </button>
              </div>
            </div>

            {/* Summary & Segmented Progress Bar */}
            <div className="rounded-[var(--radius-md)] border border-hairline bg-canvas p-3 space-y-2">
              <div className="flex items-baseline justify-between text-[12px]">
                <span className="text-muted">Собранный контекст</span>
                <span className="font-mono text-primary">
                  {hasContextPreview ? formatCompactTokens(totalTokens) : "—"} /{" "}
                  {formatCompactTokens(contextLimit)}
                  {hasContextPreview ? (
                    <span className="text-muted"> ({fillPct}%)</span>
                  ) : null}
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-elevated overflow-hidden flex">
                {(contextPreview?.blocks ?? []).map((block) => {
                  const widthPct =
                    contextLimit > 0
                      ? Math.max(
                          1,
                          (block.estimatedTokens / contextLimit) * 100
                        )
                      : 0;
                  const barColor =
                    CATEGORY_COLOR[block.category] ?? "bg-zinc-400";
                  return (
                    <div
                      key={block.id}
                      style={{ width: `${widthPct}%` }}
                      title={`${block.label}: ~${block.estimatedTokens} tok`}
                      className={[barColor, "h-full transition-all duration-300"].join(" ")}
                    />
                  );
                })}
              </div>
            </div>

            {/* Raw Block Accordion */}
            <div className="space-y-1.5">
              {(contextPreview?.blocks ?? []).length === 0 ? (
                <div className="rounded-[var(--radius-sm)] border border-hairline bg-canvas px-3 py-5 text-center text-[12px] text-muted">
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
                      className="rounded-[var(--radius-sm)] border border-hairline bg-canvas overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => toggleBlock(block.id)}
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
                              {hideSecretsInXRay
                                ? maskSecretsForXRay(block).map((part, idx, arr) => (
                                    <span key={idx}>
                                      {part}
                                      {idx < arr.length - 1 && (
                                        <span className="inline-block px-1.5 py-0.5 mx-0.5 rounded-[4px] bg-elevated border border-hairline text-muted text-[10.5px] select-none [filter:blur(0.6px)]">
                                          [Секрет ГМа скрыт]
                                        </span>
                                      )}
                                    </span>
                                  ))
                                : block.content}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })
              )}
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
