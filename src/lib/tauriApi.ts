import { Channel, invoke } from "@tauri-apps/api/core";
import type {
  ApplyPatchResult,
  AppSettings,
  ArchivistPatchPayload,
  ArchivistPatchRecord,
  ArchivistScope,
  Character,
  Chat,
  ChatSummary,
  CodexEntry,
  CodexEntryType,
  CodexLink,
  ContextPreview,
  DbStats,
  EncounterLog,
  ExportBundleResult,
  GenerateMode,
  GmConfig,
  ImportBundleResult,
  LocationDossier,
  Message,
  MessageContextFlag,
  MessageRole,
  ModelCapabilities,
  NarrativePerson,
  NarrativeTense,
  Persona,
  PersonaInput,
  ReplySuggestion,
  Scene,
  SceneContextMode,
  ScenePovMode,
  StoryAiSpan,
  StoryConfig,
  StoryDocumentPayload,
  StoryTurnMode,
  StreamEvent,
  TtsVoiceOption,
  WorldState,
} from "../types";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function extractErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string") return msg;
  }
  if (err instanceof Error) return err.message;
  return "Неизвестная ошибка IPC";
}

async function callIpc<T>(
  command: string,
  args?: Record<string, unknown>
): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (err) {
    throw new Error(extractErrorMessage(err));
  }
}

// Settings
export function loadSettingsIpc(): Promise<Partial<AppSettings> | null> {
  return callIpc<Partial<AppSettings> | null>("load_settings");
}

export function saveSettingsIpc(settings: AppSettings): Promise<void> {
  return callIpc<void>("save_settings", { settings });
}

// Characters & Cards
export function listCharacters(): Promise<Character[]> {
  return callIpc<Character[]>("list_characters");
}

export function upsertCharacter(character: Character): Promise<Character> {
  return callIpc<Character>("upsert_character", { character });
}

export function deleteCharacter(id: string): Promise<void> {
  return callIpc<void>("delete_character", { id });
}

