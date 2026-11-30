import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BookOpen,
  Check,
  Eye,
  Link2,
  MapPin,
  Pin,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import type { AiImportPlan } from "../../lib/aiJsonParser";
import { CODEX_RELATION_LABELS } from "../../lib/codexLabels";
import { FADE_CRISP, SPRING_POP, SPRING_TAB } from "../../lib/motion";
import {
  getToneMeta,
  normalizeRelationshipTone,
  RELATIONSHIP_TONE_LIST,
} from "../../lib/relationshipTones";
import { formatEffectiveNpcStatus } from "../../types";
import type {
  CodexEntry,
  CodexEntryType,
  CodexLink,
  EncounterLog,
  GenericStaticTraits,
  LocationDossier,
  LocationDynamicState,
  LocationStaticTraits,
  NpcDynamicState,
  NpcStaticTraits,
  NpcStatusPersistence,
  RelationshipTone,
} from "../../types";
import { SecretField, SegmentedControl, TextArea, TextInput, Toggle } from "../ui";
import { AiImportModal } from "./AiImportModal";
import { AiImportTriggerButton } from "./AiImportTriggerButton";

interface CodexModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialEntryId?: string | null;
  initialCreateType?: CodexEntryType | null;
}

type FilterCategory = "all" | CodexEntryType;

const CATEGORY_TABS: { id: FilterCategory; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "location", label: "Локации" },
  { id: "npc", label: "Персонажи" },
  { id: "faction", label: "Фракции" },
  { id: "item", label: "Предметы" },
  { id: "lore", label: "Лор" },
];

const ENTRY_TYPE_OPTIONS: { value: CodexEntryType; label: string }[] = [
  { value: "npc", label: "Персонаж (NPC)" },
  { value: "location", label: "Локация" },
  { value: "faction", label: "Фракция" },
  { value: "item", label: "Предмет" },
  { value: "lore", label: "Лор / Событие" },
];

const RELATION_TYPE_LABELS: { value: string; label: string }[] =
  Object.entries(CODEX_RELATION_LABELS).map(([value, label]) => ({
    value,
    label,
  }));

function createEmptyEntry(
  chatId: string,
  entryType: CodexEntryType
): CodexEntry {
  const staticTraits =
    entryType === "npc"
      ? { facts: [] }
      : entryType === "location"
        ? { description: "", landmarks: [] }
        : { summary: "", facts: [] };

  const dynamicState =
    entryType === "npc"
      ? {
          currentLocationId: null,
          relationshipTone: "neutral" as RelationshipTone,
          relationshipNote: "",
          lastEncounterSummary: "",
          statusPersistence: "transient" as NpcStatusPersistence,
          statusStale: false,
        }
      : entryType === "location"
        ? {}
        : {};

  return {
    id: "",
    chatId,
    entryType,
    name: "",
    aliases: [],
    staticTraits,
    dynamicState,
    secretNotes: "",
    isActiveInScene: entryType === "npc",
    alwaysInclude: false,
    updatedByAi: false,
    createdAt: "",
    updatedAt: "",
  };
}

function asNpcStatic(val: unknown): NpcStaticTraits {
  const obj = (val && typeof val === "object" ? val : {}) as Partial<NpcStaticTraits>;
  return {
    role: obj.role ?? "",
    gender: obj.gender ?? "",
    age: obj.age ?? "",
    height: obj.height ?? "",
    hair: obj.hair ?? "",
    eyes: obj.eyes ?? "",
    build: obj.build ?? "",
    distinctiveFeatures: obj.distinctiveFeatures ?? "",
    voiceAndManner: obj.voiceAndManner ?? "",
    facts: Array.isArray(obj.facts) ? obj.facts.map(String) : [],
  };
}

function asNpcDynamic(val: unknown): NpcDynamicState {
  const obj = (val && typeof val === "object" ? val : {}) as Partial<NpcDynamicState>;
  return {
    currentLocationId: obj.currentLocationId ?? null,
    relationshipTone: normalizeRelationshipTone(obj.relationshipTone),
    relationshipLabel: obj.relationshipLabel ?? "",
    relationshipNote: obj.relationshipNote ?? "",
    lastEncounterSummary: obj.lastEncounterSummary ?? "",
    currentGoal: obj.currentGoal ?? "",
    status: obj.status ?? "",
    statusPersistence:
      obj.statusPersistence === "anchored" ? "anchored" : "transient",
    statusStale: Boolean(obj.statusStale),
  };
}

function asLocationStatic(val: unknown): LocationStaticTraits {
  const obj = (val && typeof val === "object" ? val : {}) as Partial<LocationStaticTraits>;
  return {
    region: obj.region ?? "",
    atmosphere: obj.atmosphere ?? "",
    description: obj.description ?? "",
    landmarks: Array.isArray(obj.landmarks) ? obj.landmarks.map(String) : [],
  };
}

function asLocationDynamic(val: unknown): LocationDynamicState {
  const obj = (val && typeof val === "object" ? val : {}) as Partial<LocationDynamicState>;
  return {
    currentCondition: obj.currentCondition ?? "",
    latestEvents: obj.latestEvents ?? "",
  };
}

function asGenericStatic(val: unknown): GenericStaticTraits {
  const obj = (val && typeof val === "object" ? val : {}) as Partial<GenericStaticTraits>;
  return {
    summary: obj.summary ?? "",
    facts: Array.isArray(obj.facts) ? obj.facts.map(String) : [],
  };
}

function buildAppearanceLine(entry: CodexEntry): string {
  const st = asNpcStatic(entry.staticTraits);
  const parts = [
    st.role,
    st.age,
    st.hair ? `волосы: ${st.hair}` : "",
    st.eyes ? `глаза: ${st.eyes}` : "",
    st.distinctiveFeatures,
  ]
    .map((p) => (p ?? "").trim())
    .filter(Boolean);
  return parts.join(" · ") || "Детали внешности не указаны";
}

