import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AdventureIcon,
  AiGenerateIcon,
  AnchorIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  CodexIcon,
  DeleteIcon,
  HideIcon,
  JournalIcon,
  LoaderIcon,
  LockIcon,
  MinusIcon,
  PlusIcon,
  ShowIcon,
  SyncMemoryIcon,
  UserPlusIcon,
} from "../ui/Icons";
import { useChat } from "../../context/ChatContext";
import { useAutoDismiss } from "../../hooks/useAutoDismiss";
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
import type { GmInspectorTab } from "../gm";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { MobileContextXRay } from "./MobileContextXRay";
import { MobileSwitch } from "./MobileSwitch";
import { SegmentedControl } from "../ui";

interface MobileGmInspectorSheetProps {
  isOpen: boolean;
  onClose: () => void;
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

type MobileGmTab = "scene" | "screen" | "xray";

const ENTRY_TYPE_RU: Record<string, string> = {
  npc: "Персонаж",
  location: "Локация",
  faction: "Фракция",
  lore: "Лор",
  item: "Предмет",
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
  text = text.replace(/\|\s*\[GM SECRET\]:[^\n]*/gi, `| ${SECRET_TOKEN}`);
  text = text.replace(/(?:-\s*)?\[GM SECRET[^\]]*\]:[^\n]*/gi, SECRET_TOKEN);

  return text.split(SECRET_TOKEN);
}

/**
 * Native mobile GM Console Bottom Sheet (Screens 1–3 in fatum-ui-new-14.html):
 * Tabs: Сцена | Ширма | Контекст, plus Живой Кодекс button in header.
 */