function encodeBytesToBase64(bytes: Uint8Array | number[]): string {
  const arr = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < arr.length; i += chunkSize) {
    const slice = arr.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function importCharacterCard(
  fileName: string,
  fileBytes: number[] | Uint8Array
): Promise<Character> {
  return callIpc<Character>("import_character_card", {
    fileName,
    fileBytes: encodeBytesToBase64(fileBytes),
  });
}

export function getAvatarDataUrl(avatarPath: string): Promise<string> {
  return callIpc<string>("get_avatar_data_url", { avatarPath });
}

export function saveCharacterAvatar(
  fileName: string,
  fileBytes: number[] | Uint8Array,
  characterId?: string | null,
  previousAvatarPath?: string | null
): Promise<string> {
  return callIpc<string>("save_character_avatar", {
    fileName,
    fileBytes: encodeBytesToBase64(fileBytes),
    characterId: characterId ?? null,
    previousAvatarPath: previousAvatarPath ?? null,
  });
}

export function saveCodexAvatar(
  fileName: string,
  fileBytes: number[] | Uint8Array,
  entryId?: string | null,
  previousAvatarPath?: string | null
): Promise<string> {
  return callIpc<string>("save_codex_avatar", {
    fileName,
    fileBytes: encodeBytesToBase64(fileBytes),
    entryId: entryId ?? null,
    previousAvatarPath: previousAvatarPath ?? null,
  });
}

export function savePersonaAvatar(
  fileName: string,
  fileBytes: number[] | Uint8Array,
  personaId?: string | null,
  previousAvatarPath?: string | null
): Promise<string> {
  return callIpc<string>("save_persona_avatar", {
    fileName,
    fileBytes: encodeBytesToBase64(fileBytes),
    personaId: personaId ?? null,
    previousAvatarPath: previousAvatarPath ?? null,
  });
}

// Personas
export function listPersonas(): Promise<Persona[]> {
  return callIpc<Persona[]>("list_personas");
}

export function upsertPersona(persona: PersonaInput): Promise<Persona> {
  return callIpc<Persona>("upsert_persona", { persona });
}

export function deletePersona(id: string): Promise<Persona[]> {
  return callIpc<Persona[]>("delete_persona", { id });
}

export function setDefaultPersona(id: string): Promise<Persona[]> {
  return callIpc<Persona[]>("set_default_persona", { id });
}

export function setChatPersona(
  chatId: string,
  personaId: string
): Promise<Persona[]> {
  return callIpc<Persona[]>("set_chat_persona", { chatId, personaId });
}

// Chats
export function listChats(search?: string): Promise<ChatSummary[]> {
  return callIpc<ChatSummary[]>("list_chats", {
    search: search?.trim() ? search : null,
  });
}

export function createChat(
  characterId?: string | null,
  title?: string | null
): Promise<Chat> {
  return callIpc<Chat>("create_chat", {
    characterId: characterId ?? null,
    title: title ?? null,
  });
}

export function renameChat(chatId: string, title: string): Promise<void> {
  return callIpc<void>("rename_chat", { chatId, title });
}

export function togglePinChat(chatId: string, pinned: boolean): Promise<void> {
  return callIpc<void>("toggle_pin_chat", { chatId, pinned });
}

export function deleteChat(chatId: string): Promise<void> {
  return callIpc<void>("delete_chat", { chatId });
}

// Messages
export function getChatMessages(chatId: string): Promise<Message[]> {
  return callIpc<Message[]>("get_chat_messages", { chatId });
}

export function addMessage(
  chatId: string,
  role: MessageRole,
  content: string,
  model?: string | null,
  options?: {
    sceneId?: string | null;
    contextFlag?: MessageContextFlag;
    oocTtl?: number | null;
  }
): Promise<Message> {
  return callIpc<Message>("add_message", {
    chatId,
    role,
    content,
    model: model ?? null,
    sceneId: options?.sceneId ?? null,
    contextFlag: options?.contextFlag ?? null,
    oocTtl: options?.oocTtl ?? null,
  });
}

export function setMessageContextFlag(
  messageId: string,
  contextFlag: MessageContextFlag,
  oocTtl?: number | null
): Promise<Message> {
  return callIpc<Message>("set_message_context_flag", {
    messageId,
    contextFlag,
    oocTtl: oocTtl ?? null,
  });
}

// GM Campaigns & Scenes
export function createGmCampaign(
  title: string,
  gmConfig: GmConfig,
  openingMessage?: string | null,
  firstSceneTitle?: string | null
): Promise<Chat> {
  return callIpc<Chat>("create_gm_campaign", {
    title,
    gmConfig,
    openingMessage: openingMessage ?? null,
    firstSceneTitle: firstSceneTitle ?? null,
  });
}

export function updateGmConfig(
  chatId: string,
  gmConfig: GmConfig
): Promise<void> {
  return callIpc<void>("update_gm_config", { chatId, gmConfig });
}

export function listScenes(chatId: string): Promise<Scene[]> {
  return callIpc<Scene[]>("list_scenes", { chatId });
}

export function createScene(
  chatId: string,
  title: string,
  closePrevious = true
): Promise<Scene> {
  return callIpc<Scene>("create_scene", { chatId, title, closePrevious });
}

export function updateScene(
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
): Promise<Scene> {
  return callIpc<Scene>("update_scene", {
    sceneId,
    title: patch.title ?? null,
    contextMode: patch.contextMode ?? null,
    summary: patch.summary ?? null,
    isClosed: patch.isClosed ?? null,
    povMode: patch.povMode !== undefined ? patch.povMode : null,
    povEntryId: patch.povEntryId !== undefined ? patch.povEntryId : null,
    narrativePerson:
      patch.narrativePerson !== undefined ? patch.narrativePerson : null,
    narrativeTense:
      patch.narrativeTense !== undefined ? patch.narrativeTense : null,
  });
}

// Story (Co-Author) Mode
export function createStory(
  title: string,
  storyConfig: StoryConfig,
  openingPassage?: string | null,
  firstChapterTitle?: string | null
): Promise<Chat> {
  return callIpc<Chat>("create_story", {
    title,
    storyConfig,
    openingPassage: openingPassage ?? null,
    firstChapterTitle: firstChapterTitle ?? null,
  });
}

export function updateStoryConfig(
  chatId: string,
  storyConfig: StoryConfig
): Promise<StoryConfig> {
  return callIpc<StoryConfig>("update_story_config", { chatId, storyConfig });
}

export function addStoryManualFragment(
  chatId: string,
  content: string,
  sceneId?: string | null
): Promise<Message> {
  return callIpc<Message>("add_story_manual_fragment", {
    chatId,
    content,
    sceneId: sceneId ?? null,
  });
}

export function getStoryDocument(
  chatId: string
): Promise<StoryDocumentPayload> {
  return callIpc<StoryDocumentPayload>("get_story_document", { chatId });
}

export function saveStoryChapterDoc(
  chatId: string,
  sceneId: string,
  documentJson: string,
  documentText: string
): Promise<Scene> {
  return callIpc<Scene>("save_story_chapter_doc", {
    chatId,
    sceneId,
    documentJson,
    documentText,
  });
}

export function upsertStorySpan(params: {
  chatId: string;
  sceneId: string;
  spanId?: string | null;
  beatText: string;
  turnMode?: StoryTurnMode | string | null;
  swipes: string[];
  activeSwipe?: number | null;
  model?: string | null;
}): Promise<StoryAiSpan> {
  return callIpc<StoryAiSpan>("upsert_story_span", {
    chatId: params.chatId,
    sceneId: params.sceneId,
    spanId: params.spanId ?? null,
    beatText: params.beatText,
    turnMode: params.turnMode ?? "weave",
    swipes: params.swipes,
    activeSwipe: params.activeSwipe ?? 0,
    model: params.model ?? null,
  });
}

export function switchStorySpanSwipe(
  spanId: string,
  swipeIndex: number
): Promise<StoryAiSpan> {
  return callIpc<StoryAiSpan>("switch_story_span_swipe", {
    spanId,
    swipeIndex,
  });
}

export function deleteStorySpan(spanId: string): Promise<void> {
  return callIpc<void>("delete_story_span", { spanId });
}

export function transformStorySpan(
  params: {
    chatId: string;
    sceneId: string;
    spanId?: string | null;
    turnMode: StoryTurnMode | string;
    beatText: string;
    prefixText: string;
    suffixText: string;
  },
  onEvent: (event: StreamEvent) => void
): Promise<StoryAiSpan> {
  const channel = new Channel<StreamEvent>();
  channel.onmessage = onEvent;
  return callIpc<StoryAiSpan>("transform_story_span", {
    chatId: params.chatId,
    sceneId: params.sceneId,
    spanId: params.spanId ?? null,
    turnMode: params.turnMode,
    beatText: params.beatText,
    prefixText: params.prefixText,
    suffixText: params.suffixText,
    onEvent: channel,
  });
}

export function deleteScene(sceneId: string): Promise<void> {
  return callIpc<void>("delete_scene", { sceneId });
}

export function mergeSceneWithPrevious(
  chatId: string,
  sceneId: string
): Promise<Scene[]> {
  return callIpc<Scene[]>("merge_scene_with_previous", { chatId, sceneId });
}

// Codex, World State, GM Screen & Context X-Ray
export function updateWorldState(
  chatId: string,
  worldState: WorldState
): Promise<void> {
  return callIpc<void>("update_world_state", { chatId, worldState });
}

export function updateGmScratchpad(
  chatId: string,
  scratchpad: string
): Promise<void> {
  return callIpc<void>("update_gm_scratchpad", { chatId, scratchpad });
}

export function listCodexEntries(
  chatId: string,
  entryType?: CodexEntryType | string | null,
  search?: string | null
): Promise<CodexEntry[]> {
  return callIpc<CodexEntry[]>("list_codex_entries", {
    chatId,
    entryType: entryType ?? null,
    search: search ?? null,
  });
}

export function upsertCodexEntry(entry: CodexEntry): Promise<CodexEntry> {
  return callIpc<CodexEntry>("upsert_codex_entry", { entry });
}

export function deleteCodexEntry(entryId: string): Promise<void> {
  return callIpc<void>("delete_codex_entry", { entryId });
}

export function toggleEntryActiveInScene(
  entryId: string,
  isActive: boolean
): Promise<CodexEntry> {
  return callIpc<CodexEntry>("toggle_entry_active_in_scene", {
    entryId,
    isActive,
  });
}

export function acknowledgeAiUpdate(entryId: string): Promise<CodexEntry> {
  return callIpc<CodexEntry>("acknowledge_ai_update", { entryId });
}

export function createCodexLink(
  chatId: string,
  sourceId: string,
  targetId: string,
  relationType: string,
  note = ""
): Promise<CodexLink> {
  return callIpc<CodexLink>("create_codex_link", {
    chatId,
    sourceId,
    targetId,
    relationType,
    note,
  });
}

export function deleteCodexLink(linkId: string): Promise<void> {
  return callIpc<void>("delete_codex_link", { linkId });
}

export function listEntryLinks(entryId: string): Promise<CodexLink[]> {
  return callIpc<CodexLink[]>("list_entry_links", { entryId });
}

export function getLocationDossier(
  locationId: string
): Promise<LocationDossier> {
  return callIpc<LocationDossier>("get_location_dossier", { locationId });
}

export function addEncounterLog(params: {
  chatId: string;
  entryId: string;
  locationId?: string | null;
  sceneId?: string | null;
  outcome: string;
  tone: string;
}): Promise<EncounterLog> {
  return callIpc<EncounterLog>("add_encounter_log", {
    chatId: params.chatId,
    entryId: params.entryId,
    locationId: params.locationId ?? null,
    sceneId: params.sceneId ?? null,
    outcome: params.outcome,
    tone: params.tone,
  });
}

export function listEncounterLogs(entryId: string): Promise<EncounterLog[]> {
  return callIpc<EncounterLog[]>("list_encounter_logs", { entryId });
}

export function deleteEncounterLog(logId: string): Promise<void> {
  return callIpc<void>("delete_encounter_log", { logId });
}

export function previewContext(chatId: string): Promise<ContextPreview> {
  return callIpc<ContextPreview>("preview_context", { chatId });
}

// Archivist (AI Memory & Scene Summarization)
export function testArchivistConnection(): Promise<string> {
  return callIpc<string>("test_archivist_connection");
}

export function runArchivist(
  chatId: string,
  scope: ArchivistScope
): Promise<ArchivistPatchRecord> {
  return callIpc<ArchivistPatchRecord>("run_archivist", { chatId, scope });
}

export function summarizeScene(
  chatId: string,
  sceneId: string
): Promise<Scene> {
  return callIpc<Scene>("summarize_scene", { chatId, sceneId });
}

export function listArchivistPatches(
  chatId: string,
  status?: string | null
): Promise<ArchivistPatchRecord[]> {
  return callIpc<ArchivistPatchRecord[]>("list_archivist_patches", {
    chatId,
    status: status ?? null,
  });
}

export function applyArchivistPatch(
  patchId: string,
  curatedPayload: ArchivistPatchPayload
): Promise<ApplyPatchResult> {
  return callIpc<ApplyPatchResult>("apply_archivist_patch", {
    patchId,
    curatedPayload,
  });
}

export function rejectArchivistPatch(patchId: string): Promise<void> {
  return callIpc<void>("reject_archivist_patch", { patchId });
}

// Universal Chat & Campaign Bundle Export / Import
export function exportChatBundle(chatId: string): Promise<ExportBundleResult> {
  return callIpc<ExportBundleResult>("export_chat_bundle", { chatId });
}

export function importChatBundle(
  jsonContent: string
): Promise<ImportBundleResult> {
  return callIpc<ImportBundleResult>("import_chat_bundle", { jsonContent });
}

export function updateMessageContent(
  messageId: string,
  content: string
): Promise<Message> {
  return callIpc<Message>("update_message_content", { messageId, content });
}

export function switchMessageSwipe(
  messageId: string,
  swipeIndex: number
): Promise<Message> {
  return callIpc<Message>("switch_message_swipe", { messageId, swipeIndex });
}

export function deleteMessage(
  messageId: string,
  cascadeAfter = false
): Promise<void> {
  return callIpc<void>("delete_message", { messageId, cascadeAfter });
}

// LLM Streaming & Connection
export function testConnection(
  baseUrl: string,
  apiKey: string
): Promise<ModelCapabilities[]> {
  return callIpc<ModelCapabilities[]>("test_connection", { baseUrl, apiKey });
}

export function generateReply(
  chatId: string,
  mode: GenerateMode,
  onEvent: (event: StreamEvent) => void
): Promise<Message> {
  const channel = new Channel<StreamEvent>();
  channel.onmessage = onEvent;
  return callIpc<Message>("generate_reply", {
    chatId,
    mode,
    onEvent: channel,
  });
}

export function continueSceneGeneration(
  chatId: string,
  onEvent: (event: StreamEvent) => void
): Promise<Message> {
  const channel = new Channel<StreamEvent>();
  channel.onmessage = onEvent;
  return callIpc<Message>("continue_scene_generation", {
    chatId,
    onEvent: channel,
  });
}

export function generateReplySuggestions(
  chatId: string,
  draftHint?: string | null
): Promise<ReplySuggestion[]> {
  return callIpc<ReplySuggestion[]>("generate_reply_suggestions", {
    chatId,
    draftHint: draftHint?.trim() ? draftHint.trim() : null,
  });
}

export function cancelGeneration(chatId: string): Promise<void> {
  return callIpc<void>("cancel_generation", { chatId });
}

// Database stats
export function getDbStats(): Promise<DbStats> {
  return callIpc<DbStats>("get_db_stats");
}

// Background Music
export function scanMusicFolder(folderPath: string): Promise<string[]> {
  return callIpc<string[]>("scan_music_folder", { folderPath });
}

// Text-to-Speech (TTS)
export interface TtsSynthesizeResult {
  dataUrl: string;
  cached: boolean;
  bytes: number;
}

export interface TtsCacheStats {
  fileCount: number;
  totalBytes: number;
}

export function ttsSynthesizeHttp(params: {
  text: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  voice: string;
  speed: number;
  format: string;
}): Promise<TtsSynthesizeResult> {
  return callIpc<TtsSynthesizeResult>("tts_synthesize_http", {
    text: params.text,
    baseUrl: params.baseUrl,
    apiKey: params.apiKey,
    model: params.model,
    voice: params.voice,
    speed: params.speed,
    format: params.format,
  });
}

export function ttsListHttpVoices(
  baseUrl: string,
  apiKey: string
): Promise<TtsVoiceOption[]> {
  return callIpc<TtsVoiceOption[]>("tts_list_http_voices", {
    baseUrl,
    apiKey,
  });
}

export function ttsGetCacheStats(): Promise<TtsCacheStats> {
  return callIpc<TtsCacheStats>("tts_get_cache_stats");
}

export function ttsClearCache(): Promise<TtsCacheStats> {
  return callIpc<TtsCacheStats>("tts_clear_cache");
}

export interface TtsLocalServerStatus {
  running: boolean;
  reachable: boolean;
  managed: boolean;
  pid: number | null;
  message: string;
}

export function ttsStartLocalServer(
  commandPath: string,
  baseUrl: string
): Promise<TtsLocalServerStatus> {
  return callIpc<TtsLocalServerStatus>("tts_start_local_server", {
    commandPath,
    baseUrl,
  });
}

export function ttsStopLocalServer(): Promise<TtsLocalServerStatus> {
  return callIpc<TtsLocalServerStatus>("tts_stop_local_server");
}

export function ttsGetLocalServerStatus(
  baseUrl: string
): Promise<TtsLocalServerStatus> {
  return callIpc<TtsLocalServerStatus>("tts_get_local_server_status", {
    baseUrl,
  });
}
