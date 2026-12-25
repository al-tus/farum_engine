import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import {
  invalidateAvatarCache,
  setAvatarCacheEntry,
  useAvatarUrl,
} from "../../hooks/useAvatarUrl";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import type { AiImportPlan } from "../../lib/aiJsonParser";
import { readAvatarFile, type PreparedAvatarFile } from "../../lib/avatarUpload";
import { useBackHandler } from "../../lib/backHandler";
import { ACCEPT_AVATAR_IMAGE } from "../../lib/fileAccept";
import {
  CODEX_RELATION_LABELS,
  getCodexEntryTypeLabel,
} from "../../lib/codexLabels";
import { applyMessageMacros } from "../../lib/macros";
import { FADE_CRISP, SPRING_COLLAPSE, SPRING_POP, SPRING_TAB } from "../../lib/motion";
import {
  getToneMeta,
  normalizeRelationshipTone,
  RELATIONSHIP_TONE_LIST,
} from "../../lib/relationshipTones";
import { isTauriRuntime, saveCodexAvatar } from "../../lib/tauriApi";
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
import { MobileCodexModal } from "../mobile";
import {
  AiGenerateIcon,
  ArrowLeftIcon,
  CharacterIcon,
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  CodexIcon,
  DeleteIcon,
  EditIcon,
  ImagePlusIcon,
  LinkIcon,
  MapPinIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SecretField,
  SegmentedControl,
  ShieldAlertIcon,
  ShowIcon,
  TextArea,
  TextInput,
  Toggle,
} from "../ui";
import { AiImportModal } from "./AiImportModal";
import { AiImportTriggerButton } from "./AiImportTriggerButton";
import { NpcPassportView } from "./NpcPassportView";

interface CodexModalProps {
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

function getDraftSnapshot(
  entry: CodexEntry | null,
  aliases: string,
  hasPendingAvatar: boolean
): string {
  if (!entry) return "";
  const parsedAliases = aliases
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return JSON.stringify({
    id: entry.id,
    entryType: entry.entryType,
    name: entry.name,
    aliases: parsedAliases,
    staticTraits: entry.staticTraits,
    dynamicState: entry.dynamicState,
    secretNotes: entry.secretNotes,
    avatarPath: entry.avatarPath ?? null,
    hasPendingAvatar,
    isActiveInScene: entry.isActiveInScene,
    alwaysInclude: entry.alwaysInclude,
  });
}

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

function CodexSidebarItem({
  entry,
  isSelected,
  onClick,
}: {
  entry: CodexEntry;
  isSelected: boolean;
  onClick: () => void;
}) {
  const avatarUrl = useAvatarUrl(
    entry.entryType === "npc" ? entry.avatarPath : null
  );

  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "w-full text-left px-2.5 py-2 rounded-[var(--radius-sm)] border transition-colors duration-150 cursor-pointer flex items-center justify-between gap-2",
        isSelected
          ? "bg-elevated border-hairline text-primary"
          : "bg-transparent border-transparent text-secondary hover:bg-canvas hover:text-primary",
      ].join(" ")}
    >
      <div className="min-w-0 flex items-center gap-2">
        {entry.entryType === "location" ? (
          <MapPinIcon className="w-3.5 h-3.5 shrink-0 text-accent" strokeWidth={1.6} />
        ) : entry.entryType === "npc" ? (
          avatarUrl ? (
            <img
              src={avatarUrl}
              alt={entry.name}
              draggable={false}
              className="w-5 h-5 rounded-sm object-cover shrink-0 border border-hairline bg-canvas select-none"
            />
          ) : (
            <CharacterIcon
              className="w-3.5 h-3.5 shrink-0 text-secondary"
              strokeWidth={1.6}
            />
          )
        ) : (
          <CodexIcon
            className="w-3.5 h-3.5 shrink-0 text-secondary"
            strokeWidth={1.6}
          />
        )}
        <span className="text-[12.5px] font-medium truncate">{entry.name}</span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {entry.updatedByAi && (
          <span
            title="Обновлено Архивариусом"
            className="w-1.5 h-1.5 rounded-full bg-accent"
          />
        )}
        {entry.alwaysInclude && (
          <PinIcon className="w-3 h-3 text-secondary" strokeWidth={1.6} />
        )}
        {entry.isActiveInScene && (
          <span
            title="Активен в сцене"
            className="w-1.5 h-1.5 rounded-full border border-success bg-success/70"
          />
        )}
      </div>
    </button>
  );
}