export function CodexModal({
  isOpen,
  onClose,
  initialEntryId,
  initialCreateType,
}: CodexModalProps) {
  const {
    activeChatId,
    scenes,
    codexEntries,
    worldState,
    updateWorldState,
    saveCodexEntry,
    removeCodexEntry,
    toggleEntryActiveInScene,
    acknowledgeAiUpdate,
    getLocationDossier,
    createCodexLink,
    removeCodexLink,
    listEntryLinks,
    addEncounterLog,
    listEncounterLogs,
    removeEncounterLog,
    applyAiImport,
  } = useChat();

  const [categoryFilter, setCategoryFilter] = useState<FilterCategory>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CodexEntry | null>(null);
  const [aliasesInput, setAliasesInput] = useState("");
  const [locationTab, setLocationTab] = useState<"dossier" | "edit">("dossier");

  const [dossier, setDossier] = useState<LocationDossier | null>(null);
  const [entryLinks, setEntryLinks] = useState<CodexLink[]>([]);
  const [encounterLogs, setEncounterLogs] = useState<EncounterLog[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAiImportOpen, setIsAiImportOpen] = useState(false);

  // Quick link pickers
  const [linkTargetId, setLinkTargetId] = useState("");
  const [linkRelationType, setLinkRelationType] = useState("located_in");
  const [linkNote, setLinkNote] = useState("");

  // Encounter log quick form
  const [encOutcome, setEncOutcome] = useState("");
  const [encTone, setEncTone] = useState<RelationshipTone>("neutral");
  const [encLocationId, setEncLocationId] = useState<string>("");

  const loadEntryDetails = useCallback(
    async (entry: CodexEntry | null) => {
      if (!entry || !entry.id) {
        setDossier(null);
        setEntryLinks([]);
        setEncounterLogs([]);
        return;
      }

      try {
        const [links, logs, locDossier] = await Promise.all([
          listEntryLinks(entry.id),
          entry.entryType === "npc"
            ? listEncounterLogs(entry.id)
            : Promise.resolve([]),
          entry.entryType === "location"
            ? getLocationDossier(entry.id)
            : Promise.resolve(null),
        ]);
        setEntryLinks(links);
        setEncounterLogs(logs);
        setDossier(locDossier);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    },
    [getLocationDossier, listEncounterLogs, listEntryLinks]
  );

  const selectExistingEntry = useCallback(
    (entry: CodexEntry, preferDossier = true) => {
      setSelectedId(entry.id);
      setDraft({ ...entry });
      setAliasesInput(entry.aliases.join(", "));
      setErrorMsg(null);
      setSaveFeedback(null);
      if (entry.entryType === "location" && preferDossier) {
        setLocationTab("dossier");
      } else if (entry.entryType !== "location") {
        setLocationTab("edit");
      }
      if (entry.entryType === "npc") {
        const dyn = asNpcDynamic(entry.dynamicState);
        setEncTone(normalizeRelationshipTone(dyn.relationshipTone));
        setEncLocationId(
          dyn.currentLocationId || worldState.currentLocationId || ""
        );
      }
      void loadEntryDetails(entry);
    },
    [loadEntryDetails, worldState.currentLocationId]
  );

  const startNewEntry = useCallback(
    (type: CodexEntryType) => {
      if (!activeChatId) return;
      const fresh = createEmptyEntry(activeChatId, type);
      setSelectedId(null);
      setDraft(fresh);
      setAliasesInput("");
      setLocationTab("edit");
      setDossier(null);
      setEntryLinks([]);
      setEncounterLogs([]);
      setErrorMsg(null);
      setSaveFeedback(null);
    },
    [activeChatId]
  );

  // Initialize selection when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSaveFeedback(null);

    if (initialCreateType) {
      setCategoryFilter(initialCreateType);
      startNewEntry(initialCreateType);
      return;
    }

    if (initialEntryId) {
      const target = codexEntries.find((e) => e.id === initialEntryId);
      if (target) {
        selectExistingEntry(target, true);
        return;
      }
    }

    if (codexEntries.length > 0) {
      selectExistingEntry(codexEntries[0], true);
    } else if (activeChatId) {
      startNewEntry("npc");
    }
  }, [isOpen, initialEntryId, initialCreateType]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep draft synced when codexEntries updates (e.g., AI badge ack, scene toggle, encounter log)
  useEffect(() => {
    if (!isOpen || !selectedId) return;
    const latest = codexEntries.find((e) => e.id === selectedId);
    if (latest) {
      setDraft((prev) =>
        prev && prev.id === latest.id
          ? {
              ...prev,
              isActiveInScene: latest.isActiveInScene,
              updatedByAi: latest.updatedByAi,
              dynamicState: latest.dynamicState,
              updatedAt: latest.updatedAt,
            }
          : latest
      );
      void loadEntryDetails(latest);
    }
  }, [codexEntries, isOpen, selectedId, loadEntryDetails]);

  useEffect(() => {
    if (!isOpen) {
      setIsAiImportOpen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (isAiImportOpen) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isAiImportOpen, onClose]);

  const handleCodexAiImport = useCallback(
    async (plan: AiImportPlan) => {
      if (!activeChatId) return;
      setErrorMsg(null);
      const summary = await applyAiImport(activeChatId, plan, codexEntries);
      const parts: string[] = [];
      if (summary.createdEntries > 0) {
        parts.push(`+${summary.createdEntries}`);
      }
      if (summary.updatedEntries > 0) {
        parts.push(`обн. ${summary.updatedEntries}`);
      }
      if (summary.createdLinks > 0) {
        parts.push(`связ. ${summary.createdLinks}`);
      }
      setSaveFeedback(
        parts.length > 0 ? `Импорт: ${parts.join(", ")}` : "Импорт завершён"
      );
      if (draft?.id) {
        void loadEntryDetails(draft);
      }
    },
    [activeChatId, applyAiImport, codexEntries, draft, loadEntryDetails]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return codexEntries.filter((entry) => {
      if (categoryFilter !== "all" && entry.entryType !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [codexEntries, categoryFilter, search]);

  const locations = useMemo(
    () => codexEntries.filter((e) => e.entryType === "location"),
    [codexEntries]
  );

  const npcs = useMemo(
    () => codexEntries.filter((e) => e.entryType === "npc"),
    [codexEntries]
  );

  const availableLinkTargets = useMemo(() => {
    if (!draft?.id) return [];
    const linkedIds = new Set(
      entryLinks.map((l) =>
        l.sourceId === draft.id ? l.targetId : l.sourceId
      )
    );
    return codexEntries.filter(
      (e) => e.id !== draft.id && !linkedIds.has(e.id)
    );
  }, [codexEntries, draft?.id, entryLinks]);

  const availableNpcsForLocation = useMemo(() => {
    if (!dossier) return npcs;
    const linked = new Set(dossier.linkedNpcs.map((n) => n.entry.id));
    return npcs.filter((n) => !linked.has(n.id));
  }, [dossier, npcs]);

  const handleSave = async () => {
    if (!draft || !activeChatId) return;
    const trimmedName = draft.name.trim();
    if (!trimmedName) {
      setErrorMsg("Название записи не может быть пустым");
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      const parsedAliases = aliasesInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const saved = await saveCodexEntry({
        ...draft,
        chatId: activeChatId,
        name: trimmedName,
        aliases: parsedAliases,
        updatedByAi: false,
      });
      setSelectedId(saved.id);
      setDraft(saved);
      setAliasesInput(saved.aliases.join(", "));
      setSaveFeedback("Сохранено");
      window.setTimeout(() => setSaveFeedback(null), 1500);
      await loadEntryDetails(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!draft?.id) return;
    await removeCodexEntry(draft.id);
    const remaining = codexEntries.filter((e) => e.id !== draft.id);
    if (remaining.length > 0) {
      selectExistingEntry(remaining[0], true);
    } else {
      startNewEntry(categoryFilter === "all" ? "npc" : categoryFilter);
    }
  };

  const handleTypeChange = (nextType: CodexEntryType) => {
    if (!draft) return;
    const empty = createEmptyEntry(draft.chatId || activeChatId || "", nextType);
    setDraft({
      ...draft,
      entryType: nextType,
      staticTraits: empty.staticTraits,
      dynamicState: empty.dynamicState,
    });
    if (nextType !== "location") {
      setLocationTab("edit");
    }
  };

  const handleAddLink = async (
    targetIdOverride?: string,
    relationOverride?: string
  ) => {
    if (!draft?.id) return;
    const targetId = targetIdOverride ?? linkTargetId;
    if (!targetId) return;
    const rel = relationOverride ?? linkRelationType;
    try {
      await createCodexLink(draft.id, targetId, rel, linkNote.trim());
      setLinkTargetId("");
      setLinkNote("");
      await loadEntryDetails(draft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUnlink = async (linkId: string) => {
    if (!draft) return;
    await removeCodexLink(linkId);
    await loadEntryDetails(draft);
  };

  const handleAddEncounter = async () => {
    if (!draft?.id || !encOutcome.trim()) return;
    const activeScene = scenes.filter((s) => !s.isClosed).slice(-1)[0] ?? null;
    try {
      await addEncounterLog({
        entryId: draft.id,
        locationId: encLocationId || null,
        sceneId: activeScene?.id ?? null,
        outcome: encOutcome.trim(),
        tone: encTone,
      });
      setEncOutcome("");
      await loadEntryDetails(draft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const entryById = new Map(codexEntries.map((e) => [e.id, e]));

  const npcStatic = draft ? asNpcStatic(draft.staticTraits) : null;
  const npcDynamic = draft ? asNpcDynamic(draft.dynamicState) : null;
  const locStatic = draft ? asLocationStatic(draft.staticTraits) : null;
  const locDynamic = draft ? asLocationDynamic(draft.dynamicState) : null;
  const genStatic = draft ? asGenericStatic(draft.staticTraits) : null;

  const isExistingLocationDossier =
    Boolean(draft?.id) &&
    draft?.entryType === "location" &&
    locationTab === "dossier";

  return (
    <>
      <AnimatePresence>
        {isOpen && activeChatId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Живой Кодекс кампании"
            initial={{ opacity: 0, scale: 0.965, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 4 }}
            transition={SPRING_POP}
            className="w-[920px] max-w-[94vw] h-[660px] max-h-[88vh] bg-canvas border border-hairline rounded-[10px] flex overflow-hidden"
          >
            {/* Left Navigation Column */}
            <aside className="w-[240px] shrink-0 bg-recessed border-r border-hairline flex flex-col">
              <div className="h-12 px-3.5 border-b border-hairline flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 text-[13px] font-medium text-primary">
                  <BookOpen className="w-4 h-4 text-accent" strokeWidth={1.6} />
                  <span>Живой Кодекс</span>
                </div>
                <span className="text-[11px] font-mono text-muted">
                  {codexEntries.length}
                </span>
              </div>

              <div className="p-2.5 border-b border-hairline space-y-2 shrink-0">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.6}
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Имя или альяс…"
                    className="w-full h-7 pl-8 pr-2.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline focus:border-accent text-[12px] text-primary placeholder:text-muted focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-1">
                  {CATEGORY_TABS.map((tab) => {
                    const isActive = categoryFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCategoryFilter(tab.id)}
                        className={[
                          "relative px-2 py-0.5 rounded-[4px] text-[11px] transition-colors duration-150 cursor-pointer",
                          isActive
                            ? "text-accent font-medium"
                            : "bg-canvas border border-hairline text-muted hover:text-primary",
                        ].join(" ")}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="codex-category-pill"
                            transition={SPRING_TAB}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-[4px] bg-accent-subtle border border-accent/40 pointer-events-none"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

          <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
            {filteredEntries.length === 0 ? (
              <div className="px-2.5 py-6 text-center text-[12px] text-muted">
                Записей пока нет
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const isSelected = selectedId === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => selectExistingEntry(entry, true)}
                    className={[
                      "w-full text-left px-2.5 py-2 rounded-[var(--radius-sm)] border transition-colors duration-150 cursor-pointer flex items-center justify-between gap-2",
                      isSelected
                        ? "bg-elevated border-hairline text-primary"
                        : "bg-transparent border-transparent text-muted hover:bg-canvas hover:text-primary",
                    ].join(" ")}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      {entry.entryType === "location" ? (
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-accent" strokeWidth={1.6} />
                      ) : entry.entryType === "npc" ? (
                        <UserRound className="w-3.5 h-3.5 shrink-0 text-muted" strokeWidth={1.6} />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5 shrink-0 text-muted" strokeWidth={1.6} />
                      )}
                      <span className="text-[12.5px] font-medium truncate">
                        {entry.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {entry.updatedByAi && (
                        <span
                          title="Обновлено Архивариусом"
                          className="w-1.5 h-1.5 rounded-full bg-accent"
                        />
                      )}
                      {entry.alwaysInclude && (
                        <Pin className="w-3 h-3 text-muted" strokeWidth={1.6} />
                      )}
                      {entry.isActiveInScene && (
                        <span
                          title="Активен в сцене"
                          className="w-1.5 h-1.5 rounded-full border border-emerald-400 bg-emerald-400/70"
                        />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="p-2.5 border-t border-hairline shrink-0">
            <button
              type="button"
              onClick={() =>
                startNewEntry(
                  categoryFilter === "all" ? "npc" : categoryFilter
                )
              }
              className="w-full h-8 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12px] font-medium text-primary inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-accent" strokeWidth={1.7} />
              <span>Новая запись</span>
            </button>
          </div>
        </aside>

        {/* Right Detail / Dossier / Editor Pane */}
        <section className="flex-1 min-w-0 flex flex-col bg-canvas overflow-hidden">
          <header className="h-12 px-5 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-[14px] font-medium text-primary truncate">
                {draft?.name.trim() || "Новая запись Кодекса"}
              </span>
              {draft?.updatedByAi && draft.id && (
                <button
                  type="button"
                  onClick={() => void acknowledgeAiUpdate(draft.id)}
                  title="Карточка обновлена Архивариусом — нажмите, чтобы подтвердить"
                  className="h-6 px-2 rounded-[4px] bg-accent-subtle border border-accent/30 text-[11px] font-mono text-accent inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Sparkles className="w-3 h-3" strokeWidth={1.6} />
                  <span>Обновлено Архивариусом · Подтвердить</span>
                </button>
              )}
              {saveFeedback && (
                <span className="text-[11px] font-mono text-emerald-400 inline-flex items-center gap-1 shrink-0">
                  <Check className="w-3 h-3" strokeWidth={1.8} />
                  {saveFeedback}
                </span>
              )}
            </div>

              <div className="flex items-center gap-2 shrink-0">
                <AiImportTriggerButton
                  compact
                  onClick={() => setIsAiImportOpen(true)}
                />

                {draft?.id && draft.entryType === "location" && (
                <div className="inline-flex rounded-[var(--radius-sm)] border border-hairline bg-recessed p-0.5">
                  <button
                    type="button"
                    onClick={() => setLocationTab("dossier")}
                    className={[
                      "relative px-2.5 py-0.5 rounded-[4px] text-[11.5px] transition-colors duration-150 cursor-pointer",
                      locationTab === "dossier"
                        ? "text-primary font-medium"
                        : "text-muted hover:text-primary",
                    ].join(" ")}
                  >
                    {locationTab === "dossier" && (
                      <motion.span
                        layoutId="codex-location-tab"
                        transition={SPRING_TAB}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[4px] bg-elevated pointer-events-none"
                      />
                    )}
                    <span className="relative z-10">Досье локации</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocationTab("edit")}
                    className={[
                      "relative px-2.5 py-0.5 rounded-[4px] text-[11.5px] transition-colors duration-150 cursor-pointer",
                      locationTab === "edit"
                        ? "text-primary font-medium"
                        : "text-muted hover:text-primary",
                    ].join(" ")}
                  >
                    {locationTab === "edit" && (
                      <motion.span
                        layoutId="codex-location-tab"
                        transition={SPRING_TAB}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[4px] bg-elevated pointer-events-none"
                      />
                    )}
                    <span className="relative z-10">Паспорт</span>
                  </button>
                </div>
              )}

              {(!isExistingLocationDossier || !draft?.id) && draft && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSave()}
                  className="h-7 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-white text-[12px] font-medium cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? "Сохранение…" : "Сохранить"}
                </button>
              )}

              {draft?.id && (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  title="Удалить запись"
                  className="w-7 h-7 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:border-accent text-muted hover:text-accent inline-flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть Кодекс"
                className="w-7 h-7 rounded-[var(--radius-sm)] text-muted hover:text-primary hover:bg-elevated inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>
          </header>

          {errorMsg && (
            <div className="mx-5 mt-3 px-3 py-2 rounded-[var(--radius-sm)] border border-accent/40 bg-accent-subtle text-[12px] text-accent">
              {errorMsg}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {draft && isExistingLocationDossier && dossier ? (
              /* LOCATION DOSSIER VIEW */
              <>
                <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <MapPin className="w-4 h-4 text-accent" strokeWidth={1.6} />
                        <h3 className="text-[15px] font-medium text-primary">
                          {dossier.location.name}
                        </h3>
                        {locStatic?.region && (
                          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-[4px] border border-hairline bg-canvas text-muted">
                            {locStatic.region}
                          </span>
                        )}
                        {locStatic?.atmosphere && (
                          <span className="text-[11px] px-1.5 py-0.5 rounded-[4px] border border-hairline bg-canvas text-muted">
                            {locStatic.atmosphere}
                          </span>
                        )}
                      </div>
                      {locStatic?.description && (
                        <p className="text-[12.5px] text-primary/90 leading-relaxed">
                          {locStatic.description}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        void updateWorldState({
                          ...worldState,
                          currentLocationId: dossier.location.id,
                          currentLocationName: dossier.location.name,
                        })
                      }
                      className={[
                        "h-7 px-2.5 rounded-[var(--radius-sm)] border text-[11.5px] shrink-0 cursor-pointer",
                        worldState.currentLocationId === dossier.location.id
                          ? "bg-accent-subtle border-accent/40 text-accent font-medium"
                          : "bg-canvas border-hairline text-primary hover:border-accent",
                      ].join(" ")}
                    >
                      {worldState.currentLocationId === dossier.location.id
                        ? "Текущая локация"
                        : "Сделать текущей"}
                    </button>
                  </div>

                  {(locDynamic?.currentCondition || locDynamic?.latestEvents) && (
                    <div className="pt-2 border-t border-hairline grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
                      {locDynamic.currentCondition && (
                        <div>
                          <span className="text-[10.5px] uppercase tracking-wider text-muted block">
                            Текущая обстановка
                          </span>
                          <span className="text-primary">
                            {locDynamic.currentCondition}
                          </span>
                        </div>
                      )}
                      {locDynamic.latestEvents && (
                        <div>
                          <span className="text-[10.5px] uppercase tracking-wider text-muted block">
                            Последние события
                          </span>
                          <span className="text-primary">
                            {locDynamic.latestEvents}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Linked NPCs Grid */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="text-[11.5px] font-medium uppercase tracking-wider text-muted">
                      Связанные NPC ({dossier.linkedNpcs.length})
                    </div>

                    {availableNpcsForLocation.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <select
                          value={linkTargetId}
                          onChange={(e) => setLinkTargetId(e.target.value)}
                          className="h-7 px-2 rounded-[var(--radius-sm)] bg-recessed border border-hairline text-[12px] text-primary focus:outline-none focus:border-accent"
                        >
                          <option value="">Выбрать NPC…</option>
                          {availableNpcsForLocation.map((npc) => (
                            <option key={npc.id} value={npc.id}>
                              {npc.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!linkTargetId}
                          onClick={() =>
                            void handleAddLink(linkTargetId, "located_in")
                          }
                          className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[11.5px] text-primary disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-accent" />
                          <span>Привязать NPC</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {dossier.linkedNpcs.length === 0 ? (
                    <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed px-4 py-6 text-center text-[12.5px] text-muted">
                      К этой локации пока не привязано ни одного NPC.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {dossier.linkedNpcs.map((item) => {
                        const dyn = asNpcDynamic(item.entry.dynamicState);
                        const tone = getToneMeta(
                          dyn.relationshipTone,
                          dyn.relationshipLabel
                        );
                        const matchingLink = entryLinks.find(
                          (l) =>
                            l.sourceId === item.entry.id ||
                            l.targetId === item.entry.id
                        );
                        const encounterText =
                          item.lastEncounter?.outcome ||
                          dyn.lastEncounterSummary;

                        return (
                          <div
                            key={item.entry.id}
                            className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-3.5 flex flex-col justify-between gap-2.5"
                          >
                            <div className="space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    selectExistingEntry(item.entry, true)
                                  }
                                  className="text-left group cursor-pointer min-w-0"
                                >
                                  <div className="text-[13.5px] font-medium text-primary group-hover:text-accent truncate">
                                    {item.entry.name}
                                  </div>
                                </button>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={[
                                      "text-[10.5px] px-1.5 py-0.5 rounded-[4px] border",
                                      tone.badgeClass,
                                    ].join(" ")}
                                  >
                                    {tone.label}
                                  </span>
                                  <Toggle
                                    ariaLabel={`В сцене: ${item.entry.name}`}
                                    checked={item.entry.isActiveInScene}
                                    onChange={(checked) =>
                                      void toggleEntryActiveInScene(
                                        item.entry.id,
                                        checked
                                      )
                                    }
                                  />
                                </div>
                              </div>

                              <div className="text-[11.5px] text-muted truncate">
                                {buildAppearanceLine(item.entry)}
                              </div>

                              {dyn.relationshipNote && (
                                <div className="text-[12px] text-primary/90">
                                  <span className="text-muted">Отношение: </span>
                                  {dyn.relationshipNote}
                                </div>
                              )}

                              {encounterText && (
                                <div className="text-[11.5px] text-muted bg-canvas border border-hairline rounded-[var(--radius-sm)] px-2.5 py-1.5">
                                  <span className="text-primary/80">
                                    Последняя встреча:{" "}
                                  </span>
                                  {encounterText}
                                </div>
                              )}
                            </div>

                            <div className="pt-2 border-t border-hairline flex items-center justify-between gap-2 text-[11px]">
                              <button
                                type="button"
                                onClick={() =>
                                  selectExistingEntry(item.entry, true)
                                }
                                className="text-accent hover:underline cursor-pointer"
                              >
                                Открыть паспорт NPC →
                              </button>
                              {matchingLink && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUnlink(matchingLink.id)
                                  }
                                  className="text-muted hover:text-accent cursor-pointer"
                                >
                                  Отвязать
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Other Linked Entities */}
                {dossier.otherLinkedEntries.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11.5px] font-medium uppercase tracking-wider text-muted">
                      Связанные фракции, предметы и лор
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {dossier.otherLinkedEntries.map((item) => (
                        <button
                          key={item.entry.id}
                          type="button"
                          onClick={() => selectExistingEntry(item.entry, true)}
                          className="text-left rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:border-accent/40 p-2.5 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-medium text-primary truncate">
                              {item.entry.name}
                            </div>
                            <div className="text-[11px] text-muted truncate">
                              {item.entry.entryType}
                              {item.linkNote ? ` · ${item.linkNote}` : ""}
                            </div>
                          </div>
                          <span className="text-[11px] text-muted shrink-0">
                            →
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : draft ? (
              /* FULL PASSPORT / EDITOR VIEW */
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="block space-y-1 md:col-span-2">
                    <span className="block text-[11px] text-muted">
                      Название
                    </span>
                    <TextInput
                      value={draft.name}
                      onChange={(e) =>
                        setDraft({ ...draft, name: e.target.value })
                      }
                      placeholder="Имя NPC, название локации или фракции…"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="block text-[11px] text-muted">
                      Категория
                    </span>
                    <select
                      value={draft.entryType}
                      onChange={(e) =>
                        handleTypeChange(e.target.value as CodexEntryType)
                      }
                      className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-recessed border border-hairline focus:border-accent text-[12.5px] text-primary focus:outline-none"
                    >
                      {ENTRY_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
                  <label className="block space-y-1 min-w-0">
                    <span className="block text-[11px] text-muted">
                      Альясы / прозвища (через запятую)
                    </span>
                    <TextInput
                      value={aliasesInput}
                      onChange={(e) => setAliasesInput(e.target.value)}
                      placeholder="Напр.: Рыжая, Связной…"
                    />
                  </label>

                  <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
                    <button
                      type="button"
                      aria-pressed={draft.isActiveInScene}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          isActiveInScene: !draft.isActiveInScene,
                        })
                      }
                      className={[
                        "h-8 px-2.5 rounded-md border text-[12px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0",
                        draft.isActiveInScene
                          ? "border-accent/50 bg-accent/10 text-primary"
                          : "bg-recessed border-hairline text-[var(--text-secondary)] hover:text-primary",
                      ].join(" ")}
                    >
                      <Eye
                        className={[
                          "w-3.5 h-3.5 shrink-0 transition-colors duration-150",
                          draft.isActiveInScene
                            ? "text-accent"
                            : "text-[var(--text-secondary)]",
                        ].join(" ")}
                        strokeWidth={1.6}
                      />
                      <span>В сцене</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={draft.alwaysInclude}
                      aria-label="Всегда в промпте (прикрепить ко всем ходам)"
                      title="Всегда в промпте (прикрепить ко всем ходам)"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          alwaysInclude: !draft.alwaysInclude,
                        })
                      }
                      className={[
                        "h-8 w-8 sm:w-auto sm:px-2.5 rounded-md border text-[12px] font-medium whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0",
                        draft.alwaysInclude
                          ? "border-accent/50 bg-accent/10 text-primary"
                          : "bg-recessed border-hairline text-[var(--text-secondary)] hover:text-primary",
                      ].join(" ")}
                    >
                      <Pin
                        className={[
                          "w-3.5 h-3.5 shrink-0 transition-colors duration-150",
                          draft.alwaysInclude
                            ? "text-accent"
                            : "text-[var(--text-secondary)]",
                        ].join(" ")}
                        strokeWidth={1.6}
                      />
                      <span className="hidden sm:inline">Закреплён</span>
                    </button>
                  </div>
                </div>

                {/* NPC Fields */}
                {draft.entryType === "npc" && npcStatic && npcDynamic && (
                  <>
                    <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-4 space-y-3">
                      <div className="text-[11.5px] font-medium uppercase tracking-wider text-muted">
                        Статика · Паспорт NPC
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
                        {(
                          [
                            ["role", "Роль / статус"],
                            ["gender", "Пол"],
                            ["age", "Возраст"],
                            ["height", "Рост"],
                            ["build", "Телосложение"],
                            ["hair", "Волосы"],
                            ["eyes", "Глаза"],
                            ["distinctiveFeatures", "Особые приметы"],
                            ["voiceAndManner", "Речь и манеры"],
                          ] as [keyof NpcStaticTraits, string][]
                        ).map(([field, label]) => (
                          <label key={field} className="block space-y-1">
                            <span className="block text-[11px] text-muted">
                              {label}
                            </span>
                            <TextInput
                              value={(npcStatic[field] as string) ?? ""}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  staticTraits: {
                                    ...npcStatic,
                                    [field]: e.target.value,
                                  },
                                })
                              }
                            />
                          </label>
                        ))}
                      </div>

                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Ключевые факты (по одному на строку)
                        </span>
                        <TextArea
                          rows={3}
                          value={npcStatic.facts.join("\n")}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              staticTraits: {
                                ...npcStatic,
                                facts: e.target.value.split("\n"),
                              },
                            })
                          }
                          placeholder="Бывший офицер порта&#10;Боится огня…"
                        />
                      </label>
                    </div>

                    <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-4 space-y-3">
                      <div className="text-[11.5px] font-medium uppercase tracking-wider text-muted">
                        Динамика · Текущее состояние
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        <label className="block space-y-1">
                          <span className="block text-[11px] text-muted">
                            Текущая локация
                          </span>
                          <select
                            value={npcDynamic.currentLocationId ?? ""}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                dynamicState: {
                                  ...npcDynamic,
                                  currentLocationId: e.target.value || null,
                                },
                              })
                            }
                            className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline focus:border-accent text-[12px] text-primary focus:outline-none"
                          >
                            <option value="">Не задана</option>
                            {locations.map((loc) => (
                              <option key={loc.id} value={loc.id}>
                                {loc.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="block text-[11px] text-muted">
                            Отношение к игроку
                          </span>
                          <select
                            value={normalizeRelationshipTone(npcDynamic.relationshipTone)}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                dynamicState: {
                                  ...npcDynamic,
                                  relationshipTone: e.target
                                    .value as RelationshipTone,
                                },
                              })
                            }
                            className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline focus:border-accent text-[12px] text-primary focus:outline-none"
                          >
                            {RELATIONSHIP_TONE_LIST.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="block text-[11px] text-muted">
                            Нюанс отношения (подпись бейджа)
                          </span>
                          <TextInput
                            value={npcDynamic.relationshipLabel ?? ""}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                dynamicState: {
                                  ...npcDynamic,
                                  relationshipLabel: e.target.value,
                                },
                              })
                            }
                            placeholder="Напр.: уважает как равного"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[11px] text-muted">
                              Статус (здоровье / состояние)
                            </span>
                            <SegmentedControl<NpcStatusPersistence>
                              ariaLabel="Тип статуса NPC"
                              value={npcDynamic.statusPersistence ?? "transient"}
                              options={[
                                { value: "transient", label: "Моментный" },
                                { value: "anchored", label: "Закреплённый" },
                              ]}
                              onChange={(mode) =>
                                setDraft({
                                  ...draft,
                                  dynamicState: {
                                    ...npcDynamic,
                                    statusPersistence: mode,
                                    statusStale:
                                      mode === "anchored"
                                        ? false
                                        : npcDynamic.statusStale,
                                  },
                                })
                              }
                            />
                          </div>
                          <TextInput
                            value={npcDynamic.status ?? ""}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                dynamicState: {
                                  ...npcDynamic,
                                  status: e.target.value,
                                  statusStale: false,
                                },
                              })
                            }
                            placeholder="В строю / ранен / скрывается…"
                          />
                          {(npcDynamic.statusPersistence ?? "transient") ===
                            "transient" &&
                            npcDynamic.statusStale &&
                            (npcDynamic.status ?? "").trim() && (
                              <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--text-secondary)]">
                                <span className="min-w-0 truncate">
                                  В контекст идёт:{" "}
                                  {formatEffectiveNpcStatus(npcDynamic)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextEntry: CodexEntry = {
                                      ...draft,
                                      dynamicState: {
                                        ...npcDynamic,
                                        statusStale: false,
                                      },
                                    };
                                    setDraft(nextEntry);
                                    if (nextEntry.id) {
                                      void saveCodexEntry(nextEntry);
                                    }
                                  }}
                                  className="text-accent hover:underline cursor-pointer shrink-0"
                                >
                                  Актуализировать
                                </button>
                              </div>
                            )}
                        </div>

                        <label className="block space-y-1">
                          <span className="block text-[11px] text-muted">
                            Примечание об отношении
                          </span>
                          <TextInput
                            value={npcDynamic.relationshipNote}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                dynamicState: {
                                  ...npcDynamic,
                                  relationshipNote: e.target.value,
                                },
                              })
                            }
                          />
                        </label>
                      </div>

                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Текущая цель NPC
                        </span>
                        <TextInput
                          value={npcDynamic.currentGoal ?? ""}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              dynamicState: {
                                ...npcDynamic,
                                currentGoal: e.target.value,
                              },
                            })
                          }
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Итог последней встречи
                        </span>
                        <TextArea
                          rows={2}
                          value={npcDynamic.lastEncounterSummary}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              dynamicState: {
                                ...npcDynamic,
                                lastEncounterSummary: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    </div>

                    {/* Encounter Logs (only for persisted NPCs) */}
                    {draft.id && (
                      <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-4 space-y-3">
                        <div className="text-[11.5px] font-medium uppercase tracking-wider text-muted">
                          Журнал встреч ({encounterLogs.length})
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                          <select
                            value={encLocationId}
                            onChange={(e) => setEncLocationId(e.target.value)}
                            className="h-8 px-2 rounded-[var(--radius-sm)] bg-canvas border border-hairline text-[12px] text-primary focus:outline-none"
                          >
                            <option value="">Без локации</option>
                            {locations.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                          </select>

                          <select
                            value={encTone}
                            onChange={(e) =>
                              setEncTone(e.target.value as RelationshipTone)
                            }
                            className="h-8 px-2 rounded-[var(--radius-sm)] bg-canvas border border-hairline text-[12px] text-primary focus:outline-none"
                          >
                            {RELATIONSHIP_TONE_LIST.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>

                          <TextInput
                            value={encOutcome}
                            onChange={(e) => setEncOutcome(e.target.value)}
                            placeholder="Чем закончилась встреча…"
                            className="md:col-span-2"
                          />
                        </div>

                        <button
                          type="button"
                          disabled={!encOutcome.trim()}
                          onClick={() => void handleAddEncounter()}
                          className="h-7 px-3 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[11.5px] text-primary disabled:opacity-40 cursor-pointer"
                        >
                          + Зафиксировать встречу
                        </button>

                        {encounterLogs.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {encounterLogs.map((log) => {
                              const locName = log.locationId
                                ? entryById.get(log.locationId)?.name
                                : null;
                              const toneMeta = getToneMeta(log.tone);
                              return (
                                <div
                                  key={log.id}
                                  className="px-3 py-2 rounded-[var(--radius-sm)] bg-canvas border border-hairline flex items-start justify-between gap-2 text-[12px]"
                                >
                                  <div className="space-y-0.5 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span
                                        className={[
                                          "text-[10px] px-1.5 py-0.5 rounded-[4px] border",
                                          toneMeta.badgeClass,
                                        ].join(" ")}
                                      >
                                        {toneMeta.label}
                                      </span>
                                      {locName && (
                                        <span className="text-[11px] font-mono text-muted">
                                          @ {locName}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-primary">
                                      {log.outcome}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void removeEncounterLog(log.id).then(() =>
                                        loadEntryDetails(draft)
                                      )
                                    }
                                    className="text-muted hover:text-accent cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                {/* Location Fields */}
                {draft.entryType === "location" && locStatic && locDynamic && (
                  <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-4 space-y-3">
                    <div className="text-[11.5px] font-medium uppercase tracking-wider text-muted">
                      Паспорт локации
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Регион / район
                        </span>
                        <TextInput
                          value={locStatic.region ?? ""}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              staticTraits: {
                                ...locStatic,
                                region: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Атмосфера
                        </span>
                        <TextInput
                          value={locStatic.atmosphere ?? ""}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              staticTraits: {
                                ...locStatic,
                                atmosphere: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    </div>
                    <label className="block space-y-1">
                      <span className="block text-[11px] text-muted">
                        Описание локации
                      </span>
                      <TextArea
                        rows={3}
                        autoGrow
                        maxAutoHeight={180}
                        value={locStatic.description}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            staticTraits: {
                              ...locStatic,
                              description: e.target.value,
                            },
                          })
                        }
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="block text-[11px] text-muted">
                        Ориентиры (по одному на строку)
                      </span>
                      <TextArea
                        rows={2}
                        autoGrow
                        maxAutoHeight={140}
                        value={locStatic.landmarks.join("\n")}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            staticTraits: {
                              ...locStatic,
                              landmarks: e.target.value.split("\n"),
                            },
                          })
                        }
                      />
                    </label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Текущая обстановка (динамика)
                        </span>
                        <TextInput
                          value={locDynamic.currentCondition ?? ""}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              dynamicState: {
                                ...locDynamic,
                                currentCondition: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Последние события (динамика)
                        </span>
                        <TextInput
                          value={locDynamic.latestEvents ?? ""}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              dynamicState: {
                                ...locDynamic,
                                latestEvents: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Generic Entity Fields (Faction / Item / Lore / Other) */}
                {draft.entryType !== "npc" &&
                  draft.entryType !== "location" &&
                  genStatic && (
                    <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-4 space-y-3">
                      <div className="text-[11.5px] font-medium uppercase tracking-wider text-muted">
                        Описание и факты
                      </div>
                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Сводка
                        </span>
                        <TextArea
                          rows={3}
                          autoGrow
                          maxAutoHeight={180}
                          value={genStatic.summary}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              staticTraits: {
                                ...genStatic,
                                summary: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Факты (по одному на строку)
                        </span>
                        <TextArea
                          rows={3}
                          autoGrow
                          maxAutoHeight={160}
                          value={genStatic.facts.join("\n")}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              staticTraits: {
                                ...genStatic,
                                facts: e.target.value.split("\n"),
                              },
                            })
                          }
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Текущее состояние (динамика)
                        </span>
                        <TextInput
                          value={
                            String(
                              (draft.dynamicState as Record<string, unknown>)
                                ?.status ?? ""
                            )
                          }
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              dynamicState: {
                                ...(draft.dynamicState as Record<
                                  string,
                                  unknown
                                >),
                                status: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    </div>
                  )}

                {/* Links section for persisted entry */}
                {draft.id && (
                  <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-4 space-y-3">
                    <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-muted">
                      <Link2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                      <span>Связи Кодекса ({entryLinks.length})</span>
                    </div>

                    {entryLinks.length > 0 && (
                      <div className="space-y-1.5">
                        {entryLinks.map((l) => {
                          const otherId =
                            l.sourceId === draft.id ? l.targetId : l.sourceId;
                          const other = entryById.get(otherId);
                          const relLabel =
                            RELATION_TYPE_LABELS.find(
                              (r) => r.value === l.relationType
                            )?.label ?? l.relationType;
                          return (
                            <div
                              key={l.id}
                              className="px-3 py-1.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline flex items-center justify-between gap-2 text-[12px]"
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span className="text-muted text-[11px]">
                                  {relLabel}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    other && selectExistingEntry(other, true)
                                  }
                                  className="font-medium text-primary hover:text-accent truncate cursor-pointer"
                                >
                                  {other?.name ?? otherId}
                                </button>
                                {l.note && (
                                  <span className="text-muted truncate">
                                    · {l.note}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleUnlink(l.id)}
                                className="text-muted hover:text-accent cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {availableLinkTargets.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                        <select
                          value={linkRelationType}
                          onChange={(e) => setLinkRelationType(e.target.value)}
                          className="h-8 px-2 rounded-[var(--radius-sm)] bg-canvas border border-hairline text-[12px] text-primary focus:outline-none"
                        >
                          {RELATION_TYPE_LABELS.map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={linkTargetId}
                          onChange={(e) => setLinkTargetId(e.target.value)}
                          className="h-8 px-2 rounded-[var(--radius-sm)] bg-canvas border border-hairline text-[12px] text-primary focus:outline-none"
                        >
                          <option value="">Связать с…</option>
                          {availableLinkTargets.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.entryType})
                            </option>
                          ))}
                        </select>
                        <TextInput
                          value={linkNote}
                          onChange={(e) => setLinkNote(e.target.value)}
                          placeholder="Примечание к связи…"
                        />
                        <button
                          type="button"
                          disabled={!linkTargetId}
                          onClick={() => void handleAddLink()}
                          className="h-8 px-3 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12px] text-primary disabled:opacity-40 cursor-pointer"
                        >
                          + Связать
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* GM Secrets Block */}
                <div className="rounded-[var(--radius-md)] border border-accent/40 bg-recessed p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-accent">
                    <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.6} />
                    <span>За ширмой · Секреты ГМа (скрыто от игрока)</span>
                  </div>
                  <SecretField
                    rows={3}
                    autoGrow
                    maxAutoHeight={160}
                    showTokenHint
                    value={draft.secretNotes}
                    onChange={(nextVal) =>
                      setDraft({ ...draft, secretNotes: nextVal })
                    }
                    resetKey={`${draft.id}:${isOpen}`}
                    placeholder="Истинная мотивация, скрытая фракция, ловушки или тайны (попадает в промпт с пометкой GM SECRET)…"
                  />
                </div>
              </>
            ) : null}
          </div>
        </section>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      <AiImportModal
        isOpen={isAiImportOpen}
        onClose={() => setIsAiImportOpen(false)}
        context="codex"
        existingEntries={codexEntries}
        onConfirmPlan={handleCodexAiImport}
      />
    </>
  );
}
