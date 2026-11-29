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
  FALLBACK_CHARACTERS,
  FALLBACK_CHATS,
  FALLBACK_MESSAGES,
} from "../data/mock";
import {
  acknowledgeAiUpdate as ipcAcknowledgeAiUpdate,
  addEncounterLog as ipcAddEncounterLog,
  addMessage as ipcAddMessage,
  applyArchivistPatch as ipcApplyArchivistPatch,
  cancelGeneration as ipcCancelGeneration,
  createChat as ipcCreateChat,
  createCodexLink as ipcCreateCodexLink,
  createGmCampaign as ipcCreateGmCampaign,
  createScene as ipcCreateScene,
  deleteCharacter as ipcDeleteCharacter,
  deleteChat as ipcDeleteChat,
  deleteCodexEntry as ipcDeleteCodexEntry,
  deleteCodexLink as ipcDeleteCodexLink,
  deleteEncounterLog as ipcDeleteEncounterLog,
  deleteMessage as ipcDeleteMessage,
  deleteScene as ipcDeleteScene,
  exportChatBundle as ipcExportChatBundle,
  generateReply as ipcGenerateReply,
  getChatMessages as ipcGetChatMessages,
  getLocationDossier as ipcGetLocationDossier,
  importCharacterCard as ipcImportCharacterCard,
  importChatBundle as ipcImportChatBundle,
  isTauriRuntime,
  listArchivistPatches as ipcListArchivistPatches,
  listCharacters as ipcListCharacters,
  listChats as ipcListChats,
  listCodexEntries as ipcListCodexEntries,
  listEncounterLogs as ipcListEncounterLogs,
  listEntryLinks as ipcListEntryLinks,
  listScenes as ipcListScenes,
  previewContext as ipcPreviewContext,
  rejectArchivistPatch as ipcRejectArchivistPatch,
  renameChat as ipcRenameChat,
  runArchivist as ipcRunArchivist,
  setMessageContextFlag as ipcSetMessageContextFlag,
  summarizeScene as ipcSummarizeScene,
  switchMessageSwipe as ipcSwitchMessageSwipe,
  toggleEntryActiveInScene as ipcToggleEntryActiveInScene,
  updateGmConfig as ipcUpdateGmConfig,
  updateGmScratchpad as ipcUpdateGmScratchpad,
  updateMessageContent as ipcUpdateMessageContent,
  updateScene as ipcUpdateScene,
  updateWorldState as ipcUpdateWorldState,
  upsertCharacter as ipcUpsertCharacter,
  upsertCodexEntry as ipcUpsertCodexEntry,
} from "../lib/tauriApi";
import {
  createDefaultWorldState,
  type ApplyPatchResult,
  type ArchivistPatchPayload,
  type ArchivistPatchRecord,
  type ArchivistScope,
  type Character,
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
  type RelationshipTone,
  type Scene,
  type SceneContextMode,
  type WorldState,
} from "../types";
import { useSettings } from "./SettingsContext";

interface SendMessageOptions {
  contextFlag?: MessageContextFlag;
  oocTtl?: number | null;
}