export function CodexModal({
  isOpen,
  onClose,
  initialEntryId,
  initialCreateType,
  onOpenArchivistReview,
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
    activePersonaName,
  } = useChat();

  const displayUserName = activePersonaName;

  const [categoryFilter, setCategoryFilter] = useState<FilterCategory>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CodexEntry | null>(null);
  const [aliasesInput, setAliasesInput] = useState("");
  const [locationTab, setLocationTab] = useState<"dossier" | "edit">("dossier");
  const [npcMode, setNpcMode] = useState<"view" | "edit">("view");

  const [pendingAvatar, setPendingAvatar] = useState<PreparedAvatarFile | null>(
    null
  );
  const [originalAvatarPath, setOriginalAvatarPath] = useState<string | null>(
    null
  );
  const [isDraggingAvatar, setIsDraggingAvatar] = useState(false);
  const editAvatarInputRef = useRef<HTMLInputElement>(null);

  const [dossier, setDossier] = useState<LocationDossier | null>(null);
  const [entryLinks, setEntryLinks] = useState<CodexLink[]>([]);
  const [encounterLogs, setEncounterLogs] = useState<EncounterLog[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAiImportOpen, setIsAiImportOpen] = useState(false);
  const [isNpcAppearanceOpen, setIsNpcAppearanceOpen] = useState(false);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState(false);
  const [isDeletingEntry, setIsDeletingEntry] = useState(false);
  const [confirmDeleteEncounterId, setConfirmDeleteEncounterId] = useState<
    string | null
  >(null);
  const [confirmDeleteLinkId, setConfirmDeleteLinkId] = useState<string | null>(
    null
  );
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [pendingDiscardAction, setPendingDiscardAction] = useState<
    (() => void) | null
  >(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const stayEditingBtnRef = useRef<HTMLButtonElement>(null);
  const discardDialogRef = useRef<HTMLDivElement>(null);
  const aliasesInputRef = useRef(aliasesInput);
  const pendingAvatarRef = useRef(pendingAvatar);
  const savedSnapshotRef = useRef(savedSnapshot);
  aliasesInputRef.current = aliasesInput;
  pendingAvatarRef.current = pendingAvatar;
  savedSnapshotRef.current = savedSnapshot;

  const existingEditAvatarUrl = useAvatarUrl(draft?.avatarPath);
  const displayedEditAvatarUrl =
    pendingAvatar?.previewUrl ?? existingEditAvatarUrl;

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
      const nextAliases = entry.aliases.join(", ");
      setAliasesInput(nextAliases);
      setPendingAvatar(null);
      setSavedSnapshot(getDraftSnapshot(entry, nextAliases, false));
      setOriginalAvatarPath(entry.avatarPath ?? null);
      setIsDraggingAvatar(false);
      setErrorMsg(null);
      setSaveFeedback(null);
      setIsNpcAppearanceOpen(false);
      setConfirmDeleteEntry(false);
      setConfirmDeleteEncounterId(null);
      setConfirmDeleteLinkId(null);
      if (entry.entryType === "location" && preferDossier) {
        setLocationTab("dossier");
      } else if (entry.entryType !== "location") {
        setLocationTab("edit");
      }
      if (entry.entryType === "npc") {
        setNpcMode(preferDossier ? "view" : "edit");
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
      setPendingAvatar(null);
      setSavedSnapshot(getDraftSnapshot(fresh, "", false));
      setOriginalAvatarPath(null);
      setIsDraggingAvatar(false);
      setLocationTab("edit");
      setNpcMode("edit");
      setDossier(null);
      setEntryLinks([]);
      setEncounterLogs([]);
      setErrorMsg(null);
      setSaveFeedback(null);
      setIsNpcAppearanceOpen(false);
      setConfirmDeleteEntry(false);
      setConfirmDeleteEncounterId(null);
      setConfirmDeleteLinkId(null);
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
      let nextCleanSnapshot: string | null = null;
      setDraft((prev) => {
        if (!prev || prev.id !== latest.id) {
          nextCleanSnapshot = getDraftSnapshot(
            latest,
            latest.aliases.join(", "),
            false
          );
          return latest;
        }
        const wasClean =
          savedSnapshotRef.current !== "" &&
          getDraftSnapshot(
            prev,
            aliasesInputRef.current,
            pendingAvatarRef.current !== null
          ) === savedSnapshotRef.current;
        const next: CodexEntry = {
          ...prev,
          isActiveInScene: latest.isActiveInScene,
          alwaysInclude: latest.alwaysInclude,
          updatedByAi: latest.updatedByAi,
          avatarPath:
            npcMode === "view" ? (latest.avatarPath ?? null) : prev.avatarPath,
          dynamicState: latest.dynamicState,
          updatedAt: latest.updatedAt,
        };
        if (wasClean) {
          nextCleanSnapshot = getDraftSnapshot(
            next,
            aliasesInputRef.current,
            pendingAvatarRef.current !== null
          );
        }
        return next;
      });
      if (nextCleanSnapshot !== null) {
        setSavedSnapshot(nextCleanSnapshot);
      }
      void loadEntryDetails(latest);
    }
  }, [codexEntries, isOpen, selectedId, npcMode, loadEntryDetails]);

  const isCompact = useCompactLayout();
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const isExistingLocationDossier =
    Boolean(draft?.id) &&
    draft?.entryType === "location" &&
    locationTab === "dossier";

  const isNpcPassportView =
    Boolean(draft?.id) &&
    draft?.entryType === "npc" &&
    npcMode === "view";

  const isEditingView =
    Boolean(draft) && !isNpcPassportView && !isExistingLocationDossier;
  const currentSnapshot = getDraftSnapshot(
    draft,
    aliasesInput,
    pendingAvatar !== null
  );
  const isDirty =
    isEditingView && savedSnapshot !== "" && currentSnapshot !== savedSnapshot;

  const requestDiscard = useCallback(
    (action: () => void) => {
      if (!isDirty) {
        action();
        return;
      }
      setPendingDiscardAction(() => action);
    },
    [isDirty]
  );

  const isDiscardDialogOpen = pendingDiscardAction !== null;

  useDialogFocusTrap(
    isOpen && !isCompact && !isAiImportOpen && !isDiscardDialogOpen,
    dialogRef
  );
  useDialogFocusTrap(isDiscardDialogOpen, discardDialogRef, {
    initialFocusRef: stayEditingBtnRef,
  });

  useEffect(() => {
    if (!isOpen) {
      setIsAiImportOpen(false);
      setMobileShowDetail(false);
      setPendingDiscardAction(null);
      return;
    }
    if (initialEntryId || initialCreateType) {
      setMobileShowDetail(true);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (isAiImportOpen) return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (pendingDiscardAction !== null) {
          e.stopPropagation();
          setPendingDiscardAction(null);
          return;
        }
        requestDiscard(onClose);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isOpen,
    isAiImportOpen,
    initialEntryId,
    initialCreateType,
    onClose,
    pendingDiscardAction,
    requestDiscard,
  ]);

  useBackHandler(
    !isCompact && isOpen && !isAiImportOpen,
    () => {
      if (pendingDiscardAction !== null) {
        setPendingDiscardAction(null);
        return true;
      }
      if (isCompact && mobileShowDetail) {
        requestDiscard(() => setMobileShowDetail(false));
        return true;
      }
      requestDiscard(onClose);
      return true;
    },
    80
  );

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

  const handleSave = async (): Promise<boolean> => {
    if (!draft || !activeChatId) return false;
    const trimmedName = draft.name.trim();
    if (!trimmedName) {
      setErrorMsg("Название записи не может быть пустым");
      return false;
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
      const nextAliases = saved.aliases.join(", ");
      setSelectedId(saved.id);
      setDraft(saved);
      setAliasesInput(nextAliases);
      setPendingAvatar(null);
      setSavedSnapshot(getDraftSnapshot(saved, nextAliases, false));
      setOriginalAvatarPath(saved.avatarPath ?? null);
      if (saved.entryType === "npc") {
        setNpcMode("view");
      }
      setSaveFeedback("Сохранено");
      window.setTimeout(() => setSaveFeedback(null), 1500);
      await loadEntryDetails(saved);
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditAvatarFile = async (file: File) => {
    try {
      const prepared = await readAvatarFile(file);
      setErrorMsg(null);
      setPendingAvatar(prepared);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleEditAvatarInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      void handleEditAvatarFile(file);
    }
  };

  const handleEditAvatarDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingAvatar(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleEditAvatarFile(file);
    }
  };

  const handleClearEditAvatar = () => {
    setPendingAvatar(null);
    setDraft((prev) => (prev ? { ...prev, avatarPath: null } : prev));
  };

  const handleDirectUploadAvatar = async (prepared: PreparedAvatarFile) => {
    if (!draft?.id || !activeChatId) return;
    setErrorMsg(null);
    const latest = codexEntries.find((e) => e.id === draft.id) ?? draft;
    let nextAvatarPath: string;
    if (isTauriRuntime()) {
      nextAvatarPath = await saveCodexAvatar(
        prepared.fileName,
        prepared.bytes,
        latest.id,
        latest.avatarPath ?? null
      );
      setAvatarCacheEntry(nextAvatarPath, prepared.previewUrl);
    } else {
      nextAvatarPath = prepared.previewUrl;
    }
    const saved = await saveCodexEntry({
      ...latest,
      chatId: activeChatId,
      avatarPath: nextAvatarPath,
    });
    setDraft(saved);
    setSavedSnapshot(
      getDraftSnapshot(saved, saved.aliases.join(", "), false)
    );
    setOriginalAvatarPath(saved.avatarPath ?? null);
    setPendingAvatar(null);
  };

  const handleDirectClearAvatar = async () => {
    if (!draft?.id || !activeChatId) return;
    setErrorMsg(null);
    const latest = codexEntries.find((e) => e.id === draft.id) ?? draft;
    if (latest.avatarPath) {
      invalidateAvatarCache(latest.avatarPath);
    }
    const saved = await saveCodexEntry({
      ...latest,
      chatId: activeChatId,
      avatarPath: null,
    });
    setDraft(saved);
    setSavedSnapshot(
      getDraftSnapshot(saved, saved.aliases.join(", "), false)
    );
    setOriginalAvatarPath(null);
    setPendingAvatar(null);
  };

  const handleQuickTogglePin = async () => {
    if (!draft?.id || !activeChatId) return;
    setErrorMsg(null);
    const latest = codexEntries.find((e) => e.id === draft.id) ?? draft;
    try {
      const saved = await saveCodexEntry({
        ...latest,
        chatId: activeChatId,
        alwaysInclude: !latest.alwaysInclude,
      });
      setDraft(saved);
      setSavedSnapshot(
        getDraftSnapshot(saved, saved.aliases.join(", "), false)
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleStatusPersistence = async () => {
    if (!draft?.id || !activeChatId || draft.entryType !== "npc") return;
    setErrorMsg(null);
    const latest = codexEntries.find((e) => e.id === draft.id) ?? draft;
    const dyn = asNpcDynamic(latest.dynamicState);
    const nextPersistence: NpcStatusPersistence =
      dyn.statusPersistence === "anchored" ? "transient" : "anchored";
    try {
      const saved = await saveCodexEntry({
        ...latest,
        chatId: activeChatId,
        dynamicState: {
          ...dyn,
          statusPersistence: nextPersistence,
          statusStale:
            nextPersistence === "anchored" ? false : dyn.statusStale,
        },
      });
      setDraft(saved);
      setSavedSnapshot(
        getDraftSnapshot(saved, saved.aliases.join(", "), false)
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCancelNpcEdit = () => {
    requestDiscard(() => {
      if (draft?.id) {
        const latest = codexEntries.find((e) => e.id === draft.id);
        if (latest) {
          selectExistingEntry(latest, true);
          return;
        }
        setNpcMode("view");
        return;
      }
      if (codexEntries.length > 0) {
        selectExistingEntry(codexEntries[0], true);
      } else {
        onClose();
      }
    });
  };

  const handleDelete = async () => {
    if (!draft?.id || isDeletingEntry) return;
    setIsDeletingEntry(true);
    setErrorMsg(null);
    try {
      await removeCodexEntry(draft.id);
      setConfirmDeleteEntry(false);
      const remaining = codexEntries.filter((e) => e.id !== draft.id);
      if (remaining.length > 0) {
        selectExistingEntry(remaining[0], true);
      } else {
        startNewEntry(categoryFilter === "all" ? "npc" : categoryFilter);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsDeletingEntry(false);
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
    try {
      await removeCodexLink(linkId);
      setConfirmDeleteLinkId(null);
      await loadEntryDetails(draft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRemoveEncounter = async (logId: string) => {
    if (!draft) return;
    try {
      await removeEncounterLog(logId);
      setConfirmDeleteEncounterId(null);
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
      await loadEntryDetails(draft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const entryById = useMemo(
    () => new Map(codexEntries.map((e) => [e.id, e])),
    [codexEntries]
  );

  const resolveDisplayMacro = useCallback(
    (text: string, charName?: string | null) =>
      applyMessageMacros(text, charName ?? draft?.name, displayUserName),
    [draft?.name, displayUserName]
  );

  const npcStatic = draft ? asNpcStatic(draft.staticTraits) : null;
  const npcDynamic = draft ? asNpcDynamic(draft.dynamicState) : null;
  const locStatic = draft ? asLocationStatic(draft.staticTraits) : null;
  const locDynamic = draft ? asLocationDynamic(draft.dynamicState) : null;
  const genStatic = draft ? asGenericStatic(draft.staticTraits) : null;

  if (isCompact) {
    return (
      <MobileCodexModal
        isOpen={isOpen}
        onClose={onClose}
        initialEntryId={initialEntryId}
        initialCreateType={initialCreateType}
        onOpenArchivistReview={onOpenArchivistReview}
      />
    );
  }

  return (
    <>
      <AnimatePresence>
        {isOpen && activeChatId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          className="fixed inset-0 z-[75] bg-black/75 flex items-center justify-center p-0 md:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) requestDiscard(onClose);
          }}
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Живой Кодекс кампании"
            initial={{ opacity: 0, scale: 0.965, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 4 }}
            transition={SPRING_POP}
            className="w-full h-full max-w-none max-h-none rounded-none border-0 md:w-[920px] md:max-w-[94vw] md:h-[660px] md:max-h-[88vh] md:rounded-[10px] md:border md:border-hairline bg-canvas flex overflow-hidden"
          >
            {/* Left Navigation Column */}
            <aside
              className={[
                "w-full md:w-[240px] shrink-0 bg-recessed md:border-r border-hairline flex flex-col",
                isCompact && mobileShowDetail ? "hidden" : "",
              ].join(" ")}
            >
              <div className="h-12 px-3.5 border-b border-hairline flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 text-[13px] font-medium text-primary">
                  <CodexIcon className="w-4 h-4 text-accent" strokeWidth={1.6} />
                  <span>Живой Кодекс</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-secondary">
                    {codexEntries.length}
                  </span>
                  {isCompact && (
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Закрыть Кодекс"
                      className="w-8 h-8 -mr-1.5 rounded-md flex items-center justify-center text-secondary active:text-primary active:bg-elevated cursor-pointer"
                    >
                      <CloseIcon className="w-4 h-4" strokeWidth={1.6} />
                    </button>
                  )}
                </div>
              </div>

              <div className="p-2.5 border-b border-hairline space-y-2 shrink-0">
                <div className="relative">
                  <SearchIcon
                    className="w-3.5 h-3.5 text-secondary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.6}
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Имя или альяс…"
                    className="w-full h-7 pl-8 pr-2.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline focus:border-accent text-[12px] text-primary placeholder:text-secondary focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-1">
                  {CATEGORY_TABS.map((tab) => {
                    const isActive = categoryFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setCategoryFilter(tab.id)}
                        className={[
                          "relative px-2 py-0.5 rounded-[4px] text-[11px] transition-colors duration-150 cursor-pointer",
                          isActive
                            ? "text-accent font-medium"
                            : "bg-canvas border border-hairline text-secondary hover:text-primary",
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
              <div className="px-2.5 py-6 text-center text-[12px] text-secondary">
                Записей пока нет
              </div>
            ) : (
              filteredEntries.map((entry) => (
                <CodexSidebarItem
                  key={entry.id}
                  entry={entry}
                  isSelected={selectedId === entry.id}
                  onClick={() => {
                    requestDiscard(() => {
                      selectExistingEntry(entry, true);
                      if (isCompact) setMobileShowDetail(true);
                    });
                  }}
                />
              ))
            )}
          </div>

          <div className="p-2.5 border-t border-hairline shrink-0 flex items-center gap-2">
            <AiImportTriggerButton
              iconOnly
              title="Создать или импортировать через ИИ"
              onClick={() => setIsAiImportOpen(true)}
            />
            <button
              type="button"
              onClick={() => {
                requestDiscard(() => {
                  startNewEntry(
                    categoryFilter === "all" ? "npc" : categoryFilter
                  );
                  if (isCompact) setMobileShowDetail(true);
                });
              }}
              className="flex-1 h-9 rounded-lg bg-elevated hover:bg-elevated/80 border border-hairline text-[12px] font-medium text-primary inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PlusIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.7} />
              <span>Новая запись</span>
            </button>
          </div>
        </aside>

        {/* Right Detail / Dossier / Editor Pane */}
        <section
          className={[
            "flex-1 min-w-0 flex flex-col bg-canvas overflow-hidden",
            isCompact && !mobileShowDetail ? "hidden" : "",
          ].join(" ")}
        >
          <header className="h-12 px-3.5 md:px-5 border-b border-hairline flex items-center justify-between gap-2 md:gap-3 shrink-0">
            <div className="flex items-center gap-2 md:gap-2.5 min-w-0">
              {isCompact && (
                <button
                  type="button"
                  onClick={() => setMobileShowDetail(false)}
                  aria-label="Назад к списку Кодекса"
                  className="w-8 h-8 -ml-1.5 rounded-md flex items-center justify-center text-secondary active:text-primary active:bg-elevated cursor-pointer shrink-0"
                >
                  <ArrowLeftIcon className="w-4 h-4" strokeWidth={1.6} />
                </button>
              )}
              <span className="text-[15px] font-semibold text-primary truncate">
                {draft?.name.trim() || "Новая запись Кодекса"}
              </span>
              {saveFeedback ? (
                <span className="text-[11px] font-mono text-success inline-flex items-center gap-1 shrink-0">
                  <CheckIcon className="w-3 h-3" strokeWidth={1.8} />
                  {saveFeedback}
                </span>
              ) : isDirty ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-accent shrink-0">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-accent"
                    aria-hidden="true"
                  />
                  <span>Не сохранено</span>
                </span>
              ) : null}
            </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {isNpcPassportView && draft && (
                  <>
                    <button
                      type="button"
                      aria-pressed={draft.isActiveInScene}
                      onClick={() =>
                        void toggleEntryActiveInScene(
                          draft.id,
                          !draft.isActiveInScene
                        )
                      }
                      title="Включить или убрать NPC из текущей сцены"
                      className={[
                        "h-7 px-2 rounded-[var(--radius-sm)] border text-[11.5px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0",
                        draft.isActiveInScene
                          ? "border-accent/50 bg-accent/10 text-primary"
                          : "bg-recessed border-hairline text-secondary hover:text-primary",
                      ].join(" ")}
                    >
                      <ShowIcon
                        className={[
                          "w-3.5 h-3.5 shrink-0",
                          draft.isActiveInScene ? "text-accent" : "text-secondary",
                        ].join(" ")}
                        strokeWidth={1.6}
                      />
                      <span>В сцене</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={draft.alwaysInclude}
                      aria-label="Всегда в промпте (закрепить)"
                      title="Всегда в промпте (закрепить)"
                      onClick={() => void handleQuickTogglePin()}
                      className={[
                        "h-7 w-7 rounded-[var(--radius-sm)] border inline-flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0",
                        draft.alwaysInclude
                          ? "border-accent/50 bg-accent/10 text-accent"
                          : "bg-recessed border-hairline text-secondary hover:text-primary",
                      ].join(" ")}
                    >
                      <PinIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setNpcMode("edit")}
                      title="Редактировать паспорт NPC"
                      className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated hover:border-accent/50 text-[12px] font-medium text-primary inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <EditIcon className="w-3 h-3 text-secondary" strokeWidth={1.6} />
                      <span>Редактировать</span>
                    </button>
                  </>
                )}

                {draft?.id && draft.entryType === "location" && (
                  <SegmentedControl<"dossier" | "edit">
                    size="sm"
                    ariaLabel="Режим просмотра локации"
                    value={locationTab}
                    options={[
                      { value: "dossier", label: "Досье локации" },
                      { value: "edit", label: "Паспорт" },
                    ]}
                    onChange={(nextTab) => {
                      if (locationTab === "edit" && nextTab === "dossier") {
                        requestDiscard(() => setLocationTab(nextTab));
                      } else {
                        setLocationTab(nextTab);
                      }
                    }}
                  />
                )}

              {draft?.entryType === "npc" && !isNpcPassportView && (
                <button
                  type="button"
                  onClick={handleCancelNpcEdit}
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated text-[12px] text-secondary hover:text-primary cursor-pointer"
                >
                  Отмена
                </button>
              )}

              {((draft?.entryType === "npc" && !isNpcPassportView) ||
                (draft?.entryType !== "npc" &&
                  (!isExistingLocationDossier || !draft?.id) &&
                  draft)) && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSave()}
                  className="h-7 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-on-accent text-[12px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? "Сохранение…" : "Сохранить"}
                </button>
              )}

              {draft?.id && (
                confirmDeleteEntry ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[11px] text-secondary hidden sm:inline">
                      Удалить?
                    </span>
                    <button
                      type="button"
                      disabled={isDeletingEntry}
                      onClick={() => setConfirmDeleteEntry(false)}
                      className="h-7 px-2 rounded-[var(--radius-sm)] border border-hairline bg-recessed text-[11px] text-secondary hover:text-primary cursor-pointer disabled:opacity-50"
                    >
                      Отмена
                    </button>
                    <button
                      type="button"
                      disabled={isDeletingEntry}
                      onClick={() => void handleDelete()}
                      className="h-7 px-2 rounded-[var(--radius-sm)] bg-danger-subtle border border-danger/45 text-[11px] font-medium text-danger hover:bg-danger/25 cursor-pointer disabled:opacity-50"
                    >
                      {isDeletingEntry ? "…" : "Удалить"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteEntry(true)}
                    aria-label="Удалить запись"
                    title="Удалить запись"
                    className="w-7 h-7 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:border-danger/50 text-secondary hover:text-danger inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <DeleteIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                )
              )}

              <span aria-hidden="true" className="w-px h-4 bg-hairline mx-0.5 shrink-0" />

              <button
                type="button"
                onClick={() => requestDiscard(onClose)}
                aria-label="Закрыть Кодекс"
                className="w-7 h-7 rounded-[var(--radius-sm)] text-secondary hover:text-primary hover:bg-elevated inline-flex items-center justify-center cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>
          </header>

          {errorMsg && (
            <div
              role="alert"
              className="mx-5 mt-3 px-3 py-2 rounded-[var(--radius-sm)] border border-danger/35 bg-danger-subtle text-[12px] text-danger"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-5">
            <AnimatePresence mode="wait">
              {draft && (
                <motion.div
                  key={
                    isExistingLocationDossier
                      ? `loc-dossier:${draft.id}`
                      : isNpcPassportView
                        ? `npc-view:${draft.id}`
                        : `edit:${draft.id || "new"}:${draft.entryType}`
                  }
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -2 }}
                  transition={FADE_CRISP}
                  className="space-y-5"
                >
                  {draft.updatedByAi && draft.id && (
                    <div className="rounded-[var(--radius-md)] border border-accent/30 bg-accent-subtle px-3 py-2 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0 text-[12px] text-accent">
                        <AiGenerateIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
                        <span className="truncate">Карточка обновлена Архивариусом</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void acknowledgeAiUpdate(draft.id)}
                        className="h-6 px-2.5 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/40 hover:bg-accent/20 text-[11.5px] font-medium text-accent shrink-0 cursor-pointer transition-colors"
                      >
                        Подтвердить
                      </button>
                    </div>
                  )}
            {isExistingLocationDossier && dossier ? (
              /* LOCATION DOSSIER VIEW */
              <>
                <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <MapPinIcon className="w-4 h-4 text-accent" strokeWidth={1.6} />
                        <h3 className="text-[15px] font-medium text-primary">
                          {dossier.location.name}
                        </h3>
                        {locStatic?.region && (
                          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-[4px] border border-hairline bg-canvas text-secondary">
                            {resolveDisplayMacro(locStatic.region, dossier.location.name)}
                          </span>
                        )}
                        {locStatic?.atmosphere && (
                          <span className="text-[11px] px-1.5 py-0.5 rounded-[4px] border border-hairline bg-canvas text-secondary">
                            {resolveDisplayMacro(locStatic.atmosphere, dossier.location.name)}
                          </span>
                        )}
                      </div>
                      {locStatic?.description && (
                        <p className="text-[12.5px] text-primary/90 leading-relaxed">
                          {resolveDisplayMacro(locStatic.description, dossier.location.name)}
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
                          <span className="text-[10.5px] uppercase tracking-wider text-secondary block">
                            Текущая обстановка
                          </span>
                          <span className="text-primary">
                            {resolveDisplayMacro(locDynamic.currentCondition, dossier.location.name)}
                          </span>
                        </div>
                      )}
                      {locDynamic.latestEvents && (
                        <div>
                          <span className="text-[10.5px] uppercase tracking-wider text-secondary block">
                            Последние события
                          </span>
                          <span className="text-primary">
                            {resolveDisplayMacro(locDynamic.latestEvents, dossier.location.name)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Linked NPCs Grid */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="text-[11.5px] font-medium uppercase tracking-wider text-secondary">
                      Связанные NPC ({dossier.linkedNpcs.length})
                    </div>

                    {availableNpcsForLocation.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label="Выбрать NPC для привязки к локации"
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
                          <PlusIcon className="w-3 h-3 text-accent" />
                          <span>Привязать NPC</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {dossier.linkedNpcs.length === 0 ? (
                    <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed px-4 py-6 text-center text-[12.5px] text-secondary">
                      К этой локации пока не привязано ни одного NPC.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {dossier.linkedNpcs.map((item) => {
                        const dyn = asNpcDynamic(item.entry.dynamicState);
                        const tone = getToneMeta(
                          dyn.relationshipTone,
                          dyn.relationshipLabel
                            ? resolveDisplayMacro(dyn.relationshipLabel, item.entry.name)
                            : dyn.relationshipLabel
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

                              <div className="text-[11.5px] text-secondary truncate">
                                {resolveDisplayMacro(buildAppearanceLine(item.entry), item.entry.name)}
                              </div>

                              {dyn.relationshipNote && (
                                <div className="text-[12px] text-primary/90">
                                  <span className="text-secondary">Отношение: </span>
                                  {resolveDisplayMacro(dyn.relationshipNote, item.entry.name)}
                                </div>
                              )}

                              {encounterText && (
                                <div className="text-[11.5px] text-secondary bg-canvas border border-hairline rounded-[var(--radius-sm)] px-2.5 py-1.5">
                                  <span className="text-primary/80">
                                    Последняя встреча:{" "}
                                  </span>
                                  {resolveDisplayMacro(encounterText, item.entry.name)}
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
                                  className="text-secondary hover:text-accent cursor-pointer"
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
                    <div className="text-[11.5px] font-medium uppercase tracking-wider text-secondary">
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
                            <div className="text-[11px] text-secondary truncate">
                              {getCodexEntryTypeLabel(item.entry.entryType)}
                              {item.linkNote
                                ? ` · ${resolveDisplayMacro(item.linkNote, item.entry.name)}`
                                : ""}
                            </div>
                          </div>
                          <span className="text-[11px] text-secondary shrink-0">
                            →
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : isNpcPassportView && npcStatic && npcDynamic ? (
              <NpcPassportView
                entry={draft}
                npcStatic={npcStatic}
                npcDynamic={npcDynamic}
                entryLinks={entryLinks}
                entryById={entryById}
                onSelectEntry={(target) => selectExistingEntry(target, true)}
                onEnterEdit={() => setNpcMode("edit")}
                onUploadAvatar={handleDirectUploadAvatar}
                onClearAvatar={handleDirectClearAvatar}
                onToggleStatusPersistence={handleToggleStatusPersistence}
                onError={(msg) => setErrorMsg(msg)}
              />
            ) : (
              /* FULL PASSPORT / EDITOR VIEW */
              <>
                {draft.entryType === "npc" ? (
                  <div className="flex flex-col sm:flex-row gap-4 items-start">
                    {/* Left: NPC 3:4 avatar uploader */}
                    <div className="w-[120px] shrink-0">
                      <input
                        ref={editAvatarInputRef}
                        type="file"
                        accept={ACCEPT_AVATAR_IMAGE}
                        onChange={handleEditAvatarInputChange}
                        className="hidden"
                      />
                      {displayedEditAvatarUrl ? (
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDraggingAvatar(true);
                          }}
                          onDragLeave={() => setIsDraggingAvatar(false)}
                          onDrop={handleEditAvatarDrop}
                          className={[
                            "group relative aspect-[3/4] w-full rounded-lg overflow-hidden border bg-recessed transition-colors duration-150",
                            isDraggingAvatar
                              ? "border-accent"
                              : "border-hairline hover:border-accent/60",
                          ].join(" ")}
                        >
                          <button
                            type="button"
                            data-press="none"
                            onClick={() => editAvatarInputRef.current?.click()}
                            title="Изменить фото"
                            aria-label="Изменить фото NPC"
                            className="relative w-full h-full block active:scale-[0.97] transition-transform duration-150 cursor-pointer focus:outline-none"
                          >
                            <img
                              src={displayedEditAvatarUrl}
                              alt={draft.name || "Портрет NPC"}
                              draggable={false}
                              className="w-full h-full object-cover select-none"
                            />
                            <span
                              aria-hidden="true"
                              className="absolute inset-0 bg-black/50 opacity-0 can-hover:group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 flex items-center justify-center"
                            >
                              <EditIcon
                                className="w-5 h-5 text-white"
                                strokeWidth={1.7}
                              />
                            </span>
                            <span
                              aria-hidden="true"
                              className="hidden touch-ui:flex absolute bottom-1.5 right-1.5 w-6 h-6 rounded-md bg-canvas/85 border border-hairline text-primary items-center justify-center pointer-events-none"
                            >
                              <EditIcon className="w-3 h-3" strokeWidth={1.7} />
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleClearEditAvatar();
                            }}
                            title="Убрать фото"
                            aria-label="Убрать фото"
                            className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-md bg-canvas/85 border border-hairline text-secondary hover:text-danger hover:border-danger/50 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 touch-ui:opacity-100 transition-all duration-150 flex items-center justify-center cursor-pointer z-10"
                          >
                            <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-press="none"
                          onClick={() => editAvatarInputRef.current?.click()}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDraggingAvatar(true);
                          }}
                          onDragLeave={() => setIsDraggingAvatar(false)}
                          onDrop={handleEditAvatarDrop}
                          className={[
                            "group aspect-[3/4] w-full rounded-lg border border-dashed flex flex-col items-center justify-center p-2.5 text-center gap-1.5 active:scale-[0.97] transition-[colors,transform] duration-150 cursor-pointer focus:outline-none focus-visible:border-accent",
                            isDraggingAvatar
                              ? "border-accent bg-accent/10"
                              : "border-hairline hover:border-accent/60 bg-elevated/40",
                          ].join(" ")}
                        >
                          <ImagePlusIcon
                            className="w-6 h-6 text-secondary group-hover:text-accent transition-colors duration-150"
                            strokeWidth={1.5}
                          />
                          <div className="space-y-0.5 leading-tight">
                            <div className="text-[11.5px] font-medium text-primary">
                              Загрузить фото
                            </div>
                            <div className="text-[10px] text-secondary">
                              PNG, JPG, WEBP
                            </div>
                          </div>
                        </button>
                      )}
                    </div>

                    {/* Right: Name, Category, Aliases & Toggles */}
                    <div className="flex-1 min-w-0 w-full space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <label className="block space-y-1 md:col-span-2">
                          <span className="block text-[11px] text-secondary">
                            Имя NPC
                          </span>
                          <TextInput
                            value={draft.name}
                            onChange={(e) =>
                              setDraft({ ...draft, name: e.target.value })
                            }
                            placeholder="Имя NPC…"
                          />
                        </label>

                        <label className="block space-y-1">
                          <span className="block text-[11px] text-secondary">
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
                          <span className="block text-[11px] text-secondary">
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
                                : "bg-recessed border-hairline text-secondary hover:text-primary",
                            ].join(" ")}
                          >
                            <ShowIcon
                              className={[
                                "w-3.5 h-3.5 shrink-0 transition-colors duration-150",
                                draft.isActiveInScene
                                  ? "text-accent"
                                  : "text-secondary",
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
                                : "bg-recessed border-hairline text-secondary hover:text-primary",
                            ].join(" ")}
                          >
                            <PinIcon
                              className={[
                                "w-3.5 h-3.5 shrink-0 transition-colors duration-150",
                                draft.alwaysInclude
                                  ? "text-accent"
                                  : "text-secondary",
                              ].join(" ")}
                              strokeWidth={1.6}
                            />
                            <span className="hidden sm:inline">Закреплён</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="block space-y-1 md:col-span-2">
                    <span className="block text-[11px] text-secondary">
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
                    <span className="block text-[11px] text-secondary">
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
                    <span className="block text-[11px] text-secondary">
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
                          : "bg-recessed border-hairline text-secondary hover:text-primary",
                      ].join(" ")}
                    >
                      <ShowIcon
                        className={[
                          "w-3.5 h-3.5 shrink-0 transition-colors duration-150",
                          draft.isActiveInScene
                            ? "text-accent"
                            : "text-secondary",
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
                          : "bg-recessed border-hairline text-secondary hover:text-primary",
                      ].join(" ")}
                    >
                      <PinIcon
                        className={[
                          "w-3.5 h-3.5 shrink-0 transition-colors duration-150",
                          draft.alwaysInclude
                            ? "text-accent"
                            : "text-secondary",
                        ].join(" ")}
                        strokeWidth={1.6}
                      />
                      <span className="hidden sm:inline">Закреплён</span>
                    </button>
                  </div>
                </div>
                  </>
                )}

                {/* NPC Fields */}
                {draft.entryType === "npc" && npcStatic && npcDynamic && (
                  <>
                    <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-4 space-y-3">
                      <div className="text-[11.5px] font-medium uppercase tracking-wider text-secondary">
                        Статика · Паспорт NPC
                      </div>
                      {(() => {
                        const appearanceFields: [keyof NpcStaticTraits, string][] = [
                          ["role", "Роль / статус"],
                          ["gender", "Пол"],
                          ["age", "Возраст"],
                          ["height", "Рост"],
                          ["build", "Телосложение"],
                          ["hair", "Волосы"],
                          ["eyes", "Глаза"],
                          ["distinctiveFeatures", "Особые приметы"],
                          ["voiceAndManner", "Речь и манеры"],
                        ];
                        const filledAppearanceCount = appearanceFields.filter(
                          ([field]) => String(npcStatic[field] ?? "").trim().length > 0
                        ).length;
                        return (
                          <div className="rounded-[var(--radius-sm)] border border-hairline bg-canvas/50 overflow-hidden">
                            <button
                              type="button"
                              aria-expanded={isNpcAppearanceOpen}
                              onClick={() => setIsNpcAppearanceOpen((v) => !v)}
                              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-elevated/50 transition-colors cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5 min-w-0 text-[12px] font-medium text-primary">
                                <ChevronRightIcon
                                  className={[
                                    "w-3.5 h-3.5 text-secondary shrink-0 transition-transform duration-150",
                                    isNpcAppearanceOpen ? "rotate-90" : "",
                                  ].join(" ")}
                                  strokeWidth={1.7}
                                />
                                <span className="truncate">
                                  Внешность и паспортные данные
                                </span>
                              </span>
                              <span className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-recessed border border-hairline font-mono text-[10.5px] text-secondary tabular-nums shrink-0">
                                {filledAppearanceCount}/9
                              </span>
                            </button>
                            <AnimatePresence initial={false}>
                              {isNpcAppearanceOpen && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={SPRING_COLLAPSE}
                                  className="overflow-hidden"
                                >
                                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 px-3 pb-3 pt-2 border-t border-hairline">
                                    {appearanceFields.map(([field, label]) => (
                                      <label key={field} className="block space-y-1">
                                        <span className="block text-[11px] text-secondary">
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
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })()}

                      <label className="block space-y-1">
                        <span className="block text-[11px] text-secondary">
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
                      <div className="text-[11.5px] font-medium uppercase tracking-wider text-secondary">
                        Динамика · Текущее состояние
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        <label className="block space-y-1">
                          <span className="block text-[11px] text-secondary">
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
                          <span className="block text-[11px] text-secondary">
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
                          <span className="block text-[11px] text-secondary">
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
                            <span className="text-[11px] text-secondary">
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
                          <p className="text-[11px] text-secondary leading-snug">
                            {(npcDynamic.statusPersistence ?? "transient") ===
                            "anchored"
                              ? "Закреплённый — сохраняется между сценами, пока вы не измените его вручную."
                              : "Моментный — автоматически сбрасывается при смене сцены."}
                          </p>
                          {(npcDynamic.statusPersistence ?? "transient") ===
                            "transient" &&
                            npcDynamic.statusStale &&
                            (npcDynamic.status ?? "").trim() && (
                              <div className="flex items-center justify-between gap-2 text-[11.5px] text-secondary">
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
                          <span className="block text-[11px] text-secondary">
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
                        <span className="block text-[11px] text-secondary">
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
                        <span className="block text-[11px] text-secondary">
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
                        <div className="text-[11.5px] font-medium uppercase tracking-wider text-secondary">
                          Журнал встреч ({encounterLogs.length})
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                          <select
                            aria-label="Локация встречи"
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
                            aria-label="Тон встречи"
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
                                        <span className="text-[11px] font-mono text-secondary">
                                          @ {locName}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-primary">
                                      {resolveDisplayMacro(log.outcome, draft?.name)}
                                    </div>
                                  </div>
                                  {confirmDeleteEncounterId === log.id ? (
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmDeleteEncounterId(null)
                                        }
                                        className="h-6 px-1.5 rounded-[var(--radius-sm)] border border-hairline text-[11px] text-secondary hover:text-primary cursor-pointer"
                                      >
                                        Отмена
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleRemoveEncounter(log.id)
                                        }
                                        className="h-6 px-1.5 rounded-[var(--radius-sm)] bg-danger-subtle border border-danger/45 text-[11px] font-medium text-danger hover:bg-danger/25 cursor-pointer"
                                      >
                                        Удалить
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      aria-label="Удалить запись о встрече"
                                      title="Удалить запись о встрече"
                                      onClick={() =>
                                        setConfirmDeleteEncounterId(log.id)
                                      }
                                      className="text-secondary hover:text-danger transition-colors cursor-pointer shrink-0"
                                    >
                                      <DeleteIcon className="w-3.5 h-3.5" />
                                    </button>
                                  )}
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
                    <div className="text-[11.5px] font-medium uppercase tracking-wider text-secondary">
                      Паспорт локации
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <label className="block space-y-1">
                        <span className="block text-[11px] text-secondary">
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
                        <span className="block text-[11px] text-secondary">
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
                      <span className="block text-[11px] text-secondary">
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
                      <span className="block text-[11px] text-secondary">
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
                        <span className="block text-[11px] text-secondary">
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
                        <span className="block text-[11px] text-secondary">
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
                      <div className="text-[11.5px] font-medium uppercase tracking-wider text-secondary">
                        Описание и факты
                      </div>
                      <label className="block space-y-1">
                        <span className="block text-[11px] text-secondary">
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
                        <span className="block text-[11px] text-secondary">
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
                        <span className="block text-[11px] text-secondary">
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
                    <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-secondary">
                      <LinkIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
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
                                <span className="text-secondary text-[11px]">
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
                                  <span className="text-secondary truncate">
                                    · {resolveDisplayMacro(l.note, other?.name ?? draft?.name)}
                                  </span>
                                )}
                              </div>
                              {confirmDeleteLinkId === l.id ? (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteLinkId(null)}
                                    className="h-6 px-1.5 rounded-[var(--radius-sm)] border border-hairline text-[11px] text-secondary hover:text-primary cursor-pointer"
                                  >
                                    Отмена
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleUnlink(l.id)}
                                    className="h-6 px-1.5 rounded-[var(--radius-sm)] bg-danger-subtle border border-danger/45 text-[11px] font-medium text-danger hover:bg-danger/25 cursor-pointer"
                                  >
                                    Удалить
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  aria-label="Удалить связь"
                                  title="Удалить связь"
                                  onClick={() => setConfirmDeleteLinkId(l.id)}
                                  className="text-secondary hover:text-danger transition-colors cursor-pointer shrink-0"
                                >
                                  <DeleteIcon className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {availableLinkTargets.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                        <select
                          aria-label="Тип связи"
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
                          aria-label="Связанная запись Кодекса"
                          value={linkTargetId}
                          onChange={(e) => setLinkTargetId(e.target.value)}
                          className="h-8 px-2 rounded-[var(--radius-sm)] bg-canvas border border-hairline text-[12px] text-primary focus:outline-none"
                        >
                          <option value="">Связать с…</option>
                          {availableLinkTargets.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({getCodexEntryTypeLabel(t.entryType)})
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
                    <ShieldAlertIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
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
            )}
                </motion.div>
              )}
            </AnimatePresence>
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

      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {isDiscardDialogOpen && (
                <motion.div
                  key="codex-discard-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={FADE_CRISP}
                  className="fixed inset-0 z-[90] bg-black/75 flex items-center justify-center p-4"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (e.target === e.currentTarget) {
                      setPendingDiscardAction(null);
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <motion.div
                    ref={discardDialogRef}
                    tabIndex={-1}
                    key="codex-discard-card"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Несохранённые изменения"
                    initial={{ opacity: 0, scale: 0.96, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97, y: 4 }}
                    transition={SPRING_POP}
                    className="w-[440px] max-w-[92vw] rounded-[10px] bg-canvas border border-hairline p-5 space-y-4"
                  >
                    <div className="space-y-1.5">
                      <h3 className="text-[14px] font-medium text-primary leading-snug">
                        Несохранённые изменения
                      </h3>
                      <p className="text-[12.5px] text-secondary leading-relaxed">
                        В записи есть несохранённые правки. Если продолжить, они
                        будут потеряны.
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        ref={stayEditingBtnRef}
                        type="button"
                        onClick={() => setPendingDiscardAction(null)}
                        className="h-8 px-3 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated text-[12px] font-medium text-primary cursor-pointer"
                      >
                        Остаться
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const action = pendingDiscardAction;
                          setPendingDiscardAction(null);
                          action?.();
                        }}
                        className="h-8 px-3 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-subtle hover:bg-danger/25 text-[12px] font-medium text-danger cursor-pointer"
                      >
                        Сбросить
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => {
                          const action = pendingDiscardAction;
                          void handleSave().then((ok) => {
                            if (ok) {
                              setPendingDiscardAction(null);
                              action?.();
                            } else {
                              setPendingDiscardAction(null);
                            }
                          });
                        }}
                        className="h-8 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-on-accent text-[12px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Сохранить
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )
        : null}
    </>
  );
}