export function MobileGmInspectorSheet({
  isOpen,
  onClose,
  activeTab,
  onChangeTab,
  onOpenCodex,
  onOpenArchivistReview,
  onOpenArchivistSettings,
  onOpenGenerationSettings,
}: MobileGmInspectorSheetProps) {
  const {
    activeChat,
    codexEntries,
    worldState,
    gmScratchpad,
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
    activePersonaName,
  } = useChat();

  const effectiveTab: MobileGmTab =
    activeTab === "screen" || activeTab === "xray" ? activeTab : "scene";

  const [hudDraft, setHudDraft] = useState<WorldState>(createDefaultWorldState);
  const [newItemInput, setNewItemInput] = useState("");
  const [newQuestInput, setNewQuestInput] = useState("");
  const [hudSavedNotice, setHudSavedNotice] = useState(false);
  useAutoDismiss(hudSavedNotice, setHudSavedNotice, false, 1400);

  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
  const [isNpcPickerOpen, setIsNpcPickerOpen] = useState(false);
  const [showQuickNpc, setShowQuickNpc] = useState(false);
  const [quickNpcName, setQuickNpcName] = useState("");
  const [quickNpcRole, setQuickNpcRole] = useState("");

  const [scratchDraft, setScratchDraft] = useState("");
  const [scratchUnlocked, setScratchUnlocked] = useState(false);
  const [scratchSavedNotice, setScratchSavedNotice] = useState(false);
  useAutoDismiss(scratchSavedNotice, setScratchSavedNotice, false, 1400);

  const [gmDraft, setGmDraft] = useState<GmConfig>(createDefaultGmConfig);
  const [gmSavedNotice, setGmSavedNotice] = useState(false);
  useAutoDismiss(gmSavedNotice, setGmSavedNotice, false, 1400);
  const [expandedRules, setExpandedRules] = useState<Record<string, boolean>>({});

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

  // Re-lock scratchpad whenever sheet closes or switches tab
  useEffect(() => {
    if (!isOpen || effectiveTab !== "screen") {
      setScratchUnlocked(false);
    }
  }, [isOpen, effectiveTab]);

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

  const persistHud = async (next: WorldState) => {
    setHudDraft(next);
    await updateWorldState(next);
    setHudSavedNotice(true);
  };

  const persistScratchpad = async (value: string) => {
    await updateGmScratchpad(value);
    setScratchSavedNotice(true);
  };

  const persistGmConfig = async (nextConfig: GmConfig) => {
    if (!activeChat) return;
    setGmDraft(nextConfig);
    await updateGmConfig(activeChat.id, nextConfig);
    setGmSavedNotice(true);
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
    const newId = `rule_${Date.now()}`;
    const nextRule = {
      id: newId,
      title: "Новое правило",
      content: "",
      enabled: true,
      builtin: false,
    };
    setExpandedRules((prev) => ({ ...prev, [newId]: true }));
    void persistGmConfig({
      ...gmDraft,
      hiddenRules: [...gmDraft.hiddenRules, nextRule],
    });
  };

  const enabledRulesCount = gmDraft.hiddenRules.filter((r) => r.enabled).length;

  return (
    <>
      <MobileBottomSheet
        isOpen={isOpen}
        onClose={onClose}
        ariaLabel="Консоль Мастера"
        variant="tall"
        layer="drawer"
      >
        <div className="flex flex-col h-full min-h-0 w-full min-w-0 overflow-x-hidden">
          {/* Header */}
          <div className="px-4 pt-1 pb-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-[var(--radius-lg)] bg-accent-subtle border border-accent/40 text-accent flex items-center justify-center shrink-0">
                <AdventureIcon className="w-5 h-5" strokeWidth={1.8} />
              </span>
              <h2 className="text-[19px] leading-[24px] font-semibold text-primary truncate">
                Консоль Мастера
              </h2>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onOpenCodex()}
                aria-label="Живой Кодекс"
                className="w-11 h-11 rounded-[var(--radius-touch)] flex items-center justify-center text-accent active:bg-hover cursor-pointer"
              >
                <CodexIcon className="w-[21px] h-[21px]" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть Консоль Мастера"
                className="w-11 h-11 rounded-[var(--radius-touch)] flex items-center justify-center text-secondary active:text-primary active:bg-hover cursor-pointer"
              >
                <CloseIcon className="w-6 h-6" strokeWidth={1.8} />
              </button>
            </div>
          </div>

          {/* 3-tab segmented switcher */}
          <div className="px-4 pb-3 shrink-0">
            <SegmentedControl<typeof effectiveTab>
              size="touch"
              ariaLabel="Разделы Консоли Мастера"
              value={effectiveTab}
              options={[
                { value: "scene", label: "Сцена" },
                { value: "screen", label: "Ширма" },
                { value: "xray", label: "Контекст" },
              ]}
              onChange={onChangeTab}
              semantics="tabs"
            />
          </div>

          {/* Scrollable tab body */}
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pb-[max(2rem,env(safe-area-inset-bottom,0px))] space-y-4">
            {/* TAB 1: СЦЕНА */}
            {effectiveTab === "scene" && (
              <>
                {/* Sync Memory CTA card */}
                <button
                  type="button"
                  data-press="card"
                  disabled={isArchivingActiveChat}
                  onClick={() => void runArchivist({ type: "sinceLastSync" })}
                  className="w-full rounded-[var(--radius-card)] bg-accent-surface border border-accent/40 px-4 py-3.5 flex items-center gap-3.5 text-left active:opacity-85 transition-opacity cursor-pointer disabled:opacity-60"
                >
                  <span className="w-11 h-11 rounded-[var(--radius-touch)] bg-accent-subtle text-accent flex items-center justify-center shrink-0">
                    {isArchivingActiveChat ? (
                      <LoaderIcon className="w-5 h-5 animate-spin" strokeWidth={1.8} />
                    ) : (
                      <SyncMemoryIcon className="w-5 h-5" strokeWidth={1.8} />
                    )}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-primary">
                      {isArchivingActiveChat
                        ? "Синхронизация памяти…"
                        : "Синхронизировать память"}
                    </span>
                    <span className="block text-[13px] leading-[1.35] text-secondary mt-0.5">
                      Обновить локацию, NPC и цели из последних реплик
                    </span>
                  </span>
                </button>

                {pendingPatchesCount > 0 && onOpenArchivistReview && (
                  <button
                    type="button"
                    data-press="card"
                    onClick={onOpenArchivistReview}
                    className="w-full rounded-[var(--radius-card)] bg-accent-subtle border border-accent/60 px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer active:opacity-85"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <JournalIcon className="w-5 h-5 text-accent shrink-0" strokeWidth={1.8} />
                      <span className="text-[14px] font-medium text-primary truncate">
                        Новые предложения Архивариуса
                      </span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-accent text-on-accent text-[12.5px] font-semibold shrink-0">
                      +{pendingPatchesCount}
                    </span>
                  </button>
                )}

                {archivistError && (
                  <div
                    role="alert"
                    className="rounded-[var(--radius-card)] bg-danger-subtle border border-danger/35 p-3.5 space-y-2.5"
                  >
                    <p className="text-[13px] leading-[1.45] text-danger">
                      {archivistError}
                    </p>
                    <div className="flex items-center gap-2">
                      {onOpenArchivistSettings && (
                        <button
                          type="button"
                          onClick={onOpenArchivistSettings}
                          className="touch-hit h-9 px-3.5 rounded-full bg-accent-subtle border border-accent/40 text-[13px] font-medium text-accent cursor-pointer"
                        >
                          Настроить Архивариуса
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={clearArchivistError}
                        className="touch-hit h-9 px-3 text-[13px] text-secondary cursor-pointer"
                      >
                        Скрыть
                      </button>
                    </div>
                  </div>
                )}

                {/* World State Card */}
                <section className="rounded-[var(--radius-card)] bg-elevated border border-hairline p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary">
                      Состояние мира
                    </span>
                    {hudSavedNotice && (
                      <span className="text-[12px] text-success inline-flex items-center gap-1">
                        <CheckIcon className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>Сохранено</span>
                      </span>
                    )}
                  </div>

                  {/* Location + Codex picker */}
                  <div className="space-y-1.5">
                    <label htmlFor="mobile-gm-inspector-sheet-current-location-name-1" className="text-[13px] text-secondary block">
                      Текущая локация
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="mobile-gm-inspector-sheet-current-location-name-1"
                        type="text"
                        value={hudDraft.currentLocationName}
                        onChange={(e) =>
                          setHudDraft({
                            ...hudDraft,
                            currentLocationName: e.target.value,
                          })
                        }
                        onBlur={() => void persistHud(hudDraft)}
                        placeholder="Таверна «Старый маяк»"
                        className="flex-1 min-w-0 h-[48px] px-3.5 rounded-[var(--radius-touch)] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                      />
                      {locations.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setIsLocationPickerOpen(true)}
                          className="h-[48px] px-3 rounded-[var(--radius-touch)] bg-elevated border border-hairline text-[13px] font-medium text-accent inline-flex items-center gap-1 shrink-0 cursor-pointer active:bg-hover"
                        >
                          <span>Кодекс</span>
                          <ChevronDownIcon className="w-4 h-4" strokeWidth={1.8} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Date & Time 2-col */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1.5 min-w-0">
                      <label htmlFor="mobile-gm-inspector-sheet-date-label-2" className="text-[13px] text-secondary block">
                        Дата / день
                      </label>
                      <input
                        id="mobile-gm-inspector-sheet-date-label-2"
                        type="text"
                        value={hudDraft.dateLabel}
                        onChange={(e) =>
                          setHudDraft({ ...hudDraft, dateLabel: e.target.value })
                        }
                        onBlur={() => void persistHud(hudDraft)}
                        placeholder="День 1"
                        className="w-full h-[46px] px-3.5 rounded-[var(--radius-touch)] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                      />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <label htmlFor="mobile-gm-inspector-sheet-time-of-day-3" className="text-[13px] text-secondary block">
                        Время суток
                      </label>
                      <input
                        id="mobile-gm-inspector-sheet-time-of-day-3"
                        type="text"
                        value={hudDraft.timeOfDay}
                        onChange={(e) =>
                          setHudDraft({ ...hudDraft, timeOfDay: e.target.value })
                        }
                        onBlur={() => void persistHud(hudDraft)}
                        placeholder="Поздний вечер"
                        className="w-full h-[46px] px-3.5 rounded-[var(--radius-touch)] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                      />
                    </div>
                  </div>

                  {/* Protagonist status */}
                  <div className="space-y-1.5">
                    <label htmlFor="mobile-gm-inspector-sheet-protagonist-status-4" className="text-[13px] text-secondary block">
                      Состояние протагониста
                    </label>
                    <input
                      id="mobile-gm-inspector-sheet-protagonist-status-4"
                      type="text"
                      value={hudDraft.protagonistStatus}
                      onChange={(e) =>
                        setHudDraft({
                          ...hudDraft,
                          protagonistStatus: e.target.value,
                        })
                      }
                      onBlur={() => void persistHud(hudDraft)}
                      placeholder="Здоров, уставший, скрытный…"
                      className="w-full h-[46px] px-3.5 rounded-[var(--radius-touch)] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                    />
                  </div>

                  {/* Inventory */}
                  <div className="space-y-2">
                    <span className="text-[13px] text-secondary block">
                      Инвентарь
                    </span>
                    {hudDraft.inventory.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {hudDraft.inventory.map((item, idx) => (
                          <span
                            key={`${item}-${idx}`}
                            className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-full bg-elevated border border-hairline text-[13px] text-primary"
                          >
                            <span>{item}</span>
                            <button
                              type="button"
                              aria-label={`Удалить ${item}`}
                              onClick={() =>
                                void persistHud({
                                  ...hudDraft,
                                  inventory: hudDraft.inventory.filter(
                                    (_, i) => i !== idx
                                  ),
                                })
                              }
                              className="touch-hit w-5 h-5 rounded-full flex items-center justify-center text-secondary active:text-accent cursor-pointer"
                            >
                              <CloseIcon className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <input
                        aria-label="Новый предмет"
                        type="text"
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
                        className="flex-1 min-w-0 h-[44px] px-3.5 rounded-[var(--radius-touch)] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                      />
                      <button
                        type="button"
                        disabled={!newItemInput.trim()}
                        aria-label="Добавить предмет"
                        onClick={() => {
                          if (!newItemInput.trim()) return;
                          const val = newItemInput.trim();
                          setNewItemInput("");
                          void persistHud({
                            ...hudDraft,
                            inventory: [...hudDraft.inventory, val],
                          });
                        }}
                        className="w-[44px] h-[44px] rounded-[var(--radius-touch)] bg-divider border border-hairline text-accent disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <PlusIcon className="w-5 h-5" strokeWidth={1.8} />
                      </button>
                    </div>
                  </div>

                  {/* Active quests */}
                  <div className="space-y-2">
                    <span className="text-[13px] text-secondary block">
                      Активные цели
                    </span>
                    {hudDraft.activeQuests.length > 0 && (
                      <div className="space-y-1.5">
                        {hudDraft.activeQuests.map((quest, idx) => (
                          <div
                            key={`${quest}-${idx}`}
                            className="px-3.5 py-2.5 rounded-[var(--radius-touch)] bg-surface border border-hairline flex items-center justify-between gap-2.5 text-[14px] text-primary"
                          >
                            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                              {quest}
                            </span>
                            <button
                              type="button"
                              aria-label="Удалить цель"
                              onClick={() =>
                                void persistHud({
                                  ...hudDraft,
                                  activeQuests: hudDraft.activeQuests.filter(
                                    (_, i) => i !== idx
                                  ),
                                })
                              }
                              className="touch-hit w-7 h-7 rounded-full flex items-center justify-center text-secondary active:text-accent shrink-0 cursor-pointer"
                            >
                              <CloseIcon className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <input
                        aria-label="Новая цель"
                        type="text"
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
                        className="flex-1 min-w-0 h-[44px] px-3.5 rounded-[var(--radius-touch)] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                      />
                      <button
                        type="button"
                        disabled={!newQuestInput.trim()}
                        aria-label="Добавить цель"
                        onClick={() => {
                          if (!newQuestInput.trim()) return;
                          const val = newQuestInput.trim();
                          setNewQuestInput("");
                          void persistHud({
                            ...hudDraft,
                            activeQuests: [...hudDraft.activeQuests, val],
                          });
                        }}
                        className="w-[44px] h-[44px] rounded-[var(--radius-touch)] bg-divider border border-hairline text-accent disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <PlusIcon className="w-5 h-5" strokeWidth={1.8} />
                      </button>
                    </div>
                  </div>
                </section>

                {/* Active Cast in Scene */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary">
                      В сцене ({activeCastEntries.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuickNpc((v) => !v)}
                      aria-expanded={showQuickNpc}
                      className="touch-hit h-8 px-3 rounded-full bg-accent-surface border border-accent/40 text-accent text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserPlusIcon className="w-3.5 h-3.5" strokeWidth={1.8} />
                      <span>Персонаж</span>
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
                        <div className="rounded-[var(--radius-card)] bg-elevated border border-hairline p-3.5 space-y-2.5">
                          <input
                            aria-label="Имя персонажа"
                            type="text"
                            autoFocus
                            value={quickNpcName}
                            onChange={(e) => setQuickNpcName(e.target.value)}
                            placeholder="Имя NPC…"
                            className="w-full h-[46px] px-3.5 rounded-[var(--radius-touch)] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                          />
                          <input
                            aria-label="Роль персонажа"
                            type="text"
                            value={quickNpcRole}
                            onChange={(e) => setQuickNpcRole(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleCreateQuickNpc();
                              }
                            }}
                            placeholder="Роль (опционально)…"
                            className="w-full h-[46px] px-3.5 rounded-[var(--radius-touch)] bg-input border border-hairline focus:border-accent text-[16px] text-primary placeholder:text-secondary"
                          />
                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => setShowQuickNpc(false)}
                              className="flex-1 h-11 rounded-full border border-hairline text-[14px] text-primary cursor-pointer"
                            >
                              Отмена
                            </button>
                            <button
                              type="button"
                              disabled={!quickNpcName.trim()}
                              onClick={() => void handleCreateQuickNpc()}
                              className="flex-1 h-11 rounded-full bg-accent disabled:opacity-45 text-[14px] font-semibold text-on-accent cursor-pointer"
                            >
                              Добавить
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {activeCastEntries.length === 0 ? (
                    <div className="rounded-[var(--radius-card)] bg-elevated border border-hairline px-4 py-6 text-center text-[14px] text-secondary">
                      В текущей сцене никого из Кодекса нет.
                    </div>
                  ) : (
                    <div className="rounded-[var(--radius-card)] bg-elevated border border-hairline overflow-hidden divide-y divide-divider">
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
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-[15px] font-medium text-primary truncate">
                                  {entry.name}
                                </span>
                                {entry.updatedByAi && (
                                  <AiGenerateIcon className="w-3.5 h-3.5 text-accent shrink-0" />
                                )}
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 min-w-0 text-[12.5px] text-secondary">
                                <span className="px-2 py-0.5 rounded-[var(--radius-sm)] bg-divider text-secondary text-[11px] font-medium shrink-0">
                                  {typeLabel}
                                </span>
                                {entry.alwaysInclude && (
                                  <span className="text-[12px] text-accent shrink-0">
                                    Всегда
                                  </span>
                                )}
                                {entry.entryType === "npc" && effectiveStatus && (
                                  <span className="inline-flex items-center gap-1 min-w-0 truncate">
                                    {isAnchored && (
                                      <AnchorIcon className="w-3 h-3 shrink-0" />
                                    )}
                                    <span className="truncate">
                                      {applyMessageMacros(
                                        effectiveStatus,
                                        entry.name,
                                        activePersonaName
                                      )}
                                    </span>
                                  </span>
                                )}
                              </div>
                            </button>

                            <MobileSwitch
                              checked={entry.isActiveInScene}
                              onChange={(checked) =>
                                void toggleEntryActiveInScene(entry.id, checked)
                              }
                              ariaLabel={`В сцене: ${entry.name}`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {inactiveNpcs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsNpcPickerOpen(true)}
                      className="w-full h-[48px] px-4 rounded-[var(--radius-touch)] bg-elevated border border-hairline text-[14px] font-medium text-accent flex items-center justify-between cursor-pointer active:bg-hover"
                    >
                      <span>Ввести NPC из Кодекса ({inactiveNpcs.length})</span>
                      <ChevronDownIcon className="w-4 h-4" strokeWidth={1.8} />
                    </button>
                  )}
                </section>
              </>
            )}

            {/* TAB 2: ШИРМА */}
            {effectiveTab === "screen" && (
              <>
                {/* Secret Scratchpad Card */}
                <section className="rounded-[var(--radius-card)] bg-elevated border border-hairline p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-accent">
                      Ширма Мастера
                    </span>
                    <span className="text-[12px] text-success inline-flex items-center gap-1">
                      <CheckIcon className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>
                        {scratchSavedNotice ? "Сохранено" : "Автосохранение"}
                      </span>
                    </span>
                  </div>

                  {!scratchUnlocked ? (
                    <button
                      type="button"
                      onClick={() => setScratchUnlocked(true)}
                      className="w-full rounded-[var(--radius-card)] bg-accent-surface border border-accent/40 px-4 py-6 flex flex-col items-center justify-center gap-2 text-center cursor-pointer active:opacity-85"
                    >
                      <span className="w-11 h-11 rounded-full bg-accent-subtle text-accent flex items-center justify-center">
                        <LockIcon className="w-5 h-5" strokeWidth={1.8} />
                      </span>
                      <span className="text-[15px] font-semibold text-primary">
                        Скрытый секрет
                      </span>
                      <span className="text-[13px] text-secondary">
                        Нажмите, чтобы открыть тайные заметки Мастера
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-2.5">
                      <textarea
                        aria-label="Тайные заметки Мастера"
                        rows={6}
                        value={scratchDraft}
                        onChange={(e) => setScratchDraft(e.target.value)}
                        onBlur={() => void persistScratchpad(scratchDraft)}
                        placeholder="Тайные мотивы, предстоящие засады, триггеры, секреты сцены…"
                        className="w-full rounded-[var(--radius-touch)] bg-input border border-accent/40 focus:border-accent px-3.5 py-3 text-[16px] leading-[1.45] text-primary placeholder:text-secondary resize-y"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            void persistScratchpad(scratchDraft);
                            setScratchUnlocked(false);
                          }}
                          className="touch-hit h-9 px-3.5 rounded-full border border-hairline text-[13px] text-secondary inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <HideIcon className="w-3.5 h-3.5" />
                          <span>Скрыть</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void persistScratchpad(scratchDraft)}
                          className="touch-hit h-9 px-4 rounded-full bg-accent text-[13px] font-semibold text-on-accent cursor-pointer"
                        >
                          Сохранить
                        </button>
                      </div>
                    </div>
                  )}
                </section>

                {/* Campaign Directives */}
                <section className="rounded-[var(--radius-card)] bg-elevated border border-hairline p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary">
                      Директивы кампании
                    </span>
                    {gmSavedNotice && (
                      <span className="text-[12px] text-success inline-flex items-center gap-1">
                        <CheckIcon className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>Сохранено</span>
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="mobile-gm-inspector-sheet-system-prompt-5" className="text-[13px] text-secondary block">
                      Системный промпт Мастера
                    </label>
                    <textarea
                      id="mobile-gm-inspector-sheet-system-prompt-5"
                      rows={4}
                      value={gmDraft.systemPrompt}
                      onChange={(e) =>
                        setGmDraft({ ...gmDraft, systemPrompt: e.target.value })
                      }
                      onBlur={() => void persistGmConfig(gmDraft)}
                      placeholder="Сеттинг, тон, формат…"
                      className="w-full rounded-[var(--radius-touch)] bg-input border border-hairline focus:border-accent px-3.5 py-3 text-[16px] leading-[1.45] text-primary placeholder:text-secondary resize-y"
                    />
                  </div>

                  {/* OOC TTL Stepper */}
                  <div className="pt-1 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium text-primary">
                        Срок OOC-правок
                      </div>
                      <div className="text-[12.5px] text-secondary">
                        Сколько ходов действует правка
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        aria-label="Уменьшить срок OOC"
                        disabled={gmDraft.defaultOocTtl <= 1}
                        onClick={() =>
                          void persistGmConfig({
                            ...gmDraft,
                            defaultOocTtl: Math.max(1, gmDraft.defaultOocTtl - 1),
                          })
                        }
                        className="w-11 h-11 rounded-[var(--radius-touch)] bg-divider border border-hairline text-primary disabled:opacity-35 flex items-center justify-center cursor-pointer active:bg-hover"
                      >
                        <MinusIcon className="w-4 h-4" strokeWidth={1.8} />
                      </button>
                      <span className="w-9 text-center font-mono text-[16px] font-semibold text-accent tabular-nums">
                        {gmDraft.defaultOocTtl}
                      </span>
                      <button
                        type="button"
                        aria-label="Увеличить срок OOC"
                        disabled={gmDraft.defaultOocTtl >= 20}
                        onClick={() =>
                          void persistGmConfig({
                            ...gmDraft,
                            defaultOocTtl: Math.min(20, gmDraft.defaultOocTtl + 1),
                          })
                        }
                        className="w-11 h-11 rounded-[var(--radius-touch)] bg-divider border border-hairline text-primary disabled:opacity-35 flex items-center justify-center cursor-pointer active:bg-hover"
                      >
                        <PlusIcon className="w-4 h-4" strokeWidth={1.8} />
                      </button>
                    </div>
                  </div>
                </section>

                {/* Hidden Rules */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary">
                      Скрытые правила ({enabledRulesCount}/{gmDraft.hiddenRules.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddRule}
                      className="touch-hit h-8 px-3 rounded-full bg-accent-surface border border-accent/40 text-accent text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <PlusIcon className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Добавить</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {gmDraft.hiddenRules.map((rule, idx) => {
                      const isExpanded = Boolean(expandedRules[rule.id]);
                      return (
                        <div
                          key={rule.id}
                          className="rounded-[var(--radius-card)] bg-elevated border border-hairline overflow-hidden"
                        >
                          <div className="px-4 py-3 flex items-center justify-between gap-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedRules((prev) => ({
                                  ...prev,
                                  [rule.id]: !prev[rule.id],
                                }))
                              }
                              className="flex-1 min-w-0 min-h-11 -my-2 flex items-center gap-2 text-left cursor-pointer"
                            >
                              <ChevronRightIcon
                                className={[
                                  "w-4 h-4 text-secondary shrink-0 transition-transform",
                                  isExpanded ? "rotate-90" : "",
                                ].join(" ")}
                                strokeWidth={1.8}
                              />
                              <span className="text-[15px] font-medium text-primary truncate">
                                {rule.title}
                              </span>
                            </button>

                            <MobileSwitch
                              checked={rule.enabled}
                              onChange={(checked) => {
                                const next = [...gmDraft.hiddenRules];
                                next[idx] = { ...rule, enabled: checked };
                                void persistGmConfig({
                                  ...gmDraft,
                                  hiddenRules: next,
                                });
                              }}
                              ariaLabel={`Включить правило ${rule.title}`}
                            />
                          </div>

                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={SPRING_COLLAPSE}
                                className="overflow-hidden border-t border-hairline"
                              >
                                <div className="p-3.5 space-y-2.5 bg-surface">
                                  {!rule.builtin && (
                                    <div className="flex items-center gap-2">
                                      <input
                                        aria-label="Название правила"
                                        type="text"
                                        value={rule.title}
                                        onChange={(e) => {
                                          const next = [...gmDraft.hiddenRules];
                                          next[idx] = {
                                            ...rule,
                                            title: e.target.value,
                                          };
                                          setGmDraft({
                                            ...gmDraft,
                                            hiddenRules: next,
                                          });
                                        }}
                                        onBlur={() =>
                                          void persistGmConfig(gmDraft)
                                        }
                                        placeholder="Название правила…"
                                        className="flex-1 min-w-0 h-11 px-3 rounded-[var(--radius-lg)] bg-recessed border border-hairline focus:border-accent text-[16px] text-primary"
                                      />
                                      <button
                                        type="button"
                                        aria-label="Удалить правило"
                                        onClick={() => {
                                          const next = gmDraft.hiddenRules.filter(
                                            (r) => r.id !== rule.id
                                          );
                                          void persistGmConfig({
                                            ...gmDraft,
                                            hiddenRules: next,
                                          });
                                        }}
                                        className="w-11 h-11 rounded-[var(--radius-lg)] bg-danger-subtle border border-danger/35 text-danger flex items-center justify-center shrink-0 cursor-pointer"
                                      >
                                        <DeleteIcon className="w-4 h-4" />
                                      </button>
                                    </div>
                                  )}

                                  <textarea
                                    aria-label="Текст правила"
                                    rows={3}
                                    value={rule.content}
                                    onChange={(e) => {
                                      const next = [...gmDraft.hiddenRules];
                                      next[idx] = {
                                        ...rule,
                                        content: e.target.value,
                                      };
                                      setGmDraft({
                                        ...gmDraft,
                                        hiddenRules: next,
                                      });
                                    }}
                                    onBlur={() => void persistGmConfig(gmDraft)}
                                    placeholder="Инструкция для Мастера…"
                                    className="w-full rounded-[var(--radius-touch)] bg-recessed border border-hairline focus:border-accent px-3 py-2.5 text-[16px] leading-[1.45] text-primary placeholder:text-secondary resize-y"
                                  />
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {/* TAB 3: КОНТЕКСТ (X-RAY) */}
            {effectiveTab === "xray" && (
              <MobileContextXRay
                headerAction={
                  <button
                      type="button"
                      aria-pressed={hideSecretsInXRay}
                      onClick={() => setHideSecretsInXRay((v) => !v)}
                      className={[
                        "touch-hit h-8 px-3 rounded-full border text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer",
                        hideSecretsInXRay
                          ? "bg-accent-subtle border-accent/40 text-accent"
                          : "bg-elevated border-hairline text-secondary",
                      ].join(" ")}
                    >
                      {hideSecretsInXRay ? (
                        <HideIcon className="w-3.5 h-3.5" />
                      ) : (
                        <ShowIcon className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {hideSecretsInXRay ? "Секреты скрыты" : "Секреты видны"}
                      </span>
                    </button>
                }
                renderBlockContent={(block) =>
                  hideSecretsInXRay
                    ? maskSecretsForXRay(block).map(
                                        (part, idx, arr) => (
                                          <span key={idx}>
                                            {part}
                                            {idx < arr.length - 1 && (
                                              <span className="inline-block px-1.5 py-0.5 mx-0.5 rounded-[var(--radius-xs)] bg-accent-subtle border border-accent/40 text-accent text-[11px] select-none">
                                                [Секрет ГМа скрыт]
                                              </span>
                                            )}
                                          </span>
                                        )
                                      )
                    : block.content
                }
                onOpenGenerationSettings={() => {
                  onClose();
                  onOpenGenerationSettings();
                }}
              />
            )}
          </div>
        </div>
      </MobileBottomSheet>

      {/* Location Picker Sub-Sheet */}
      <MobileBottomSheet
        isOpen={isLocationPickerOpen}
        onClose={() => setIsLocationPickerOpen(false)}
        ariaLabel="Выбор локации из Кодекса"
      >
        <div className="px-4 pt-1 pb-4 space-y-2 overflow-y-auto">
          <h3 className="px-1 pb-1 text-[18px] font-semibold text-primary">
            Локация из Кодекса
          </h3>
          <button
            type="button"
            data-press="card"
            onClick={() => {
              setIsLocationPickerOpen(false);
              void persistHud({ ...hudDraft, currentLocationId: null });
            }}
            className={[
              "w-full min-h-[52px] px-4 rounded-[var(--radius-touch)] border flex items-center justify-between text-left text-[15px] cursor-pointer",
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
                data-press="card"
                onClick={() => {
                  setIsLocationPickerOpen(false);
                  void persistHud({
                    ...hudDraft,
                    currentLocationId: loc.id,
                    currentLocationName: loc.name,
                  });
                }}
                className={[
                  "w-full min-h-[52px] px-4 rounded-[var(--radius-touch)] border flex items-center justify-between gap-2 text-left text-[15px] cursor-pointer",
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
        </div>
      </MobileBottomSheet>

      {/* Quick Add NPC from Codex Sub-Sheet */}
      <MobileBottomSheet
        isOpen={isNpcPickerOpen}
        onClose={() => setIsNpcPickerOpen(false)}
        ariaLabel="Ввести NPC в сцену"
      >
        <div className="px-4 pt-1 pb-4 space-y-2 overflow-y-auto">
          <h3 className="px-1 pb-1 text-[18px] font-semibold text-primary">
            Ввести NPC в сцену
          </h3>
          {inactiveNpcs.map((npc) => (
            <button
              key={npc.id}
              type="button"
              data-press="card"
              onClick={() => {
                setIsNpcPickerOpen(false);
                void toggleEntryActiveInScene(npc.id, true);
              }}
              className="w-full min-h-[52px] px-4 rounded-[var(--radius-touch)] bg-surface border border-hairline flex items-center justify-between gap-2 text-left text-[15px] text-primary active:bg-hover cursor-pointer"
            >
              <span className="truncate">{npc.name}</span>
              <PlusIcon className="w-4 h-4 text-accent shrink-0" />
            </button>
          ))}
        </div>
      </MobileBottomSheet>
    </>
  );
}