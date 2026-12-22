import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  applyAiImportPlan,
  type AiImportApplySummary,
} from "../lib/aiImportService";
import type { AiImportPlan } from "../lib/aiJsonParser";
import {
  FALLBACK_CHARACTERS,
  FALLBACK_CHATS,
  FALLBACK_MESSAGES,
  FALLBACK_PERSONAS,
} from "../data/mock";
import { exportTextFile } from "../lib/fileExport";
import {
  acknowledgeAiUpdate as ipcAcknowledgeAiUpdate,
  addEncounterLog as ipcAddEncounterLog,
  addMessage as ipcAddMessage,
  addStoryManualFragment as ipcAddStoryManualFragment,
  applyArchivistPatch as ipcApplyArchivistPatch,
  cancelGeneration as ipcCancelGeneration,
  continueSceneGeneration as ipcContinueSceneGeneration,
  createChat as ipcCreateChat,
  createCodexLink as ipcCreateCodexLink,
  createGmCampaign as ipcCreateGmCampaign,
  createScene as ipcCreateScene,
  createStory as ipcCreateStory,
  deleteCharacter as ipcDeleteCharacter,
  deleteChat as ipcDeleteChat,
  deleteCodexEntry as ipcDeleteCodexEntry,
  deleteCodexLink as ipcDeleteCodexLink,
  deleteEncounterLog as ipcDeleteEncounterLog,
  deleteMessage as ipcDeleteMessage,
  deletePersona as ipcDeletePersona,
  deleteScene as ipcDeleteScene,
  deleteStorySpan as ipcDeleteStorySpan,
  exportChatBundle as ipcExportChatBundle,
  generateReply as ipcGenerateReply,
  generateReplySuggestions as ipcGenerateReplySuggestions,
  getChatMessages as ipcGetChatMessages,
  getLocationDossier as ipcGetLocationDossier,
  getStoryDocument as ipcGetStoryDocument,
  importCharacterCard as ipcImportCharacterCard,
  importChatBundle as ipcImportChatBundle,
  isTauriRuntime,
  listArchivistPatches as ipcListArchivistPatches,
  listCharacters as ipcListCharacters,
  listChats as ipcListChats,
  listCodexEntries as ipcListCodexEntries,
  listEncounterLogs as ipcListEncounterLogs,
  listEntryLinks as ipcListEntryLinks,
  listPersonas as ipcListPersonas,
  listScenes as ipcListScenes,
  mergeSceneWithPrevious as ipcMergeSceneWithPrevious,
  previewContext as ipcPreviewContext,
  rejectArchivistPatch as ipcRejectArchivistPatch,
  renameChat as ipcRenameChat,
  runArchivist as ipcRunArchivist,
  saveStoryChapterDoc as ipcSaveStoryChapterDoc,
  setChatPersona as ipcSetChatPersona,
  setDefaultPersona as ipcSetDefaultPersona,
  setMessageContextFlag as ipcSetMessageContextFlag,
  summarizeScene as ipcSummarizeScene,
  switchMessageSwipe as ipcSwitchMessageSwipe,
  switchStorySpanSwipe as ipcSwitchStorySpanSwipe,
  toggleEntryActiveInScene as ipcToggleEntryActiveInScene,
  togglePinChat as ipcTogglePinChat,
  transformStorySpan as ipcTransformStorySpan,
  updateGmConfig as ipcUpdateGmConfig,
  updateGmScratchpad as ipcUpdateGmScratchpad,
  updateMessageContent as ipcUpdateMessageContent,
  updateScene as ipcUpdateScene,
  updateStoryConfig as ipcUpdateStoryConfig,
  updateWorldState as ipcUpdateWorldState,
  upsertCharacter as ipcUpsertCharacter,
  upsertCodexEntry as ipcUpsertCodexEntry,
  upsertPersona as ipcUpsertPersona,
  upsertStorySpan as ipcUpsertStorySpan,
} from "../lib/tauriApi";
import {
  createDefaultStoryConfig,
  createDefaultWorldState,
  type ActiveStreamState,
  type ApplyPatchResult,
  type ArchivistPatchPayload,
  type ArchivistPatchRecord,
  type ArchivistScope,
  type Character,
  type ChatMode,
  type ChatSummary,
  type CodexEntry,
  type CodexLink,
  type ContextPreview,
  type EncounterLog,
  type GenerateMode,
  type GmConfig,
  type LocationDossier,
  type Message,
  type MessageContextFlag,
  type NarrativePerson,
  type NarrativeTense,
  type Persona,
  type PersonaInput,
  type RelationshipTone,
  type ReplySuggestion,
  type Scene,
  type SceneContextMode,
  type ScenePovMode,
  type StoryAiSpan,
  type StoryConfig,
  type StoryTurnMode,
  type WorldState,
} from "../types";
import { useSettings } from "./SettingsContext";

interface SendMessageOptions {
  contextFlag?: MessageContextFlag;
  oocTtl?: number | null;
  storyTurnMode?: StoryTurnMode;
}

export interface ChatContextValue {
  characters: Character[];
  personas: Persona[];
  defaultPersona: Persona | null;
  activePersona: Persona | null;
  activePersonaName: string;
  resolveChatPersonaName: (chat: ChatSummary | null | undefined) => string;
  chats: ChatSummary[];
  activeChatId: string | null;
  recentlyCreatedChatId: string | null;
  activeChat: ChatSummary | null;
  activeCharacter: Character | null;
  scenes: Scene[];
  storySpans: StoryAiSpan[];
  codexEntries: CodexEntry[];
  worldState: WorldState;
  gmScratchpad: string;
  contextPreview: ContextPreview | null;
  isLoadingPreview: boolean;
  isArchivingByChatId: Record<string, boolean>;
  isArchivingActiveChat: boolean;
  summarizingSceneIds: Record<string, boolean>;
  pendingPatches: ArchivistPatchRecord[];
  pendingPatchesCount: number;
  archivistError: string | null;
  clearArchivistError: () => void;
  messages: Message[];
  searchQuery: string;
  isLoading: boolean;
  streamsByChat: Record<string, ActiveStreamState>;
  isGenerating: boolean;
  streamingMessageId: string | null;
  newlyAddedMessageId: string | null;
  isStreamingReasoning: boolean;
  isStreamingGmSecret: boolean;
  generationError: string | null;
  error: string | null;
  setSearchQuery: (query: string) => void;
  clearGenerationError: () => void;
  retryLastGeneration: () => Promise<void>;
  selectChat: (chatId: string) => Promise<void>;
  clearActiveChat: () => void;
  createChat: (
    characterId?: string | null,
    title?: string | null
  ) => Promise<void>;
  createGmCampaign: (
    title: string,
    gmConfig: GmConfig,
    openingMessage?: string | null,
    firstSceneTitle?: string | null
  ) => Promise<string>;
  createStory: (
    title: string,
    storyConfig: StoryConfig,
    openingPassage?: string | null,
    firstChapterTitle?: string | null
  ) => Promise<string>;
  importStoryAsNew: (
    title: string,
    chapters: Array<{
      title: string;
      documentJson: string;
      documentText: string;
    }>,
    storyConfig?: StoryConfig
  ) => Promise<string>;
  appendChaptersToActiveStory: (
    chapters: Array<{
      title: string;
      documentJson: string;
      documentText: string;
    }>
  ) => Promise<Scene[]>;
  updateStoryConfig: (chatId: string, storyConfig: StoryConfig) => Promise<void>;
  addStoryManualFragment: (
    content: string,
    sceneId?: string | null
  ) => Promise<void>;
  saveStoryChapterDoc: (
    sceneId: string,
    documentJson: string,
    documentText: string
  ) => Promise<Scene | null>;
  upsertStorySpan: (params: {
    sceneId: string;
    spanId?: string | null;
    beatText: string;
    turnMode?: StoryTurnMode | string | null;
    swipes: string[];
    activeSwipe?: number | null;
    model?: string | null;
  }) => Promise<StoryAiSpan | null>;
  switchStorySpanSwipe: (
    spanId: string,
    swipeIndex: number
  ) => Promise<StoryAiSpan | null>;
  deleteStorySpan: (spanId: string) => Promise<void>;
  transformStorySpan: (
    params: {
      sceneId: string;
      spanId?: string | null;
      turnMode: StoryTurnMode;
      beatText: string;
      prefixText: string;
      suffixText: string;
    },
    callbacks?: {
      onDelta?: (accumulatedText: string, isThinking: boolean) => void;
    }
  ) => Promise<StoryAiSpan | null>;
  applyAiImport: (
    chatId: string,
    plan: AiImportPlan,
    existingEntries?: CodexEntry[]
  ) => Promise<AiImportApplySummary>;
  updateGmConfig: (chatId: string, gmConfig: GmConfig) => Promise<void>;
  createScene: (
    title: string,
    closePrevious?: boolean,
    autoSummarizeOverride?: boolean
  ) => Promise<void>;
  updateScene: (
    sceneId: string,
    patch: {
      title?: string;
      contextMode?: SceneContextMode;
      summary?: string;
      isClosed?: boolean;
      povMode?: ScenePovMode | "inherit" | "";
      povEntryId?: string | "";
      narrativePerson?: NarrativePerson | "inherit" | "";
      narrativeTense?: NarrativeTense | "inherit" | "";
    }
  ) => Promise<void>;
  deleteScene: (sceneId: string) => Promise<void>;
  mergeSceneWithPrevious: (sceneId: string) => Promise<void>;
  renameChat: (chatId: string, title: string) => Promise<void>;
  togglePinChat: (chatId: string, pinned: boolean) => Promise<void>;
  deleteChat: (chatId: string) => Promise<void>;
  sendMessage: (
    content: string,
    options?: SendMessageOptions
  ) => Promise<void>;
  setMessageContextFlag: (
    messageId: string,
    contextFlag: MessageContextFlag,
    oocTtl?: number | null
  ) => Promise<void>;
  generateReply: (mode?: GenerateMode) => Promise<void>;
  requestReplySuggestions: (
    draftHint?: string | null
  ) => Promise<ReplySuggestion[]>;
  stopGeneration: () => Promise<void>;
  editMessage: (messageId: string, content: string) => Promise<void>;
  removeMessage: (messageId: string, cascadeAfter?: boolean) => Promise<void>;
  switchSwipe: (messageId: string, swipeIndex: number) => Promise<void>;
  saveCharacter: (character: Character) => Promise<Character>;
  removeCharacter: (id: string) => Promise<void>;
  importCard: (file: File) => Promise<Character>;
  refreshPersonas: () => Promise<Persona[]>;
  savePersona: (persona: PersonaInput) => Promise<Persona>;
  removePersona: (id: string) => Promise<void>;
  setDefaultPersona: (id: string) => Promise<void>;
  setChatPersona: (chatId: string, personaId: string) => Promise<void>;
  refreshChats: () => Promise<void>;
  refreshContextPreview: () => Promise<ContextPreview | null>;
  updateWorldState: (next: WorldState) => Promise<void>;
  updateGmScratchpad: (scratchpad: string) => Promise<void>;
  refreshCodexEntries: () => Promise<void>;
  saveCodexEntry: (entry: CodexEntry) => Promise<CodexEntry>;
  removeCodexEntry: (entryId: string) => Promise<void>;
  toggleEntryActiveInScene: (
    entryId: string,
    isActive: boolean
  ) => Promise<CodexEntry>;
  acknowledgeAiUpdate: (entryId: string) => Promise<CodexEntry>;
  getLocationDossier: (locationId: string) => Promise<LocationDossier>;
  createCodexLink: (
    sourceId: string,
    targetId: string,
    relationType: string,
    note?: string
  ) => Promise<CodexLink>;
  removeCodexLink: (linkId: string) => Promise<void>;
  listEntryLinks: (entryId: string) => Promise<CodexLink[]>;
  addEncounterLog: (params: {
    entryId: string;
    locationId?: string | null;
    sceneId?: string | null;
    outcome: string;
    tone: string;
  }) => Promise<EncounterLog>;
  listEncounterLogs: (entryId: string) => Promise<EncounterLog[]>;
  removeEncounterLog: (logId: string) => Promise<void>;
  runArchivist: (
    scope?: ArchivistScope,
    targetChatIdOverride?: string
  ) => Promise<ArchivistPatchRecord | null>;
  summarizeSceneAction: (
    sceneId: string,
    targetChatIdOverride?: string
  ) => Promise<Scene | null>;
  refreshPendingPatches: (chatIdOverride?: string) => Promise<void>;
  applyArchivistPatchAction: (
    patchId: string,
    curatedPayload: ArchivistPatchPayload
  ) => Promise<ApplyPatchResult | null>;
  rejectArchivistPatchAction: (patchId: string) => Promise<void>;
  exportChat: (chatId: string) => Promise<void>;
  importChatFromFile: (file: File) => Promise<void>;
}

export const ChatContext = createContext<ChatContextValue | null>(null);

function stripPreview(text: string): string {
  return text.replace(/\*/g, "").replace(/\s+/g, " ").trim();
}

