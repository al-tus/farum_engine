import { useEffect, useId, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Anchor,
  ChevronDown,
  ChevronRight,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { applyMessageMacros } from "../../lib/macros";
import { SPRING_COLLAPSE } from "../../lib/motion";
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
import {
  InspectorContextXRay,
  InspectorGenerationFooter,
  InspectorInlineField,
  InspectorSectionHeader,
  InspectorTabs,
} from "../inspector";
import { SecretField, Toggle } from "../ui";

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
  hideArchivistErrorBanner?: boolean;
  onOpenGenerationSettings: () => void;
}

const TABS: { id: "scene" | "screen" | "xray"; label: string }[] = [
  { id: "scene", label: "Сцена" },
  { id: "screen", label: "Ширма" },
  { id: "xray", label: "Контекст" },
];

const ENTRY_TYPE_RU: Record<CodexEntryType, string> = {
  npc: "Персонаж",
  location: "Локация",
  faction: "Фракция",
  lore: "Лор",
  item: "Предмет",
  other: "Другое",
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

export function InspectorGmConsole({
  activeTab,
  onChangeTab,
  onOpenCodex,
  onOpenArchivistSettings,
  hideArchivistErrorBanner = false,
  onOpenGenerationSettings,
}: InspectorGmConsoleProps) {
  const {
    activeChat,
    codexEntries,
    worldState,
    gmScratchpad,
    contextPreview,
    isLoadingPreview,
    archivistError,
    clearArchivistError,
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
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
  const [showInventoryInput, setShowInventoryInput] = useState(false);
  const [showQuestInput, setShowQuestInput] = useState(false);
  const [newItemInput, setNewItemInput] = useState("");
  const [newQuestInput, setNewQuestInput] = useState("");
  const [hudSavedNotice, setHudSavedNotice] = useState(false);
  const [hudError, setHudError] = useState(false);

  // Active Cast filter, search & quick NPC creation
  const [castFilter, setCastFilter] = useState<"active" | "all">("active");
  const [isCastSearchOpen, setIsCastSearchOpen] = useState(false);
  const [showQuickNpc, setShowQuickNpc] = useState(false);
  const [quickNpcName, setQuickNpcName] = useState("");
  const [quickNpcRole, setQuickNpcRole] = useState("");

  // Codex search
  const [codexSearch, setCodexSearch] = useState("");

  // GM Screen (Scratchpad + Hidden rules)
  const [scratchDraft, setScratchDraft] = useState("");
  const [scratchSavedNotice, setScratchSavedNotice] = useState(false);
  const [scratchError, setScratchError] = useState(false);
  const [gmDraft, setGmDraft] = useState<GmConfig>(createDefaultGmConfig);
  const [oocTtlDraft, setOocTtlDraft] = useState(() =>
    String(createDefaultGmConfig().defaultOocTtl)
  );
  const [isMasterSettingsOpen, setIsMasterSettingsOpen] = useState(false);
  const [isMasterPromptOpen, setIsMasterPromptOpen] = useState(false);
  const [expandedRuleIds, setExpandedRuleIds] = useState<string[]>([]);
  const [pendingDeleteRuleId, setPendingDeleteRuleId] = useState<string | null>(
    null
  );
  const [gmSavedNotice, setGmSavedNotice] = useState(false);
  const [gmError, setGmError] = useState(false);
  const oocTtlInputId = useId();

  // X-Ray spoiler shield
  const [hideSecretsInXRay, setHideSecretsInXRay] = useState(true);

  const effectiveTab: "scene" | "screen" | "xray" =
    activeTab === "codex" ? "scene" : activeTab;

  useEffect(() => {
    setHudDraft(worldState);
    setIsLocationPickerOpen(false);
    setShowInventoryInput(false);
    setShowQuestInput(false);
  }, [activeChat?.id, worldState]);

  useEffect(() => {
    setScratchDraft(gmScratchpad);
  }, [activeChat?.id, gmScratchpad]);

  useEffect(() => {
    setIsMasterSettingsOpen(false);
    setIsMasterPromptOpen(false);
    setExpandedRuleIds([]);
    setPendingDeleteRuleId(null);
    setCastFilter("active");
    setIsCastSearchOpen(false);
    setCodexSearch("");
  }, [activeChat?.id]);

  useEffect(() => {
    setGmDraft(activeChat?.gmConfig ?? createDefaultGmConfig());
  }, [activeChat?.id, activeChat?.gmConfig]);

  useEffect(() => {
    setOocTtlDraft(String(gmDraft.defaultOocTtl));
  }, [gmDraft.defaultOocTtl]);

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

  const displayedCastEntries = useMemo(() => {
    const base = castFilter === "active" ? activeCastEntries : codexEntries;
    const q = codexSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.aliases.some((a) => a.toLowerCase().includes(q))
    );
  }, [activeCastEntries, castFilter, codexEntries, codexSearch]);

  const persistHud = async (next: WorldState) => {
    setHudError(false);
    setHudDraft(next);
    try {
      await updateWorldState(next);
      setHudSavedNotice(true);
      window.setTimeout(() => setHudSavedNotice(false), 1200);
    } catch (err) {
      console.error("Failed to save world state:", err);
      setHudDraft(worldState);
      setHudError(true);
      window.setTimeout(() => setHudError(false), 3000);
    }
  };

  const persistScratchpad = async (value: string) => {
    setScratchError(false);
    try {
      await updateGmScratchpad(value);
      setScratchSavedNotice(true);
      window.setTimeout(() => setScratchSavedNotice(false), 1200);
    } catch (err) {
      console.error("Failed to save GM scratchpad:", err);
      setScratchError(true);
      window.setTimeout(() => setScratchError(false), 3000);
    }
  };

  const persistGmConfig = async (nextConfig: GmConfig) => {
    if (!activeChat) return;
    setGmError(false);
    setGmDraft(nextConfig);
    try {
      await updateGmConfig(activeChat.id, nextConfig);
      setGmSavedNotice(true);
      window.setTimeout(() => setGmSavedNotice(false), 1200);
    } catch (err) {
      console.error("Failed to save GM config:", err);
      setGmDraft(activeChat.gmConfig ?? createDefaultGmConfig());
      setGmError(true);
      window.setTimeout(() => setGmError(false), 3000);
    }
  };

  const commitOocTtl = () => {
    const parsed = Number.parseInt(oocTtlDraft.trim(), 10);
    const nextTtl = Number.isNaN(parsed)
      ? gmDraft.defaultOocTtl
      : Math.max(1, Math.min(20, parsed));
    setOocTtlDraft(String(nextTtl));
    if (nextTtl !== gmDraft.defaultOocTtl) {
      void persistGmConfig({
        ...gmDraft,
        defaultOocTtl: nextTtl,
      });
    }
  };

  const handleCreateQuickNpc = async () => {
    const name = quickNpcName.trim();
    if (!name || !activeChat) return;
    setHudError(false);
    try {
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
    } catch (err) {
      console.error("Failed to create quick character:", err);
      setHudError(true);
      window.setTimeout(() => setHudError(false), 3000);
    }
  };

  const handleAddRule = () => {
    const id = `rule_${Date.now()}`;
    const nextRule = {
      id,
      title: "Новое правило",
      content: "",
      enabled: true,
      builtin: false,
    };
    setExpandedRuleIds((prev) => [...prev, id]);
    void persistGmConfig({
      ...gmDraft,
      hiddenRules: [...gmDraft.hiddenRules, nextRule],
    });
  };

  const toggleRuleExpanded = (ruleId: string) => {
    setExpandedRuleIds((prev) => {
      const isCurrentlyExpanded = prev.includes(ruleId);
      if (isCurrentlyExpanded) {
        setPendingDeleteRuleId((curr) => (curr === ruleId ? null : curr));
        return prev.filter((id) => id !== ruleId);
      }
      return [...prev, ruleId];
    });
  };

  const masterPromptTokens = Math.max(
    0,
    Math.ceil(gmDraft.systemPrompt.trim().length / 4)
  );
  const enabledRulesCount = gmDraft.hiddenRules.filter((r) => r.enabled).length;

  return (
    <div className="w-full h-full flex flex-col bg-recessed overflow-hidden">
      {/* Unified 3-Tab Segmented Switcher */}
      <InspectorTabs
        tabs={TABS}
        activeTab={effectiveTab}
        onChangeTab={onChangeTab}
        ariaLabel="Консоль Мастера"
        idPrefix="gm-inspector"
        layoutId="gm-inspector-tab-pill"
      />

      {!hideArchivistErrorBanner && archivistError && (
        <div
          role="alert"
          className="mx-3.5 mt-2.5 rounded-[var(--radius-md)] border border-danger/35 bg-danger-subtle p-2.5 space-y-2 shrink-0"
        >
          <div className="flex items-start gap-2 text-[11.5px] text-primary leading-snug">
            <AlertCircle
              className="w-3.5 h-3.5 text-danger shrink-0 mt-0.5"
              strokeWidth={1.7}
            />
            <span>{archivistError}</span>
          </div>
          <div className="flex items-center gap-2 pl-5.5">
            {onOpenArchivistSettings && (
              <button
                type="button"
                onClick={onOpenArchivistSettings}
                className="h-6 px-2 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-danger/35 text-[11px] text-primary hover:border-danger/60 cursor-pointer"
              >
                Настроить Архивариуса
              </button>
            )}
            <button
              type="button"
              onClick={clearArchivistError}
              className="h-6 px-2 rounded-[var(--radius-sm)] text-[11px] text-secondary hover:text-primary cursor-pointer"
            >
              Скрыть
            </button>
          </div>
        </div>
      )}

      {/* Tab Content */}
      <div
        role="tabpanel"
        id={`gm-inspector-panel-${effectiveTab}`}
        aria-labelledby={`gm-inspector-tab-${effectiveTab}`}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col"
      >

        {/* TAB 1: Сцена (HUD & Active Cast) — Screen 22 */}
        {effectiveTab === "scene" && (
          <div className="flex-1 flex flex-col divide-y divide-[var(--inspector-divider)]">
            {/* World State HUD */}
            <section className="px-3.5 py-3 flex flex-col gap-2.5 shrink-0">
              <InspectorSectionHeader
                title="Состояние мира"
                action={
                  hudError ? (
                    <span role="alert" className="text-[11px] text-danger">
                      Ошибка сохранения
                    </span>
                  ) : hudSavedNotice ? (
                    <span
                      role="status"
                      aria-live="polite"
                      className="text-[11px] text-accent"
                    >
                      Сохранено
                    </span>
                  ) : undefined
                }
              />

              {/* Compact Unified HUD Card (No duplicate location input!) */}
              <div className="rounded-[var(--radius-md)] bg-canvas border border-[var(--inspector-border)] px-3 py-2.5 flex flex-col gap-[9px]">
                <div>
                  <button
                    type="button"
                    aria-expanded={isLocationPickerOpen}
                    onClick={() => setIsLocationPickerOpen((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <div className="text-[10.5px] text-secondary">Локация</div>
                      <div className="text-[13px] font-medium text-primary group-hover:text-accent transition-colors truncate mt-px">
                        {hudDraft.currentLocationName.trim() || "Не указана"}
                      </div>
                    </div>
                    <ChevronDown
                      className={[
                        "w-[13px] h-[13px] text-secondary shrink-0 transition-transform duration-150",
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
                        <div className="pt-2 flex flex-col gap-1.5">
                          {locations.length > 0 && (
                            <select
                              aria-label="Привязанная локация из Кодекса"
                              value={hudDraft.currentLocationId ?? ""}
                              onChange={(e) => {
                                const locId = e.target.value || null;
                                const locObj = locations.find(
                                  (l) => l.id === locId
                                );
                                void persistHud({
                                  ...hudDraft,
                                  currentLocationId: locId,
                                  currentLocationName: locObj
                                    ? locObj.name
                                    : hudDraft.currentLocationName,
                                });
                              }}
                              className="w-full h-7 px-2 rounded-[var(--radius-sm)] bg-[var(--inspector-input-bg)] border border-[var(--inspector-border)] focus:border-accent/55 text-[12px] text-primary focus:outline-none"
                            >
                              <option value="">Без привязки к Кодексу</option>
                              {locations.map((loc) => (
                                <option key={loc.id} value={loc.id}>
                                  {loc.name}
                                </option>
                              ))}
                            </select>
                          )}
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
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void persistHud(hudDraft);
                                setIsLocationPickerOpen(false);
                              }
                            }}
                            placeholder="Название локации…"
                            className="w-full h-7 px-2 rounded-[var(--radius-sm)] bg-[var(--inspector-input-bg)] border border-[var(--inspector-border)] focus:border-accent/55 text-[12px] text-primary placeholder:text-secondary focus:outline-none"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="h-px bg-[var(--inspector-divider)]" />

                <div className="grid grid-cols-2 gap-2">
                  <InspectorInlineField
                    label="Дата / день"
                    value={hudDraft.dateLabel}
                    onChange={(value) =>
                      setHudDraft({ ...hudDraft, dateLabel: value })
                    }
                    onCommit={() => void persistHud(hudDraft)}
                    placeholder="День 1"
                  />
                  <InspectorInlineField
                    label="Время суток"
                    value={hudDraft.timeOfDay}
                    onChange={(value) =>
                      setHudDraft({ ...hudDraft, timeOfDay: value })
                    }
                    onCommit={() => void persistHud(hudDraft)}
                    placeholder="Поздний вечер"
                  />
                </div>

                <div className="h-px bg-[var(--inspector-divider)]" />

                <InspectorInlineField
                  label="Состояние протагониста"
                  value={hudDraft.protagonistStatus}
                  onChange={(value) =>
                    setHudDraft({ ...hudDraft, protagonistStatus: value })
                  }
                  onCommit={() => void persistHud(hudDraft)}
                  placeholder="Здоров, насторожён…"
                />
              </div>

              {/* Compact Inventory Chips with inline + */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-secondary">Инвентарь</span>
                  <button
                    type="button"
                    onClick={() => setShowInventoryInput((v) => !v)}
                    className="text-[11px] text-accent hover:text-accent-hover transition-colors cursor-pointer"
                  >
                    {showInventoryInput ? "Скрыть" : "+ Добавить"}
                  </button>
                </div>
                {hudDraft.inventory.length > 0 && (
                  <div className="flex flex-wrap gap-[5px]">
                    {hudDraft.inventory.map((item, idx) => (
                      <span
                        key={`${item}-${idx}`}
                        className="inline-flex items-center gap-[5px] px-2 py-0.5 rounded-full bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] text-[11px] text-[var(--inspector-ink-secondary)]"
                      >
                        <span className="max-w-[200px] truncate">{item}</span>
                        <button
                          type="button"
                          aria-label={`Убрать ${item}`}
                          onClick={() =>
                            void persistHud({
                              ...hudDraft,
                              inventory: hudDraft.inventory.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="text-secondary hover:text-danger transition-colors cursor-pointer leading-none"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                {showInventoryInput && (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={newItemInput}
                      onChange={(e) => setNewItemInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && newItemInput.trim()) {
                          e.preventDefault();
                          const val = newItemInput.trim();
                          setNewItemInput("");
                          setShowInventoryInput(false);
                          void persistHud({
                            ...hudDraft,
                            inventory: [...hudDraft.inventory, val],
                          });
                        } else if (e.key === "Escape") {
                          setShowInventoryInput(false);
                        }
                      }}
                      placeholder="Добавить предмет…"
                      className="flex-1 min-w-0 h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--inspector-input-bg)] border border-[var(--inspector-border)] focus:border-accent/55 text-[11.5px] text-primary placeholder:text-secondary focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label="Добавить предмет"
                      title="Добавить предмет"
                      disabled={!newItemInput.trim()}
                      onClick={() => {
                        if (!newItemInput.trim()) return;
                        const val = newItemInput.trim();
                        setNewItemInput("");
                        setShowInventoryInput(false);
                        void persistHud({
                          ...hudDraft,
                          inventory: [...hudDraft.inventory, val],
                        });
                      }}
                      className="h-7 px-2 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/35 text-accent disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Compact Goals Chips with inline + */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-secondary">
                    Активные цели
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowQuestInput((v) => !v)}
                    className="text-[11px] text-accent hover:text-accent-hover transition-colors cursor-pointer"
                  >
                    {showQuestInput ? "Скрыть" : "+ Цель"}
                  </button>
                </div>
                {hudDraft.activeQuests.length > 0 && (
                  <div className="flex flex-wrap gap-[5px]">
                    {hudDraft.activeQuests.map((quest, idx) => (
                      <span
                        key={`${quest}-${idx}`}
                        className="inline-flex items-center gap-[5px] max-w-full px-2 py-0.5 rounded-full bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] text-[11px] text-[var(--inspector-ink-secondary)]"
                      >
                        <span className="truncate">{quest}</span>
                        <button
                          type="button"
                          aria-label={`Убрать цель ${quest}`}
                          onClick={() =>
                            void persistHud({
                              ...hudDraft,
                              activeQuests: hudDraft.activeQuests.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="text-secondary hover:text-danger transition-colors cursor-pointer leading-none shrink-0"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                {showQuestInput && (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={newQuestInput}
                      onChange={(e) => setNewQuestInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && newQuestInput.trim()) {
                          e.preventDefault();
                          const val = newQuestInput.trim();
                          setNewQuestInput("");
                          setShowQuestInput(false);
                          void persistHud({
                            ...hudDraft,
                            activeQuests: [...hudDraft.activeQuests, val],
                          });
                        } else if (e.key === "Escape") {
                          setShowQuestInput(false);
                        }
                      }}
                      placeholder="Добавить цель…"
                      className="flex-1 min-w-0 h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--inspector-input-bg)] border border-[var(--inspector-border)] focus:border-accent/55 text-[11.5px] text-primary placeholder:text-secondary focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label="Добавить цель"
                      title="Добавить цель"
                      disabled={!newQuestInput.trim()}
                      onClick={() => {
                        if (!newQuestInput.trim()) return;
                        const val = newQuestInput.trim();
                        setNewQuestInput("");
                        setShowQuestInput(false);
                        void persistHud({
                          ...hudDraft,
                          activeQuests: [...hudDraft.activeQuests, val],
                        });
                      }}
                      className="h-7 px-2 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/35 text-accent disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Active Cast + Quick Codex Filter */}
            <section className="px-3.5 py-3 flex-1 flex flex-col gap-[9px]">
              <div className="flex items-center justify-between gap-1.5">
                <div className="inline-flex items-center p-[2px] rounded-[var(--radius-md)] bg-[var(--seg-track-bg)] border border-[var(--seg-track-border)] gap-0.5 shrink-0">
                  <button
                    type="button"
                    aria-pressed={castFilter === "active"}
                    onClick={() => setCastFilter("active")}
                    className={[
                      "relative h-[22px] px-2 rounded-[var(--radius-sm)] text-[11px] transition-colors cursor-pointer whitespace-nowrap",
                      castFilter === "active"
                        ? "bg-[var(--seg-pill-bg)] text-primary font-medium"
                        : "text-secondary hover:text-primary",
                    ].join(" ")}
                  >
                    В сцене · {activeCastEntries.length}
                  </button>
                  <button
                    type="button"
                    aria-pressed={castFilter === "all"}
                    onClick={() => setCastFilter("all")}
                    className={[
                      "relative h-[22px] px-2 rounded-[var(--radius-sm)] text-[11px] transition-colors cursor-pointer whitespace-nowrap",
                      castFilter === "all"
                        ? "bg-[var(--seg-pill-bg)] text-primary font-medium"
                        : "text-secondary hover:text-primary",
                    ].join(" ")}
                  >
                    Все · {codexEntries.length}
                  </button>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Поиск по Кодексу"
                    aria-label="Поиск по Кодексу"
                    onClick={() => setIsCastSearchOpen((v) => !v)}
                    className={[
                      "w-6 h-6 rounded-[var(--radius-sm)] border inline-flex items-center justify-center transition-colors cursor-pointer",
                      isCastSearchOpen || codexSearch.trim()
                        ? "bg-accent-surface border-accent/35 text-accent"
                        : "bg-[var(--inspector-input-bg)] border-[var(--inspector-divider)] text-secondary hover:text-primary",
                    ].join(" ")}
                  >
                    <Search className="w-[13px] h-[13px]" strokeWidth={1.6} />
                  </button>
                  <button
                    type="button"
                    title="Добавить сущность"
                    aria-label="Добавить сущность"
                    onClick={() => setShowQuickNpc((v) => !v)}
                    className="w-6 h-6 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/35 hover:bg-accent-subtle text-accent inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Plus className="w-[13px] h-[13px]" strokeWidth={1.8} />
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {(isCastSearchOpen || codexSearch.trim()) && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING_COLLAPSE}
                    className="overflow-hidden"
                  >
                    <div className="flex items-center gap-1.5 h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--inspector-input-bg)] border border-[var(--inspector-border)] focus-within:border-accent/55">
                      <input
                        type="text"
                        autoFocus={isCastSearchOpen}
                        value={codexSearch}
                        onChange={(e) => setCodexSearch(e.target.value)}
                        placeholder="Поиск по Кодексу…"
                        className="flex-1 min-w-0 bg-transparent text-[11.5px] text-primary placeholder:text-secondary focus:outline-none"
                      />
                      {codexSearch && (
                        <button
                          type="button"
                          aria-label="Очистить поиск"
                          title="Очистить поиск"
                          onClick={() => setCodexSearch("")}
                          className="text-secondary hover:text-primary cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence initial={false}>
                {showQuickNpc && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING_COLLAPSE}
                    className="overflow-hidden"
                  >
                    <div className="rounded-[var(--radius-lg)] border border-[var(--inspector-border)] bg-[var(--inspector-card-bg)] p-2.5 space-y-2">
                      <input
                        type="text"
                        value={quickNpcName}
                        onChange={(e) => setQuickNpcName(e.target.value)}
                        placeholder="Имя персонажа…"
                        autoFocus
                        className="w-full h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--inspector-input-bg)] border border-[var(--inspector-border)] focus:border-accent/55 text-[12px] text-primary placeholder:text-secondary focus:outline-none"
                      />
                      <input
                        type="text"
                        value={quickNpcRole}
                        onChange={(e) => setQuickNpcRole(e.target.value)}
                        placeholder="Роль (опционально)…"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleCreateQuickNpc();
                          }
                        }}
                        className="w-full h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--inspector-input-bg)] border border-[var(--inspector-border)] focus:border-accent/55 text-[12px] text-primary placeholder:text-secondary focus:outline-none"
                      />
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShowQuickNpc(false);
                            onOpenCodex(null, "npc");
                          }}
                          className="text-[11px] text-secondary hover:text-accent cursor-pointer transition-colors"
                        >
                          Открыть Кодекс
                        </button>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShowQuickNpc(false)}
                            className="h-6 px-2 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] text-[11px] text-secondary hover:text-primary cursor-pointer"
                          >
                            Отмена
                          </button>
                          <button
                            type="button"
                            disabled={!quickNpcName.trim()}
                            onClick={() => void handleCreateQuickNpc()}
                            className="h-6 px-2.5 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-40 text-[11px] font-semibold text-on-accent cursor-pointer"
                          >
                            Добавить
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {displayedCastEntries.length === 0 ? (
                <div className="rounded-[var(--radius-lg)] border border-[var(--inspector-border)] bg-[var(--inspector-card-bg)] px-3 py-5 text-center space-y-2.5">
                  <div className="text-[12px] text-secondary">
                    {codexSearch.trim()
                      ? "Ничего не найдено по запросу."
                      : castFilter === "active"
                        ? "В текущей сцене никого из Кодекса нет."
                        : "В Кодексе пока нет записей."}
                  </div>
                  {codexSearch.trim() ? (
                    <button
                      type="button"
                      onClick={() => setCodexSearch("")}
                      className="text-[11.5px] text-accent hover:underline cursor-pointer"
                    >
                      Сбросить поиск
                    </button>
                  ) : castFilter === "active" ? (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setCastFilter("all")}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] hover:border-accent/40 text-[11.5px] text-primary cursor-pointer transition-colors"
                      >
                        Показать весь Кодекс
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowQuickNpc(true)}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/35 hover:bg-accent-subtle text-[11.5px] font-medium text-accent cursor-pointer transition-colors"
                      >
                        + Добавить персонажа
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowQuickNpc(true)}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/35 hover:bg-accent-subtle text-[11.5px] font-medium text-accent cursor-pointer transition-colors"
                      >
                        + Добавить персонажа
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenCodex()}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] hover:border-accent/40 text-[11.5px] text-primary cursor-pointer transition-colors"
                      >
                        Открыть Кодекс
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-[var(--radius-lg)] bg-[var(--inspector-card-bg)] border border-[var(--inspector-border)] overflow-hidden">
                  {displayedCastEntries.map((entry) => {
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
                    const typeLabel =
                      ENTRY_TYPE_RU[entry.entryType] ?? entry.entryType;
                    const isPinnedAlways = entry.alwaysInclude;
                    const isCurrentLocOnly =
                      !isPinnedAlways &&
                      !entry.isActiveInScene &&
                      worldState.currentLocationId === entry.id;

                    return (
                      <div
                        key={entry.id}
                        className="px-3 py-[9px] border-t border-[var(--inspector-divider)] first:border-t-0 flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenCodex(entry.id)}
                          className="text-left min-w-0 flex-1 cursor-pointer group"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[12.5px] font-medium text-primary group-hover:text-accent transition-colors truncate">
                              {entry.name}
                            </span>
                            {entry.updatedByAi && (
                              <Sparkles className="w-3 h-3 text-accent shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-secondary mt-px flex items-center gap-1 truncate">
                            <span className="shrink-0">
                              {typeLabel}
                              {entry.alwaysInclude ? " · всегда в контексте" : ""}
                            </span>
                            {entry.entryType === "npc" && effectiveStatus && (
                              <>
                                <span>·</span>
                                {isAnchored && (
                                  <Anchor
                                    className="w-[10px] h-[10px] text-secondary shrink-0"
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

                        {isPinnedAlways ? (
                          <button
                            type="button"
                            onClick={() => onOpenCodex(entry.id)}
                            title="Всегда включено в контекст. Изменить можно в Кодексе."
                            className="px-2 py-0.5 rounded-[var(--radius-sm)] bg-accent-subtle border border-accent/35 text-[10.5px] font-medium text-accent shrink-0 cursor-pointer hover:bg-accent-surface transition-colors"
                          >
                            Всегда
                          </button>
                        ) : isCurrentLocOnly ? (
                          <span
                            title="Включено как текущая локация сцены"
                            className="px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] text-[10.5px] text-secondary shrink-0"
                          >
                            Локация
                          </span>
                        ) : (
                          <Toggle
                            size="sm"
                            ariaLabel={`В сцене: ${entry.name}`}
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
            </section>
          </div>
        )}

        {/* TAB 2: Ширма (Fog of War) — Screen 24 */}
        {effectiveTab === "screen" && (
          <div className="flex-1 flex flex-col divide-y divide-[var(--inspector-divider)]">
            {/* Section 1: Fog of War Secret Scratchpad */}
            <section className="px-3.5 py-3 flex flex-col gap-[9px] shrink-0">
              <InspectorSectionHeader
                tone="accent"
                icon={<Lock className="w-3.5 h-3.5" strokeWidth={1.7} />}
                title="Ширма ГМа"
                action={
                  scratchError ? (
                    <span role="alert" className="text-[11px] text-danger">
                      Ошибка сохранения
                    </span>
                  ) : scratchSavedNotice ? (
                    <span
                      role="status"
                      aria-live="polite"
                      className="text-[11px] text-accent"
                    >
                      Сохранено
                    </span>
                  ) : undefined
                }
              />

              <p className="text-[11.5px] leading-[1.45] text-secondary">
                Секретный блокнот Мастера. Подставляется перед ответом модели и скрыт от игрока.
              </p>

              <SecretField
                rows={6}
                value={scratchDraft}
                onChange={setScratchDraft}
                onBlur={() => void persistScratchpad(scratchDraft)}
                resetKey={activeChat?.id}
                placeholder="Тайные мотивы, предстоящие засады, триггеры, секреты сцены…"
                className="min-h-[126px]"
              />
            </section>

            {/* Section 2: Collapsible Master Settings (Directives + Hidden Rules) */}
            <section className="px-3.5 py-3 flex-1 flex flex-col gap-2.5">
              <button
                type="button"
                aria-expanded={isMasterSettingsOpen}
                onClick={() => setIsMasterSettingsOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <ChevronRight
                    className={[
                      "w-3.5 h-3.5 text-secondary shrink-0 transition-transform duration-150",
                      isMasterSettingsOpen ? "rotate-90" : "",
                    ].join(" ")}
                    strokeWidth={1.7}
                  />
                  <span className="text-[12px] font-medium text-primary group-hover:text-accent transition-colors truncate">
                    Настройки Мастера
                  </span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  {gmError ? (
                    <span role="alert" className="text-[11px] text-danger">
                      Ошибка сохранения
                    </span>
                  ) : gmSavedNotice ? (
                    <span
                      role="status"
                      aria-live="polite"
                      className="text-[11px] text-accent"
                    >
                      Сохранено
                    </span>
                  ) : null}
                  <span className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] font-mono text-[10.5px] text-secondary tabular-nums">
                    Правила: {enabledRulesCount}/{gmDraft.hiddenRules.length}
                  </span>
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isMasterSettingsOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING_COLLAPSE}
                    className="overflow-hidden"
                  >
                    <div className="space-y-3 pt-1">
                      <div className="rounded-[var(--radius-lg)] bg-[var(--inspector-card-bg)] border border-[var(--inspector-border)] overflow-hidden">
                        <div>
                          <button
                            type="button"
                            aria-expanded={isMasterPromptOpen}
                            onClick={() => setIsMasterPromptOpen((v) => !v)}
                            className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--inspector-surface-hover)] transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-[7px] min-w-0 text-[12.5px] font-medium text-primary">
                              <ChevronRight
                                className={[
                                  "w-[13px] h-[13px] text-secondary shrink-0 transition-transform duration-150",
                                  isMasterPromptOpen ? "rotate-90" : "",
                                ].join(" ")}
                                strokeWidth={1.7}
                              />
                              <span className="truncate">Системный промпт Мастера</span>
                            </div>
                            <span className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] font-mono text-[10.5px] text-secondary shrink-0 tabular-nums">
                              ~{masterPromptTokens} ток.
                            </span>
                          </button>

                          <AnimatePresence initial={false}>
                            {isMasterPromptOpen && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={SPRING_COLLAPSE}
                                className="overflow-hidden"
                              >
                                <div className="px-3 pb-3 pt-0.5">
                                  <textarea
                                    rows={4}
                                    value={gmDraft.systemPrompt}
                                    onChange={(e) =>
                                      setGmDraft({
                                        ...gmDraft,
                                        systemPrompt: e.target.value,
                                      })
                                    }
                                    onBlur={() => void persistGmConfig(gmDraft)}
                                    placeholder="Сеттинг, тон, формат…"
                                    className="w-full min-h-[88px] px-2.5 py-2 rounded-[var(--radius-md)] bg-[var(--inspector-input-bg)] border border-[var(--inspector-border)] focus:border-accent/55 text-[12px] leading-[1.5] text-primary placeholder:text-secondary focus:outline-none resize-y"
                                  />
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        <div className="px-3 py-2.5 border-t border-[var(--inspector-divider)] flex items-center justify-between gap-2">
                          <label
                            htmlFor={oocTtlInputId}
                            className="min-w-0 cursor-pointer"
                          >
                            <span className="block text-[12.5px] text-primary">
                              TTL OOC (ходов)
                            </span>
                            <span className="block text-[10.5px] text-secondary leading-snug mt-0.5">
                              Сколько ходов OOC-заметки держатся в контексте
                            </span>
                          </label>
                          <input
                            id={oocTtlInputId}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={20}
                            value={oocTtlDraft}
                            onChange={(e) => setOocTtlDraft(e.target.value)}
                            onBlur={commitOocTtl}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                commitOocTtl();
                                e.currentTarget.blur();
                              } else if (e.key === "Escape") {
                                setOocTtlDraft(String(gmDraft.defaultOocTtl));
                                e.currentTarget.blur();
                              }
                            }}
                            className="w-12 h-[26px] rounded-[var(--radius-sm)] bg-[var(--seg-track-bg)] border border-[var(--inspector-border)] focus:border-accent font-mono text-[12px] text-primary text-center focus:outline-none shrink-0"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <InspectorSectionHeader
                          title={`Скрытые правила (${enabledRulesCount}/${gmDraft.hiddenRules.length})`}
                          action={
                            <button
                              type="button"
                              onClick={handleAddRule}
                              className="text-[11.5px] text-accent hover:text-accent-hover transition-colors cursor-pointer"
                            >
                              + Добавить
                            </button>
                          }
                        />

                        <div className="rounded-[var(--radius-lg)] bg-[var(--inspector-card-bg)] border border-[var(--inspector-border)] overflow-hidden">
                          {gmDraft.hiddenRules.map((rule, idx) => {
                            const isExpanded = expandedRuleIds.includes(rule.id);
                            const shortHint = rule.content.trim() || "Пустое правило";

                            return (
                              <div
                                key={rule.id}
                                className="border-t border-[var(--inspector-divider)] first:border-t-0"
                              >
                                <div className="px-3 py-[9px] flex items-center justify-between gap-2.5">
                                  <div className="min-w-0 flex-1">
                                    <div className="text-[12px] font-medium text-primary truncate">
                                      {rule.title}
                                    </div>
                                    <div className="flex items-center gap-1 min-w-0 text-[11px] text-secondary mt-px">
                                      <span className="truncate">{shortHint}</span>
                                      <span className="shrink-0">·</span>
                                      <button
                                        type="button"
                                        onClick={() => toggleRuleExpanded(rule.id)}
                                        className="text-accent hover:text-accent-hover cursor-pointer shrink-0 whitespace-nowrap"
                                      >
                                        {isExpanded ? "Свернуть ▾" : "Текст ▸"}
                                      </button>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <Toggle
                                      size="sm"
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

                                <AnimatePresence initial={false}>
                                  {isExpanded && (
                                    <motion.div
                                      initial={{ height: 0, opacity: 0 }}
                                      animate={{ height: "auto", opacity: 1 }}
                                      exit={{ height: 0, opacity: 0 }}
                                      transition={SPRING_COLLAPSE}
                                      className="overflow-hidden"
                                    >
                                      <div className="px-3 pb-3 pt-0.5 space-y-2">
                                        {!rule.builtin && (
                                          <input
                                            type="text"
                                            value={rule.title}
                                            onChange={(e) => {
                                              const next = [...gmDraft.hiddenRules];
                                              next[idx] = {
                                                ...rule,
                                                title: e.target.value,
                                              };
                                              setGmDraft({ ...gmDraft, hiddenRules: next });
                                            }}
                                            onBlur={() => void persistGmConfig(gmDraft)}
                                            placeholder="Название правила…"
                                            className="w-full h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--inspector-input-bg)] border border-[var(--inspector-border)] focus:border-accent/55 text-[12px] text-primary focus:outline-none"
                                          />
                                        )}
                                        <textarea
                                          rows={2}
                                          value={rule.content}
                                          onChange={(e) => {
                                            const next = [...gmDraft.hiddenRules];
                                            next[idx] = {
                                              ...rule,
                                              content: e.target.value,
                                            };
                                            setGmDraft({ ...gmDraft, hiddenRules: next });
                                          }}
                                          onBlur={() => void persistGmConfig(gmDraft)}
                                          placeholder="Текст директивы для Мастера…"
                                          className="w-full min-h-[60px] px-2.5 py-2 rounded-[var(--radius-sm)] bg-[var(--inspector-input-bg)] border border-[var(--inspector-border)] focus:border-accent/55 text-[11.5px] leading-[1.45] text-primary placeholder:text-secondary focus:outline-none resize-y"
                                        />
                                        {!rule.builtin && (
                                          <div className="flex items-center justify-end gap-1.5 pt-0.5">
                                            {pendingDeleteRuleId === rule.id ? (
                                              <>
                                                <span className="text-[11px] text-secondary mr-auto">
                                                  Удалить правило?
                                                </span>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setPendingDeleteRuleId(null)
                                                  }
                                                  className="h-6 px-2 rounded-[var(--radius-sm)] border border-hairline text-[11px] text-secondary hover:text-primary cursor-pointer"
                                                >
                                                  Отмена
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setPendingDeleteRuleId(null);
                                                    const next =
                                                      gmDraft.hiddenRules.filter(
                                                        (r) => r.id !== rule.id
                                                      );
                                                    void persistGmConfig({
                                                      ...gmDraft,
                                                      hiddenRules: next,
                                                    });
                                                  }}
                                                  className="h-6 px-2 rounded-[var(--radius-sm)] bg-danger-subtle border border-danger/45 text-[11px] font-medium text-danger hover:bg-danger/25 cursor-pointer"
                                                >
                                                  Удалить
                                                </button>
                                              </>
                                            ) : (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setPendingDeleteRuleId(rule.id)
                                                }
                                                className="h-6 px-2 rounded-[var(--radius-sm)] text-[11px] text-danger hover:bg-danger-subtle inline-flex items-center gap-1 transition-colors cursor-pointer"
                                              >
                                                <Trash2
                                                  className="w-3 h-3"
                                                  strokeWidth={1.6}
                                                />
                                                <span>Удалить правило</span>
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </motion.div>
                                  )}
                                </AnimatePresence>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </div>
        )}

        {/* TAB 3: Контекст (X-Ray) */}
        {effectiveTab === "xray" && (
          <InspectorContextXRay
            contextPreview={contextPreview}
            fallbackContextLimit={generation.contextLength}
            isLoading={isLoadingPreview}
            onRefresh={() => void refreshContextPreview()}
            spoilerShield={{
              enabled: hideSecretsInXRay,
              onToggle: () => setHideSecretsInXRay((v) => !v),
              maskBlock: maskSecretsForXRay,
            }}
          />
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
