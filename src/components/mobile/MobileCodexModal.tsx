import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Anchor,
  Archive,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Eye,
  Hourglass,
  ImagePlus,
  Link2,
  Lock,
  MapPin,
  MoreVertical,
  Package,
  Pin,
  Plus,
  ScrollText,
  Search,
  Shield,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import {
  invalidateAvatarCache,
  setAvatarCacheEntry,
  useAvatarUrl,
} from "../../hooks/useAvatarUrl";
import type { AiImportPlan } from "../../lib/aiJsonParser";
import { readAvatarFile, type PreparedAvatarFile } from "../../lib/avatarUpload";
import { useBackHandler } from "../../lib/backHandler";
import { CODEX_RELATION_LABELS } from "../../lib/codexLabels";
import { ACCEPT_AVATAR_IMAGE } from "../../lib/fileAccept";
import { applyMessageMacros } from "../../lib/macros";
import { FADE_CRISP, SPRING_COLLAPSE, SPRING_POP } from "../../lib/motion";
import {
  getToneMeta,
  normalizeRelationshipTone,
  RELATIONSHIP_TONE_LIST,
} from "../../lib/relationshipTones";
import { isTauriRuntime, saveCodexAvatar } from "../../lib/tauriApi";
import {
  formatEffectiveNpcStatus,
  type ArchivistPatchRecord,
  type CodexEntry,
  type CodexEntryType,
  type CodexLink,
  type EncounterLog,
  type GenericStaticTraits,
  type LocationDossier,
  type LocationDynamicState,
  type LocationStaticTraits,
  type NpcDynamicState,
  type NpcStaticTraits,
  type NpcStatusPersistence,
  type RelationshipTone,
} from "../../types";
import { AiImportModal } from "../gm/AiImportModal";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { MobileSwitch } from "./MobileSwitch";

interface MobileCodexModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialEntryId?: string | null;
  initialCreateType?: CodexEntryType | null;
  onOpenArchivistReview?: () => void;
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

const ENTRY_TYPE_RU: Record<CodexEntryType, string> = {
  npc: "Персонаж",
  location: "Локация",
  faction: "Фракция",
  item: "Предмет",
  lore: "Лор",
  other: "Другое",
};

const RELATION_TYPE_OPTIONS = Object.entries(CODEX_RELATION_LABELS).map(
  ([value, label]) => ({ value, label })
);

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
    avatarPath: null,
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

function getEntrySubtitle(entry: CodexEntry): string {
  const typeLabel = ENTRY_TYPE_RU[entry.entryType] ?? entry.entryType;
  if (entry.entryType === "npc") {
    const st = asNpcStatic(entry.staticTraits);
    const role = (st.role ?? "").trim();
    return role ? `${typeLabel} · ${role}` : typeLabel;
  }
  if (entry.entryType === "location") {
    const st = asLocationStatic(entry.staticTraits);
    const region = (st.region ?? "").trim();
    return region ? `${typeLabel} · ${region}` : typeLabel;
  }
  const st = asGenericStatic(entry.staticTraits);
  const summary = (st.summary ?? "").trim();
  return summary ? `${typeLabel} · ${summary}` : typeLabel;
}

function countPendingChanges(patches: ArchivistPatchRecord[]): number {
  let total = 0;
  for (const rec of patches) {
    const p = rec.patch;
    if (p.sceneSummary?.trim()) total += 1;
    if (p.gmScratchpadAppend?.trim()) total += 1;
    const ws = p.worldStatePatch;
    if (ws) {
      if (ws.currentLocationName?.trim()) total += 1;
      if (ws.timeOfDay?.trim()) total += 1;
      if (ws.dateLabel?.trim()) total += 1;
      if (ws.protagonistStatus?.trim()) total += 1;
      total += ws.addInventory.length + ws.removeInventory.length;
      total += ws.addQuests.length + ws.removeQuests.length;
    }
    total +=
      p.newEntries.length +
      p.entryUpdates.length +
      p.newLinks.length +
      p.newEncounters.length;
  }
  return total;
}

function EntryTypeIcon({
  entryType,
  className = "w-[18px] h-[18px]",
}: {
  entryType: CodexEntryType;
  className?: string;
}) {
  switch (entryType) {
    case "npc":
      return <User className={className} strokeWidth={1.9} />;
    case "location":
      return <MapPin className={className} strokeWidth={1.9} />;
    case "faction":
      return <Shield className={className} strokeWidth={1.9} />;
    case "item":
      return <Package className={className} strokeWidth={1.9} />;
    case "lore":
      return <ScrollText className={className} strokeWidth={1.9} />;
    default:
      return <BookOpen className={className} strokeWidth={1.9} />;
  }
}