function getActiveSceneId(sceneList: Scene[]): string | null {
  const open = sceneList.filter((s) => !s.isClosed);
  if (open.length > 0) {
    return open[open.length - 1].id;
  }
  return sceneList.length > 0 ? sceneList[sceneList.length - 1].id : null;
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const isTauri = isTauriRuntime();
  const { settings } = useSettings();

  const [characters, setCharacters] = useState<Character[]>(() =>
    isTauri ? [] : FALLBACK_CHARACTERS
  );
  const [personas, setPersonas] = useState<Persona[]>(() =>
    isTauri ? [] : FALLBACK_PERSONAS
  );
  const [chats, setChats] = useState<ChatSummary[]>(() =>
    isTauri ? [] : FALLBACK_CHATS
  );
  const [activeChatId, setActiveChatId] = useState<string | null>(() =>
    isTauri ? null : (FALLBACK_CHATS[0]?.id ?? null)
  );
  const activeChatIdRef = useRef<string | null>(activeChatId);
  activeChatIdRef.current = activeChatId;

  const [recentlyCreatedChatId, setRecentlyCreatedChatId] = useState<
    string | null
  >(null);
  const recentChatTimerRef = useRef<number | null>(null);

  const markChatRecentlyCreated = useCallback((chatId: string) => {
    if (recentChatTimerRef.current !== null) {
      window.clearTimeout(recentChatTimerRef.current);
    }
    setRecentlyCreatedChatId(chatId);
    recentChatTimerRef.current = window.setTimeout(() => {
      setRecentlyCreatedChatId((prev) => (prev === chatId ? null : prev));
      recentChatTimerRef.current = null;
    }, 350);
  }, []);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [storySpans, setStorySpans] = useState<StoryAiSpan[]>([]);
  const [codexEntries, setCodexEntries] = useState<CodexEntry[]>([]);
  const [contextPreviewByChat, setContextPreviewByChat] = useState<
    Record<string, ContextPreview | undefined>
  >({});
  const [loadingPreviewByChat, setLoadingPreviewByChat] = useState<
    Record<string, boolean>
  >({});
  const [isArchivingByChatId, setIsArchivingByChatId] = useState<
    Record<string, boolean>
  >({});
  const [summarizingSceneIds, setSummarizingSceneIds] = useState<
    Record<string, boolean>
  >({});
  const [pendingPatches, setPendingPatches] = useState<ArchivistPatchRecord[]>(
    []
  );
  const [archivistError, setArchivistError] = useState<string | null>(null);
  const [rawMessages, setRawMessages] = useState<Message[]>(() =>
    isTauri ? [] : (FALLBACK_MESSAGES[FALLBACK_CHATS[0]?.id ?? ""] ?? [])
  );
  const rawMessagesRef = useRef<Message[]>(rawMessages);
  rawMessagesRef.current = rawMessages;
  const messagesCacheRef = useRef<Record<string, Message[]>>(
    isTauri ? {} : { ...FALLBACK_MESSAGES }
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState<boolean>(isTauri);
  const [streamsByChat, setStreamsByChat] = useState<
    Record<string, ActiveStreamState>
  >({});
  const streamsByChatRef = useRef<Record<string, ActiveStreamState>>(
    streamsByChat
  );
  streamsByChatRef.current = streamsByChat;

  const [newlyAddedMessageId, setNewlyAddedMessageId] = useState<string | null>(
    null
  );
  const recentMsgTimerRef = useRef<number | null>(null);

  const markMessageNewlyAdded = useCallback((messageId: string) => {
    if (recentMsgTimerRef.current !== null) {
      window.clearTimeout(recentMsgTimerRef.current);
    }
    setNewlyAddedMessageId(messageId);
    recentMsgTimerRef.current = window.setTimeout(() => {
      setNewlyAddedMessageId((prev) => (prev === messageId ? null : prev));
      recentMsgTimerRef.current = null;
    }, 650);
  }, []);
  const [generationErrorByChat, setGenerationErrorByChat] = useState<
    Record<string, string | null>
  >({});
  const [error, setError] = useState<string | null>(null);

  const lastGenParamsByChatRef = useRef<
    Record<string, { chatId: string; mode: GenerateMode }>
  >({});
  const sceneMergeEpochRef = useRef<Record<string, number>>({});

  const fallbackMessagesRef = useRef<Record<string, Message[]>>({
    ...FALLBACK_MESSAGES,
  });
  const fallbackChatsRef = useRef<ChatSummary[]>([...FALLBACK_CHATS]);
  const fallbackScenesRef = useRef<Record<string, Scene[]>>({});
  const fallbackStorySpansRef = useRef<Record<string, StoryAiSpan[]>>({});
  const fallbackCodexRef = useRef<Record<string, CodexEntry[]>>({});
  const fallbackLinksRef = useRef<Record<string, CodexLink[]>>({});
  const fallbackEncountersRef = useRef<Record<string, EncounterLog[]>>({});

  const updateRawMessagesForChat = useCallback(
    (
      targetChatId: string,
      updater: Message[] | ((prev: Message[]) => Message[])
    ) => {
      const prevList =
        messagesCacheRef.current[targetChatId] ??
        (activeChatIdRef.current === targetChatId ? rawMessagesRef.current : []);
      const nextList =
        typeof updater === "function" ? updater(prevList) : updater;
      messagesCacheRef.current[targetChatId] = nextList;
      if (activeChatIdRef.current === targetChatId) {
        setRawMessages(nextList);
      }
    },
    []
  );

  const loadChatDetails = useCallback(
    async (chatId: string | null, modeHint?: ChatMode) => {
      setNewlyAddedMessageId(null);
      if (!chatId) {
        setRawMessages([]);
        setScenes([]);
        setStorySpans([]);
        setCodexEntries([]);
        setPendingPatches([]);
        return;
      }

      if (!isTauri) {
        const list = fallbackMessagesRef.current[chatId] ?? [];
        messagesCacheRef.current[chatId] = list;
        if (activeChatIdRef.current !== chatId) return;
        setRawMessages(list);
        setScenes(fallbackScenesRef.current[chatId] ?? []);
        setStorySpans(fallbackStorySpansRef.current[chatId] ?? []);
        setCodexEntries(fallbackCodexRef.current[chatId] ?? []);
        setPendingPatches([]);
        return;
      }

      try {
        const isStory = modeHint === "story";
        const hasCodexAndScenes = modeHint === "gm" || isStory;
        const shouldLoadPatches = modeHint === "gm";
        const [loadedMsgs, loadedStoryDoc, loadedGmScenes, loadedCodex, loadedPatches] =
          await Promise.all([
            isStory ? Promise.resolve([]) : ipcGetChatMessages(chatId),
            isStory ? ipcGetStoryDocument(chatId) : Promise.resolve(null),
            modeHint === "gm" ? ipcListScenes(chatId) : Promise.resolve([]),
            hasCodexAndScenes
              ? ipcListCodexEntries(chatId)
              : Promise.resolve([]),
            shouldLoadPatches
              ? ipcListArchivistPatches(chatId, "pending")
              : Promise.resolve([]),
          ]);
        messagesCacheRef.current[chatId] = loadedMsgs;
        if (activeChatIdRef.current !== chatId) return;
        setRawMessages(loadedMsgs);
        setScenes(isStory ? (loadedStoryDoc?.scenes ?? []) : loadedGmScenes);
        setStorySpans(isStory ? (loadedStoryDoc?.spans ?? []) : []);
        setCodexEntries(loadedCodex);
        setPendingPatches(loadedPatches);
      } catch (err) {
        if (activeChatIdRef.current === chatId) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    },
    [isTauri]
  );

  // Initial load in Tauri mode
  useEffect(() => {
    if (!isTauri) return;
    let mounted = true;

    async function bootstrap() {
      setIsLoading(true);
      setError(null);
      try {
        const [loadedChars, loadedChats, loadedPersonas] = await Promise.all([
          ipcListCharacters(),
          ipcListChats(),
          ipcListPersonas(),
        ]);
        if (!mounted) return;
        setCharacters(loadedChars);
        setChats(loadedChats);
        setPersonas(loadedPersonas);

        const initialChat = loadedChats[0] ?? null;
        activeChatIdRef.current = initialChat?.id ?? null;
        setActiveChatId(initialChat?.id ?? null);
        if (initialChat) {
          const isStory = initialChat.mode === "story";
          const hasCodexAndScenes = initialChat.mode === "gm" || isStory;
          const isGm = initialChat.mode === "gm";
          const [
            initialMessages,
            initialStoryDoc,
            initialGmScenes,
            initialCodex,
            initialPatches,
          ] = await Promise.all([
            isStory ? Promise.resolve([]) : ipcGetChatMessages(initialChat.id),
            isStory ? ipcGetStoryDocument(initialChat.id) : Promise.resolve(null),
            isGm ? ipcListScenes(initialChat.id) : Promise.resolve([]),
            hasCodexAndScenes
              ? ipcListCodexEntries(initialChat.id)
              : Promise.resolve([]),
            isGm
              ? ipcListArchivistPatches(initialChat.id, "pending")
              : Promise.resolve([]),
          ]);
          if (!mounted) return;
          messagesCacheRef.current[initialChat.id] = initialMessages;
          if (activeChatIdRef.current === initialChat.id) {
            setRawMessages(initialMessages);
            setScenes(
              isStory ? (initialStoryDoc?.scenes ?? []) : initialGmScenes
            );
            setStorySpans(isStory ? (initialStoryDoc?.spans ?? []) : []);
            setCodexEntries(initialCodex);
            setPendingPatches(initialPatches);
          }
        } else {
          setRawMessages([]);
          setScenes([]);
          setStorySpans([]);
          setCodexEntries([]);
          setPendingPatches([]);
        }
      } catch (err) {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    void bootstrap();
    return () => {
      mounted = false;
    };
  }, [isTauri]);

  const refreshChats = useCallback(
    async (overrideSearch?: string) => {
      const q = overrideSearch ?? searchQuery;
      if (!isTauri) {
        const needle = q.trim().toLowerCase();
        if (!needle) {
          setChats([...fallbackChatsRef.current]);
          return;
        }
        setChats(
          fallbackChatsRef.current.filter((c) => {
            const msgs = fallbackMessagesRef.current[c.id] ?? [];
            return (
              c.title.toLowerCase().includes(needle) ||
              (c.characterName ?? "").toLowerCase().includes(needle) ||
              msgs.some((m) =>
                (m.swipes[m.activeSwipe] ?? "").toLowerCase().includes(needle)
              )
            );
          })
        );
        return;
      }

      try {
        const nextChats = await ipcListChats(q);
        setChats(nextChats);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [isTauri, searchQuery]
  );

  // Live search effect
  const searchMountedRef = useRef(false);
  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return;
    }

    const timer = window.setTimeout(() => {
      void refreshChats(searchQuery);
    }, 120);

    return () => window.clearTimeout(timer);
  }, [searchQuery, refreshChats]);

  const selectChat = useCallback(
    async (chatId: string) => {
      activeChatIdRef.current = chatId;
      setActiveChatId(chatId);
      setNewlyAddedMessageId(null);
      setGenerationErrorByChat((prev) =>
        prev[chatId] ? { ...prev, [chatId]: null } : prev
      );
      setRawMessages(messagesCacheRef.current[chatId] ?? []);
      setScenes([]);
      setStorySpans([]);
      setCodexEntries([]);
      setPendingPatches([]);
      const target = chats.find((c) => c.id === chatId);
      await loadChatDetails(chatId, target?.mode);
    },
    [chats, loadChatDetails]
  );

  const clearActiveChat = useCallback(() => {
    activeChatIdRef.current = null;
    setActiveChatId(null);
    setNewlyAddedMessageId(null);
    setRawMessages([]);
    setScenes([]);
    setStorySpans([]);
    setCodexEntries([]);
    setPendingPatches([]);
  }, []);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [chats, activeChatId]
  );

  const defaultPersona = useMemo(
    () => personas.find((p) => p.isDefault) ?? personas[0] ?? null,
    [personas]
  );

  const activePersona = useMemo(() => {
    if (activeChat?.personaId) {
      const bound = personas.find((p) => p.id === activeChat.personaId);
      if (bound) return bound;
    }
    return defaultPersona;
  }, [activeChat?.personaId, personas, defaultPersona]);

  const activePersonaName = useMemo(() => {
    const candidate = activePersona?.name?.trim();
    if (candidate) return candidate;
    const legacy = settings.prompts.persona.name?.trim();
    return legacy || "Вы";
  }, [activePersona?.name, settings.prompts.persona.name]);

  const resolveChatPersonaName = useCallback(
    (chat: ChatSummary | null | undefined): string => {
      if (chat?.personaId) {
        const bound = personas.find((p) => p.id === chat.personaId);
        if (bound?.name?.trim()) return bound.name.trim();
      }
      if (defaultPersona?.name?.trim()) return defaultPersona.name.trim();
      const legacy = settings.prompts.persona.name?.trim();
      return legacy || "Вы";
    },
    [personas, defaultPersona, settings.prompts.persona.name]
  );

  const refreshPersonas = useCallback(async (): Promise<Persona[]> => {
    if (!isTauri) {
      return personas;
    }
    const loaded = await ipcListPersonas();
    setPersonas(loaded);
    return loaded;
  }, [isTauri, personas]);

  const savePersona = useCallback(
    async (input: PersonaInput): Promise<Persona> => {
      if (!isTauri) {
        const now = new Date().toISOString();
        const existing = input.id
          ? personas.find((p) => p.id === input.id) ?? null
          : null;
        const id =
          existing?.id ??
          `persona-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const nextDefault =
          personas.length === 0
            ? true
            : (input.isDefault ?? existing?.isDefault ?? false);
        const saved: Persona = {
          id,
          name: input.name.trim(),
          description: input.description.trim(),
          privateNote: input.privateNote.trim(),
          avatarPath: input.avatarPath ?? null,
          isDefault: nextDefault,
          lastUsedAt: existing?.lastUsedAt ?? now,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        setPersonas((prev) => {
          const base = existing
            ? prev.map((p) => (p.id === id ? saved : p))
            : [saved, ...prev];
          const normalized = nextDefault
            ? base.map((p) => ({ ...p, isDefault: p.id === id }))
            : base;
          if (!normalized.some((p) => p.isDefault) && normalized.length > 0) {
            normalized[0] = { ...normalized[0], isDefault: true };
          }
          return [...normalized].sort((a, b) =>
            b.lastUsedAt.localeCompare(a.lastUsedAt)
          );
        });
        return saved;
      }

      const saved = await ipcUpsertPersona(input);
      const refreshed = await ipcListPersonas();
      setPersonas(refreshed);
      return saved;
    },
    [isTauri, personas]
  );

  const removePersona = useCallback(
    async (id: string) => {
      if (!isTauri) {
        if (personas.length <= 1) {
          throw new Error(
            "Нельзя удалить единственную персону — в приложении должна оставаться хотя бы одна."
          );
        }
        const target = personas.find((p) => p.id === id);
        const remaining = personas.filter((p) => p.id !== id);
        if (target?.isDefault && remaining.length > 0) {
          remaining[0] = { ...remaining[0], isDefault: true };
        }
        const fallbackId =
          remaining.find((p) => p.isDefault)?.id ?? remaining[0]?.id ?? null;
        setPersonas(remaining);
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.personaId === id ? { ...c, personaId: fallbackId } : c
        );
        setChats((prev) =>
          prev.map((c) =>
            c.personaId === id ? { ...c, personaId: fallbackId } : c
          )
        );
        return;
      }

      const remaining = await ipcDeletePersona(id);
      setPersonas(remaining);
      const nextChats = await ipcListChats(searchQuery);
      setChats(nextChats);
    },
    [isTauri, personas, searchQuery]
  );

  const setDefaultPersona = useCallback(
    async (id: string) => {
      if (!isTauri) {
        const now = new Date().toISOString();
        setPersonas((prev) =>
          prev
            .map((p) =>
              p.id === id
                ? { ...p, isDefault: true, lastUsedAt: now, updatedAt: now }
                : { ...p, isDefault: false }
            )
            .sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt))
        );
        return;
      }

      const updated = await ipcSetDefaultPersona(id);
      setPersonas(updated);
    },
    [isTauri]
  );

  const setChatPersona = useCallback(
    async (chatId: string, personaId: string) => {
      if (!isTauri) {
        const now = new Date().toISOString();
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === chatId ? { ...c, personaId } : c
        );
        setChats((prev) =>
          prev.map((c) => (c.id === chatId ? { ...c, personaId } : c))
        );
        setPersonas((prev) =>
          prev
            .map((p) => (p.id === personaId ? { ...p, lastUsedAt: now } : p))
            .sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt))
        );
        return;
      }

      const updatedPersonas = await ipcSetChatPersona(chatId, personaId);
      setPersonas(updatedPersonas);
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, personaId } : c))
      );
    },
    [isTauri]
  );

  const activeStream = useMemo(
    () => (activeChatId ? (streamsByChat[activeChatId] ?? null) : null),
    [activeChatId, streamsByChat]
  );

  const isGenerating = Boolean(activeStream?.isGenerating);
  const streamingMessageId = activeStream?.messageId ?? null;
  const isStreamingReasoning = Boolean(activeStream?.isThinking);
  const isStreamingGmSecret = Boolean(activeStream?.gmSecretActive);
  const generationError = activeChatId
    ? (generationErrorByChat[activeChatId] ?? null)
    : null;
  const contextPreview = activeChatId
    ? (contextPreviewByChat[activeChatId] ?? null)
    : null;
  const isLoadingPreview = activeChatId
    ? Boolean(loadingPreviewByChat[activeChatId])
    : false;

  const messages = useMemo(() => {
    if (!activeChatId) return [];
    if (!activeStream || !activeStream.isGenerating || !activeStream.messageId) {
      return rawMessages;
    }

    const existingIdx = rawMessages.findIndex(
      (m) => m.id === activeStream.messageId
    );
    if (existingIdx >= 0) {
      return rawMessages.map((m, idx) => {
        if (idx !== existingIdx) return m;
        const nextSwipes = [...m.swipes];
        while (nextSwipes.length <= activeStream.swipeIndex) {
          nextSwipes.push("");
        }
        nextSwipes[activeStream.swipeIndex] = activeStream.content;
        return {
          ...m,
          swipes: nextSwipes,
          activeSwipe: activeStream.swipeIndex,
          model: m.model ?? activeStream.model,
        };
      });
    }

    const activeSceneId =
      activeChat?.mode === "gm" || activeChat?.mode === "story"
        ? getActiveSceneId(scenes)
        : null;
    const now = new Date().toISOString();
    return [
      ...rawMessages,
      {
        id: activeStream.messageId,
        chatId: activeChatId,
        role: "assistant" as const,
        swipes: [activeStream.content],
        activeSwipe: activeStream.swipeIndex,
        model: activeStream.model,
        tokenCount: null,
        sceneId: activeSceneId,
        contextFlag: "normal" as const,
        oocTtl: null,
        createdAt: now,
        updatedAt: now,
      },
    ];
  }, [activeChatId, activeStream, rawMessages, activeChat?.mode, scenes]);

  const isArchivingRef = useRef<Record<string, boolean>>({});

  const refreshPendingPatches = useCallback(
    async (chatIdOverride?: string) => {
      const targetId = chatIdOverride ?? activeChatIdRef.current;
      if (!targetId || !isTauri) {
        setPendingPatches([]);
        return;
      }
      try {
        const list = await ipcListArchivistPatches(targetId, "pending");
        if (targetId === activeChatIdRef.current) {
          setPendingPatches(list);
        }
      } catch {
        // Ignore background refresh error
      }
    },
    [isTauri]
  );

  const runArchivist = useCallback(
    async (
      scope: ArchivistScope = { type: "sinceLastSync" },
      targetChatIdOverride?: string
    ): Promise<ArchivistPatchRecord | null> => {
      const targetId = targetChatIdOverride ?? activeChatIdRef.current;
      if (!targetId) return null;
      if (!isTauri) {
        setArchivistError(
          "Архивариус работает с LLM API только в десктопном окне Tauri."
        );
        return null;
      }
      if (isArchivingRef.current[targetId]) {
        return null;
      }

      isArchivingRef.current[targetId] = true;
      setIsArchivingByChatId((prev) => ({ ...prev, [targetId]: true }));
      setArchivistError(null);
      const mergeEpochAtStart = sceneMergeEpochRef.current[targetId] ?? 0;

      try {
        const record = await ipcRunArchivist(targetId, scope);
        if ((sceneMergeEpochRef.current[targetId] ?? 0) !== mergeEpochAtStart) {
          if (record.status === "pending") {
            void ipcRejectArchivistPatch(record.id).catch(() => {});
          }
          return null;
        }
        if (record.status === "applied") {
          const [nextChats, nextCodex, nextScenes] = await Promise.all([
            ipcListChats(searchQuery),
            ipcListCodexEntries(targetId),
            ipcListScenes(targetId),
          ]);
          setChats(nextChats);
          if (targetId === activeChatIdRef.current) {
            setCodexEntries(nextCodex);
            setScenes(nextScenes);
          }
        } else {
          await refreshPendingPatches(targetId);
        }
        return record;
      } catch (err) {
        setArchivistError(err instanceof Error ? err.message : String(err));
        return null;
      } finally {
        isArchivingRef.current[targetId] = false;
        setIsArchivingByChatId((prev) => ({ ...prev, [targetId]: false }));
      }
    },
    [isTauri, searchQuery, refreshPendingPatches]
  );

  const summarizeSceneAction = useCallback(
    async (
      sceneId: string,
      targetChatIdOverride?: string
    ): Promise<Scene | null> => {
      const targetId = targetChatIdOverride ?? activeChatIdRef.current;
      if (!targetId) return null;
      if (!isTauri) {
        setArchivistError(
          "Автосводка сцен работает только в десктопном окне Tauri."
        );
        return null;
      }

      setSummarizingSceneIds((prev) => ({ ...prev, [sceneId]: true }));
      setArchivistError(null);
      const mergeEpochAtStart = sceneMergeEpochRef.current[targetId] ?? 0;
      try {
        const updated = await ipcSummarizeScene(targetId, sceneId);
        if ((sceneMergeEpochRef.current[targetId] ?? 0) !== mergeEpochAtStart) {
          if (!updated.summary || updated.isClosed) {
            // Re-clear stale summary if scene was reopened via merge while summarizing
            void ipcUpdateScene(sceneId, { summary: "" }).catch(() => {});
          }
          return null;
        }
        if (targetId === activeChatIdRef.current) {
          setScenes((prev) =>
            prev.map((s) => (s.id === sceneId ? updated : s))
          );
        }
        return updated;
      } catch (err) {
        setArchivistError(err instanceof Error ? err.message : String(err));
        return null;
      } finally {
        setSummarizingSceneIds((prev) => ({ ...prev, [sceneId]: false }));
      }
    },
    [isTauri]
  );

  const applyArchivistPatchAction = useCallback(
    async (
      patchId: string,
      curatedPayload: ArchivistPatchPayload
    ): Promise<ApplyPatchResult | null> => {
      if (!isTauri || !activeChatIdRef.current) return null;
      const targetId = activeChatIdRef.current;
      setArchivistError(null);
      try {
        const res = await ipcApplyArchivistPatch(patchId, curatedPayload);
        const [nextChats, nextCodex, nextScenes, nextPatches] =
          await Promise.all([
            ipcListChats(searchQuery),
            ipcListCodexEntries(targetId),
            ipcListScenes(targetId),
            ipcListArchivistPatches(targetId, "pending"),
          ]);
        setChats(nextChats);
        if (targetId === activeChatIdRef.current) {
          setCodexEntries(nextCodex);
          setScenes(nextScenes);
          setPendingPatches(nextPatches);
        }
        return res;
      } catch (err) {
        setArchivistError(err instanceof Error ? err.message : String(err));
        return null;
      }
    },
    [isTauri, searchQuery]
  );

  const rejectArchivistPatchAction = useCallback(
    async (patchId: string) => {
      if (!isTauri) return;
      try {
        await ipcRejectArchivistPatch(patchId);
        setPendingPatches((prev) => prev.filter((p) => p.id !== patchId));
      } catch (err) {
        setArchivistError(err instanceof Error ? err.message : String(err));
      }
    },
    [isTauri]
  );

  const exportChat = useCallback(
    async (chatId: string) => {
      let fileName = `fatum-chat.fatum.json`;
      let json = "";

      if (!isTauri) {
        const chatSummary = fallbackChatsRef.current.find(
          (c) => c.id === chatId
        );
        if (!chatSummary) return;
        const ch = chatSummary.characterId
          ? characters.find((c) => c.id === chatSummary.characterId)
          : undefined;
        const bundle = {
          format: "fatum_chat_bundle",
          version: 1,
          exportedAt: new Date().toISOString(),
          mode: chatSummary.mode,
          chat: {
            id: chatSummary.id,
            title: chatSummary.title,
            gmConfig: chatSummary.gmConfig,
            storyConfig: chatSummary.storyConfig ?? undefined,
            gmScratchpad: chatSummary.gmScratchpad,
            createdAt: chatSummary.createdAt,
            updatedAt: chatSummary.updatedAt,
          },
          character: ch
            ? {
                id: ch.id,
                name: ch.name,
                tagline: ch.tagline,
                description: ch.description,
                personality: ch.personality,
                scenario: ch.scenario,
                firstMessage: ch.firstMessage,
                exampleDialogue: ch.exampleDialogue,
                systemPrompt: ch.systemPrompt,
                postHistoryInstructions: ch.postHistoryInstructions ?? "",
                tags: ch.tags,
              }
            : undefined,
          scenes: fallbackScenesRef.current[chatId] ?? [],
          messages: fallbackMessagesRef.current[chatId] ?? [],
          codex:
            chatSummary.mode === "gm" || chatSummary.mode === "story"
              ? {
                  entities: fallbackCodexRef.current[chatId] ?? [],
                  links: fallbackLinksRef.current[chatId] ?? [],
                  encounters: [],
                }
              : undefined,
          worldState: chatSummary.worldState ?? undefined,
        };
        const safe = (chatSummary.title || "chat")
          .replace(/[<>:"/\\|?*]/g, "_")
          .trim();
        fileName = `${safe || "chat"}.fatum.json`;
        json = JSON.stringify(bundle, null, 2);
      } else {
        const res = await ipcExportChatBundle(chatId);
        fileName = res.fileName;
        json = res.json;
      }

      exportTextFile(fileName, json, "application/json");
    },
    [isTauri, characters]
  );

  const importChatFromFile = useCallback(
    async (file: File) => {
      const text = await file.text();
      if (!isTauri) {
        const parsed = JSON.parse(text) as {
          format?: string;
          version?: number;
          mode?: ChatMode;
          chat?: {
            title?: string;
            gmConfig?: GmConfig | null;
            storyConfig?: StoryConfig | null;
            gmScratchpad?: string | null;
          };
          messages?: Message[];
          scenes?: Scene[];
          worldState?: WorldState | null;
          codex?: { entities?: CodexEntry[]; links?: CodexLink[] };
        };
        if (parsed.format !== "fatum_chat_bundle" || parsed.version !== 1) {
          throw new Error("Неподдерживаемый формат файла .fatum.json");
        }
        const now = new Date().toISOString();
        const newChatId = `imported-${Date.now()}`;
        const mode: ChatMode =
          parsed.mode === "gm"
            ? "gm"
            : parsed.mode === "story"
              ? "story"
              : "standard";
        const msgs = (parsed.messages ?? []).map((m, i) => ({
          ...m,
          id: `imp-msg-${Date.now()}-${i}`,
          chatId: newChatId,
        }));
        const summary: ChatSummary = {
          id: newChatId,
          characterId: null,
          personaId: mode === "story" ? null : (defaultPersona?.id ?? null),
          title: parsed.chat?.title || "Импортированный чат",
          mode,
          gmConfig: mode === "gm" ? (parsed.chat?.gmConfig ?? null) : null,
          storyConfig:
            mode === "story" ? (parsed.chat?.storyConfig ?? null) : null,
          worldState:
            mode === "gm" || mode === "story"
              ? (parsed.worldState ?? null)
              : null,
          gmScratchpad: mode === "gm" ? (parsed.chat?.gmScratchpad ?? "") : null,
          characterName: null,
          characterAvatarPath: null,
          lastMessagePreview: msgs[msgs.length - 1]
            ? stripPreview(
                msgs[msgs.length - 1].swipes[
                  msgs[msgs.length - 1].activeSwipe
                ] ?? ""
              )
            : null,
          messageCount: msgs.length,
          createdAt: now,
          updatedAt: now,
        };
        fallbackMessagesRef.current[newChatId] = msgs;
        fallbackScenesRef.current[newChatId] = (parsed.scenes ?? []).map(
          (s) => ({ ...s, chatId: newChatId })
        );
        fallbackCodexRef.current[newChatId] = (
          parsed.codex?.entities ?? []
        ).map((e) => ({ ...e, chatId: newChatId }));
        fallbackLinksRef.current[newChatId] = (parsed.codex?.links ?? []).map(
          (l) => ({ ...l, chatId: newChatId })
        );
        fallbackChatsRef.current = [summary, ...fallbackChatsRef.current];
        markChatRecentlyCreated(newChatId);
        activeChatIdRef.current = newChatId;
        setActiveChatId(newChatId);
        await loadChatDetails(newChatId, mode);
        await refreshChats();
        return;
      }

      const imported = await ipcImportChatBundle(text);
      const [nextChars, nextChats] = await Promise.all([
        ipcListCharacters(),
        ipcListChats(searchQuery),
      ]);
      markChatRecentlyCreated(imported.chatId);
      setCharacters(nextChars);
      setChats(nextChats);
      activeChatIdRef.current = imported.chatId;
      setActiveChatId(imported.chatId);
      await loadChatDetails(imported.chatId, imported.mode);
    },
    [
      isTauri,
      searchQuery,
      refreshChats,
      loadChatDetails,
      markChatRecentlyCreated,
    ]
  );

  const activeCharacter = useMemo(() => {
    if (!activeChat || activeChat.mode === "gm" || activeChat.mode === "story") {
      return null;
    }
    if (activeChat.characterId) {
      return characters.find((ch) => ch.id === activeChat.characterId) ?? null;
    }
    return null;
  }, [activeChat, characters]);

  const createChat = useCallback(
    async (characterId?: string | null, title?: string | null) => {
      const resolvedCharId =
        characterId !== undefined
          ? characterId
          : (activeCharacter?.id ?? characters[0]?.id ?? null);

      if (!isTauri) {
        const now = new Date().toISOString();
        const ch = characters.find((c) => c.id === resolvedCharId) ?? null;
        const newId = `fallback-chat-${Date.now()}`;
        const initialMsgs: Message[] = ch?.firstMessage
          ? [
              {
                id: `fallback-msg-${Date.now()}`,
                chatId: newId,
                role: "assistant",
                swipes: [ch.firstMessage],
                activeSwipe: 0,
                model: null,
                tokenCount: null,
                sceneId: null,
                contextFlag: "normal",
                oocTtl: null,
                createdAt: now,
                updatedAt: now,
              },
            ]
          : [];
        const newSummary: ChatSummary = {
          id: newId,
          characterId: ch?.id ?? null,
          personaId: defaultPersona?.id ?? null,
          title: title?.trim() || ch?.name || "Новый чат",
          mode: "standard",
          gmConfig: null,
          worldState: null,
          gmScratchpad: null,
          characterName: ch?.name ?? null,
          characterAvatarPath: ch?.avatarPath ?? null,
          lastMessagePreview: initialMsgs[0]
            ? stripPreview(initialMsgs[0].swipes[0])
            : null,
          messageCount: initialMsgs.length,
          createdAt: now,
          updatedAt: now,
        };
        fallbackMessagesRef.current[newId] = initialMsgs;
        fallbackChatsRef.current = [newSummary, ...fallbackChatsRef.current];
        messagesCacheRef.current[newId] = initialMsgs;
        markChatRecentlyCreated(newId);
        activeChatIdRef.current = newId;
        setActiveChatId(newId);
        setScenes([]);
        setCodexEntries([]);
        setPendingPatches([]);
        setRawMessages(initialMsgs);
        await refreshChats();
        return;
      }

      try {
        const created = await ipcCreateChat(resolvedCharId, title);
        messagesCacheRef.current[created.id] = created.messages;
        markChatRecentlyCreated(created.id);
        activeChatIdRef.current = created.id;
        setActiveChatId(created.id);
        setScenes([]);
        setCodexEntries([]);
        setPendingPatches([]);
        setRawMessages(created.messages);
        await refreshChats();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [
      isTauri,
      activeCharacter,
      characters,
      refreshChats,
      markChatRecentlyCreated,
    ]
  );

  const createGmCampaign = useCallback(
    async (
      title: string,
      gmConfig: GmConfig,
      openingMessage?: string | null,
      firstSceneTitle?: string | null
    ): Promise<string> => {
      if (!isTauri) {
        const now = new Date().toISOString();
        const chatId = `fallback-gm-${Date.now()}`;
        const sceneId = `fallback-scene-${Date.now()}`;
        const sceneTitle = firstSceneTitle?.trim() || "Сцена 1";
        const firstScene: Scene = {
          id: sceneId,
          chatId,
          orderIndex: 1,
          title: sceneTitle,
          locationId: null,
          contextMode: "full",
          summary: "",
          isClosed: false,
          createdAt: now,
          updatedAt: now,
        };
        const opening = openingMessage?.trim() || gmConfig.openingPrompt.trim();
        const initialMsgs: Message[] = opening
          ? [
              {
                id: `fallback-gm-msg-${Date.now()}`,
                chatId,
                role: "assistant",
                swipes: [opening],
                activeSwipe: 0,
                model: null,
                tokenCount: null,
                sceneId,
                contextFlag: "normal",
                oocTtl: null,
                createdAt: now,
                updatedAt: now,
              },
            ]
          : [];
        const summary: ChatSummary = {
          id: chatId,
          characterId: null,
          personaId: defaultPersona?.id ?? null,
          title: title.trim() || "Новая кампания",
          mode: "gm",
          gmConfig,
          worldState: createDefaultWorldState(),
          gmScratchpad: "",
          characterName: null,
          characterAvatarPath: null,
          lastMessagePreview: initialMsgs[0]
            ? stripPreview(initialMsgs[0].swipes[0])
            : null,
          messageCount: initialMsgs.length,
          createdAt: now,
          updatedAt: now,
        };
        fallbackScenesRef.current[chatId] = [firstScene];
        fallbackMessagesRef.current[chatId] = initialMsgs;
        fallbackChatsRef.current = [summary, ...fallbackChatsRef.current];
        messagesCacheRef.current[chatId] = initialMsgs;
        markChatRecentlyCreated(chatId);
        activeChatIdRef.current = chatId;
        setActiveChatId(chatId);
        setScenes([firstScene]);
        setCodexEntries([]);
        setPendingPatches([]);
        setRawMessages(initialMsgs);
        await refreshChats();
        return chatId;
      }

      const created = await ipcCreateGmCampaign(
        title,
        gmConfig,
        openingMessage,
        firstSceneTitle
      );
      messagesCacheRef.current[created.id] = created.messages;
      markChatRecentlyCreated(created.id);
      activeChatIdRef.current = created.id;
      setActiveChatId(created.id);
      setScenes(created.scenes);
      setCodexEntries([]);
      setPendingPatches([]);
      setRawMessages(created.messages);
      await refreshChats();
      return created.id;
    },
    [isTauri, refreshChats, markChatRecentlyCreated]
  );

  const createStory = useCallback(
    async (
      title: string,
      storyConfig: StoryConfig,
      openingPassage?: string | null,
      firstChapterTitle?: string | null
    ): Promise<string> => {
      if (!isTauri) {
        const now = new Date().toISOString();
        const chatId = `fallback-story-${Date.now()}`;
        const sceneId = `fallback-chapter-${Date.now()}`;
        const chapterTitle = firstChapterTitle?.trim() || "Глава 1";
        const firstChapter: Scene = {
          id: sceneId,
          chatId,
          orderIndex: 1,
          title: chapterTitle,
          locationId: null,
          contextMode: "full",
          summary: "",
          isClosed: false,
          povMode: null,
          povEntryId: null,
          narrativePerson: null,
          narrativeTense: null,
          createdAt: now,
          updatedAt: now,
        };
        const opening = openingPassage?.trim() || "";
        const initialDocJson = JSON.stringify({
          type: "doc",
          content: opening
            ? opening
                .split(/\n{2,}/)
                .map((p) => p.trim())
                .filter(Boolean)
                .map((p) => ({
                  type: "paragraph",
                  content: [{ type: "text", text: p }],
                }))
            : [{ type: "paragraph" }],
        });
        firstChapter.documentJson = initialDocJson;
        firstChapter.documentText = opening;
        const initialMsgs: Message[] = [];
        const summary: ChatSummary = {
          id: chatId,
          characterId: null,
          personaId: null,
          title: title.trim() || "Новая История",
          mode: "story",
          gmConfig: null,
          storyConfig,
          worldState: createDefaultWorldState(),
          gmScratchpad: null,
          characterName: null,
          characterAvatarPath: null,
          lastMessagePreview: opening ? stripPreview(opening).slice(0, 120) : null,
          messageCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        fallbackScenesRef.current[chatId] = [firstChapter];
        fallbackStorySpansRef.current[chatId] = [];
        fallbackMessagesRef.current[chatId] = initialMsgs;
        fallbackChatsRef.current = [summary, ...fallbackChatsRef.current];
        messagesCacheRef.current[chatId] = initialMsgs;
        markChatRecentlyCreated(chatId);
        activeChatIdRef.current = chatId;
        setActiveChatId(chatId);
        setScenes([firstChapter]);
        setStorySpans([]);
        setCodexEntries([]);
        setPendingPatches([]);
        setRawMessages(initialMsgs);
        await refreshChats();
        return chatId;
      }

      const created = await ipcCreateStory(
        title,
        storyConfig,
        openingPassage,
        firstChapterTitle
      );
      messagesCacheRef.current[created.id] = created.messages;
      markChatRecentlyCreated(created.id);
      activeChatIdRef.current = created.id;
      setActiveChatId(created.id);
      setScenes(created.scenes);
      setStorySpans([]);
      setCodexEntries([]);
      setPendingPatches([]);
      setRawMessages(created.messages);
      await refreshChats();
      return created.id;
    },
    [isTauri, refreshChats, markChatRecentlyCreated]
  );

  const importStoryAsNew = useCallback(
    async (
      title: string,
      chapters: Array<{
        title: string;
        documentJson: string;
        documentText: string;
      }>,
      storyConfigOverride?: StoryConfig
    ): Promise<string> => {
      const safeChapters =
        chapters.length > 0
          ? chapters
          : [
              {
                title: "Глава 1",
                documentJson: JSON.stringify({
                  type: "doc",
                  content: [{ type: "paragraph" }],
                }),
                documentText: "",
              },
            ];
      const storyConfig = storyConfigOverride ?? createDefaultStoryConfig();
      const firstTitle = safeChapters[0].title.trim() || "Глава 1";
      const safeStoryTitle = title.trim() || "Импортированная история";

      if (!isTauri) {
        const now = new Date().toISOString();
        const chatId = `fallback-story-${Date.now()}`;
        const builtScenes: Scene[] = safeChapters.map((ch, idx) => ({
          id: `fallback-chapter-${Date.now()}-${idx}`,
          chatId,
          orderIndex: idx + 1,
          title: ch.title.trim() || `Глава ${idx + 1}`,
          locationId: null,
          contextMode: "full",
          summary: "",
          isClosed: idx < safeChapters.length - 1,
          povMode: null,
          povEntryId: null,
          narrativePerson: null,
          narrativeTense: null,
          documentJson: ch.documentJson,
          documentText: ch.documentText,
          createdAt: now,
          updatedAt: now,
        }));
        const previewSource =
          safeChapters[safeChapters.length - 1]?.documentText ||
          safeChapters[0]?.documentText ||
          "";
        const summary: ChatSummary = {
          id: chatId,
          characterId: null,
          personaId: null,
          title: safeStoryTitle,
          mode: "story",
          gmConfig: null,
          storyConfig,
          worldState: createDefaultWorldState(),
          gmScratchpad: null,
          characterName: null,
          characterAvatarPath: null,
          lastMessagePreview: previewSource
            ? stripPreview(previewSource).slice(0, 120)
            : null,
          messageCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        fallbackScenesRef.current[chatId] = builtScenes;
        fallbackStorySpansRef.current[chatId] = [];
        fallbackMessagesRef.current[chatId] = [];
        fallbackChatsRef.current = [summary, ...fallbackChatsRef.current];
        messagesCacheRef.current[chatId] = [];
        markChatRecentlyCreated(chatId);
        activeChatIdRef.current = chatId;
        setActiveChatId(chatId);
        setScenes(builtScenes);
        setStorySpans([]);
        setCodexEntries([]);
        setPendingPatches([]);
        setRawMessages([]);
        await refreshChats();
        return chatId;
      }

      const created = await ipcCreateStory(
        safeStoryTitle,
        storyConfig,
        null,
        firstTitle
      );
      const savedScenes: Scene[] = [];

      const firstScene = created.scenes[0];
      if (firstScene) {
        const savedFirst = await ipcSaveStoryChapterDoc(
          created.id,
          firstScene.id,
          safeChapters[0].documentJson,
          safeChapters[0].documentText
        );
        savedScenes.push(savedFirst);
      }

      for (let i = 1; i < safeChapters.length; i++) {
        const ch = safeChapters[i];
        const createdScene = await ipcCreateScene(
          created.id,
          ch.title.trim() || `Глава ${i + 1}`,
          true
        );
        const savedScene = await ipcSaveStoryChapterDoc(
          created.id,
          createdScene.id,
          ch.documentJson,
          ch.documentText
        );
        savedScenes.push(savedScene);
      }

      const finalScenes =
        savedScenes.length > 0 ? savedScenes : created.scenes;
      messagesCacheRef.current[created.id] = created.messages;
      markChatRecentlyCreated(created.id);
      activeChatIdRef.current = created.id;
      setActiveChatId(created.id);
      setScenes(finalScenes);
      setStorySpans([]);
      setCodexEntries([]);
      setPendingPatches([]);
      setRawMessages(created.messages);
      await refreshChats();
      return created.id;
    },
    [isTauri, refreshChats, markChatRecentlyCreated]
  );

  const appendChaptersToActiveStory = useCallback(
    async (
      chapters: Array<{
        title: string;
        documentJson: string;
        documentText: string;
      }>
    ): Promise<Scene[]> => {
      const targetChatId = activeChatIdRef.current;
      if (!targetChatId || chapters.length === 0) return [];

      if (!isTauri) {
        const now = new Date().toISOString();
        const existing = fallbackScenesRef.current[targetChatId] ?? [];
        const closedPrev = existing.map((s) => ({ ...s, isClosed: true }));
        let nextOrder =
          closedPrev.reduce((acc, s) => Math.max(acc, s.orderIndex), 0) + 1;

        const createdList: Scene[] = chapters.map((ch, idx) => ({
          id: `fallback-chapter-${Date.now()}-${idx}`,
          chatId: targetChatId,
          orderIndex: nextOrder++,
          title: ch.title.trim() || `Глава ${nextOrder - 1}`,
          locationId: null,
          contextMode: "full",
          summary: "",
          isClosed: idx < chapters.length - 1,
          povMode: null,
          povEntryId: null,
          narrativePerson: null,
          narrativeTense: null,
          documentJson: ch.documentJson,
          documentText: ch.documentText,
          createdAt: now,
          updatedAt: now,
        }));

        const nextScenes = [...closedPrev, ...createdList];
        fallbackScenesRef.current[targetChatId] = nextScenes;
        if (activeChatIdRef.current === targetChatId) {
          setScenes(nextScenes);
        }
        const previewSource =
          createdList[createdList.length - 1]?.documentText ?? "";
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === targetChatId
            ? {
                ...c,
                lastMessagePreview: previewSource
                  ? stripPreview(previewSource).slice(0, 120)
                  : c.lastMessagePreview,
                updatedAt: now,
              }
            : c
        );
        await refreshChats();
        return createdList;
      }

      const added: Scene[] = [];
      for (const ch of chapters) {
        const createdScene = await ipcCreateScene(
          targetChatId,
          ch.title.trim() || "Новая глава",
          true
        );
        const savedScene = await ipcSaveStoryChapterDoc(
          targetChatId,
          createdScene.id,
          ch.documentJson,
          ch.documentText
        );
        added.push(savedScene);
      }

      const refreshedScenes = await ipcListScenes(targetChatId);
      if (activeChatIdRef.current === targetChatId) {
        setScenes(refreshedScenes);
      }
      await refreshChats();
      return added;
    },
    [isTauri, refreshChats]
  );

  const updateStoryConfig = useCallback(
    async (chatId: string, storyConfig: StoryConfig) => {
      if (!isTauri) {
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === chatId ? { ...c, storyConfig } : c
        );
        setChats((prev) =>
          prev.map((c) => (c.id === chatId ? { ...c, storyConfig } : c))
        );
        return;
      }

      const saved = await ipcUpdateStoryConfig(chatId, storyConfig);
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, storyConfig: saved } : c))
      );
    },
    [isTauri]
  );

  const addStoryManualFragment = useCallback(
    async (content: string, sceneId?: string | null) => {
      const targetChatId = activeChatIdRef.current;
      const trimmed = content.trim();
      if (!targetChatId || !trimmed) return;

      if (!isTauri) {
        const now = new Date().toISOString();
        const activeSceneId = sceneId ?? getActiveSceneId(scenes);
        const newMsg: Message = {
          id: `fallback-story-manual-${Date.now()}`,
          chatId: targetChatId,
          role: "assistant",
          swipes: [trimmed],
          activeSwipe: 0,
          model: null,
          tokenCount: null,
          sceneId: activeSceneId,
          contextFlag: "normal",
          oocTtl: null,
          authorDraft: null,
          turnMode: "manual",
          createdAt: now,
          updatedAt: now,
        };
        const existing = fallbackMessagesRef.current[targetChatId] ?? [];
        const nextList = [...existing, newMsg];
        fallbackMessagesRef.current[targetChatId] = nextList;
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === targetChatId
            ? {
                ...c,
                lastMessagePreview: stripPreview(trimmed),
                messageCount: nextList.length,
                updatedAt: now,
              }
            : c
        );
        updateRawMessagesForChat(targetChatId, nextList);
        if (activeChatIdRef.current === targetChatId) {
          markMessageNewlyAdded(newMsg.id);
        }
        await refreshChats();
        return;
      }

      const saved = await ipcAddStoryManualFragment(
        targetChatId,
        trimmed,
        sceneId
      );
      if (activeChatIdRef.current === targetChatId) {
        markMessageNewlyAdded(saved.id);
      }
      updateRawMessagesForChat(targetChatId, (prev) => [...prev, saved]);
      await refreshChats();
    },
    [isTauri, scenes, updateRawMessagesForChat, markMessageNewlyAdded, refreshChats]
  );

  const saveStoryChapterDoc = useCallback(
    async (
      sceneId: string,
      documentJson: string,
      documentText: string
    ): Promise<Scene | null> => {
      const targetChatId = activeChatIdRef.current;
      if (!targetChatId) return null;

      if (!isTauri) {
        const now = new Date().toISOString();
        const currentScenes = fallbackScenesRef.current[targetChatId] ?? [];
        let updatedScene: Scene | null = null;
        const nextScenes = currentScenes.map((s) => {
          if (s.id !== sceneId) return s;
          updatedScene = {
            ...s,
            documentJson,
            documentText,
            updatedAt: now,
          };
          return updatedScene;
        });
        fallbackScenesRef.current[targetChatId] = nextScenes;
        if (activeChatIdRef.current === targetChatId) {
          setScenes(nextScenes);
        }
        const preview = stripPreview(documentText).slice(0, 120) || null;
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === targetChatId
            ? { ...c, lastMessagePreview: preview, updatedAt: now }
            : c
        );
        void refreshChats();
        return updatedScene;
      }

      const saved = await ipcSaveStoryChapterDoc(
        targetChatId,
        sceneId,
        documentJson,
        documentText
      );
      if (activeChatIdRef.current === targetChatId) {
        setScenes((prev) =>
          prev.map((s) => (s.id === saved.id ? saved : s))
        );
      }
      const preview = stripPreview(documentText).slice(0, 120) || null;
      setChats((prev) =>
        prev.map((c) =>
          c.id === targetChatId
            ? { ...c, lastMessagePreview: preview, updatedAt: saved.updatedAt }
            : c
        )
      );
      return saved;
    },
    [isTauri, refreshChats]
  );

  const upsertStorySpanAction = useCallback(
    async (params: {
      sceneId: string;
      spanId?: string | null;
      beatText: string;
      turnMode?: StoryTurnMode | string | null;
      swipes: string[];
      activeSwipe?: number | null;
      model?: string | null;
    }): Promise<StoryAiSpan | null> => {
      const targetChatId = activeChatIdRef.current;
      if (!targetChatId) return null;

      if (!isTauri) {
        const now = new Date().toISOString();
        const existingList = fallbackStorySpansRef.current[targetChatId] ?? [];
        const id =
          params.spanId?.trim() ||
          `fallback-span-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const prev = existingList.find((s) => s.id === id);
        const saved: StoryAiSpan = {
          id,
          chatId: targetChatId,
          sceneId: params.sceneId,
          beatText: params.beatText,
          turnMode: params.turnMode ?? prev?.turnMode ?? "weave",
          swipes: params.swipes,
          activeSwipe: Math.min(
            params.activeSwipe ?? prev?.activeSwipe ?? 0,
            Math.max(0, params.swipes.length - 1)
          ),
          model: params.model ?? prev?.model ?? null,
          createdAt: prev?.createdAt ?? now,
          updatedAt: now,
        };
        const nextList = prev
          ? existingList.map((s) => (s.id === id ? saved : s))
          : [...existingList, saved];
        fallbackStorySpansRef.current[targetChatId] = nextList;
        if (activeChatIdRef.current === targetChatId) {
          setStorySpans(nextList);
        }
        return saved;
      }

      const saved = await ipcUpsertStorySpan({
        chatId: targetChatId,
        ...params,
      });
      if (activeChatIdRef.current === targetChatId) {
        setStorySpans((prev) =>
          prev.some((s) => s.id === saved.id)
            ? prev.map((s) => (s.id === saved.id ? saved : s))
            : [...prev, saved]
        );
      }
      return saved;
    },
    [isTauri]
  );

  const switchStorySpanSwipeAction = useCallback(
    async (spanId: string, swipeIndex: number): Promise<StoryAiSpan | null> => {
      const targetChatId = activeChatIdRef.current;
      if (!targetChatId) return null;

      if (!isTauri) {
        const now = new Date().toISOString();
        const existingList = fallbackStorySpansRef.current[targetChatId] ?? [];
        let updated: StoryAiSpan | null = null;
        const nextList = existingList.map((s) => {
          if (s.id !== spanId) return s;
          const clamped = Math.max(
            0,
            Math.min(swipeIndex, Math.max(0, s.swipes.length - 1))
          );
          updated = { ...s, activeSwipe: clamped, updatedAt: now };
          return updated;
        });
        fallbackStorySpansRef.current[targetChatId] = nextList;
        if (activeChatIdRef.current === targetChatId) {
          setStorySpans(nextList);
        }
        return updated;
      }

      const saved = await ipcSwitchStorySpanSwipe(spanId, swipeIndex);
      if (activeChatIdRef.current === targetChatId) {
        setStorySpans((prev) =>
          prev.map((s) => (s.id === saved.id ? saved : s))
        );
      }
      return saved;
    },
    [isTauri]
  );

  const deleteStorySpanAction = useCallback(
    async (spanId: string): Promise<void> => {
      const targetChatId = activeChatIdRef.current;
      if (!targetChatId) return;

      if (!isTauri) {
        const nextList = (
          fallbackStorySpansRef.current[targetChatId] ?? []
        ).filter((s) => s.id !== spanId);
        fallbackStorySpansRef.current[targetChatId] = nextList;
        if (activeChatIdRef.current === targetChatId) {
          setStorySpans(nextList);
        }
        return;
      }

      await ipcDeleteStorySpan(spanId);
      if (activeChatIdRef.current === targetChatId) {
        setStorySpans((prev) => prev.filter((s) => s.id !== spanId));
      }
    },
    [isTauri]
  );

  const transformStorySpanAction = useCallback(
    async (
      params: {
        sceneId: string;
        spanId?: string | null;
        turnMode: StoryTurnMode;
        beatText: string;
        prefixText: string;
        suffixText: string;
      },
      callbacks?: {
        onDelta?: (accumulatedText: string, isThinking: boolean) => void;
      }
    ): Promise<StoryAiSpan | null> => {
      const targetChatId = activeChatIdRef.current;
      if (!targetChatId) return null;
      if (streamsByChatRef.current[targetChatId]?.isGenerating) return null;

      setGenerationErrorByChat((prev) => ({ ...prev, [targetChatId]: null }));

      if (!isTauri) {
        setGenerationErrorByChat((prev) => ({
          ...prev,
          [targetChatId]:
            "Стриминг через LLM API работает в десктопном окне Tauri (через Rust-бэкенд).",
        }));
        return null;
      }

      const requestId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `story-req-${Date.now()}`;

      setStreamsByChat((prev) => ({
        ...prev,
        [targetChatId]: {
          chatId: targetChatId,
          requestId,
          messageId: params.spanId ?? null,
          swipeIndex: 0,
          isGenerating: true,
          isThinking: true,
          content: "",
          gmSecretActive: false,
          model: null,
        },
      }));

      let accumulated = "";
      try {
        const savedSpan = await ipcTransformStorySpan(
          {
            chatId: targetChatId,
            sceneId: params.sceneId,
            spanId: params.spanId ?? null,
            turnMode: params.turnMode,
            beatText: params.beatText,
            prefixText: params.prefixText,
            suffixText: params.suffixText,
          },
          (event) => {
            if (event.event === "started") {
              callbacks?.onDelta?.("", true);
              setStreamsByChat((prev) => ({
                ...prev,
                [targetChatId]: {
                  chatId: targetChatId,
                  requestId: event.data.requestId,
                  messageId: event.data.messageId,
                  swipeIndex: event.data.swipeIndex,
                  isGenerating: true,
                  isThinking: true,
                  content: "",
                  gmSecretActive: false,
                  model: event.data.model ?? null,
                },
              }));
            } else if (event.event === "delta") {
              if (event.data.chunk) {
                accumulated += event.data.chunk;
              }
              const thinking =
                !accumulated.trim() && Boolean(event.data.reasoningChunk);
              callbacks?.onDelta?.(accumulated, thinking);
              setStreamsByChat((prev) => {
                const cur = prev[targetChatId];
                if (!cur) return prev;
                return {
                  ...prev,
                  [targetChatId]: {
                    ...cur,
                    content: accumulated,
                    isThinking: thinking,
                  },
                };
              });
            } else if (event.event === "error") {
              setGenerationErrorByChat((prev) => ({
                ...prev,
                [targetChatId]: event.data.message,
              }));
            }
          }
        );

        if (activeChatIdRef.current === targetChatId) {
          setStorySpans((prev) =>
            prev.some((s) => s.id === savedSpan.id)
              ? prev.map((s) => (s.id === savedSpan.id ? savedSpan : s))
              : [...prev, savedSpan]
          );
        }
        return savedSpan;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg !== "Генерация отменена") {
          setGenerationErrorByChat((prev) => ({
            ...prev,
            [targetChatId]: msg,
          }));
        }
        return null;
      } finally {
        setStreamsByChat((prev) => {
          const next = { ...prev };
          delete next[targetChatId];
          return next;
        });
      }
    },
    [isTauri]
  );

  const applyAiImport = useCallback(
    async (
      chatId: string,
      plan: AiImportPlan,
      existingEntriesOverride?: CodexEntry[]
    ): Promise<AiImportApplySummary> => {
      const targetChat = chats.find((c) => c.id === chatId);
      const baseEntries = existingEntriesOverride ?? codexEntries;

      if (!isTauri) {
        const now = new Date().toISOString();
        let currentList = [...(fallbackCodexRef.current[chatId] ?? baseEntries)];
        let createdEntries = 0;
        let updatedEntries = 0;
        let skippedEntries = 0;

        for (const item of plan.entities) {
          if (!item.included) {
            skippedEntries += 1;
            continue;
          }
          const existing = item.existingMatchId
            ? currentList.find((e) => e.id === item.existingMatchId) ?? null
            : null;
          if (existing && item.conflictAction === "skip") {
            skippedEntries += 1;
            continue;
          }

          const entry: CodexEntry = {
            id: existing?.id ?? `codex-ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            chatId,
            entryType: item.entryType,
            name: item.name,
            aliases: item.aliases,
            staticTraits: item.staticTraits,
            dynamicState: item.dynamicState,
            secretNotes: item.secretNotes,
            isActiveInScene: item.isActiveInScene,
            alwaysInclude: item.alwaysInclude,
            updatedByAi: false,
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
          };

          if (existing) {
            currentList = currentList.map((e) => (e.id === existing.id ? entry : e));
            updatedEntries += 1;
          } else {
            currentList = [entry, ...currentList];
            createdEntries += 1;
          }
        }

        fallbackCodexRef.current[chatId] = currentList;
        if (activeChatIdRef.current === chatId) {
          setCodexEntries(currentList);
        }

        let worldStateApplied = false;
        if (plan.worldState && plan.worldState.included) {
          const baseWs = targetChat?.worldState ?? createDefaultWorldState();
          const matchedLoc = plan.worldState.currentLocationName.trim()
            ? currentList.find(
                (e) =>
                  e.entryType === "location" &&
                  e.name.trim().toLowerCase() ===
                    plan.worldState!.currentLocationName.trim().toLowerCase()
              )
            : undefined;
          const nextWs: WorldState = {
            ...baseWs,
            currentLocationId: matchedLoc?.id ?? baseWs.currentLocationId,
            currentLocationName:
              plan.worldState.currentLocationName.trim() || baseWs.currentLocationName,
            timeOfDay: plan.worldState.timeOfDay.trim() || baseWs.timeOfDay,
            dateLabel: plan.worldState.dateLabel.trim() || baseWs.dateLabel,
            protagonistStatus:
              plan.worldState.protagonistStatus.trim() || baseWs.protagonistStatus,
            inventory:
              plan.worldState.inventory.length > 0
                ? plan.worldState.inventory
                : baseWs.inventory,
            activeQuests:
              plan.worldState.activeQuests.length > 0
                ? plan.worldState.activeQuests
                : baseWs.activeQuests,
          };
          fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
            c.id === chatId ? { ...c, worldState: nextWs } : c
          );
          setChats((prev) =>
            prev.map((c) => (c.id === chatId ? { ...c, worldState: nextWs } : c))
          );
          worldStateApplied = true;
        }

        const resolvedNameToId: Record<string, string> = {};
        for (const e of currentList) {
          const k = e.name.trim().toLowerCase();
          if (k) resolvedNameToId[k] = e.id;
        }

        return {
          createdEntries,
          updatedEntries,
          skippedEntries,
          createdLinks: 0,
          skippedLinks: plan.links.length,
          worldStateApplied,
          warnings: [],
          resolvedNameToId,
        };
      }

      const summary = await applyAiImportPlan(
        chatId,
        plan,
        baseEntries,
        targetChat?.worldState ?? undefined
      );
      const nextList = await ipcListCodexEntries(chatId);
      if (activeChatIdRef.current === chatId) {
        setCodexEntries(nextList);
      }
      await refreshChats();
      return summary;
    },
    [isTauri, chats, codexEntries, refreshChats]
  );

  const updateGmConfig = useCallback(
    async (chatId: string, gmConfig: GmConfig) => {
      if (!isTauri) {
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === chatId ? { ...c, gmConfig } : c
        );
        await refreshChats();
        return;
      }

      await ipcUpdateGmConfig(chatId, gmConfig);
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, gmConfig } : c))
      );
    },
    [isTauri, refreshChats]
  );

  const createScene = useCallback(
    async (
      title: string,
      closePrevious = true,
      autoSummarizeOverride?: boolean
    ) => {
      if (!activeChatId) return;
      const trimmed = title.trim();
      if (!trimmed) return;

      if (!isTauri) {
        const now = new Date().toISOString();
        const existing = fallbackScenesRef.current[activeChatId] ?? [];
        const updatedPrev = closePrevious
          ? existing.map((s) => ({ ...s, isClosed: true }))
          : existing;
        const nextOrder =
          updatedPrev.reduce((acc, s) => Math.max(acc, s.orderIndex), 0) + 1;
        const created: Scene = {
          id: `fallback-scene-${Date.now()}`,
          chatId: activeChatId,
          orderIndex: nextOrder,
          title: trimmed,
          locationId: null,
          contextMode: "full",
          summary: "",
          isClosed: false,
          createdAt: now,
          updatedAt: now,
        };
        const nextList = [...updatedPrev, created];
        fallbackScenesRef.current[activeChatId] = nextList;
        setScenes(nextList);
        return;
      }

      const prevOpenScene =
        closePrevious && activeChat?.mode === "gm"
          ? (scenes.filter((s) => !s.isClosed).slice(-1)[0] ??
            scenes[scenes.length - 1] ??
            null)
          : null;

      await ipcCreateScene(activeChatId, trimmed, closePrevious);
      const [nextScenes, nextCodex] = await Promise.all([
        ipcListScenes(activeChatId),
        closePrevious ? ipcListCodexEntries(activeChatId) : Promise.resolve(null),
      ]);
      setScenes(nextScenes);
      if (nextCodex) {
        setCodexEntries(nextCodex);
      }

      if (prevOpenScene) {
        const hasCanonicalMsgs = messages.some(
          (m) =>
            m.sceneId === prevOpenScene.id &&
            m.contextFlag !== "muted" &&
            m.contextFlag !== "ooc"
        );
        if (hasCanonicalMsgs) {
          const shouldSummarize =
            autoSummarizeOverride !== undefined
              ? autoSummarizeOverride
              : settings.archivist.enabled &&
                settings.archivist.autoSummarizeOnSceneClose;

          if (
            settings.archivist.enabled &&
            settings.archivist.triggerMode === "on_scene_close"
          ) {
            void runArchivist(
              { type: "scene", sceneId: prevOpenScene.id },
              activeChatId
            );
            if (autoSummarizeOverride === true) {
              void summarizeSceneAction(prevOpenScene.id, activeChatId);
            }
          } else if (shouldSummarize) {
            void summarizeSceneAction(prevOpenScene.id, activeChatId);
          }
        }
      }
    },
    [
      isTauri,
      activeChatId,
      activeChat?.mode,
      scenes,
      messages,
      settings.archivist.enabled,
      settings.archivist.triggerMode,
      settings.archivist.autoSummarizeOnSceneClose,
      runArchivist,
      summarizeSceneAction,
    ]
  );

  const updateScene = useCallback(
    async (
      sceneId: string,
      patch: {
        title?: string;
        contextMode?: SceneContextMode;
        summary?: string;
        isClosed?: boolean;
        povMode?: ScenePovMode | "inherit" | "";
        povEntryId?: string | "";
        narrativePerson?: NarrativePerson | "inherit" | "";
        narrativeTense?: NarrativeTense | "inherit" | "";
      }
    ) => {
      if (!isTauri) {
        if (!activeChatId) return;
        const nextList = (fallbackScenesRef.current[activeChatId] ?? []).map(
          (s) => {
            if (s.id !== sceneId) return s;
            const updated: Scene = { ...s };
            if (patch.title !== undefined) updated.title = patch.title;
            if (patch.contextMode !== undefined) {
              updated.contextMode = patch.contextMode;
            }
            if (patch.summary !== undefined) updated.summary = patch.summary;
            if (patch.isClosed !== undefined) updated.isClosed = patch.isClosed;
            if (patch.povMode !== undefined) {
              if (patch.povMode === "" || patch.povMode === "inherit") {
                updated.povMode = null;
                updated.povEntryId = null;
              } else if (patch.povMode === "omniscient") {
                updated.povMode = "omniscient";
                updated.povEntryId = null;
              } else {
                updated.povMode = "focal";
              }
            }
            if (patch.povEntryId !== undefined) {
              updated.povEntryId = patch.povEntryId || null;
              if (patch.povEntryId && updated.povMode !== "omniscient") {
                updated.povMode = "focal";
              }
            }
            if (patch.narrativePerson !== undefined) {
              updated.narrativePerson =
                patch.narrativePerson === "" || patch.narrativePerson === "inherit"
                  ? null
                  : patch.narrativePerson;
            }
            if (patch.narrativeTense !== undefined) {
              updated.narrativeTense =
                patch.narrativeTense === "" || patch.narrativeTense === "inherit"
                  ? null
                  : patch.narrativeTense;
            }
            return updated;
          }
        );
        fallbackScenesRef.current[activeChatId] = nextList;
        setScenes(nextList);
        return;
      }

      const updated = await ipcUpdateScene(sceneId, patch);
      setScenes((prev) => prev.map((s) => (s.id === sceneId ? updated : s)));
      if (patch.isClosed && activeChatId) {
        const nextCodex = await ipcListCodexEntries(activeChatId);
        setCodexEntries(nextCodex);
      }
    },
    [isTauri, activeChatId]
  );

  const deleteScene = useCallback(
    async (sceneId: string) => {
      const targetChatId = activeChatIdRef.current;
      if (!targetChatId) return;
      if (!isTauri) {
        const nextList = (
          fallbackScenesRef.current[targetChatId] ?? []
        ).filter((s) => s.id !== sceneId);
        fallbackScenesRef.current[targetChatId] = nextList;
        if (activeChatIdRef.current === targetChatId) {
          setScenes(nextList);
        }
        return;
      }

      await ipcDeleteScene(sceneId);
      const [nextScenes, nextMsgs] = await Promise.all([
        ipcListScenes(targetChatId),
        ipcGetChatMessages(targetChatId),
      ]);
      messagesCacheRef.current[targetChatId] = nextMsgs;
      if (activeChatIdRef.current === targetChatId) {
        setScenes(nextScenes);
        setRawMessages(nextMsgs);
      }
    },
    [isTauri]
  );

  const mergeSceneWithPrevious = useCallback(
    async (sceneId: string) => {
      const targetChatId = activeChatIdRef.current;
      if (!targetChatId) return;

      sceneMergeEpochRef.current[targetChatId] =
        (sceneMergeEpochRef.current[targetChatId] ?? 0) + 1;
      setArchivistError(null);
      setIsArchivingByChatId((prev) => ({ ...prev, [targetChatId]: false }));

      if (!isTauri) {
        const currentScenes = [
          ...(fallbackScenesRef.current[targetChatId] ?? []),
        ].sort((a, b) => a.orderIndex - b.orderIndex);
        const idx = currentScenes.findIndex((s) => s.id === sceneId);
        if (idx <= 0) return;

        const prevScene = currentScenes[idx - 1];
        const wasLastScene = idx + 1 === currentScenes.length;

        const currentMsgs = fallbackMessagesRef.current[targetChatId] ?? [];
        const movedMsgs = currentMsgs.map((m) =>
          m.sceneId === sceneId ? { ...m, sceneId: prevScene.id } : m
        );
        fallbackMessagesRef.current[targetChatId] = movedMsgs;
        messagesCacheRef.current[targetChatId] = movedMsgs;

        const nextScenes = currentScenes
          .filter((s) => s.id !== sceneId)
          .map((s, orderIdx) => {
            const updatedBase =
              wasLastScene && s.id === prevScene.id
                ? { ...s, contextMode: "full" as const, summary: "", isClosed: false }
                : s;
            return { ...updatedBase, orderIndex: orderIdx + 1 };
          });
        fallbackScenesRef.current[targetChatId] = nextScenes;

        if (activeChatIdRef.current === targetChatId) {
          setScenes(nextScenes);
          setRawMessages(movedMsgs);
          setSummarizingSceneIds((prev) => {
            const next = { ...prev };
            delete next[sceneId];
            delete next[prevScene.id];
            return next;
          });
          setPendingPatches([]);
        }
        await refreshChats();
        return;
      }

      const [nextScenes, nextMsgs] = await Promise.all([
        ipcMergeSceneWithPrevious(targetChatId, sceneId),
        ipcGetChatMessages(targetChatId),
      ]);
      const nextPatches = await ipcListArchivistPatches(targetChatId, "pending");
      messagesCacheRef.current[targetChatId] = nextMsgs;

      if (activeChatIdRef.current === targetChatId) {
        setScenes(nextScenes);
        setRawMessages(nextMsgs);
        setPendingPatches(nextPatches);
        setSummarizingSceneIds((prev) => {
          const next = { ...prev };
          delete next[sceneId];
          return next;
        });
      }
      await refreshChats();
    },
    [isTauri, refreshChats]
  );

  const renameChat = useCallback(
    async (chatId: string, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;

      if (!isTauri) {
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === chatId ? { ...c, title: trimmed } : c
        );
        await refreshChats();
        return;
      }

      try {
        await ipcRenameChat(chatId, trimmed);
        await refreshChats();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [isTauri, refreshChats]
  );

  const togglePinChat = useCallback(
    async (chatId: string, pinned: boolean) => {
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, isPinned: pinned } : c))
      );

      if (!isTauri) {
        return;
      }

      try {
        await ipcTogglePinChat(chatId, pinned);
        await refreshChats();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        await refreshChats();
      }
    },
    [isTauri, refreshChats]
  );

  const deleteChat = useCallback(
    async (chatId: string) => {
      if (isTauri && streamsByChatRef.current[chatId]?.isGenerating) {
        void ipcCancelGeneration(chatId).catch(() => {});
      }

      delete messagesCacheRef.current[chatId];
      delete lastGenParamsByChatRef.current[chatId];
      setStreamsByChat((prev) => {
        if (!(chatId in prev)) return prev;
        const next = { ...prev };
        delete next[chatId];
        return next;
      });
      setContextPreviewByChat((prev) => {
        if (!(chatId in prev)) return prev;
        const next = { ...prev };
        delete next[chatId];
        return next;
      });
      setGenerationErrorByChat((prev) => {
        if (!(chatId in prev)) return prev;
        const next = { ...prev };
        delete next[chatId];
        return next;
      });

      if (!isTauri) {
        fallbackChatsRef.current = fallbackChatsRef.current.filter(
          (c) => c.id !== chatId
        );
        delete fallbackMessagesRef.current[chatId];
        delete fallbackScenesRef.current[chatId];
        if (activeChatIdRef.current === chatId) {
          const next = fallbackChatsRef.current[0] ?? null;
          const nextId = next?.id ?? null;
          activeChatIdRef.current = nextId;
          setActiveChatId(nextId);
          const nextMsgs = next ? (fallbackMessagesRef.current[next.id] ?? []) : [];
          if (next) messagesCacheRef.current[next.id] = nextMsgs;
          setRawMessages(nextMsgs);
          setScenes(next ? (fallbackScenesRef.current[next.id] ?? []) : []);
          setCodexEntries(next ? (fallbackCodexRef.current[next.id] ?? []) : []);
          setPendingPatches([]);
        }
        await refreshChats();
        return;
      }

      try {
        await ipcDeleteChat(chatId);
        const remaining = await ipcListChats(searchQuery);
        setChats(remaining);
        if (activeChatIdRef.current === chatId) {
          const next = remaining[0] ?? null;
          const nextId = next?.id ?? null;
          activeChatIdRef.current = nextId;
          setActiveChatId(nextId);
          setRawMessages(nextId ? (messagesCacheRef.current[nextId] ?? []) : []);
          setScenes([]);
          setCodexEntries([]);
          setPendingPatches([]);
          await loadChatDetails(nextId, next?.mode);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [isTauri, searchQuery, refreshChats, loadChatDetails]
  );

  const runGeneration = useCallback(
    async (targetChatId: string, mode: GenerateMode) => {
      if (streamsByChatRef.current[targetChatId]?.isGenerating) return;

      const requestId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      lastGenParamsByChatRef.current[targetChatId] = {
        chatId: targetChatId,
        mode,
      };
      setGenerationErrorByChat((prev) => ({ ...prev, [targetChatId]: null }));

      if (!isTauri) {
        setGenerationErrorByChat((prev) => ({
          ...prev,
          [targetChatId]:
            "Стриминг через LLM API работает в десктопном окне Tauri (через Rust-бэкенд).",
        }));
        return;
      }

      setStreamsByChat((prev) => ({
        ...prev,
        [targetChatId]: {
          chatId: targetChatId,
          requestId,
          messageId:
            mode.mode === "regenerate" || mode.mode === "continue"
              ? mode.messageId
              : null,
          swipeIndex: 0,
          isGenerating: true,
          isThinking: false,
          content: "",
          gmSecretActive: false,
          model: null,
        },
      }));

      try {
        const onStreamEvent = (ev: import("../types").StreamEvent) => {
          const eventChatId = ev.data.chatId;
          const eventRequestId = ev.data.requestId;

          if (ev.event === "started") {
            const prefix = ev.data.prefixContent ?? "";
            const model = ev.data.model ?? null;

            setStreamsByChat((prev) => ({
              ...prev,
              [eventChatId]: {
                chatId: eventChatId,
                requestId: eventRequestId,
                messageId: ev.data.messageId,
                swipeIndex: ev.data.swipeIndex,
                isGenerating: true,
                isThinking: false,
                content: prefix,
                gmSecretActive: false,
                model,
              },
            }));

            const currentOpenSceneId =
              eventChatId === activeChatIdRef.current
                ? getActiveSceneId(scenes)
                : null;
            const now = new Date().toISOString();

            updateRawMessagesForChat(eventChatId, (prev) => {
              const exists = prev.some((m) => m.id === ev.data.messageId);
              if (exists) {
                return prev.map((m) => {
                  if (m.id !== ev.data.messageId) return m;
                  if (mode.mode === "continue") return m;
                  const nextSwipes = [...m.swipes];
                  if (ev.data.swipeIndex >= nextSwipes.length) {
                    nextSwipes.push("");
                  } else {
                    nextSwipes[ev.data.swipeIndex] = "";
                  }
                  return {
                    ...m,
                    swipes: nextSwipes,
                    activeSwipe: ev.data.swipeIndex,
                  };
                });
              }

              if (eventChatId === activeChatIdRef.current) {
                markMessageNewlyAdded(ev.data.messageId);
              }
              return [
                ...prev,
                {
                  id: ev.data.messageId,
                  chatId: eventChatId,
                  role: "assistant",
                  swipes: [prefix],
                  activeSwipe: ev.data.swipeIndex,
                  model,
                  tokenCount: null,
                  sceneId: currentOpenSceneId,
                  contextFlag: "normal",
                  oocTtl: null,
                  createdAt: now,
                  updatedAt: now,
                },
              ];
            });
          } else if (ev.event === "delta") {
            const hasVisibleChunk = Boolean(ev.data.chunk?.trim().length);
            setStreamsByChat((prev) => {
              const current = prev[eventChatId];
              if (!current || current.requestId !== eventRequestId) return prev;
              return {
                ...prev,
                [eventChatId]: {
                  ...current,
                  messageId: ev.data.messageId || current.messageId,
                  isThinking: hasVisibleChunk
                    ? false
                    : ev.data.reasoningChunk
                      ? true
                      : current.isThinking,
                  content: ev.data.chunk
                    ? `${current.content}${ev.data.chunk}`
                    : current.content,
                },
              };
            });
          } else if (ev.event === "gmSecretActive") {
            if (ev.data.active) {
              setStreamsByChat((prev) => {
                const current = prev[eventChatId];
                if (!current || current.requestId !== eventRequestId) return prev;
                return {
                  ...prev,
                  [eventChatId]: {
                    ...current,
                    gmSecretActive: true,
                  },
                };
              });
            }
          } else if (ev.event === "finished" || ev.event === "cancelled") {
            const resolvedContent =
              ev.event === "finished"
                ? ev.data.fullContent
                : ev.data.partialContent;
            const resolvedTokenCount =
              ev.event === "finished" ? ev.data.tokenCount : null;

            const activeSwipeIdx =
              streamsByChatRef.current[eventChatId]?.swipeIndex ?? 0;

            setStreamsByChat((prev) => {
              const current = prev[eventChatId];
              if (!current || current.requestId !== eventRequestId) return prev;
              const next = { ...prev };
              delete next[eventChatId];
              return next;
            });

            updateRawMessagesForChat(eventChatId, (prev) =>
              prev.map((m) => {
                if (m.id !== ev.data.messageId) return m;
                const nextSwipes = [...m.swipes];
                nextSwipes[activeSwipeIdx] = resolvedContent;
                return {
                  ...m,
                  swipes: nextSwipes,
                  tokenCount:
                    resolvedTokenCount !== undefined
                      ? resolvedTokenCount
                      : m.tokenCount,
                };
              })
            );
          } else if (ev.event === "error") {
            setGenerationErrorByChat((prev) => ({
              ...prev,
              [eventChatId]: ev.data.message,
            }));
            setStreamsByChat((prev) => {
              const current = prev[eventChatId];
              if (!current || current.requestId !== eventRequestId) return prev;
              const next = { ...prev };
              delete next[eventChatId];
              return next;
            });
          }
        };

        const finalMsg =
          mode.mode === "continueScene"
            ? await ipcContinueSceneGeneration(targetChatId, onStreamEvent)
            : await ipcGenerateReply(targetChatId, mode, onStreamEvent);

        // Reload messages from SQLite so decremented oocTtl and final state stay exact
        const refreshedMsgs = await ipcGetChatMessages(targetChatId);
        const finalList =
          refreshedMsgs.length > 0 ? refreshedMsgs : [finalMsg];
        messagesCacheRef.current[targetChatId] = finalList;
        if (activeChatIdRef.current === targetChatId) {
          setRawMessages(finalList);
        } else {
          // Drop stale cached preview for background chat so returning triggers a fresh count
          setContextPreviewByChat((prev) => {
            if (!(targetChatId in prev)) return prev;
            const next = { ...prev };
            delete next[targetChatId];
            return next;
          });
        }
        await refreshChats();

        // Non-blocking Archivist every_n_turns trigger for GM campaigns
        const targetChat = chats.find((c) => c.id === targetChatId);
        if (
          targetChat?.mode === "gm" &&
          settings.archivist.enabled &&
          settings.archivist.triggerMode === "every_n_turns"
        ) {
          const cursorId = targetChat.gmConfig?.lastArchivedMessageId ?? null;
          const cursorIdx = cursorId
            ? finalList.findIndex((m) => m.id === cursorId)
            : -1;
          const sinceCursor =
            cursorIdx >= 0 ? finalList.slice(cursorIdx + 1) : finalList;
          const assistantTurns = sinceCursor.filter(
            (m) =>
              m.role === "assistant" &&
              m.contextFlag !== "muted" &&
              m.contextFlag !== "ooc"
          ).length;
          if (assistantTurns >= settings.archivist.everyNTurns) {
            void runArchivist({ type: "sinceLastSync" }, targetChatId);
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg !== "Генерация отменена") {
          setGenerationErrorByChat((prev) => ({
            ...prev,
            [targetChatId]: msg,
          }));
        }
        const chatMode = chats.find((c) => c.id === targetChatId)?.mode;
        if (activeChatIdRef.current === targetChatId) {
          await loadChatDetails(targetChatId, chatMode);
        } else {
          try {
            const bgMsgs = await ipcGetChatMessages(targetChatId);
            messagesCacheRef.current[targetChatId] = bgMsgs;
          } catch {
            // Ignore background sync failure on error
          }
        }
        await refreshChats();
      } finally {
        setStreamsByChat((prev) => {
          const current = prev[targetChatId];
          if (!current || current.requestId !== requestId) return prev;
          const next = { ...prev };
          delete next[targetChatId];
          return next;
        });
      }
    },
    [
      isTauri,
      scenes,
      chats,
      refreshChats,
      loadChatDetails,
      updateRawMessagesForChat,
      markMessageNewlyAdded,
      settings.archivist.enabled,
      settings.archivist.triggerMode,
      settings.archivist.everyNTurns,
      runArchivist,
    ]
  );

  const generateReply = useCallback(
    async (mode: GenerateMode = { mode: "newReply" }) => {
      const chatId = activeChatIdRef.current;
      if (!chatId || streamsByChatRef.current[chatId]?.isGenerating) return;
      await runGeneration(chatId, mode);
    },
    [runGeneration]
  );

  const requestReplySuggestions = useCallback(
    async (draftHint?: string | null): Promise<ReplySuggestion[]> => {
      const chatId = activeChatIdRef.current;
      if (!chatId) return [];
      if (!isTauri) {
        const hintSuffix = draftHint?.trim() ? ` (${draftHint.trim()})` : "";
        return [
          {
            label: "Прямолинейно",
            text: `Не сводя взгляда, делаю шаг вперёд${hintSuffix}. — Давай без обиняков: что здесь происходит?`,
          },
          {
            label: "Отшутиться",
            text: `Усмехаюсь, слегка поправляя воротник${hintSuffix}. — Звучит почти как приглашение на неприятности.`,
          },
          {
            label: "Осмотреться",
            text: `Выдерживаю короткую паузу и медленно осматриваю помещение, прежде чем ответить${hintSuffix}.`,
          },
        ];
      }
      return ipcGenerateReplySuggestions(chatId, draftHint);
    },
    [isTauri]
  );

  const retryLastGeneration = useCallback(async () => {
    const chatId = activeChatIdRef.current;
    if (!chatId) return;
    const last = lastGenParamsByChatRef.current[chatId];
    if (!last || streamsByChatRef.current[chatId]?.isGenerating) return;
    await runGeneration(last.chatId, last.mode);
  }, [runGeneration]);

  const stopGeneration = useCallback(async () => {
    const chatId = activeChatIdRef.current;
    if (!chatId || !isTauri) return;
    try {
      await ipcCancelGeneration(chatId);
    } catch {
      // Ignore if stream already closed
    }
  }, [isTauri]);

  const sendMessage = useCallback(
    async (content: string, options?: SendMessageOptions) => {
      const text = content.trim();
      if (!text) return;

      let targetChatId = activeChatIdRef.current;
      if (targetChatId && streamsByChatRef.current[targetChatId]?.isGenerating) {
        return;
      }

      if (!targetChatId) {
        if (!isTauri) {
          await createChat();
          targetChatId = fallbackChatsRef.current[0]?.id ?? null;
        } else {
          const created = await ipcCreateChat(
            activeCharacter?.id ?? characters[0]?.id ?? null,
            null
          );
          targetChatId = created.id;
          messagesCacheRef.current[created.id] = created.messages;
          markChatRecentlyCreated(created.id);
          activeChatIdRef.current = created.id;
          setActiveChatId(created.id);
          setScenes([]);
          setCodexEntries([]);
          setPendingPatches([]);
          setRawMessages(created.messages);
        }
      }

      if (!targetChatId) return;

      setGenerationErrorByChat((prev) => ({ ...prev, [targetChatId]: null }));

      const currentChatObj =
        chats.find((c) => c.id === targetChatId) ?? activeChat;

      // Story (Co-Author) Mode: persist the author's Beat (`role: "user"`) as its own independent
      // message BEFORE triggering LLM generation, so deleting the LLM response or an LLM crash/empty
      // reply never destroys the Beat.
      if (currentChatObj?.mode === "story") {
        const storyTurnMode: StoryTurnMode = options?.storyTurnMode ?? "weave";
        if (storyTurnMode === "manual") {
          await addStoryManualFragment(text);
          return;
        }
        if (storyTurnMode === "continue") {
          await runGeneration(targetChatId, {
            mode: "storyTurn",
            turnMode: "continue",
            draft: null,
          });
          return;
        }

        let beatMsg: Message;
        if (!isTauri) {
          const now = new Date().toISOString();
          const activeSceneId = getActiveSceneId(
            fallbackScenesRef.current[targetChatId] ?? scenes
          );
          beatMsg = {
            id: `fallback-beat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            chatId: targetChatId,
            role: "user",
            swipes: [text],
            activeSwipe: 0,
            model: null,
            tokenCount: null,
            sceneId: activeSceneId,
            contextFlag: "normal",
            oocTtl: null,
            authorDraft: null,
            turnMode: storyTurnMode,
            createdAt: now,
            updatedAt: now,
          };
          const existing = fallbackMessagesRef.current[targetChatId] ?? [];
          const nextList = [...existing, beatMsg];
          fallbackMessagesRef.current[targetChatId] = nextList;
          fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
            c.id === targetChatId
              ? {
                  ...c,
                  lastMessagePreview: stripPreview(text).slice(0, 120),
                  messageCount: nextList.length,
                  updatedAt: now,
                }
              : c
          );
          updateRawMessagesForChat(targetChatId, nextList);
          markMessageNewlyAdded(beatMsg.id);
          await refreshChats();
        } else {
          const activeSceneId = getActiveSceneId(scenes);
          beatMsg = await ipcAddMessage(
            targetChatId,
            "user",
            text,
            null,
            {
              sceneId: activeSceneId,
              contextFlag: "normal",
              oocTtl: null,
            }
          );
          updateRawMessagesForChat(targetChatId, (prev) => [...prev, beatMsg]);
          markMessageNewlyAdded(beatMsg.id);
          await refreshChats();
        }

        await runGeneration(targetChatId, {
          mode: "storyTurn",
          turnMode: storyTurnMode,
          draft: text,
          beatMessageId: beatMsg.id,
        });
        return;
      }

      const flag: MessageContextFlag = options?.contextFlag ?? "normal";
      const ttl =
        flag === "ooc"
          ? (options?.oocTtl ?? activeChat?.gmConfig?.defaultOocTtl ?? 2)
          : null;

      if (!isTauri) {
        const now = new Date().toISOString();
        const activeSceneId =
          activeChat?.mode === "gm" ? getActiveSceneId(scenes) : null;
        const newMsg: Message = {
          id: `fallback-msg-${Date.now()}`,
          chatId: targetChatId,
          role: "user",
          swipes: [text],
          activeSwipe: 0,
          model: null,
          tokenCount: null,
          sceneId: activeSceneId,
          contextFlag: flag,
          oocTtl: ttl,
          createdAt: now,
          updatedAt: now,
        };
        const existing = fallbackMessagesRef.current[targetChatId] ?? [];
        const nextList = [...existing, newMsg];
        fallbackMessagesRef.current[targetChatId] = nextList;
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === targetChatId
            ? {
                ...c,
                lastMessagePreview: stripPreview(text),
                messageCount: nextList.length,
                updatedAt: now,
              }
            : c
        );
        updateRawMessagesForChat(targetChatId, nextList);
        if (activeChatIdRef.current === targetChatId) {
          markMessageNewlyAdded(newMsg.id);
        }
        await refreshChats();
        return;
      }

      try {
        const saved = await ipcAddMessage(targetChatId, "user", text, null, {
          contextFlag: flag,
          oocTtl: ttl,
        });
        if (activeChatIdRef.current === targetChatId) {
          markMessageNewlyAdded(saved.id);
        }
        updateRawMessagesForChat(targetChatId, (prev) => [...prev, saved]);
        await refreshChats();
        void ipcListPersonas()
          .then((fresh) => setPersonas(fresh))
          .catch(() => {});
        await runGeneration(targetChatId, { mode: "newReply" });
      } catch (err) {
        setGenerationErrorByChat((prev) => ({
          ...prev,
          [targetChatId]: err instanceof Error ? err.message : String(err),
        }));
      }
    },
    [
      activeChat,
      chats,
      scenes,
      isTauri,
      createChat,
      addStoryManualFragment,
      activeCharacter,
      characters,
      refreshChats,
      runGeneration,
      updateRawMessagesForChat,
      markChatRecentlyCreated,
      markMessageNewlyAdded,
    ]
  );

  const setMessageContextFlag = useCallback(
    async (
      messageId: string,
      contextFlag: MessageContextFlag,
      oocTtl?: number | null
    ) => {
      const targetChatId = activeChatIdRef.current;
      if (!targetChatId) return;
      if (!isTauri) {
        const ttl =
          contextFlag === "ooc"
            ? (oocTtl ?? activeChat?.gmConfig?.defaultOocTtl ?? 2)
            : null;
        const nextList = (fallbackMessagesRef.current[targetChatId] ?? []).map(
          (m) =>
            m.id === messageId ? { ...m, contextFlag, oocTtl: ttl } : m
        );
        fallbackMessagesRef.current[targetChatId] = nextList;
        updateRawMessagesForChat(targetChatId, nextList);
        return;
      }

      const updated = await ipcSetMessageContextFlag(
        messageId,
        contextFlag,
        oocTtl
      );
      updateRawMessagesForChat(targetChatId, (prev) =>
        prev.map((m) => (m.id === messageId ? updated : m))
      );
    },
    [isTauri, activeChat, updateRawMessagesForChat]
  );

  const editMessage = useCallback(
    async (messageId: string, content: string) => {
      const trimmed = content.trim();
      const targetChatId = activeChatIdRef.current;
      if (!trimmed || !targetChatId) return;

      if (!isTauri) {
        const now = new Date().toISOString();
        const nextList = (fallbackMessagesRef.current[targetChatId] ?? []).map(
          (m) => {
            if (m.id !== messageId) return m;
            const swipes = [...m.swipes];
            swipes[m.activeSwipe] = trimmed;
            return { ...m, swipes, updatedAt: now };
          }
        );
        fallbackMessagesRef.current[targetChatId] = nextList;
        updateRawMessagesForChat(targetChatId, nextList);
        const last = nextList[nextList.length - 1];
        if (last?.id === messageId) {
          fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
            c.id === targetChatId
              ? { ...c, lastMessagePreview: stripPreview(trimmed) }
              : c
          );
          await refreshChats();
        }
        return;
      }

      try {
        const updated = await ipcUpdateMessageContent(messageId, trimmed);
        updateRawMessagesForChat(targetChatId, (prev) =>
          prev.map((m) => (m.id === messageId ? updated : m))
        );
        await refreshChats();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [isTauri, refreshChats, updateRawMessagesForChat]
  );

  const removeMessage = useCallback(
    async (messageId: string, cascadeAfter = false) => {
      const targetChatId = activeChatIdRef.current;
      if (!targetChatId) return;
      if (!isTauri) {
        const current = fallbackMessagesRef.current[targetChatId] ?? [];
        const idx = current.findIndex((m) => m.id === messageId);
        if (idx === -1) return;
        const nextList = cascadeAfter
          ? current.slice(0, idx)
          : current.filter((m) => m.id !== messageId);
        fallbackMessagesRef.current[targetChatId] = nextList;
        updateRawMessagesForChat(targetChatId, nextList);
        const last = nextList[nextList.length - 1];
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === targetChatId
            ? {
                ...c,
                lastMessagePreview: last
                  ? stripPreview(last.swipes[last.activeSwipe] ?? "")
                  : null,
                messageCount: nextList.length,
              }
            : c
        );
        await refreshChats();
        return;
      }

      try {
        await ipcDeleteMessage(messageId, cascadeAfter);
        await loadChatDetails(targetChatId, activeChat?.mode);
        await refreshChats();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [isTauri, activeChat, loadChatDetails, refreshChats, updateRawMessagesForChat]
  );

  const switchSwipe = useCallback(
    async (messageId: string, swipeIndex: number) => {
      const targetChatId = activeChatIdRef.current;
      if (!targetChatId) return;
      if (!isTauri) {
        const nextList = (fallbackMessagesRef.current[targetChatId] ?? []).map(
          (m) =>
            m.id === messageId && swipeIndex < m.swipes.length
              ? { ...m, activeSwipe: swipeIndex }
              : m
        );
        fallbackMessagesRef.current[targetChatId] = nextList;
        updateRawMessagesForChat(targetChatId, nextList);
        return;
      }

      try {
        const updated = await ipcSwitchMessageSwipe(messageId, swipeIndex);
        updateRawMessagesForChat(targetChatId, (prev) =>
          prev.map((m) => (m.id === messageId ? updated : m))
        );
        await refreshChats();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [isTauri, refreshChats, updateRawMessagesForChat]
  );

  const saveCharacter = useCallback(
    async (character: Character): Promise<Character> => {
      if (!isTauri) {
        const now = new Date().toISOString();
        const saved: Character = {
          ...character,
          id: character.id || `char-${Date.now()}`,
          createdAt: character.createdAt || now,
          updatedAt: now,
        };
        setCharacters((prev) => {
          const exists = prev.some((c) => c.id === saved.id);
          return exists
            ? prev.map((c) => (c.id === saved.id ? saved : c))
            : [saved, ...prev];
        });
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.characterId === saved.id
            ? {
                ...c,
                characterName: saved.name,
                characterAvatarPath: saved.avatarPath,
              }
            : c
        );
        await refreshChats();
        return saved;
      }

      const saved = await ipcUpsertCharacter(character);
      const [nextChars, nextChats] = await Promise.all([
        ipcListCharacters(),
        ipcListChats(searchQuery),
      ]);
      setCharacters(nextChars);
      setChats(nextChats);
      return saved;
    },
    [isTauri, refreshChats, searchQuery]
  );

  const removeCharacter = useCallback(
    async (id: string) => {
      if (!isTauri) {
        setCharacters((prev) => prev.filter((c) => c.id !== id));
        return;
      }
      await ipcDeleteCharacter(id);
      const [nextChars, nextChats] = await Promise.all([
        ipcListCharacters(),
        ipcListChats(searchQuery),
      ]);
      setCharacters(nextChars);
      setChats(nextChats);
    },
    [isTauri, searchQuery]
  );

  const importCard = useCallback(
    async (file: File): Promise<Character> => {
      if (!isTauri) {
        throw new Error(
          "Импорт PNG/JSON-карточек доступен в десктопном приложении Tauri."
        );
      }
      const buffer = await file.arrayBuffer();
      const bytes = Array.from(new Uint8Array(buffer));
      const imported = await ipcImportCharacterCard(file.name, bytes);
      const nextChars = await ipcListCharacters();
      setCharacters(nextChars);
      return imported;
    },
    [isTauri]
  );

  const worldState = useMemo(
    () => activeChat?.worldState ?? createDefaultWorldState(),
    [activeChat]
  );
  const gmScratchpad = activeChat?.gmScratchpad ?? "";

  const refreshContextPreview = useCallback(
    async (
      targetChatIdOverride?: string,
      isCancelled?: () => boolean
    ): Promise<ContextPreview | null> => {
      const targetChatId = targetChatIdOverride ?? activeChatIdRef.current;
      if (!targetChatId) {
        return null;
      }

      if (!isTauri) {
        const targetChatSummary =
          chats.find((c) => c.id === targetChatId) ?? null;
        const targetMessages =
          activeChatIdRef.current === targetChatId
            ? rawMessagesRef.current
            : (messagesCacheRef.current[targetChatId] ?? []);
        const targetCodex =
          activeChatIdRef.current === targetChatId ? codexEntries : [];
        const targetWorldState =
          targetChatSummary?.worldState ?? createDefaultWorldState();
        const targetScratchpad = targetChatSummary?.gmScratchpad ?? "";

        const est = (txt: string) =>
          txt.length === 0 ? 0 : Math.ceil(txt.length / 3.5);
        const blocks: ContextPreview["blocks"] = [];
        if (targetChatSummary?.mode === "gm") {
          const sysText = targetChatSummary.gmConfig?.systemPrompt ?? "";
          if (sysText.trim()) {
            blocks.push({
              id: "core_system",
              label: "Системный промпт и правила",
              category: "system",
              estimatedTokens: est(sysText) + 4,
              itemCount: 1,
              content: sysText,
            });
          }
          const activeLore = targetCodex.filter(
            (e) =>
              e.isActiveInScene ||
              e.alwaysInclude ||
              targetWorldState.currentLocationId === e.id
          );
          if (activeLore.length > 0) {
            const loreContent = activeLore
              .map((e) => `${e.name} (${e.entryType})`)
              .join("\n");
            blocks.push({
              id: "codex_lore",
              label: "Активный каст и лор",
              category: "lore",
              estimatedTokens: est(loreContent) + 4,
              itemCount: activeLore.length,
              content: loreContent,
            });
          }
          const histText = targetMessages
            .map((m) => m.swipes[m.activeSwipe] ?? "")
            .join("\n");
          if (histText.trim()) {
            blocks.push({
              id: "active_history",
              label: "История активных сцен",
              category: "history",
              estimatedTokens: est(histText) + targetMessages.length * 4,
              itemCount: targetMessages.length,
              content: histText,
            });
          }
          if (targetScratchpad.trim()) {
            blocks.push({
              id: "gm_scratchpad",
              label: "Ширма ГМа (Scratchpad)",
              category: "scratchpad",
              estimatedTokens: est(targetScratchpad) + 4,
              itemCount: 1,
              content: targetScratchpad,
            });
          }
        } else {
          const histText = targetMessages
            .map((m) => m.swipes[m.activeSwipe] ?? "")
            .join("\n");
          if (histText.trim()) {
            blocks.push({
              id: "standard_history",
              label: "История диалога",
              category: "history",
              estimatedTokens: est(histText) + targetMessages.length * 4,
              itemCount: targetMessages.length,
              content: histText,
            });
          }
        }
        const preview: ContextPreview = {
          totalEstimatedTokens: blocks.reduce(
            (acc, b) => acc + b.estimatedTokens,
            0
          ),
          contextLimit: 16384,
          blocks,
        };
        if (isCancelled?.() || activeChatIdRef.current !== targetChatId) {
          return null;
        }
        setContextPreviewByChat((prev) => ({
          ...prev,
          [targetChatId]: preview,
        }));
        return preview;
      }

      setLoadingPreviewByChat((prev) => ({ ...prev, [targetChatId]: true }));
      try {
        const preview = await ipcPreviewContext(targetChatId);
        if (isCancelled?.() || activeChatIdRef.current !== targetChatId) {
          return null;
        }
        setContextPreviewByChat((prev) => ({
          ...prev,
          [targetChatId]: preview,
        }));
        return preview;
      } catch {
        return null;
      } finally {
        setLoadingPreviewByChat((prev) => ({
          ...prev,
          [targetChatId]: false,
        }));
      }
    },
    [chats, codexEntries, isTauri]
  );

  useEffect(() => {
    const targetChatId = activeChatId;
    if (!targetChatId || isGenerating) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void refreshContextPreview(targetChatId, () => cancelled);
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeChatId,
    activeChat?.gmConfig,
    activeChat?.storyConfig,
    activeChat?.personaId,
    activePersona?.name,
    activePersona?.description,
    worldState,
    gmScratchpad,
    scenes,
    codexEntries,
    rawMessages,
    isGenerating,
    refreshContextPreview,
  ]);

  const updateWorldState = useCallback(
    async (next: WorldState) => {
      if (!activeChatId) return;
      if (!isTauri) {
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === activeChatId ? { ...c, worldState: next } : c
        );
        setChats((prev) =>
          prev.map((c) =>
            c.id === activeChatId ? { ...c, worldState: next } : c
          )
        );
        return;
      }

      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChatId ? { ...c, worldState: next } : c
        )
      );
      await ipcUpdateWorldState(activeChatId, next);
      const nextCodex = await ipcListCodexEntries(activeChatId);
      setCodexEntries(nextCodex);
    },
    [isTauri, activeChatId]
  );

  const updateGmScratchpad = useCallback(
    async (scratchpad: string) => {
      if (!activeChatId) return;
      if (!isTauri) {
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === activeChatId ? { ...c, gmScratchpad: scratchpad } : c
        );
        setChats((prev) =>
          prev.map((c) =>
            c.id === activeChatId ? { ...c, gmScratchpad: scratchpad } : c
          )
        );
        return;
      }

      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChatId ? { ...c, gmScratchpad: scratchpad } : c
        )
      );
      await ipcUpdateGmScratchpad(activeChatId, scratchpad);
    },
    [isTauri, activeChatId]
  );

  const refreshCodexEntries = useCallback(async () => {
    if (
      !activeChatId ||
      (activeChat?.mode !== "gm" && activeChat?.mode !== "story")
    ) {
      setCodexEntries([]);
      return;
    }
    if (!isTauri) {
      setCodexEntries(fallbackCodexRef.current[activeChatId] ?? []);
      return;
    }
    const list = await ipcListCodexEntries(activeChatId);
    setCodexEntries(list);
  }, [isTauri, activeChatId, activeChat?.mode]);

  const saveCodexEntry = useCallback(
    async (entry: CodexEntry): Promise<CodexEntry> => {
      const targetChatId = entry.chatId || activeChatId || "";
      const normalized: CodexEntry = { ...entry, chatId: targetChatId };
      if (!isTauri) {
        const now = new Date().toISOString();
        const saved: CodexEntry = {
          ...normalized,
          id: normalized.id || `codex-${Date.now()}`,
          createdAt: normalized.createdAt || now,
          updatedAt: now,
        };
        const current = fallbackCodexRef.current[targetChatId] ?? [];
        const exists = current.some((e) => e.id === saved.id);
        const nextList = exists
          ? current.map((e) => (e.id === saved.id ? saved : e))
          : [saved, ...current];
        fallbackCodexRef.current[targetChatId] = nextList;
        setCodexEntries(nextList);
        return saved;
      }

      const saved = await ipcUpsertCodexEntry(normalized);
      const nextList = await ipcListCodexEntries(targetChatId);
      setCodexEntries(nextList);
      return saved;
    },
    [isTauri, activeChatId]
  );

  const removeCodexEntry = useCallback(
    async (entryId: string) => {
      if (!activeChatId) return;
      if (!isTauri) {
        const nextList = (fallbackCodexRef.current[activeChatId] ?? []).filter(
          (e) => e.id !== entryId
        );
        fallbackCodexRef.current[activeChatId] = nextList;
        fallbackLinksRef.current[activeChatId] = (
          fallbackLinksRef.current[activeChatId] ?? []
        ).filter((l) => l.sourceId !== entryId && l.targetId !== entryId);
        setCodexEntries(nextList);
        return;
      }

      await ipcDeleteCodexEntry(entryId);
      const nextList = await ipcListCodexEntries(activeChatId);
      setCodexEntries(nextList);
    },
    [isTauri, activeChatId]
  );

  const toggleEntryActiveInScene = useCallback(
    async (entryId: string, isActive: boolean): Promise<CodexEntry> => {
      if (!isTauri) {
        let updatedEntry: CodexEntry | null = null;
        if (activeChatId) {
          const nextList = (fallbackCodexRef.current[activeChatId] ?? []).map(
            (e) => {
              if (e.id !== entryId) return e;
              updatedEntry = { ...e, isActiveInScene: isActive };
              return updatedEntry;
            }
          );
          fallbackCodexRef.current[activeChatId] = nextList;
          setCodexEntries(nextList);
        }
        if (!updatedEntry) throw new Error("Запись не найдена");
        return updatedEntry;
      }

      const updated = await ipcToggleEntryActiveInScene(entryId, isActive);
      setCodexEntries((prev) =>
        prev.map((e) => (e.id === entryId ? updated : e))
      );
      return updated;
    },
    [isTauri, activeChatId]
  );

  const acknowledgeAiUpdate = useCallback(
    async (entryId: string): Promise<CodexEntry> => {
      if (!isTauri) {
        let updatedEntry: CodexEntry | null = null;
        if (activeChatId) {
          const nextList = (fallbackCodexRef.current[activeChatId] ?? []).map(
            (e) => {
              if (e.id !== entryId) return e;
              updatedEntry = { ...e, updatedByAi: false };
              return updatedEntry;
            }
          );
          fallbackCodexRef.current[activeChatId] = nextList;
          setCodexEntries(nextList);
        }
        if (!updatedEntry) throw new Error("Запись не найдена");
        return updatedEntry;
      }

      const updated = await ipcAcknowledgeAiUpdate(entryId);
      setCodexEntries((prev) =>
        prev.map((e) => (e.id === entryId ? updated : e))
      );
      return updated;
    },
    [isTauri, activeChatId]
  );

  const getLocationDossier = useCallback(
    async (locationId: string): Promise<LocationDossier> => {
      if (!isTauri) {
        const entries = fallbackCodexRef.current[activeChatId ?? ""] ?? [];
        const location = entries.find((e) => e.id === locationId);
        if (!location) throw new Error("Локация не найдена");
        const links = (fallbackLinksRef.current[activeChatId ?? ""] ?? []).filter(
          (l) => l.sourceId === locationId || l.targetId === locationId
        );
        const linkedNpcs: LocationDossier["linkedNpcs"] = [];
        const otherLinkedEntries: LocationDossier["otherLinkedEntries"] = [];
        const seen = new Set<string>();
        for (const l of links) {
          const otherId = l.sourceId === locationId ? l.targetId : l.sourceId;
          if (seen.has(otherId)) continue;
          seen.add(otherId);
          const other = entries.find((e) => e.id === otherId);
          if (!other) continue;
          if (other.entryType === "npc") {
            const encs = (
              fallbackEncountersRef.current[other.id] ?? []
            ).slice();
            linkedNpcs.push({
              entry: other,
              relationType: l.relationType,
              linkNote: l.note,
              lastEncounter: encs[0] ?? null,
            });
          } else {
            otherLinkedEntries.push({
              entry: other,
              relationType: l.relationType,
              linkNote: l.note,
            });
          }
        }
        return { location, linkedNpcs, otherLinkedEntries };
      }

      return ipcGetLocationDossier(locationId);
    },
    [isTauri, activeChatId]
  );

  const createCodexLink = useCallback(
    async (
      sourceId: string,
      targetId: string,
      relationType: string,
      note = ""
    ): Promise<CodexLink> => {
      if (!activeChatId) throw new Error("Нет активной кампании");
      if (!isTauri) {
        const link: CodexLink = {
          id: `link-${Date.now()}`,
          chatId: activeChatId,
          sourceId,
          targetId,
          relationType,
          note,
          createdAt: new Date().toISOString(),
        };
        const current = fallbackLinksRef.current[activeChatId] ?? [];
        fallbackLinksRef.current[activeChatId] = [link, ...current];
        return link;
      }

      return ipcCreateCodexLink(
        activeChatId,
        sourceId,
        targetId,
        relationType,
        note
      );
    },
    [isTauri, activeChatId]
  );

  const removeCodexLink = useCallback(
    async (linkId: string) => {
      if (!isTauri) {
        if (!activeChatId) return;
        fallbackLinksRef.current[activeChatId] = (
          fallbackLinksRef.current[activeChatId] ?? []
        ).filter((l) => l.id !== linkId);
        return;
      }
      await ipcDeleteCodexLink(linkId);
    },
    [isTauri, activeChatId]
  );

  const listEntryLinks = useCallback(
    async (entryId: string): Promise<CodexLink[]> => {
      if (!isTauri) {
        return (fallbackLinksRef.current[activeChatId ?? ""] ?? []).filter(
          (l) => l.sourceId === entryId || l.targetId === entryId
        );
      }
      return ipcListEntryLinks(entryId);
    },
    [isTauri, activeChatId]
  );

  const addEncounterLog = useCallback(
    async (params: {
      entryId: string;
      locationId?: string | null;
      sceneId?: string | null;
      outcome: string;
      tone: string;
    }): Promise<EncounterLog> => {
      if (!activeChatId) throw new Error("Нет активной кампании");
      if (!isTauri) {
        const log: EncounterLog = {
          id: `enc-${Date.now()}`,
          chatId: activeChatId,
          entryId: params.entryId,
          locationId: params.locationId ?? null,
          sceneId: params.sceneId ?? null,
          outcome: params.outcome,
          tone: params.tone,
          createdAt: new Date().toISOString(),
        };
        const prevLogs = fallbackEncountersRef.current[params.entryId] ?? [];
        fallbackEncountersRef.current[params.entryId] = [log, ...prevLogs];
        const nextEntries = (
          fallbackCodexRef.current[activeChatId] ?? []
        ).map((e) => {
          if (e.id !== params.entryId) return e;
          const dyn = (e.dynamicState ?? {}) as Record<string, unknown>;
          return {
            ...e,
            updatedByAi: false,
            dynamicState: {
              ...dyn,
              lastEncounterSummary: params.outcome,
              relationshipTone: (params.tone || "neutral") as RelationshipTone,
              currentLocationId:
                params.locationId ??
                (dyn.currentLocationId as string | null) ??
                null,
            },
          };
        });
        fallbackCodexRef.current[activeChatId] = nextEntries;
        setCodexEntries(nextEntries);
        return log;
      }

      const saved = await ipcAddEncounterLog({
        chatId: activeChatId,
        ...params,
      });
      await refreshCodexEntries();
      return saved;
    },
    [isTauri, activeChatId, refreshCodexEntries]
  );

  const listEncounterLogs = useCallback(
    async (entryId: string): Promise<EncounterLog[]> => {
      if (!isTauri) {
        return fallbackEncountersRef.current[entryId] ?? [];
      }
      return ipcListEncounterLogs(entryId);
    },
    [isTauri]
  );

  const removeEncounterLog = useCallback(
    async (logId: string) => {
      if (!isTauri) {
        Object.keys(fallbackEncountersRef.current).forEach((entryId) => {
          fallbackEncountersRef.current[entryId] = (
            fallbackEncountersRef.current[entryId] ?? []
          ).filter((l) => l.id !== logId);
        });
        return;
      }
      await ipcDeleteEncounterLog(logId);
    },
    [isTauri]
  );

  return (
    <ChatContext.Provider
      value={{
        characters,
        personas,
        defaultPersona,
        activePersona,
        activePersonaName,
        resolveChatPersonaName,
        chats,
        activeChatId,
        recentlyCreatedChatId,
        activeChat,
        activeCharacter,
        scenes,
        storySpans,
        codexEntries,
        worldState,
        gmScratchpad,
        contextPreview,
        isLoadingPreview,
        isArchivingByChatId,
        isArchivingActiveChat: Boolean(
          activeChatId && isArchivingByChatId[activeChatId]
        ),
        summarizingSceneIds,
        pendingPatches,
        pendingPatchesCount: pendingPatches.length,
        archivistError,
        clearArchivistError: () => setArchivistError(null),
        messages,
        searchQuery,
        isLoading,
        streamsByChat,
        isGenerating,
        streamingMessageId,
        newlyAddedMessageId,
        isStreamingReasoning,
        isStreamingGmSecret,
        generationError,
        error,
        setSearchQuery,
        clearGenerationError: () => {
          const id = activeChatIdRef.current;
          if (!id) return;
          setGenerationErrorByChat((prev) => ({ ...prev, [id]: null }));
        },
        retryLastGeneration,
        selectChat,
        clearActiveChat,
        createChat,
        createGmCampaign,
        createStory,
        importStoryAsNew,
        appendChaptersToActiveStory,
        updateStoryConfig,
        addStoryManualFragment,
        saveStoryChapterDoc,
        upsertStorySpan: upsertStorySpanAction,
        switchStorySpanSwipe: switchStorySpanSwipeAction,
        deleteStorySpan: deleteStorySpanAction,
        transformStorySpan: transformStorySpanAction,
        applyAiImport,
        updateGmConfig,
        createScene,
        updateScene,
        deleteScene,
        mergeSceneWithPrevious,
        renameChat,
        togglePinChat,
        deleteChat,
        sendMessage,
        setMessageContextFlag,
        generateReply,
        requestReplySuggestions,
        stopGeneration,
        editMessage,
        removeMessage,
        switchSwipe,
        saveCharacter,
        removeCharacter,
        importCard,
        refreshPersonas,
        savePersona,
        removePersona,
        setDefaultPersona,
        setChatPersona,
        refreshChats,
        refreshContextPreview,
        updateWorldState,
        updateGmScratchpad,
        refreshCodexEntries,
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
        runArchivist,
        summarizeSceneAction,
        refreshPendingPatches,
        applyArchivistPatchAction,
        rejectArchivistPatchAction,
        exportChat,
        importChatFromFile,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error("useChat must be used inside ChatProvider");
  }
  return ctx;
}