interface ChatContextValue {
  characters: Character[];
  chats: ChatSummary[];
  activeChatId: string | null;
  recentlyCreatedChatId: string | null;
  activeChat: ChatSummary | null;
  activeCharacter: Character | null;
  scenes: Scene[];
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
  createChat: (
    characterId?: string | null,
    title?: string | null
  ) => Promise<void>;
  createGmCampaign: (
    title: string,
    gmConfig: GmConfig,
    openingMessage?: string | null,
    firstSceneTitle?: string | null
  ) => Promise<void>;
  updateGmConfig: (chatId: string, gmConfig: GmConfig) => Promise<void>;
  createScene: (title: string, closePrevious?: boolean) => Promise<void>;
  updateScene: (
    sceneId: string,
    patch: {
      title?: string;
      contextMode?: SceneContextMode;
      summary?: string;
      isClosed?: boolean;
    }
  ) => Promise<void>;
  deleteScene: (sceneId: string) => Promise<void>;
  renameChat: (chatId: string, title: string) => Promise<void>;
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
  stopGeneration: () => Promise<void>;
  editMessage: (messageId: string, content: string) => Promise<void>;
  removeMessage: (messageId: string, cascadeAfter?: boolean) => Promise<void>;
  switchSwipe: (messageId: string, swipeIndex: number) => Promise<void>;
  saveCharacter: (character: Character) => Promise<Character>;
  removeCharacter: (id: string) => Promise<void>;
  importCard: (file: File) => Promise<Character>;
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

const ChatContext = createContext<ChatContextValue | null>(null);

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
  const [chats, setChats] = useState<ChatSummary[]>(() =>
    isTauri ? [] : FALLBACK_CHATS
  );
  const [activeChatId, setActiveChatId] = useState<string | null>(() =>
    isTauri ? null : (FALLBACK_CHATS[0]?.id ?? null)
  );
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
  const [codexEntries, setCodexEntries] = useState<CodexEntry[]>([]);
  const [contextPreview, setContextPreview] = useState<ContextPreview | null>(
    null
  );
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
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
  const [messages, setMessages] = useState<Message[]>(() =>
    isTauri ? [] : (FALLBACK_MESSAGES[FALLBACK_CHATS[0]?.id ?? ""] ?? [])
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState<boolean>(isTauri);
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(
    null
  );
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
  const [isStreamingReasoning, setIsStreamingReasoning] = useState(false);
  const [isStreamingGmSecret, setIsStreamingGmSecret] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lastGenParamsRef = useRef<{
    chatId: string;
    mode: GenerateMode;
  } | null>(null);

  const fallbackMessagesRef = useRef<Record<string, Message[]>>({
    ...FALLBACK_MESSAGES,
  });
  const fallbackChatsRef = useRef<ChatSummary[]>([...FALLBACK_CHATS]);
  const fallbackScenesRef = useRef<Record<string, Scene[]>>({});
  const fallbackCodexRef = useRef<Record<string, CodexEntry[]>>({});
  const fallbackLinksRef = useRef<Record<string, CodexLink[]>>({});
  const fallbackEncountersRef = useRef<Record<string, EncounterLog[]>>({});

  const loadChatDetails = useCallback(
    async (chatId: string | null, modeHint?: "standard" | "gm") => {
      setNewlyAddedMessageId(null);
      if (!chatId) {
        setMessages([]);
        setScenes([]);
        setCodexEntries([]);
        setPendingPatches([]);
        setContextPreview(null);
        return;
      }

      if (!isTauri) {
        setMessages(fallbackMessagesRef.current[chatId] ?? []);
        setScenes(fallbackScenesRef.current[chatId] ?? []);
        setCodexEntries(fallbackCodexRef.current[chatId] ?? []);
        setPendingPatches([]);
        return;
      }

      try {
        const shouldLoadGm = modeHint === "gm";
        const [loadedMsgs, loadedScenes, loadedCodex, loadedPatches] =
          await Promise.all([
            ipcGetChatMessages(chatId),
            shouldLoadGm ? ipcListScenes(chatId) : Promise.resolve([]),
            shouldLoadGm ? ipcListCodexEntries(chatId) : Promise.resolve([]),
            shouldLoadGm
              ? ipcListArchivistPatches(chatId, "pending")
              : Promise.resolve([]),
          ]);
        setMessages(loadedMsgs);
        setScenes(loadedScenes);
        setCodexEntries(loadedCodex);
        setPendingPatches(loadedPatches);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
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
        const [loadedChars, loadedChats] = await Promise.all([
          ipcListCharacters(),
          ipcListChats(),
        ]);
        if (!mounted) return;
        setCharacters(loadedChars);
        setChats(loadedChats);

        const initialChat = loadedChats[0] ?? null;
        setActiveChatId(initialChat?.id ?? null);
        if (initialChat) {
          const isGm = initialChat.mode === "gm";
          const [initialMessages, initialScenes, initialCodex, initialPatches] =
            await Promise.all([
              ipcGetChatMessages(initialChat.id),
              isGm ? ipcListScenes(initialChat.id) : Promise.resolve([]),
              isGm
                ? ipcListCodexEntries(initialChat.id)
                : Promise.resolve([]),
              isGm
                ? ipcListArchivistPatches(initialChat.id, "pending")
                : Promise.resolve([]),
            ]);
          if (!mounted) return;
          setMessages(initialMessages);
          setScenes(initialScenes);
          setCodexEntries(initialCodex);
          setPendingPatches(initialPatches);
        } else {
          setMessages([]);
          setScenes([]);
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
      setGenerationError(null);
      setActiveChatId(chatId);
      const target = chats.find((c) => c.id === chatId);
      await loadChatDetails(chatId, target?.mode);
    },
    [chats, loadChatDetails]
  );

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [chats, activeChatId]
  );

  const activeChatIdRef = useRef<string | null>(activeChatId);
  activeChatIdRef.current = activeChatId;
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

      try {
        const record = await ipcRunArchivist(targetId, scope);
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
      try {
        const updated = await ipcSummarizeScene(targetId, sceneId);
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
            chatSummary.mode === "gm"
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

      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
          mode?: "standard" | "gm";
          chat?: {
            title?: string;
            gmConfig?: GmConfig | null;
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
        const mode = parsed.mode === "gm" ? "gm" : "standard";
        const msgs = (parsed.messages ?? []).map((m, i) => ({
          ...m,
          id: `imp-msg-${Date.now()}-${i}`,
          chatId: newChatId,
        }));
        const summary: ChatSummary = {
          id: newChatId,
          characterId: null,
          title: parsed.chat?.title || "Импортированный чат",
          mode,
          gmConfig: mode === "gm" ? (parsed.chat?.gmConfig ?? null) : null,
          worldState: mode === "gm" ? (parsed.worldState ?? null) : null,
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
        await refreshChats();
        setActiveChatId(newChatId);
        await loadChatDetails(newChatId, mode);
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
    if (!activeChat || activeChat.mode === "gm") return null;
    if (activeChat.characterId) {
      return characters.find((ch) => ch.id === activeChat.characterId) ?? null;
    }
    return null;
  }, [activeChat, characters]);

  const createChat = useCallback(
    async (characterId?: string | null, title?: string | null) => {
      setGenerationError(null);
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
        markChatRecentlyCreated(newId);
        setActiveChatId(newId);
        setScenes([]);
        setCodexEntries([]);
        setMessages(initialMsgs);
        await refreshChats();
        return;
      }

      try {
        const created = await ipcCreateChat(resolvedCharId, title);
        markChatRecentlyCreated(created.id);
        setActiveChatId(created.id);
        setScenes([]);
        setCodexEntries([]);
        setMessages(created.messages);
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
    ) => {
      setGenerationError(null);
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
        markChatRecentlyCreated(chatId);
        setActiveChatId(chatId);
        setScenes([firstScene]);
        setCodexEntries([]);
        setMessages(initialMsgs);
        await refreshChats();
        return;
      }

      const created = await ipcCreateGmCampaign(
        title,
        gmConfig,
        openingMessage,
        firstSceneTitle
      );
      markChatRecentlyCreated(created.id);
      setActiveChatId(created.id);
      setScenes(created.scenes);
      setCodexEntries([]);
      setMessages(created.messages);
      await refreshChats();
    },
    [isTauri, refreshChats, markChatRecentlyCreated]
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
    async (title: string, closePrevious = true) => {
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

      if (prevOpenScene && settings.archivist.enabled) {
        const hasCanonicalMsgs = messages.some(
          (m) =>
            m.sceneId === prevOpenScene.id &&
            m.contextFlag !== "muted" &&
            m.contextFlag !== "ooc"
        );
        if (hasCanonicalMsgs) {
          if (settings.archivist.triggerMode === "on_scene_close") {
            void runArchivist(
              { type: "scene", sceneId: prevOpenScene.id },
              activeChatId
            );
          } else if (settings.archivist.autoSummarizeOnSceneClose) {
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
      }
    ) => {
      if (!isTauri) {
        if (!activeChatId) return;
        const nextList = (fallbackScenesRef.current[activeChatId] ?? []).map(
          (s) => (s.id === sceneId ? { ...s, ...patch } : s)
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
      if (!activeChatId) return;
      if (!isTauri) {
        const nextList = (
          fallbackScenesRef.current[activeChatId] ?? []
        ).filter((s) => s.id !== sceneId);
        fallbackScenesRef.current[activeChatId] = nextList;
        setScenes(nextList);
        return;
      }

      await ipcDeleteScene(sceneId);
      const [nextScenes, nextMsgs] = await Promise.all([
        ipcListScenes(activeChatId),
        ipcGetChatMessages(activeChatId),
      ]);
      setScenes(nextScenes);
      setMessages(nextMsgs);
    },
    [isTauri, activeChatId]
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

  const deleteChat = useCallback(
    async (chatId: string) => {
      if (!isTauri) {
        fallbackChatsRef.current = fallbackChatsRef.current.filter(
          (c) => c.id !== chatId
        );
        delete fallbackMessagesRef.current[chatId];
        delete fallbackScenesRef.current[chatId];
        if (activeChatId === chatId) {
          const next = fallbackChatsRef.current[0] ?? null;
          setActiveChatId(next?.id ?? null);
          setMessages(next ? (fallbackMessagesRef.current[next.id] ?? []) : []);
          setScenes(next ? (fallbackScenesRef.current[next.id] ?? []) : []);
          setCodexEntries(next ? (fallbackCodexRef.current[next.id] ?? []) : []);
          setPendingPatches([]);
          if (!next) {
            setContextPreview(null);
          }
        }
        await refreshChats();
        return;
      }

      try {
        await ipcDeleteChat(chatId);
        const remaining = await ipcListChats(searchQuery);
        setChats(remaining);
        if (activeChatId === chatId) {
          const next = remaining[0] ?? null;
          setActiveChatId(next?.id ?? null);
          await loadChatDetails(next?.id ?? null, next?.mode);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [isTauri, activeChatId, searchQuery, refreshChats, loadChatDetails]
  );

  const runGeneration = useCallback(
    async (targetChatId: string, mode: GenerateMode) => {
      lastGenParamsRef.current = { chatId: targetChatId, mode };
      setGenerationError(null);

      if (!isTauri) {
        setGenerationError(
          "Стриминг через LLM API работает в десктопном окне Tauri (через Rust-бэкенд)."
        );
        return;
      }

      setIsGenerating(true);
      setStreamingMessageId(null);
      setIsStreamingReasoning(false);
      setIsStreamingGmSecret(false);

      let activeMsgId: string | null = null;
      let activeSwipeIdx = 0;

      try {
        const finalMsg = await ipcGenerateReply(targetChatId, mode, (ev) => {
          if (ev.event === "started") {
            activeMsgId = ev.data.messageId;
            activeSwipeIdx = ev.data.swipeIndex;
            setStreamingMessageId(ev.data.messageId);

            const now = new Date().toISOString();
            const currentOpenSceneId = getActiveSceneId(scenes);

            setMessages((prev) => {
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

              markMessageNewlyAdded(ev.data.messageId);
              return [
                ...prev,
                {
                  id: ev.data.messageId,
                  chatId: targetChatId,
                  role: "assistant",
                  swipes: [""],
                  activeSwipe: ev.data.swipeIndex,
                  model: null,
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
            if (hasVisibleChunk) {
              setIsStreamingReasoning(false);
            } else if (ev.data.reasoningChunk) {
              setIsStreamingReasoning(true);
            }
            if (ev.data.chunk && activeMsgId) {
              const targetId = activeMsgId;
              const targetIdx = activeSwipeIdx;
              setMessages((prev) =>
                prev.map((m) => {
                  if (m.id !== targetId) return m;
                  const nextSwipes = [...m.swipes];
                  nextSwipes[targetIdx] =
                    (nextSwipes[targetIdx] ?? "") + ev.data.chunk;
                  return { ...m, swipes: nextSwipes };
                })
              );
            }
          } else if (ev.event === "gmSecretActive") {
            if (ev.data.active) {
              setIsStreamingGmSecret(true);
            }
          } else if (ev.event === "finished") {
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== ev.data.messageId) return m;
                const nextSwipes = [...m.swipes];
                nextSwipes[activeSwipeIdx] = ev.data.fullContent;
                return {
                  ...m,
                  swipes: nextSwipes,
                  tokenCount: ev.data.tokenCount,
                };
              })
            );
          } else if (ev.event === "error") {
            setGenerationError(ev.data.message);
          }
        });

        // Reload messages from SQLite so decremented oocTtl and final state stay exact
        const refreshedMsgs = await ipcGetChatMessages(targetChatId);
        const finalList =
          refreshedMsgs.length > 0 ? refreshedMsgs : [finalMsg];
        setMessages(finalList);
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
          setGenerationError(msg);
        }
        const chatMode = chats.find((c) => c.id === targetChatId)?.mode;
        await loadChatDetails(targetChatId, chatMode);
        await refreshChats();
      } finally {
        setIsGenerating(false);
        setStreamingMessageId(null);
        setIsStreamingReasoning(false);
        setIsStreamingGmSecret(false);
      }
    },
    [
      isTauri,
      scenes,
      chats,
      refreshChats,
      loadChatDetails,
      settings.archivist.enabled,
      settings.archivist.triggerMode,
      settings.archivist.everyNTurns,
      runArchivist,
    ]
  );

  const generateReply = useCallback(
    async (mode: GenerateMode = { mode: "newReply" }) => {
      if (!activeChatId || isGenerating) return;
      await runGeneration(activeChatId, mode);
    },
    [activeChatId, isGenerating, runGeneration]
  );

  const retryLastGeneration = useCallback(async () => {
    const last = lastGenParamsRef.current;
    if (!last || isGenerating) return;
    await runGeneration(last.chatId, last.mode);
  }, [isGenerating, runGeneration]);

  const stopGeneration = useCallback(async () => {
    if (!activeChatId || !isTauri) return;
    try {
      await ipcCancelGeneration(activeChatId);
    } catch {
      // Ignore if stream already closed
    }
  }, [activeChatId, isTauri]);

  const sendMessage = useCallback(
    async (content: string, options?: SendMessageOptions) => {
      const text = content.trim();
      if (!text || isGenerating) return;
      setGenerationError(null);

      let targetChatId = activeChatId;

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
          markChatRecentlyCreated(created.id);
          setActiveChatId(created.id);
          setScenes([]);
          setMessages(created.messages);
        }
      }

      if (!targetChatId) return;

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
        setMessages(nextList);
        markMessageNewlyAdded(newMsg.id);
        await refreshChats();
        return;
      }

      try {
        const saved = await ipcAddMessage(targetChatId, "user", text, null, {
          contextFlag: flag,
          oocTtl: ttl,
        });
        markMessageNewlyAdded(saved.id);
        setMessages((prev) => [...prev, saved]);
        await refreshChats();
        await runGeneration(targetChatId, { mode: "newReply" });
      } catch (err) {
        setGenerationError(err instanceof Error ? err.message : String(err));
      }
    },
    [
      activeChatId,
      activeChat,
      scenes,
      isGenerating,
      isTauri,
      createChat,
      activeCharacter,
      characters,
      refreshChats,
      runGeneration,
    ]
  );

  const setMessageContextFlag = useCallback(
    async (
      messageId: string,
      contextFlag: MessageContextFlag,
      oocTtl?: number | null
    ) => {
      if (!isTauri) {
        if (!activeChatId) return;
        const ttl =
          contextFlag === "ooc"
            ? (oocTtl ?? activeChat?.gmConfig?.defaultOocTtl ?? 2)
            : null;
        const nextList = (fallbackMessagesRef.current[activeChatId] ?? []).map(
          (m) =>
            m.id === messageId ? { ...m, contextFlag, oocTtl: ttl } : m
        );
        fallbackMessagesRef.current[activeChatId] = nextList;
        setMessages(nextList);
        return;
      }

      const updated = await ipcSetMessageContextFlag(
        messageId,
        contextFlag,
        oocTtl
      );
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? updated : m))
      );
    },
    [isTauri, activeChatId, activeChat]
  );

  const editMessage = useCallback(
    async (messageId: string, content: string) => {
      const trimmed = content.trim();
      if (!trimmed) return;

      if (!isTauri) {
        if (!activeChatId) return;
        const now = new Date().toISOString();
        const nextList = (fallbackMessagesRef.current[activeChatId] ?? []).map(
          (m) => {
            if (m.id !== messageId) return m;
            const swipes = [...m.swipes];
            swipes[m.activeSwipe] = trimmed;
            return { ...m, swipes, updatedAt: now };
          }
        );
        fallbackMessagesRef.current[activeChatId] = nextList;
        setMessages(nextList);
        const last = nextList[nextList.length - 1];
        if (last?.id === messageId) {
          fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
            c.id === activeChatId
              ? { ...c, lastMessagePreview: stripPreview(trimmed) }
              : c
          );
          await refreshChats();
        }
        return;
      }

      try {
        const updated = await ipcUpdateMessageContent(messageId, trimmed);
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? updated : m))
        );
        await refreshChats();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [isTauri, activeChatId, refreshChats]
  );

  const removeMessage = useCallback(
    async (messageId: string, cascadeAfter = false) => {
      if (!isTauri) {
        if (!activeChatId) return;
        const current = fallbackMessagesRef.current[activeChatId] ?? [];
        const idx = current.findIndex((m) => m.id === messageId);
        if (idx === -1) return;
        const nextList = cascadeAfter
          ? current.slice(0, idx)
          : current.filter((m) => m.id !== messageId);
        fallbackMessagesRef.current[activeChatId] = nextList;
        setMessages(nextList);
        const last = nextList[nextList.length - 1];
        fallbackChatsRef.current = fallbackChatsRef.current.map((c) =>
          c.id === activeChatId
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
        await loadChatDetails(activeChatId, activeChat?.mode);
        await refreshChats();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [isTauri, activeChatId, activeChat, loadChatDetails, refreshChats]
  );

  const switchSwipe = useCallback(
    async (messageId: string, swipeIndex: number) => {
      if (!isTauri) {
        if (!activeChatId) return;
        const nextList = (fallbackMessagesRef.current[activeChatId] ?? []).map(
          (m) =>
            m.id === messageId && swipeIndex < m.swipes.length
              ? { ...m, activeSwipe: swipeIndex }
              : m
        );
        fallbackMessagesRef.current[activeChatId] = nextList;
        setMessages(nextList);
        return;
      }

      try {
        const updated = await ipcSwitchMessageSwipe(messageId, swipeIndex);
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? updated : m))
        );
        await refreshChats();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [isTauri, activeChatId, refreshChats]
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

  const refreshContextPreview =
    useCallback(async (): Promise<ContextPreview | null> => {
      if (!activeChatId) {
        setContextPreview(null);
        return null;
      }

      if (!isTauri) {
        const est = (txt: string) =>
          txt.length === 0 ? 0 : Math.ceil(txt.length / 3.5);
        const blocks: ContextPreview["blocks"] = [];
        if (activeChat?.mode === "gm") {
          const sysText = activeChat.gmConfig?.systemPrompt ?? "";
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
          const activeLore = codexEntries.filter(
            (e) =>
              e.isActiveInScene ||
              e.alwaysInclude ||
              worldState.currentLocationId === e.id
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
          const histText = messages
            .map((m) => m.swipes[m.activeSwipe] ?? "")
            .join("\n");
          if (histText.trim()) {
            blocks.push({
              id: "active_history",
              label: "История активных сцен",
              category: "history",
              estimatedTokens: est(histText) + messages.length * 4,
              itemCount: messages.length,
              content: histText,
            });
          }
          if (gmScratchpad.trim()) {
            blocks.push({
              id: "gm_scratchpad",
              label: "Ширма ГМа (Scratchpad)",
              category: "scratchpad",
              estimatedTokens: est(gmScratchpad) + 4,
              itemCount: 1,
              content: gmScratchpad,
            });
          }
        } else {
          const histText = messages
            .map((m) => m.swipes[m.activeSwipe] ?? "")
            .join("\n");
          if (histText.trim()) {
            blocks.push({
              id: "standard_history",
              label: "История диалога",
              category: "history",
              estimatedTokens: est(histText) + messages.length * 4,
              itemCount: messages.length,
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
        setContextPreview(preview);
        return preview;
      }

      setIsLoadingPreview(true);
      try {
        const preview = await ipcPreviewContext(activeChatId);
        setContextPreview(preview);
        return preview;
      } catch {
        return null;
      } finally {
        setIsLoadingPreview(false);
      }
    }, [
      activeChatId,
      activeChat,
      codexEntries,
      worldState,
      gmScratchpad,
      messages,
      isTauri,
    ]);

  useEffect(() => {
    if (!activeChatId || isGenerating) {
      if (!activeChatId) setContextPreview(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void refreshContextPreview();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [
    activeChatId,
    activeChat?.gmConfig,
    worldState,
    gmScratchpad,
    scenes,
    codexEntries,
    messages,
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
    if (!activeChatId || activeChat?.mode !== "gm") {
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
        chats,
        activeChatId,
        recentlyCreatedChatId,
        activeChat,
        activeCharacter,
        scenes,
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
        isGenerating,
        streamingMessageId,
        newlyAddedMessageId,
        isStreamingReasoning,
        isStreamingGmSecret,
        generationError,
        error,
        setSearchQuery,
        clearGenerationError: () => setGenerationError(null),
        retryLastGeneration,
        selectChat,
        createChat,
        createGmCampaign,
        updateGmConfig,
        createScene,
        updateScene,
        deleteScene,
        renameChat,
        deleteChat,
        sendMessage,
        setMessageContextFlag,
        generateReply,
        stopGeneration,
        editMessage,
        removeMessage,
        switchSwipe,
        saveCharacter,
        removeCharacter,
        importCard,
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