function CodexListCard({
  entry,
  onSelect,
}: {
  entry: CodexEntry;
  onSelect: () => void;
}) {
  const avatarUrl = useAvatarUrl(
    entry.entryType === "npc" ? entry.avatarPath : null
  );

  return (
    <button
      type="button"
      onClick={onSelect}
      className="w-full px-3.5 py-3 rounded-[18px] bg-[#141414] border border-[#1F1F1F] active:bg-[#1C1C1C] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {entry.entryType === "npc" && avatarUrl ? (
          <img
            src={avatarUrl}
            alt={entry.name}
            draggable={false}
            className="w-10 h-10 rounded-[12px] object-cover shrink-0 border border-[#2A2A2A] bg-[#1A1A1A] select-none"
          />
        ) : (
          <div className="w-10 h-10 rounded-[12px] bg-[#1A1A1A] border border-[#2A2A2A] text-[#F07A62] flex items-center justify-center shrink-0">
            <EntryTypeIcon entryType={entry.entryType} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[15px] font-semibold text-[#F5F5F5] truncate">
              {entry.name}
            </span>
            {entry.updatedByAi && (
              <span
                title="Обновлено Архивариусом"
                className="w-1.5 h-1.5 rounded-full bg-[#DB5A42] shrink-0"
              />
            )}
          </div>
          <div className="text-[12.5px] text-[#9A9AA0] mt-0.5 truncate">
            {getEntrySubtitle(entry)}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {entry.isActiveInScene && (
          <span
            title="В сцене"
            className="w-2 h-2 rounded-full bg-[#22C55E] shrink-0"
          />
        )}
        <ChevronRight className="w-4 h-4 text-[#6B6B6B]" strokeWidth={1.8} />
      </div>
    </button>
  );
}

/**
 * Native mobile Live Codex view (Screens 2–6 in fatum-codex-archivist-new-7.html):
 * List with Archivist banner, NPC / Location / Faction / Item / Lore views, and Edit screen.
 */
export function MobileCodexModal({
  isOpen,
  onClose,
  initialEntryId,
  initialCreateType,
  onOpenArchivistReview,
}: MobileCodexModalProps) {
  const {
    activeChatId,
    scenes,
    codexEntries,
    worldState,
    pendingPatches,
    pendingPatchesCount,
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
    activePersonaName,
  } = useChat();

  const [screen, setScreen] = useState<"list" | "view" | "edit">("list");
  const [categoryFilter, setCategoryFilter] = useState<FilterCategory>("all");
  const [search, setSearch] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CodexEntry | null>(null);
  const [aliasesInput, setAliasesInput] = useState("");
  const [pendingAvatar, setPendingAvatar] = useState<PreparedAvatarFile | null>(
    null
  );
  const [originalAvatarPath, setOriginalAvatarPath] = useState<string | null>(
    null
  );

  const [dossier, setDossier] = useState<LocationDossier | null>(null);
  const [entryLinks, setEntryLinks] = useState<CodexLink[]>([]);
  const [encounterLogs, setEncounterLogs] = useState<EncounterLog[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [secretRevealed, setSecretRevealed] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isActionsSheetOpen, setIsActionsSheetOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isAiImportOpen, setIsAiImportOpen] = useState(false);

  // Add Link inline state
  const [showAddLink, setShowAddLink] = useState(false);
  const [linkTargetId, setLinkTargetId] = useState("");
  const [linkRelationType, setLinkRelationType] = useState("located_in");
  const [linkNote, setLinkNote] = useState("");

  // Add Encounter inline state
  const [showAddEncounter, setShowAddEncounter] = useState(false);
  const [encOutcome, setEncOutcome] = useState("");
  const [encTone, setEncTone] = useState<RelationshipTone>("neutral");
  const [encLocationId, setEncLocationId] = useState("");

  const avatarFileInputRef = useRef<HTMLInputElement>(null);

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
      } catch {
        setEntryLinks([]);
        setEncounterLogs([]);
        setDossier(null);
      }
    },
    [getLocationDossier, listEncounterLogs, listEntryLinks]
  );

  const openEntryView = useCallback(
    (entry: CodexEntry) => {
      setSelectedId(entry.id);
      setDraft({ ...entry });
      setAliasesInput(entry.aliases.join(", "));
      setPendingAvatar(null);
      setOriginalAvatarPath(entry.avatarPath ?? null);
      setSecretRevealed(false);
      setErrorMsg(null);
      setShowAddLink(false);
      setShowAddEncounter(false);
      setScreen("view");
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

  const openCreateEntry = useCallback(
    (type: CodexEntryType) => {
      if (!activeChatId) return;
      const fresh = createEmptyEntry(activeChatId, type);
      setSelectedId(null);
      setDraft(fresh);
      setAliasesInput("");
      setPendingAvatar(null);
      setOriginalAvatarPath(null);
      setDossier(null);
      setEntryLinks([]);
      setEncounterLogs([]);
      setSecretRevealed(false);
      setErrorMsg(null);
      setShowAddLink(false);
      setScreen("edit");
    },
    [activeChatId]
  );

  // Initialize when opened
  useEffect(() => {
    if (!isOpen || !activeChatId) return;
    setErrorMsg(null);
    setSaveNotice(null);
    setIsActionsSheetOpen(false);
    setConfirmDelete(false);
    setIsLightboxOpen(false);

    if (initialCreateType) {
      openCreateEntry(initialCreateType);
      return;
    }

    if (initialEntryId) {
      const target = codexEntries.find((e) => e.id === initialEntryId);
      if (target) {
        openEntryView(target);
        return;
      }
    }

    setScreen("list");
    setSelectedId(null);
    setDraft(null);
  }, [isOpen, activeChatId, initialEntryId, initialCreateType]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep currently viewed entry synced with store updates
  useEffect(() => {
    if (!isOpen || !selectedId || screen === "edit") return;
    const latest = codexEntries.find((e) => e.id === selectedId);
    if (latest) {
      setDraft({ ...latest });
      setAliasesInput(latest.aliases.join(", "));
      setOriginalAvatarPath(latest.avatarPath ?? null);
    }
  }, [isOpen, selectedId, codexEntries, screen]);

  // Android Back button navigation hierarchy
  useBackHandler(
    isOpen && !isAiImportOpen && !isActionsSheetOpen && !isLightboxOpen,
    () => {
      if (screen === "edit") {
        if (draft?.id) {
          const latest = codexEntries.find((e) => e.id === draft.id);
          if (latest) {
            openEntryView(latest);
          } else {
            setScreen("view");
          }
        } else {
          setScreen("list");
        }
        return true;
      }
      if (screen === "view") {
        setScreen("list");
        return true;
      }
      onClose();
      return true;
    },
    80
  );

  useBackHandler(isLightboxOpen, () => setIsLightboxOpen(false), 100);

  const entryById = useMemo(
    () => new Map(codexEntries.map((e) => [e.id, e])),
    [codexEntries]
  );

  const locations = useMemo(
    () => codexEntries.filter((e) => e.entryType === "location"),
    [codexEntries]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return codexEntries.filter((e) => {
      if (categoryFilter !== "all" && e.entryType !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [codexEntries, categoryFilter, search]);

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

  const existingAvatarUrl = useAvatarUrl(
    draft?.entryType === "npc" ? draft.avatarPath : null
  );
  const displayedAvatarUrl = pendingAvatar?.previewUrl ?? existingAvatarUrl;

  const totalPendingChanges = useMemo(
    () => countPendingChanges(pendingPatches),
    [pendingPatches]
  );

  const resolveMacro = useCallback(
    (text: string, charName?: string | null) =>
      applyMessageMacros(text, charName ?? draft?.name, activePersonaName),
    [draft?.name, activePersonaName]
  );

  const handleAvatarFileSelected = async (
    e: ChangeEvent<HTMLInputElement>,
    directUpload: boolean
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !draft || !activeChatId) return;
    try {
      const prepared = await readAvatarFile(file);
      setErrorMsg(null);
      if (!directUpload) {
        setPendingAvatar(prepared);
        return;
      }
      const latest = codexEntries.find((x) => x.id === draft.id) ?? draft;
      let nextPath: string;
      if (isTauriRuntime()) {
        nextPath = await saveCodexAvatar(
          prepared.fileName,
          prepared.bytes,
          latest.id,
          latest.avatarPath ?? null
        );
        setAvatarCacheEntry(nextPath, prepared.previewUrl);
      } else {
        nextPath = prepared.previewUrl;
      }
      const saved = await saveCodexEntry({
        ...latest,
        chatId: activeChatId,
        avatarPath: nextPath,
      });
      setDraft(saved);
      setOriginalAvatarPath(saved.avatarPath ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSave = async () => {
    if (!draft || !activeChatId || isSaving) return;
    const trimmedName = draft.name.trim();
    if (!trimmedName) {
      setErrorMsg("Название записи не может быть пустым");
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      let nextAvatarPath = draft.avatarPath ?? null;
      if (pendingAvatar) {
        if (isTauriRuntime()) {
          nextAvatarPath = await saveCodexAvatar(
            pendingAvatar.fileName,
            pendingAvatar.bytes,
            draft.id || null,
            originalAvatarPath
          );
          setAvatarCacheEntry(nextAvatarPath, pendingAvatar.previewUrl);
        } else {
          nextAvatarPath = pendingAvatar.previewUrl;
        }
      } else if (originalAvatarPath && !nextAvatarPath) {
        invalidateAvatarCache(originalAvatarPath);
      }

      const parsedAliases = aliasesInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const saved = await saveCodexEntry({
        ...draft,
        chatId: activeChatId,
        name: trimmedName,
        aliases: parsedAliases,
        avatarPath: nextAvatarPath,
        updatedByAi: false,
      });

      setSelectedId(saved.id);
      setDraft(saved);
      setAliasesInput(saved.aliases.join(", "));
      setPendingAvatar(null);
      setOriginalAvatarPath(saved.avatarPath ?? null);
      setScreen("view");
      setSaveNotice("Сохранено");
      window.setTimeout(() => setSaveNotice(null), 1500);
      await loadEntryDetails(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickTogglePin = async () => {
    if (!draft?.id || !activeChatId) return;
    const latest = codexEntries.find((e) => e.id === draft.id) ?? draft;
    const saved = await saveCodexEntry({
      ...latest,
      chatId: activeChatId,
      alwaysInclude: !latest.alwaysInclude,
    });
    setDraft(saved);
  };

  const handleToggleStatusPersistence = async () => {
    if (!draft?.id || !activeChatId || draft.entryType !== "npc") return;
    const latest = codexEntries.find((e) => e.id === draft.id) ?? draft;
    const dyn = asNpcDynamic(latest.dynamicState);
    const nextPersistence: NpcStatusPersistence =
      dyn.statusPersistence === "anchored" ? "transient" : "anchored";
    const saved = await saveCodexEntry({
      ...latest,
      chatId: activeChatId,
      dynamicState: {
        ...dyn,
        statusPersistence: nextPersistence,
        statusStale: nextPersistence === "anchored" ? false : dyn.statusStale,
      },
    });
    setDraft(saved);
  };

  const handleSetCurrentLocation = async () => {
    if (!draft?.id || draft.entryType !== "location") return;
    const isAlreadyCurrent = worldState.currentLocationId === draft.id;
    await updateWorldState({
      ...worldState,
      currentLocationId: isAlreadyCurrent ? null : draft.id,
      currentLocationName: isAlreadyCurrent
        ? worldState.currentLocationName
        : draft.name,
    });
  };

  const handleDeleteEntry = async () => {
    if (!draft?.id) return;
    const id = draft.id;
    setIsActionsSheetOpen(false);
    setConfirmDelete(false);
    await removeCodexEntry(id);
    setSelectedId(null);
    setDraft(null);
    setScreen("list");
  };

  const handleAddLink = async () => {
    if (!draft?.id || !linkTargetId) return;
    try {
      await createCodexLink(
        draft.id,
        linkTargetId,
        linkRelationType,
        linkNote.trim()
      );
      setLinkTargetId("");
      setLinkNote("");
      setShowAddLink(false);
      await loadEntryDetails(draft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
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
      setShowAddEncounter(false);
      await loadEntryDetails(draft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCodexAiImport = useCallback(
    async (plan: AiImportPlan) => {
      if (!activeChatId) return;
      setErrorMsg(null);
      await applyAiImport(activeChatId, plan, codexEntries);
      if (draft?.id) {
        void loadEntryDetails(draft);
      }
    },
    [activeChatId, applyAiImport, codexEntries, draft, loadEntryDetails]
  );

  const npcStatic = draft ? asNpcStatic(draft.staticTraits) : null;
  const npcDynamic = draft ? asNpcDynamic(draft.dynamicState) : null;
  const locStatic = draft ? asLocationStatic(draft.staticTraits) : null;
  const locDynamic = draft ? asLocationDynamic(draft.dynamicState) : null;
  const genStatic = draft ? asGenericStatic(draft.staticTraits) : null;

  const entryOrderNum = useMemo(() => {
    if (!draft?.id) return "NEW";
    const idx = codexEntries.findIndex((e) => e.id === draft.id);
    return idx >= 0 ? `CODE-${String(idx + 1).padStart(2, "0")}` : "CODE";
  }, [codexEntries, draft?.id]);

  return (
    <>
      <AnimatePresence>
        {isOpen && activeChatId && (
          <motion.div
            key="mobile-codex-fullscreen"
            role="dialog"
            aria-modal="true"
            aria-label="Живой Кодекс"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-[75] w-full h-full bg-[#0A0A0A] text-[#F5F5F5] flex flex-col overflow-hidden"
          >
            {/* Hidden file input for NPC avatar upload */}
            <input
              ref={avatarFileInputRef}
              type="file"
              accept={ACCEPT_AVATAR_IMAGE}
              onChange={(e) => void handleAvatarFileSelected(e, screen === "view")}
              className="hidden"
            />

            {/* ==================== SCREEN 1: LIST ==================== */}
            {screen === "list" && (
              <>
                <header className="h-[56px] px-4 border-b border-[#1F1F1F] flex items-center justify-between gap-3 shrink-0 bg-[#0A0A0A]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BookOpen
                      className="w-[19px] h-[19px] text-[#DB5A42] shrink-0"
                      strokeWidth={2}
                    />
                    <h1 className="text-[17px] font-bold text-[#F5F5F5] truncate">
                      Живой Кодекс
                    </h1>
                    <span className="px-2 py-0.5 rounded-full bg-[#141414] border border-[#2A2A2A] text-[12px] font-semibold text-[#A3A3A3] tabular-nums shrink-0">
                      {codexEntries.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Закрыть Кодекс"
                    className="w-9 h-9 rounded-[10px] bg-[#1A1A1A] text-[#A3A3A3] active:text-[#F5F5F5] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-[18px] h-[18px]" strokeWidth={2} />
                  </button>
                </header>

                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pt-3.5 pb-5 flex flex-col gap-3">
                  {/* Archivist Pending Banner */}
                  {pendingPatchesCount > 0 && onOpenArchivistReview && (
                    <button
                      type="button"
                      onClick={onOpenArchivistReview}
                      className="w-full px-3.5 py-3.5 rounded-[20px] bg-[#231614] border border-[#DB5A42]/35 flex items-center justify-between gap-3 text-left active:opacity-85 cursor-pointer shrink-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-[12px] bg-[#DB5A42]/15 text-[#F07A62] flex items-center justify-center shrink-0">
                          <Archive className="w-[18px] h-[18px]" strokeWidth={2} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-[#F5F5F5] truncate">
                            Архивариус · {pendingPatchesCount}{" "}
                            {pendingPatchesCount === 1 ? "патч" : "патча"}
                          </div>
                          <div className="text-[12px] text-[#A3A3A3] mt-0.5 truncate">
                            {totalPendingChanges > 0
                              ? `${totalPendingChanges} изм. готовы к проверке`
                              : "Обновления готовы к проверке"}
                          </div>
                        </div>
                      </div>
                      <span className="px-3 py-1.5 rounded-full bg-[#DB5A42] text-white text-[12px] font-semibold shrink-0">
                        Проверить →
                      </span>
                    </button>
                  )}

                  {/* Search Input */}
                  <div className="h-[44px] rounded-[14px] bg-[#141414] border border-[#2A2A2A] focus-within:border-[#DB5A42] px-3 flex items-center gap-2 shrink-0">
                    <Search
                      className="w-4 h-4 text-[#6B6B6B] shrink-0"
                      strokeWidth={2}
                    />
                    <input
                      type="text"
                      inputMode="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Имя или альяс…"
                      className="flex-1 min-w-0 bg-transparent text-[16px] text-[#F5F5F5] placeholder:text-[#6B6B6B] focus:outline-none"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        aria-label="Очистить поиск"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[#9A9AA0] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Category Filter Chips */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {CATEGORY_TABS.map((cat) => {
                      const active = categoryFilter === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategoryFilter(cat.id)}
                          className={[
                            "px-3.5 py-2 rounded-full text-[12.5px] shrink-0 cursor-pointer transition-colors border",
                            active
                              ? "bg-[#231614] border-[#DB5A42]/40 text-[#F07A62] font-semibold"
                              : "bg-[#141414] border-[#1F1F1F] text-[#A3A3A3] font-medium",
                          ].join(" ")}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Entry Cards */}
                  {filteredEntries.length === 0 ? (
                    <div className="rounded-[18px] bg-[#141414] border border-[#1F1F1F] px-4 py-10 text-center text-[14px] text-[#8E8E93]">
                      {codexEntries.length === 0
                        ? "В Кодексе пока нет записей. Создайте первую или импортируйте через ИИ."
                        : "Ничего не найдено по фильтру."}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {filteredEntries.map((entry) => (
                        <CodexListCard
                          key={entry.id}
                          entry={entry}
                          onSelect={() => openEntryView(entry)}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Sticky Footer */}
                <footer className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))] border-t border-[#1F1F1F] bg-[#0A0A0A] flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      openCreateEntry(
                        categoryFilter === "all" ? "npc" : categoryFilter
                      )
                    }
                    className="flex-1 h-[46px] rounded-full bg-[#DB5A42] active:opacity-90 text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.2} />
                    <span>Новая запись</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAiImportOpen(true)}
                    className="h-[46px] px-4 rounded-full bg-[#141414] border border-[#2A2A2A] active:bg-[#1E1E1E] text-[#F5F5F5] text-[13.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-[#F07A62]" strokeWidth={2} />
                    <span>Импорт ИИ</span>
                  </button>
                </footer>
              </>
            )}

            {/* ==================== SCREEN 2: VIEW ==================== */}
            {screen === "view" && draft && (
              <>
                <header className="h-[56px] px-3 border-b border-[#1F1F1F] flex items-center justify-between gap-2 shrink-0 bg-[#0A0A0A]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setScreen("list")}
                      aria-label="К списку Кодекса"
                      className="w-10 h-10 rounded-[12px] flex items-center justify-center text-[#F5F5F5] active:bg-white/5 cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-5 h-5" strokeWidth={2} />
                    </button>
                    <span className="text-[16px] font-semibold text-[#F5F5F5] truncate">
                      {ENTRY_TYPE_RU[draft.entryType]}
                    </span>
                    {saveNotice && (
                      <span className="text-[12px] text-[#34C759] ml-1 shrink-0">
                        ✓
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setScreen("edit")}
                      className="h-9 px-3.5 rounded-full bg-[#141414] border border-[#2A2A2A] active:bg-[#1F1F1F] text-[13px] font-semibold text-[#F5F5F5] cursor-pointer"
                    >
                      Править
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDelete(false);
                        setIsActionsSheetOpen(true);
                      }}
                      aria-label="Действия с записью"
                      className="w-9 h-9 rounded-[12px] flex items-center justify-center text-[#F5F5F5] active:bg-white/5 cursor-pointer"
                    >
                      <MoreVertical className="w-5 h-5" strokeWidth={2} />
                    </button>
                  </div>
                </header>

                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pt-3 pb-8 flex flex-col gap-3">
                  {errorMsg && (
                    <div className="rounded-[14px] bg-[#231614] border border-[#DB5A42]/50 px-3.5 py-2.5 text-[13px] text-[#F5F5F5]">
                      {errorMsg}
                    </div>
                  )}

                  {/* Quick Toggle Chips */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() =>
                        void toggleEntryActiveInScene(
                          draft.id,
                          !draft.isActiveInScene
                        )
                      }
                      className={[
                        "h-8 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer",
                        draft.isActiveInScene
                          ? "bg-[#231614] border-[#DB5A42]/40 text-[#F07A62]"
                          : "bg-[#141414] border-[#2A2A2A] text-[#A3A3A3]",
                      ].join(" ")}
                    >
                      <Eye className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>В сцене</span>
                    </button>

                    {draft.entryType === "location" && (
                      <button
                        type="button"
                        onClick={() => void handleSetCurrentLocation()}
                        className={[
                          "h-8 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer",
                          worldState.currentLocationId === draft.id
                            ? "bg-[#231614] border-[#DB5A42]/40 text-[#F07A62]"
                            : "bg-[#141414] border-[#2A2A2A] text-[#A3A3A3]",
                        ].join(" ")}
                      >
                        <MapPin className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>Текущая локация</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleQuickTogglePin()}
                      className={[
                        "h-8 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer",
                        draft.alwaysInclude
                          ? "bg-[#231614] border-[#DB5A42]/40 text-[#F07A62]"
                          : "bg-[#141414] border-[#2A2A2A] text-[#A3A3A3]",
                      ].join(" ")}
                    >
                      <Pin className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>
                        {draft.entryType === "location"
                          ? "Всегда"
                          : "Всегда в контексте"}
                      </span>
                    </button>
                  </div>

                  {/* ---------- NPC PASSPORT VIEW ---------- */}
                  {draft.entryType === "npc" && npcStatic && npcDynamic && (() => {
                    const toneMeta = getToneMeta(
                      npcDynamic.relationshipTone,
                      npcDynamic.relationshipLabel
                        ? resolveMacro(npcDynamic.relationshipLabel)
                        : npcDynamic.relationshipLabel
                    );
                    const locEntry = npcDynamic.currentLocationId
                      ? entryById.get(npcDynamic.currentLocationId)
                      : null;
                    const effectiveStatus = formatEffectiveNpcStatus(npcDynamic);
                    const isAnchored = npcDynamic.statusPersistence === "anchored";
                    const quickMeta = [
                      npcStatic.gender,
                      npcStatic.age,
                      npcStatic.height,
                    ]
                      .map((v) => resolveMacro((v ?? "").trim()))
                      .filter(Boolean)
                      .join(" · ");
                    const physGrid = [
                      { label: "ТЕЛОСЛОЖЕНИЕ", val: npcStatic.build },
                      { label: "ВОЛОСЫ", val: npcStatic.hair },
                      { label: "ГЛАЗА", val: npcStatic.eyes },
                    ]
                      .map((r) => ({
                        label: r.label,
                        val: resolveMacro((r.val ?? "").trim()),
                      }))
                      .filter((r) => r.val.length > 0);
                    const cleanFacts = (npcStatic.facts ?? [])
                      .map((f) => resolveMacro(f.trim()))
                      .filter(Boolean);

                    return (
                      <>
                        {/* FATUM // ID · NPC Card */}
                        <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-3.5">
                          <div className="flex items-center justify-between font-mono text-[10.5px] tracking-[0.08em] text-[#6B6B6B]">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#DB5A42]" />
                              <span>FATUM // ID · NPC</span>
                            </span>
                            <span>№ {entryOrderNum}</span>
                          </div>

                          <div className="flex items-start gap-3.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (displayedAvatarUrl) {
                                  setIsLightboxOpen(true);
                                } else {
                                  avatarFileInputRef.current?.click();
                                }
                              }}
                              className="w-[76px] h-[96px] rounded-[14px] bg-[#0A0A0A] border border-dashed border-[#2A2A2A] overflow-hidden flex flex-col items-center justify-center gap-1.5 text-[#6B6B6B] shrink-0 cursor-pointer active:opacity-80"
                            >
                              {displayedAvatarUrl ? (
                                <img
                                  src={displayedAvatarUrl}
                                  alt={draft.name}
                                  draggable={false}
                                  className="w-full h-full object-cover select-none"
                                />
                              ) : (
                                <>
                                  <ImagePlus
                                    className="w-[18px] h-[18px] text-[#F07A62]"
                                    strokeWidth={1.8}
                                  />
                                  <span className="text-[10.5px]">Фото</span>
                                </>
                              )}
                            </button>

                            <div className="min-w-0 flex-1 space-y-1.5">
                              <h2 className="text-[18px] leading-[22px] font-bold text-[#F5F5F5] [overflow-wrap:anywhere]">
                                {draft.name}
                              </h2>

                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={[
                                    "px-2.5 py-0.5 rounded-full border text-[11px] font-semibold",
                                    toneMeta.badgeClass,
                                  ].join(" ")}
                                >
                                  {toneMeta.label}
                                </span>
                                {quickMeta && (
                                  <span className="text-[12px] text-[#8E8E93]">
                                    {quickMeta}
                                  </span>
                                )}
                              </div>

                              {npcStatic.role?.trim() && (
                                <div className="text-[13.5px] text-[#B8B8BE] leading-[1.35]">
                                  {resolveMacro(npcStatic.role.trim())}
                                </div>
                              )}

                              {draft.aliases.length > 0 && (
                                <div className="text-[12px] text-[#6B6B6B] italic">
                                  {draft.aliases.join(", ")}
                                </div>
                              )}
                            </div>
                          </div>

                          {(physGrid.length > 0 ||
                            npcStatic.distinctiveFeatures?.trim() ||
                            npcStatic.voiceAndManner?.trim() ||
                            cleanFacts.length > 0) && (
                            <>
                              <div className="h-px bg-[#1F1F1F]" />
                              <div className="space-y-2.5">
                                {physGrid.length > 0 && (
                                  <div className="grid grid-cols-2 gap-2.5">
                                    {physGrid.map((row) => (
                                      <div key={row.label}>
                                        <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B6B6B]">
                                          {row.label}
                                        </div>
                                        <div className="text-[13px] text-[#F5F5F5] mt-0.5">
                                          {row.val}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {npcStatic.distinctiveFeatures?.trim() && (
                                  <div>
                                    <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B6B6B]">
                                      ОСОБЫЕ ПРИМЕТЫ
                                    </div>
                                    <div className="text-[13px] text-[#F5F5F5] mt-0.5">
                                      {resolveMacro(
                                        npcStatic.distinctiveFeatures.trim()
                                      )}
                                    </div>
                                  </div>
                                )}

                                {npcStatic.voiceAndManner?.trim() && (
                                  <div>
                                    <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B6B6B]">
                                      ГОЛОС И МАНЕРА
                                    </div>
                                    <div className="text-[13px] text-[#F5F5F5] mt-0.5">
                                      {resolveMacro(
                                        npcStatic.voiceAndManner.trim()
                                      )}
                                    </div>
                                  </div>
                                )}

                                {cleanFacts.length > 0 && (
                                  <div className="space-y-1">
                                    <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B6B6B]">
                                      ИЗВЕСТНЫЕ ФАКТЫ
                                    </div>
                                    {cleanFacts.map((fact, idx) => (
                                      <div
                                        key={idx}
                                        className="flex gap-2 text-[13px] text-[#B8B8BE] leading-[1.45]"
                                      >
                                        <span className="text-[#DB5A42]">•</span>
                                        <span>{fact}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </section>

                        {/* СЕЙЧАС В МИРЕ */}
                        <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold tracking-[0.06em] text-[#A3A3A3]">
                              СЕЙЧАС В МИРЕ
                            </span>
                            {npcDynamic.status?.trim() && (
                              <button
                                type="button"
                                onClick={() => void handleToggleStatusPersistence()}
                                className="h-7 px-2.5 rounded-full bg-[#1C1C1C] border border-[#2A2A2A] text-[11px] text-[#B8B8BE] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {isAnchored ? (
                                  <Anchor className="w-3 h-3 text-[#F07A62]" />
                                ) : (
                                  <Hourglass className="w-3 h-3 text-[#9A9AA0]" />
                                )}
                                <span>
                                  {isAnchored ? "Закреплён" : "Моментный"}
                                </span>
                              </button>
                            )}
                          </div>

                          {locEntry && (
                            <div className="flex items-center gap-2 text-[13.5px]">
                              <MapPin className="w-4 h-4 text-[#F07A62] shrink-0" />
                              <span className="text-[#A3A3A3]">Локация:</span>
                              <button
                                type="button"
                                onClick={() => openEntryView(locEntry)}
                                className="text-[#F07A62] font-semibold underline underline-offset-2 text-left truncate cursor-pointer"
                              >
                                {locEntry.name}
                              </button>
                            </div>
                          )}

                          <div className="text-[13.5px] leading-[1.45] text-[#F5F5F5]">
                            <span className="text-[#A3A3A3]">Статус: </span>
                            <span>{resolveMacro(effectiveStatus)}</span>
                          </div>

                          {npcDynamic.currentGoal?.trim() && (
                            <div className="text-[13.5px] leading-[1.45] text-[#F5F5F5]">
                              <span className="text-[#A3A3A3]">Цель: </span>
                              <span>
                                {resolveMacro(npcDynamic.currentGoal.trim())}
                              </span>
                            </div>
                          )}
                        </section>

                        {/* ОТНОШЕНИЕ И ПАМЯТЬ + ЖУРНАЛ ВСТРЕЧ */}
                        <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold tracking-[0.06em] text-[#A3A3A3]">
                              ОТНОШЕНИЕ И ПАМЯТЬ
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowAddEncounter((v) => !v)}
                              className="h-7 px-2.5 rounded-full bg-[#1C1C1C] border border-[#2A2A2A] text-[12px] text-[#F07A62] font-medium cursor-pointer"
                            >
                              + Встреча
                            </button>
                          </div>

                          {npcDynamic.relationshipNote?.trim() && (
                            <div>
                              <div className="text-[12px] text-[#6B6B6B]">
                                Отношение к герою
                              </div>
                              <div className="text-[13.5px] text-[#F5F5F5] leading-[1.45] mt-0.5">
                                {resolveMacro(npcDynamic.relationshipNote.trim())}
                              </div>
                            </div>
                          )}

                          {npcDynamic.lastEncounterSummary?.trim() && (
                            <div>
                              <div className="text-[12px] text-[#6B6B6B]">
                                Последняя встреча
                              </div>
                              <div className="text-[13.5px] text-[#F5F5F5] leading-[1.5] mt-0.5">
                                {resolveMacro(
                                  npcDynamic.lastEncounterSummary.trim()
                                )}
                              </div>
                            </div>
                          )}

                          {!npcDynamic.relationshipNote?.trim() &&
                            !npcDynamic.lastEncounterSummary?.trim() &&
                            encounterLogs.length === 0 && (
                              <div className="text-[13px] text-[#6B6B6B]">
                                Записей о встречах пока нет.
                              </div>
                            )}

                          <AnimatePresence initial={false}>
                            {showAddEncounter && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={SPRING_COLLAPSE}
                                className="overflow-hidden"
                              >
                                <div className="pt-1 space-y-2">
                                  <textarea
                                    rows={2}
                                    value={encOutcome}
                                    onChange={(e) =>
                                      setEncOutcome(e.target.value)
                                    }
                                    placeholder="Что произошло при встрече…"
                                    className="w-full rounded-[12px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] px-3 py-2 text-[16px] text-[#F5F5F5] placeholder:text-[#6B6B6B] focus:outline-none"
                                  />
                                  <div className="grid grid-cols-2 gap-2">
                                    <select
                                      value={encTone}
                                      onChange={(e) =>
                                        setEncTone(
                                          e.target.value as RelationshipTone
                                        )
                                      }
                                      className="h-10 px-2.5 rounded-[10px] bg-[#0A0A0A] border border-[#2A2A2A] text-[14px] text-[#F5F5F5]"
                                    >
                                      {RELATIONSHIP_TONE_LIST.map((t) => (
                                        <option key={t.value} value={t.value}>
                                          {t.label}
                                        </option>
                                      ))}
                                    </select>
                                    <select
                                      value={encLocationId}
                                      onChange={(e) =>
                                        setEncLocationId(e.target.value)
                                      }
                                      className="h-10 px-2.5 rounded-[10px] bg-[#0A0A0A] border border-[#2A2A2A] text-[14px] text-[#F5F5F5]"
                                    >
                                      <option value="">Без локации</option>
                                      {locations.map((loc) => (
                                        <option key={loc.id} value={loc.id}>
                                          {loc.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={!encOutcome.trim()}
                                    onClick={() => void handleAddEncounter()}
                                    className="w-full h-10 rounded-full bg-[#DB5A42] disabled:opacity-40 text-white text-[14px] font-semibold cursor-pointer"
                                  >
                                    Добавить запись
                                  </button>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>

                          {encounterLogs.length > 0 && (
                            <div className="pt-1 space-y-2">
                              {encounterLogs.map((log) => {
                                const logTone = getToneMeta(log.tone);
                                const logLoc = log.locationId
                                  ? entryById.get(log.locationId)
                                  : null;
                                return (
                                  <div
                                    key={log.id}
                                    className="rounded-[12px] bg-[#1A1A1A] border border-[#262626] p-3 space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                        <span
                                          className={[
                                            "px-2 py-0.5 rounded-full border text-[10.5px] font-semibold",
                                            logTone.badgeClass,
                                          ].join(" ")}
                                        >
                                          {logTone.label}
                                        </span>
                                        {logLoc && (
                                          <span className="text-[11.5px] text-[#8E8E93] truncate">
                                            · {logLoc.name}
                                          </span>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          void removeEncounterLog(log.id).then(
                                            () => loadEntryDetails(draft)
                                          );
                                        }}
                                        aria-label="Удалить запись встречи"
                                        className="text-[#6B6B6B] active:text-[#F07A62] cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                    <div className="text-[13px] text-[#D4D4D8] leading-[1.45]">
                                      {resolveMacro(log.outcome)}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </section>
                      </>
                    );
                  })()}

                  {/* ---------- LOCATION VIEW ---------- */}
                  {draft.entryType === "location" && locStatic && locDynamic && (
                    <>
                      <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-[12px] bg-[#231614] border border-[#DB5A42]/35 text-[#DB5A42] flex items-center justify-center shrink-0">
                            <MapPin className="w-5 h-5" strokeWidth={2} />
                          </div>
                          <div className="min-w-0">
                            <h2 className="text-[18px] font-bold text-[#F5F5F5] leading-[22px] truncate">
                              {draft.name}
                            </h2>
                            {(locStatic.region?.trim() ||
                              draft.aliases.length > 0) && (
                              <div className="text-[12.5px] text-[#A3A3A3] mt-0.5 truncate">
                                {[locStatic.region?.trim(), ...draft.aliases]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>
                            )}
                          </div>
                        </div>

                        {locStatic.atmosphere?.trim() && (
                          <div className="px-3.5 py-2.5 rounded-[14px] bg-[#0A0A0A] border-l-[3px] border-l-[#DB5A42] text-[13.5px] italic text-[#A3A3A3] leading-[1.45]">
                            {resolveMacro(locStatic.atmosphere.trim())}
                          </div>
                        )}

                        {locStatic.description?.trim() && (
                          <p className="text-[14px] leading-[1.55] text-[#F5F5F5] whitespace-pre-wrap">
                            {resolveMacro(locStatic.description.trim())}
                          </p>
                        )}

                        {locStatic.landmarks &&
                          locStatic.landmarks.filter((l) => l.trim()).length >
                            0 && (
                            <div className="space-y-2">
                              <div className="text-[11px] font-bold tracking-[0.06em] text-[#6B6B6B]">
                                ОРИЕНТИРЫ
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {locStatic.landmarks
                                  .map((l) => l.trim())
                                  .filter(Boolean)
                                  .map((lm, idx) => (
                                    <span
                                      key={idx}
                                      className="px-3 py-1 rounded-full bg-[#1A1A1A] border border-[#2A2A2A] text-[12.5px] text-[#F5F5F5]"
                                    >
                                      {lm}
                                    </span>
                                  ))}
                              </div>
                            </div>
                          )}

                        {(locDynamic.currentCondition?.trim() ||
                          locDynamic.latestEvents?.trim()) && (
                          <div className="rounded-[12px] bg-[#1A1A1A] border border-[#262626] p-3 space-y-1.5 text-[13px]">
                            {locDynamic.currentCondition?.trim() && (
                              <div>
                                <span className="text-[#A3A3A3]">
                                  Обстановка:{" "}
                                </span>
                                <span className="text-[#F5F5F5]">
                                  {resolveMacro(
                                    locDynamic.currentCondition.trim()
                                  )}
                                </span>
                              </div>
                            )}
                            {locDynamic.latestEvents?.trim() && (
                              <div>
                                <span className="text-[#A3A3A3]">
                                  Недавние события:{" "}
                                </span>
                                <span className="text-[#F5F5F5]">
                                  {resolveMacro(locDynamic.latestEvents.trim())}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </section>

                      {/* Linked NPCs from Location Dossier */}
                      {dossier && dossier.linkedNpcs.length > 0 && (
                        <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-3">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] text-[#A3A3A3]">
                            <Users className="w-3.5 h-3.5" strokeWidth={2} />
                            <span>
                              СВЯЗАННЫЕ ПЕРСОНАЖИ ({dossier.linkedNpcs.length})
                            </span>
                          </div>

                          <div className="space-y-2.5">
                            {dossier.linkedNpcs.map((item) => {
                              const npc = item.entry;
                              const dyn = asNpcDynamic(npc.dynamicState);
                              const toneMeta = getToneMeta(
                                dyn.relationshipTone,
                                dyn.relationshipLabel
                              );
                              return (
                                <div
                                  key={npc.id}
                                  className="p-3.5 rounded-[16px] bg-[#1A1A1A] border border-[#2A2A2A] space-y-2.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="text-[15px] font-semibold text-[#F5F5F5] truncate">
                                        {npc.name}
                                      </div>
                                      <span
                                        className={[
                                          "inline-block mt-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold",
                                          toneMeta.badgeClass,
                                        ].join(" ")}
                                      >
                                        {toneMeta.label}
                                      </span>
                                    </div>
                                    <MobileSwitch
                                      checked={npc.isActiveInScene}
                                      onChange={(checked) =>
                                        void toggleEntryActiveInScene(
                                          npc.id,
                                          checked
                                        ).then(() => loadEntryDetails(draft))
                                      }
                                      ariaLabel={`В сцене: ${npc.name}`}
                                    />
                                  </div>

                                  {dyn.lastEncounterSummary?.trim() && (
                                    <div className="text-[12.5px] text-[#A3A3A3] leading-[1.45]">
                                      Последняя встреча:{" "}
                                      {resolveMacro(
                                        dyn.lastEncounterSummary.trim(),
                                        npc.name
                                      )}
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => openEntryView(npc)}
                                    className="text-[13px] font-semibold text-[#F07A62] cursor-pointer"
                                  >
                                    Открыть карточку →
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      )}
                    </>
                  )}

                  {/* ---------- FACTION / ITEM / LORE VIEW ---------- */}
                  {draft.entryType !== "npc" &&
                    draft.entryType !== "location" &&
                    genStatic && (() => {
                      const cleanFacts = (genStatic.facts ?? [])
                        .map((f) => resolveMacro(f.trim()))
                        .filter(Boolean);
                      const statusText = String(
                        (draft.dynamicState as Record<string, unknown>)?.status ??
                          ""
                      ).trim();

                      return (
                        <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-[12px] bg-[#231614] border border-[#DB5A42]/35 text-[#DB5A42] flex items-center justify-center shrink-0">
                              <EntryTypeIcon
                                entryType={draft.entryType}
                                className="w-5 h-5"
                              />
                            </div>
                            <div className="min-w-0">
                              <h2 className="text-[18px] font-bold text-[#F5F5F5] leading-[22px] truncate">
                                {draft.name}
                              </h2>
                              <div className="text-[12.5px] text-[#A3A3A3] mt-0.5 truncate">
                                {ENTRY_TYPE_RU[draft.entryType]}
                                {draft.aliases.length > 0
                                  ? ` · ${draft.aliases.join(", ")}`
                                  : ""}
                              </div>
                            </div>
                          </div>

                          {genStatic.summary?.trim() && (
                            <p className="text-[14px] leading-[1.55] text-[#F5F5F5] whitespace-pre-wrap">
                              {resolveMacro(genStatic.summary.trim())}
                            </p>
                          )}

                          {cleanFacts.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-bold tracking-[0.06em] text-[#6B6B6B]">
                                ИЗВЕСТНЫЕ ФАКТЫ
                              </div>
                              {cleanFacts.map((fact, idx) => (
                                <div
                                  key={idx}
                                  className="flex gap-2 text-[13.5px] text-[#A3A3A3] leading-[1.45]"
                                >
                                  <span className="text-[#DB5A42]">•</span>
                                  <span>{fact}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {statusText && (
                            <div className="px-3.5 py-2.5 rounded-[12px] bg-[#1A1A1A] border border-[#2A2A2A] text-[13.5px] text-[#F5F5F5]">
                              <span className="text-[#A3A3A3]">
                                Текущее положение:{" "}
                              </span>
                              <span>{resolveMacro(statusText)}</span>
                            </div>
                          )}
                        </section>
                      );
                    })()}

                  {/* ---------- CODEX LINKS CARD ---------- */}
                  {entryLinks.length > 0 && (
                    <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] text-[#A3A3A3]">
                        <Link2 className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>СВЯЗИ КОДЕКСА ({entryLinks.length})</span>
                      </div>

                      <div className="space-y-2">
                        {entryLinks.map((link) => {
                          const otherId =
                            link.sourceId === draft.id
                              ? link.targetId
                              : link.sourceId;
                          const other = entryById.get(otherId);
                          const relLabel =
                            CODEX_RELATION_LABELS[link.relationType] ??
                            link.relationType;
                          return (
                            <button
                              key={link.id}
                              type="button"
                              onClick={() => {
                                if (other) openEntryView(other);
                              }}
                              className="w-full px-3 py-2.5 rounded-[12px] bg-[#1A1A1A] border border-[#2A2A2A] active:bg-[#222222] flex items-center justify-between gap-2 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                <span className="px-2 py-0.5 rounded-[6px] bg-[#0A0A0A] text-[11px] text-[#A3A3A3] shrink-0">
                                  {relLabel}
                                </span>
                                <span className="text-[13.5px] font-semibold text-[#F5F5F5] truncate">
                                  {other?.name ?? otherId}
                                </span>
                              </div>
                              <ChevronRight
                                className="w-4 h-4 text-[#6B6B6B] shrink-0"
                                strokeWidth={2}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* ---------- SECRET NOTES (GM ONLY) ---------- */}
                  {draft.secretNotes?.trim() && (
                    <section className="rounded-[20px] bg-[#141414] border border-[#DB5A42]/35 p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] text-[#F07A62]">
                          <Shield className="w-3.5 h-3.5" strokeWidth={2} />
                          <span>СКРЫТЫЙ МОТИВ · ЗА ШИРМОЙ</span>
                        </span>
                        {secretRevealed && (
                          <button
                            type="button"
                            onClick={() => setSecretRevealed(false)}
                            className="text-[12px] text-[#8E8E93] cursor-pointer"
                          >
                            Скрыть
                          </button>
                        )}
                      </div>

                      {!secretRevealed ? (
                        <button
                          type="button"
                          onClick={() => setSecretRevealed(true)}
                          className="w-full py-4 px-3.5 rounded-[14px] bg-[#101010] border border-dashed border-[#2A2A2A] flex items-center justify-center gap-2 text-[13px] font-medium text-[#F5F5F5] active:bg-[#181818] cursor-pointer"
                        >
                          <Lock
                            className="w-4 h-4 text-[#F07A62] shrink-0"
                            strokeWidth={2}
                          />
                          <span>Скрытый секрет · Нажмите, чтобы открыть</span>
                        </button>
                      ) : (
                        <div className="p-3 rounded-[14px] bg-[#0E0E0E] border border-[#5A2A22] text-[13.5px] leading-[1.5] text-[#F5F5F5] whitespace-pre-wrap">
                          {resolveMacro(draft.secretNotes.trim())}
                        </div>
                      )}
                    </section>
                  )}
                </div>
              </>
            )}

            {/* ==================== SCREEN 3: EDIT / CREATE ==================== */}
            {screen === "edit" && draft && (
              <>
                <header className="h-[56px] px-3 border-b border-[#1F1F1F] flex items-center justify-between gap-2 shrink-0 bg-[#0A0A0A]">
                  <button
                    type="button"
                    onClick={() => {
                      if (draft.id) {
                        const latest = codexEntries.find(
                          (e) => e.id === draft.id
                        );
                        if (latest) {
                          openEntryView(latest);
                        } else {
                          setScreen("view");
                        }
                      } else {
                        setScreen("list");
                      }
                    }}
                    className="px-2 py-2 text-[14.5px] font-medium text-[#A3A3A3] active:text-[#F5F5F5] cursor-pointer"
                  >
                    Отмена
                  </button>

                  <span className="text-[15.5px] font-semibold text-[#F5F5F5] truncate">
                    {draft.id ? "Редактирование" : "Новая запись"}
                  </span>

                  <button
                    type="button"
                    disabled={isSaving || !draft.name.trim()}
                    onClick={() => void handleSave()}
                    className="h-9 px-4 rounded-full bg-[#DB5A42] disabled:opacity-45 text-white text-[13.5px] font-semibold cursor-pointer"
                  >
                    {isSaving ? "…" : "Сохранить"}
                  </button>
                </header>

                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pt-3.5 pb-10 flex flex-col gap-3.5">
                  {errorMsg && (
                    <div className="rounded-[14px] bg-[#231614] border border-[#DB5A42]/50 px-3.5 py-2.5 text-[13px] text-[#F5F5F5]">
                      {errorMsg}
                    </div>
                  )}

                  {/* Base Card */}
                  <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-[12.5px] text-[#A3A3A3] block">
                        Имя / Название
                      </label>
                      <input
                        type="text"
                        value={draft.name}
                        onChange={(e) =>
                          setDraft({ ...draft, name: e.target.value })
                        }
                        placeholder="Например: Капитан Вейра Соль"
                        className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] placeholder:text-[#6B6B6B] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[12.5px] text-[#A3A3A3] block">
                        Категория
                      </label>
                      <select
                        value={draft.entryType}
                        onChange={(e) => {
                          const nextType = e.target.value as CodexEntryType;
                          const empty = createEmptyEntry(
                            draft.chatId || activeChatId || "",
                            nextType
                          );
                          setDraft({
                            ...draft,
                            entryType: nextType,
                            staticTraits: empty.staticTraits,
                            dynamicState: empty.dynamicState,
                          });
                        }}
                        className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                      >
                        <option value="npc">Персонаж</option>
                        <option value="location">Локация</option>
                        <option value="faction">Фракция</option>
                        <option value="item">Предмет</option>
                        <option value="lore">Лор</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[12.5px] text-[#A3A3A3] block">
                        Альясы (через запятую)
                      </label>
                      <input
                        type="text"
                        value={aliasesInput}
                        onChange={(e) => setAliasesInput(e.target.value)}
                        placeholder="Вейра, Железная Фонарщица"
                        className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] placeholder:text-[#6B6B6B] focus:outline-none"
                      />
                    </div>

                    <div className="pt-1 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[14px] text-[#F5F5F5]">
                          Активен в сцене
                        </span>
                        <MobileSwitch
                          checked={draft.isActiveInScene}
                          onChange={(checked) =>
                            setDraft({ ...draft, isActiveInScene: checked })
                          }
                          ariaLabel="Активен в сцене"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[14px] text-[#F5F5F5]">
                          Всегда в контексте
                        </span>
                        <MobileSwitch
                          checked={draft.alwaysInclude}
                          onChange={(checked) =>
                            setDraft({ ...draft, alwaysInclude: checked })
                          }
                          ariaLabel="Всегда в контексте"
                        />
                      </div>
                    </div>
                  </section>

                  {/* NPC Edit Fields */}
                  {draft.entryType === "npc" && npcStatic && npcDynamic && (
                    <>
                      <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold tracking-[0.06em] text-[#F07A62]">
                            ПАСПОРТ ПЕРСОНАЖА
                          </span>
                          <button
                            type="button"
                            onClick={() => avatarFileInputRef.current?.click()}
                            className="h-8 px-3 rounded-full bg-[#1C1C1C] border border-[#2A2A2A] text-[12px] text-[#F07A62] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>
                              {displayedAvatarUrl ? "Сменить фото" : "Добавить фото"}
                            </span>
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[12.5px] text-[#A3A3A3] block">
                            Роль / статус
                          </label>
                          <input
                            type="text"
                            value={npcStatic.role ?? ""}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                staticTraits: { ...npcStatic, role: e.target.value },
                              })
                            }
                            className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="space-y-1.5">
                            <label className="text-[12.5px] text-[#A3A3A3] block">
                              Возраст
                            </label>
                            <input
                              type="text"
                              value={npcStatic.age ?? ""}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  staticTraits: {
                                    ...npcStatic,
                                    age: e.target.value,
                                  },
                                })
                              }
                              className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[12.5px] text-[#A3A3A3] block">
                              Рост
                            </label>
                            <input
                              type="text"
                              value={npcStatic.height ?? ""}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  staticTraits: {
                                    ...npcStatic,
                                    height: e.target.value,
                                  },
                                })
                              }
                              className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="space-y-1.5">
                            <label className="text-[12.5px] text-[#A3A3A3] block">
                              Волосы
                            </label>
                            <input
                              type="text"
                              value={npcStatic.hair ?? ""}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  staticTraits: {
                                    ...npcStatic,
                                    hair: e.target.value,
                                  },
                                })
                              }
                              className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[12.5px] text-[#A3A3A3] block">
                              Глаза
                            </label>
                            <input
                              type="text"
                              value={npcStatic.eyes ?? ""}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  staticTraits: {
                                    ...npcStatic,
                                    eyes: e.target.value,
                                  },
                                })
                              }
                              className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[12.5px] text-[#A3A3A3] block">
                            Особые приметы
                          </label>
                          <input
                            type="text"
                            value={npcStatic.distinctiveFeatures ?? ""}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                staticTraits: {
                                  ...npcStatic,
                                  distinctiveFeatures: e.target.value,
                                },
                              })
                            }
                            className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[12.5px] text-[#A3A3A3] block">
                            Известные факты (по одному на строку)
                          </label>
                          <textarea
                            rows={3}
                            value={(npcStatic.facts ?? []).join("\n")}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                staticTraits: {
                                  ...npcStatic,
                                  facts: e.target.value.split("\n"),
                                },
                              })
                            }
                            className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none resize-y"
                          />
                        </div>
                      </section>

                      {/* NPC Dynamic State */}
                      <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-3">
                        <span className="text-[11px] font-bold tracking-[0.06em] text-[#A3A3A3] block">
                          СОСТОЯНИЕ И ОТНОШЕНИЕ
                        </span>

                        {locations.length > 0 && (
                          <div className="space-y-1.5">
                            <label className="text-[12.5px] text-[#A3A3A3] block">
                              Текущая локация
                            </label>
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
                              className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                            >
                              <option value="">Не указана</option>
                              {locations.map((loc) => (
                                <option key={loc.id} value={loc.id}>
                                  {loc.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="space-y-1.5">
                            <label className="text-[12.5px] text-[#A3A3A3] block">
                              Тон отношений
                            </label>
                            <select
                              value={npcDynamic.relationshipTone}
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
                              className="w-full h-[46px] px-3 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] text-[15px] text-[#F5F5F5]"
                            >
                              {RELATIONSHIP_TONE_LIST.map((t) => (
                                <option key={t.value} value={t.value}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[12.5px] text-[#A3A3A3] block">
                              Свой ярлык
                            </label>
                            <input
                              type="text"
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
                              placeholder="Напр.: Союзница"
                              className="w-full h-[46px] px-3 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] placeholder:text-[#6B6B6B] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[12.5px] text-[#A3A3A3] block">
                            Текущий статус
                          </label>
                          <input
                            type="text"
                            value={npcDynamic.status ?? ""}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                dynamicState: {
                                  ...npcDynamic,
                                  status: e.target.value,
                                },
                              })
                            }
                            placeholder="Дежурит у врат…"
                            className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] placeholder:text-[#6B6B6B] focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[12.5px] text-[#A3A3A3] block">
                            Текущая цель
                          </label>
                          <input
                            type="text"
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
                            className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[12.5px] text-[#A3A3A3] block">
                            Последняя встреча
                          </label>
                          <textarea
                            rows={2}
                            value={npcDynamic.lastEncounterSummary ?? ""}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                dynamicState: {
                                  ...npcDynamic,
                                  lastEncounterSummary: e.target.value,
                                },
                              })
                            }
                            className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none resize-y"
                          />
                        </div>
                      </section>
                    </>
                  )}

                  {/* Location Edit Fields */}
                  {draft.entryType === "location" && locStatic && locDynamic && (
                    <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-3">
                      <span className="text-[11px] font-bold tracking-[0.06em] text-[#F07A62] block">
                        ОПИСАНИЕ ЛОКАЦИИ
                      </span>

                      <div className="space-y-1.5">
                        <label className="text-[12.5px] text-[#A3A3A3] block">
                          Регион / район
                        </label>
                        <input
                          type="text"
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
                          className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[12.5px] text-[#A3A3A3] block">
                          Атмосфера
                        </label>
                        <textarea
                          rows={2}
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
                          className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none resize-y"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[12.5px] text-[#A3A3A3] block">
                          Описание
                        </label>
                        <textarea
                          rows={3}
                          value={locStatic.description ?? ""}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              staticTraits: {
                                ...locStatic,
                                description: e.target.value,
                              },
                            })
                          }
                          className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none resize-y"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[12.5px] text-[#A3A3A3] block">
                          Ориентиры (по одному на строку)
                        </label>
                        <textarea
                          rows={2}
                          value={(locStatic.landmarks ?? []).join("\n")}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              staticTraits: {
                                ...locStatic,
                                landmarks: e.target.value.split("\n"),
                              },
                            })
                          }
                          className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none resize-y"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[12.5px] text-[#A3A3A3] block">
                          Текущая обстановка
                        </label>
                        <input
                          type="text"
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
                          className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                        />
                      </div>
                    </section>
                  )}

                  {/* Generic (Faction / Item / Lore) Edit Fields */}
                  {draft.entryType !== "npc" &&
                    draft.entryType !== "location" &&
                    genStatic && (
                      <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-3">
                        <span className="text-[11px] font-bold tracking-[0.06em] text-[#F07A62] block">
                          ОПИСАНИЕ И ФАКТЫ
                        </span>

                        <div className="space-y-1.5">
                          <label className="text-[12.5px] text-[#A3A3A3] block">
                            Описание
                          </label>
                          <textarea
                            rows={3}
                            value={genStatic.summary ?? ""}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                staticTraits: {
                                  ...genStatic,
                                  summary: e.target.value,
                                },
                              })
                            }
                            className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none resize-y"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[12.5px] text-[#A3A3A3] block">
                            Известные факты (по одному на строку)
                          </label>
                          <textarea
                            rows={3}
                            value={(genStatic.facts ?? []).join("\n")}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                staticTraits: {
                                  ...genStatic,
                                  facts: e.target.value.split("\n"),
                                },
                              })
                            }
                            className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none resize-y"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[12.5px] text-[#A3A3A3] block">
                            Текущее положение / статус
                          </label>
                          <input
                            type="text"
                            value={String(
                              (draft.dynamicState as Record<string, unknown>)
                                ?.status ?? ""
                            )}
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
                            className="w-full h-[46px] px-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] text-[#F5F5F5] focus:outline-none"
                          />
                        </div>
                      </section>
                    )}

                  {/* Codex Links Editor (for saved entries) */}
                  {draft.id && (
                    <section className="rounded-[20px] bg-[#141414] border border-[#1F1F1F] p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold tracking-[0.06em] text-[#A3A3A3]">
                          СВЯЗИ КОДЕКСА ({entryLinks.length})
                        </span>
                        {availableLinkTargets.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowAddLink((v) => !v)}
                            className="h-8 px-3 rounded-full bg-[#1A1A1A] border border-[#2A2A2A] text-[12px] text-[#F5F5F5] cursor-pointer"
                          >
                            + Связь
                          </button>
                        )}
                      </div>

                      <AnimatePresence initial={false}>
                        {showAddLink && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={SPRING_COLLAPSE}
                            className="overflow-hidden"
                          >
                            <div className="p-3 rounded-[14px] bg-[#0E0E0E] border border-[#262626] space-y-2">
                              <select
                                value={linkRelationType}
                                onChange={(e) =>
                                  setLinkRelationType(e.target.value)
                                }
                                className="w-full h-11 px-3 rounded-[10px] bg-[#161616] border border-[#2A2A2A] text-[15px] text-[#F5F5F5]"
                              >
                                {RELATION_TYPE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={linkTargetId}
                                onChange={(e) =>
                                  setLinkTargetId(e.target.value)
                                }
                                className="w-full h-11 px-3 rounded-[10px] bg-[#161616] border border-[#2A2A2A] text-[15px] text-[#F5F5F5]"
                              >
                                <option value="">Выберите карточку…</option>
                                {availableLinkTargets.map((e) => (
                                  <option key={e.id} value={e.id}>
                                    {e.name} ({ENTRY_TYPE_RU[e.entryType]})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={!linkTargetId}
                                onClick={() => void handleAddLink()}
                                className="w-full h-10 rounded-full bg-[#DB5A42] disabled:opacity-40 text-white text-[14px] font-semibold cursor-pointer"
                              >
                                Связать
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {entryLinks.map((link) => {
                        const otherId =
                          link.sourceId === draft.id
                            ? link.targetId
                            : link.sourceId;
                        const other = entryById.get(otherId);
                        const relLabel =
                          CODEX_RELATION_LABELS[link.relationType] ??
                          link.relationType;
                        return (
                          <div
                            key={link.id}
                            className="px-3.5 py-2.5 rounded-[12px] bg-[#1A1A1A] flex items-center justify-between gap-2 text-[13.5px]"
                          >
                            <span className="truncate text-[#F5F5F5]">
                              {relLabel} · {other?.name ?? otherId}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                void removeCodexLink(link.id).then(() =>
                                  loadEntryDetails(draft)
                                );
                              }}
                              aria-label="Удалить связь"
                              className="w-7 h-7 flex items-center justify-center text-[#8E8E93] active:text-[#F07A62] shrink-0 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                    </section>
                  )}

                  {/* Secret Motives */}
                  <section className="rounded-[20px] bg-[#141414] border border-[#DB5A42]/35 p-4 space-y-2">
                    <label className="text-[11px] font-bold tracking-[0.06em] text-[#F07A62] block">
                      СКРЫТЫЙ МОТИВ (ТОЛЬКО ДЛЯ МАСТЕРА)
                    </label>
                    <textarea
                      rows={3}
                      value={draft.secretNotes}
                      onChange={(e) =>
                        setDraft({ ...draft, secretNotes: e.target.value })
                      }
                      placeholder="Скрытые мотивы, тайны, ловушки — не видны игроку…"
                      className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#DB5A42] text-[16px] leading-[1.45] text-[#F5F5F5] placeholder:text-[#6B6B6B] focus:outline-none resize-y"
                    />
                  </section>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Actions Bottom Sheet (⋮) in our grouped-card style */}
      <MobileBottomSheet
        isOpen={isActionsSheetOpen && Boolean(draft)}
        onClose={() => {
          setIsActionsSheetOpen(false);
          setConfirmDelete(false);
        }}
        ariaLabel="Действия с записью"
        backPriority={90}
        zIndexClass="z-[85]"
      >
        {draft &&
          (confirmDelete ? (
            <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
              <h2 className="text-[20px] font-semibold text-[#F2F2F2]">
                Удалить запись?
              </h2>
              <p className="text-[15px] leading-[22px] text-[#B8B8BE]">
                Карточка «{draft.name}» и все её связи будут удалены из Кодекса.
              </p>
              <button
                type="button"
                onClick={() => void handleDeleteEntry()}
                className="h-[52px] rounded-[26px] bg-[#DB5A42] text-white text-[16px] font-semibold cursor-pointer"
              >
                Удалить запись
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-[52px] text-[#F2F2F2] text-[16px] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          ) : (
            <div className="px-4 pt-1 pb-3 space-y-2.5">
              <div className="px-1 pb-1">
                <div className="text-[18px] font-semibold text-[#F2F2F2] truncate">
                  {draft.name}
                </div>
                <div className="text-[13px] text-[#8E8E93] mt-0.5">
                  {ENTRY_TYPE_RU[draft.entryType]} · Живой Кодекс
                </div>
              </div>

              {(draft.updatedByAi ||
                (draft.entryType === "npc" && displayedAvatarUrl)) && (
                <div className="rounded-[18px] bg-[#161616] border border-[#242424] overflow-hidden divide-y divide-[#222222]">
                  {draft.updatedByAi && (
                    <button
                      type="button"
                      onClick={() => {
                        void acknowledgeAiUpdate(draft.id);
                        setIsActionsSheetOpen(false);
                      }}
                      className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-[#F2F2F2] active:bg-white/5 cursor-pointer"
                    >
                      <Check className="w-5 h-5 text-[#F07A62] shrink-0" />
                      <span>Отметить обновление ИИ прочитанным</span>
                    </button>
                  )}

                  {draft.entryType === "npc" && displayedAvatarUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setIsActionsSheetOpen(false);
                          avatarFileInputRef.current?.click();
                        }}
                        className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-[#F2F2F2] active:bg-white/5 cursor-pointer"
                      >
                        <ImagePlus className="w-5 h-5 text-[#F07A62] shrink-0" />
                        <span>Заменить портрет</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (draft.avatarPath) {
                            invalidateAvatarCache(draft.avatarPath);
                          }
                          if (activeChatId) {
                            const saved = await saveCodexEntry({
                              ...draft,
                              chatId: activeChatId,
                              avatarPath: null,
                            });
                            setDraft(saved);
                            setOriginalAvatarPath(null);
                          }
                          setIsActionsSheetOpen(false);
                        }}
                        className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-[#9A9AA0] active:bg-white/5 cursor-pointer"
                      >
                        <X className="w-5 h-5 shrink-0" />
                        <span>Убрать портрет</span>
                      </button>
                    </>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full h-[54px] px-4 rounded-[18px] bg-[#161616] border border-[#242424] text-[#F07A62] text-[15.5px] font-medium flex items-center gap-3.5 active:bg-white/5 cursor-pointer"
              >
                <Trash2 className="w-5 h-5 shrink-0" strokeWidth={1.8} />
                <span>Удалить запись</span>
              </button>
            </div>
          ))}
      </MobileBottomSheet>

      {/* Portrait Lightbox */}
      {createPortal(
        <AnimatePresence>
          {isLightboxOpen && displayedAvatarUrl && draft && (
            <motion.div
              key="mobile-codex-avatar-lightbox"
              role="dialog"
              aria-modal="true"
              aria-label={`Портрет: ${draft.name}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE_CRISP}
              onClick={() => setIsLightboxOpen(false)}
              className="fixed inset-0 z-[95] bg-black/90 flex items-center justify-center p-6"
            >
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                aria-label="Закрыть портрет"
                className="fixed top-4 right-4 w-10 h-10 rounded-full bg-[#1C1C1C] text-[#F5F5F5] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <motion.img
                src={displayedAvatarUrl}
                alt={draft.name}
                draggable={false}
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={SPRING_POP}
                className="max-w-[92vw] max-h-[84dvh] w-auto h-auto object-contain rounded-[16px] select-none"
              />
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* AI Import into Codex */}
      <AiImportModal
        isOpen={isAiImportOpen}
        context="codex"
        existingEntries={codexEntries}
        onClose={() => setIsAiImportOpen(false)}
        onConfirmPlan={handleCodexAiImport}
      />
    </>
  );
}
