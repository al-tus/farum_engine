import { useEffect, useId, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { getCodexEntryTypeLabel } from "../../lib/codexLabels";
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
  InspectorChipList,
  InspectorCodexRow,
  InspectorQuickNpcForm,
} from "../inspector";
import {
  Select,
  TextArea,
  TextInput,
  AlertCircleIcon,
  AnchorIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  DeleteIcon,
  LockIcon,
  PlusIcon,
  SearchIcon,
  SecretField,
  SegmentedControl,
  Toggle,
  InlineDeleteConfirm,
} from "../ui";
import { estimateTokens } from "../../lib/format";
import { useAutoDismiss } from "../../hooks/useAutoDismiss";

export type GmInspectorTab = "scene" | "codex" | "screen" | "xray";

interface InspectorGmConsoleProps {
  activeTab: GmInspectorTab;
  onChangeTab: (tab: GmInspectorTab) => void;
  onOpenCodex: (
    entryId?: string | null,
    createType?: CodexEntryType | null
  ) => void;
  onOpenArchivistSettings?: () => void;
  hideArchivistErrorBanner?: boolean;
  onOpenGenerationSettings: () => void;
}

const TABS: { id: "scene" | "screen" | "xray"; label: string }[] = [
  { id: "scene", label: "Сцена" },
  { id: "screen", label: "Ширма" },
  { id: "xray", label: "Контекст" },
];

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
  const [hudSavedNotice, setHudSavedNotice] = useState(false);
  const [hudError, setHudError] = useState(false);

  // Active Cast filter, search & quick NPC creation
  const [castFilter, setCastFilter] = useState<"active" | "all">("active");
  const [isCastSearchOpen, setIsCastSearchOpen] = useState(false);
  const [showQuickNpc, setShowQuickNpc] = useState(false);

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
    if (effectiveTab !== "xray") {
      setHideSecretsInXRay(true);
    }
  }, [activeChat?.id, effectiveTab]);

  useEffect(() => {
    setHudDraft(worldState);
    setIsLocationPickerOpen(false);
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

  useAutoDismiss(hudSavedNotice, setHudSavedNotice, false, 1200);
  useAutoDismiss(hudError, setHudError, false, 3000);
  useAutoDismiss(scratchSavedNotice, setScratchSavedNotice, false, 1200);
  useAutoDismiss(scratchError, setScratchError, false, 3000);
  useAutoDismiss(gmSavedNotice, setGmSavedNotice, false, 1200);
  useAutoDismiss(gmError, setGmError, false, 3000);

  const persistHud = async (next: WorldState) => {
    setHudError(false);
    setHudDraft(next);
    try {
      await updateWorldState(next);
      setHudSavedNotice(true);
    } catch (err) {
      console.error("Failed to save world state:", err);
      setHudDraft(worldState);
      setHudError(true);
    }
  };

  const persistScratchpad = async (value: string) => {
    setScratchError(false);
    try {
      await updateGmScratchpad(value);
      setScratchSavedNotice(true);
    } catch (err) {
      console.error("Failed to save GM scratchpad:", err);
      setScratchError(true);
    }
  };

  const persistGmConfig = async (nextConfig: GmConfig) => {
    if (!activeChat) return;
    setGmError(false);
    setGmDraft(nextConfig);
    try {
      await updateGmConfig(activeChat.id, nextConfig);
      setGmSavedNotice(true);
    } catch (err) {
      console.error("Failed to save GM config:", err);
      setGmDraft(activeChat.gmConfig ?? createDefaultGmConfig());
      setGmError(true);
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

  const handleCreateQuickNpc = async (name: string, role: string): Promise<boolean> => {
    if (!activeChat) return false;
    setHudError(false);
    try {
      const saved = await saveCodexEntry({
        id: "",
        chatId: activeChat.id,
        entryType: "npc",
        name,
        aliases: [],
        staticTraits: {
          role: role || undefined,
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
      return true;
    } catch (err) {
      console.error("Failed to create quick character:", err);
      setHudError(true);
      return false;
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

  const masterPromptTokens = estimateTokens(gmDraft.systemPrompt);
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
          <div className="flex items-start gap-2 text-[12px] text-primary leading-snug">
            <AlertCircleIcon
              className="w-3.5 h-3.5 text-danger shrink-0 mt-0.5"
              strokeWidth={1.6}
            />
            <span>{archivistError}</span>
          </div>
          <div className="flex items-center gap-2 pl-5.5">
            {onOpenArchivistSettings && (
              <button
                type="button"
                onClick={onOpenArchivistSettings}
                className="h-7 px-2 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-danger/35 text-[11px] text-primary hover:border-danger/60 cursor-pointer"
              >
                Настроить Архивариуса
              </button>
            )}
            <button
              type="button"
              onClick={clearArchivistError}
              className="h-7 px-2 rounded-[var(--radius-sm)] text-[11px] text-secondary hover:text-primary cursor-pointer"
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
                    data-press="card"
                    aria-expanded={isLocationPickerOpen}
                    onClick={() => setIsLocationPickerOpen((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-secondary">Локация</div>
                      <div className="text-[13px] font-medium text-primary group-hover:text-accent transition-colors truncate mt-px">
                        {hudDraft.currentLocationName.trim() || "Не указана"}
                      </div>
                    </div>
                    <ChevronDownIcon
                      className={[
                        "w-[13px] h-[13px] text-secondary shrink-0 transition-transform duration-150",
                        isLocationPickerOpen ? "rotate-180 text-accent" : "",
                      ].join(" ")}
                      strokeWidth={1.6}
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
                            <Select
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
                              size="sm"
                            >
                              <option value="">Без привязки к Кодексу</option>
                              {locations.map((loc) => (
                                <option key={loc.id} value={loc.id}>
                                  {loc.name}
                                </option>
                              ))}
                            </Select>
                          )}
                          <TextInput
                            aria-label="Название локации"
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
                            size="sm"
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

              <InspectorChipList
                label="Инвентарь"
                items={hudDraft.inventory}
                onChange={(inventory) => void persistHud({ ...hudDraft, inventory })}
                addLabel="Добавить"
                placeholder="Добавить предмет…"
                inputLabel="Новый предмет"
              />

              <InspectorChipList
                label="Активные цели"
                items={hudDraft.activeQuests}
                onChange={(activeQuests) => void persistHud({ ...hudDraft, activeQuests })}
                addLabel="Цель"
                placeholder="Добавить цель…"
                inputLabel="Новая цель"
              />
            </section>

            {/* Active Cast + Quick Codex Filter */}
            <section className="px-3.5 py-3 flex-1 flex flex-col gap-[9px]">
              <div className="flex items-center justify-between gap-1.5">
                <SegmentedControl<"active" | "all">
                  size="sm"
                  ariaLabel="Фильтр записей Кодекса"
                  value={castFilter}
                  options={[
                    { value: "active", label: `В сцене · ${activeCastEntries.length}` },
                    { value: "all", label: `Все · ${codexEntries.length}` },
                  ]}
                  onChange={setCastFilter}
                />

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Поиск по Кодексу"
                    aria-label="Поиск по Кодексу"
                    onClick={() => setIsCastSearchOpen((v) => !v)}
                    aria-expanded={isCastSearchOpen}
                    className={[
                      "w-7 h-7 rounded-[var(--radius-sm)] border inline-flex items-center justify-center transition-colors cursor-pointer",
                      isCastSearchOpen || codexSearch.trim()
                        ? "bg-accent-surface border-accent/35 text-accent"
                        : "bg-[var(--inspector-input-bg)] border-[var(--inspector-divider)] text-secondary hover:text-primary",
                    ].join(" ")}
                  >
                    <SearchIcon className="w-[13px] h-[13px]" strokeWidth={1.6} />
                  </button>
                  <button
                    type="button"
                    title="Добавить сущность"
                    aria-label="Добавить сущность"
                    onClick={() => setShowQuickNpc((v) => !v)}
                    aria-expanded={showQuickNpc}
                    className="w-7 h-7 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/35 hover:bg-accent-subtle text-accent inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <PlusIcon className="w-[13px] h-[13px]" strokeWidth={1.6} />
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
                    <div className="flex items-center gap-1.5 h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--inspector-input-bg)] border border-[var(--inspector-border)] focus-within:border-accent/55 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent)]">
                      <input
                        type="text"
                        aria-label="Поиск по Кодексу"
                        autoFocus={isCastSearchOpen}
                        value={codexSearch}
                        onChange={(e) => setCodexSearch(e.target.value)}
                        placeholder="Поиск по Кодексу…"
                        className="flex-1 min-w-0 bg-transparent text-[12px] text-primary placeholder:text-secondary focus:outline-none"
                      />
                      {codexSearch && (
                        <button
                          type="button"
                          aria-label="Очистить поиск"
                          title="Очистить поиск"
                          onClick={() => setCodexSearch("")}
                          className="text-secondary hover:text-primary hit-area cursor-pointer"
                        >
                          <CloseIcon className="w-3 h-3" />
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
                    <InspectorQuickNpcForm
                      onCreate={handleCreateQuickNpc}
                      onCancel={() => setShowQuickNpc(false)}
                      onOpenCodex={() => {
                        setShowQuickNpc(false);
                        onOpenCodex(null, "npc");
                      }}
                    />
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
                      className="text-[12px] text-accent hover:underline hit-area cursor-pointer"
                    >
                      Сбросить поиск
                    </button>
                  ) : castFilter === "active" ? (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setCastFilter("all")}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] hover:border-accent/40 text-[12px] text-primary cursor-pointer transition-colors"
                      >
                        Показать весь Кодекс
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowQuickNpc(true)}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/35 hover:bg-accent-subtle text-[12px] font-medium text-accent cursor-pointer transition-colors"
                      >
                        + Добавить персонажа
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowQuickNpc(true)}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/35 hover:bg-accent-subtle text-[12px] font-medium text-accent cursor-pointer transition-colors"
                      >
                        + Добавить персонажа
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenCodex()}
                        className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] hover:border-accent/40 text-[12px] text-primary cursor-pointer transition-colors"
                      >
                        Открыть Кодекс
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-[var(--radius-md)] bg-[var(--inspector-card-bg)] border border-[var(--inspector-border)] divide-y divide-[var(--inspector-divider)] overflow-hidden">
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
                    const typeLabel = getCodexEntryTypeLabel(
                      entry.entryType
                    );
                    return (
                      <InspectorCodexRow
                        key={entry.id}
                        entry={entry}
                        scopeLabel="В сцене"
                        isCurrentLocation={worldState.currentLocationId === entry.id}
                        onOpen={() => onOpenCodex(entry.id)}
                        onToggleActive={(active) =>
                          void toggleEntryActiveInScene(entry.id, active)
                        }
                        subtitle={
                          <>
                            <span className="shrink-0">{typeLabel}</span>
                            {effectiveStatus && (
                              <>
                                <span aria-hidden="true">·</span>
                                {isAnchored && (
                                  <AnchorIcon
                                    className="w-2.5 h-2.5 shrink-0"
                                    strokeWidth={1.6}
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
                          </>
                        }
                      />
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
                icon={<LockIcon className="w-3.5 h-3.5" strokeWidth={1.6} />}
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

              <p className="text-[12px] leading-[1.45] text-secondary">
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
                data-press="card"
                aria-expanded={isMasterSettingsOpen}
                onClick={() => setIsMasterSettingsOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <ChevronRightIcon
                    className={[
                      "w-3.5 h-3.5 text-secondary shrink-0 transition-transform duration-150",
                      isMasterSettingsOpen ? "rotate-90" : "",
                    ].join(" ")}
                    strokeWidth={1.6}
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
                  <span className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] font-mono text-[11px] text-secondary tabular-nums">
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
                            data-press="card"
                            aria-expanded={isMasterPromptOpen}
                            onClick={() => setIsMasterPromptOpen((v) => !v)}
                            className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--inspector-surface-hover)] transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-[7px] min-w-0 text-[12.5px] font-medium text-primary">
                              <ChevronRightIcon
                                className={[
                                  "w-[13px] h-[13px] text-secondary shrink-0 transition-transform duration-150",
                                  isMasterPromptOpen ? "rotate-90" : "",
                                ].join(" ")}
                                strokeWidth={1.6}
                              />
                              <span className="truncate">Системный промпт Мастера</span>
                            </div>
                            <span className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] font-mono text-[11px] text-secondary shrink-0 tabular-nums">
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
                                  <TextArea
                                    aria-label="Системный промпт Мастера"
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
                                    className="min-h-[88px]"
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
                              Срок OOC-заметок (ходов)
                            </span>
                            <span className="block text-[11px] text-secondary leading-snug mt-0.5">
                              Сколько ходов OOC-заметки держатся в контексте
                            </span>
                          </label>
                          <TextInput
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
                            className="w-12 font-mono text-center shrink-0"
                            size="sm"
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
                              className="text-[12px] text-accent hover:text-accent-hover transition-colors hit-area cursor-pointer"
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
                                        className="text-accent hover:text-accent-hover hit-area cursor-pointer shrink-0 whitespace-nowrap"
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
                                          <TextInput
                                            aria-label="Название правила"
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
                                            size="sm"
                                          />
                                        )}
                                        <TextArea
                                          aria-label="Текст правила"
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
                                          className="min-h-[60px]"
                                        />
                                        {!rule.builtin && (
                                          <div className="flex items-center justify-end gap-1.5 pt-0.5">
                                            {pendingDeleteRuleId === rule.id ? (
                                              <InlineDeleteConfirm
                                                prompt="Удалить правило?"
                                                onCancel={() => setPendingDeleteRuleId(null)}
                                                onConfirm={() => {
                                                  setPendingDeleteRuleId(null);
                                                  void persistGmConfig({
                                                    ...gmDraft,
                                                    hiddenRules:
                                                      gmDraft.hiddenRules.filter(
                                                        (r) => r.id !== rule.id
                                                      ),
                                                  });
                                                }}
                                              />
                                            ) : (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setPendingDeleteRuleId(rule.id)
                                                }
                                                className="h-7 px-2 rounded-[var(--radius-sm)] text-[11px] text-danger hover:bg-danger-subtle inline-flex items-center gap-1 transition-colors cursor-pointer"
                                              >
                                                <DeleteIcon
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
