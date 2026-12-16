export type ChatMode = "standard" | "gm" | "story";

export type NarrativePerson = "first" | "third";

export type NarrativeTense = "past" | "present";

export type StoryTurnMode = "weave" | "polish" | "continue" | "manual";

export type ScenePovMode = "omniscient" | "focal";

export interface StoryConfig {
  synopsis: string;
  stylePassport: string;
  styleSample: string;
  defaultPovEntryId: string | null;
  defaultPerson: NarrativePerson;
  defaultTense: NarrativeTense;
  lastArchivedMessageId?: string | null;
}

export function createDefaultStoryConfig(): StoryConfig {
  return {
    synopsis: "",
    stylePassport: "",
    styleSample: "",
    defaultPovEntryId: null,
    defaultPerson: "third",
    defaultTense: "past",
    lastArchivedMessageId: null,
  };
}

export type SceneContextMode = "full" | "summary" | "muted";

export type MessageContextFlag = "normal" | "pinned" | "muted" | "ooc";

export interface HiddenRule {
  id: string;
  title: string;
  content: string;
  enabled: boolean;
  builtin: boolean;
}

export interface GmConfig {
  systemPrompt: string;
  openingPrompt: string;
  hiddenRules: HiddenRule[];
  defaultOocTtl: number;
  lastArchivedMessageId?: string | null;
}

export interface Scene {
  id: string;
  chatId: string;
  orderIndex: number;
  title: string;
  locationId: string | null;
  contextMode: SceneContextMode;
  summary: string;
  isClosed: boolean;
  povMode?: ScenePovMode | null;
  povEntryId?: string | null;
  narrativePerson?: NarrativePerson | null;
  narrativeTense?: NarrativeTense | null;
  documentJson?: string | null;
  documentText?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoryAiSpan {
  id: string;
  chatId: string;
  sceneId: string;
  beatText: string;
  turnMode: StoryTurnMode | string;
  swipes: string[];
  activeSwipe: number;
  model: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoryDocumentPayload {
  scenes: Scene[];
  spans: StoryAiSpan[];
}

export const DEFAULT_HIDDEN_RULES: HiddenRule[] = [
  {
    id: "anti_exposition",
    title: "Анти-экспозиция лорбука",
    content:
      "Приложенный лорбук и сводки прошлых сцен — твоя память о мире, героях и ходе истории, а не текст для пересказа. Ты знаешь всё из них так, как знает автор, и проявляешь это в поведении, интонациях и деталях, а не в объяснениях. Никаких экспозиций. Не пересказывай факты из лорбука и прошлых ходов, если сцена этого не требует. Герои не объясняют друг другу то, что оба давно знают.",
    enabled: true,
    builtin: true,
  },
  {
    id: "no_godmoding",
    title: "Не играть за игрока",
    content:
      "Никогда не пиши действия, реплики, мысли и решения за {{user}}. Описывай окружение, реакции NPC и последствия действий игрока, оставляя следующий шаг за {{user}}.",
    enabled: true,
    builtin: true,
  },
  {
    id: "fog_of_war",
    title: "Соблюдение границ знаний",
    content:
      "Строго разделяй знания Мастера (помеченные как GM SECRET / За ширмой) и знания конкретных персонажей в сцене. NPC не могут знать о событиях, секретах или мыслях {{user}}, свидетелями которых они не были.",
    enabled: true,
    builtin: true,
  },
];

export function createDefaultGmConfig(): GmConfig {
  return {
    systemPrompt: "",
    openingPrompt: "",
    hiddenRules: DEFAULT_HIDDEN_RULES.map((r) => ({ ...r })),
    defaultOocTtl: 2,
    lastArchivedMessageId: null,
  };
}

export type CodexEntryType =
  | "npc"
  | "location"
  | "faction"
  | "item"
  | "lore"
  | "other";

export type RelationshipTone =
  | "hostile"
  | "wary"
  | "rival"
  | "fearful"
  | "neutral"
  | "indebted"
  | "respectful"
  | "friendly"
  | "ally"
  | "affectionate"
  | "romantic";

export type CodexRelationType =
  | "located_in"
  | "frequent_at"
  | "owns"
  | "member_of"
  | "allied_with"
  | "rival_of"
  | "met_at"
  | "knows"
  | "related_to";

export interface WorldState {
  currentLocationId: string | null;
  currentLocationName: string;
  timeOfDay: string;
  dateLabel: string;
  protagonistStatus: string;
  inventory: string[];
  activeQuests: string[];
}

export function createDefaultWorldState(): WorldState {
  return {
    currentLocationId: null,
    currentLocationName: "",
    timeOfDay: "",
    dateLabel: "",
    protagonistStatus: "",
    inventory: [],
    activeQuests: [],
  };
}

export interface NpcStaticTraits {
  role?: string;
  gender?: string;
  age?: string;
  height?: string;
  hair?: string;
  eyes?: string;
  build?: string;
  distinctiveFeatures?: string;
  voiceAndManner?: string;
  facts: string[];
}

export type NpcStatusPersistence = "transient" | "anchored";

export interface NpcDynamicState {
  currentLocationId: string | null;
  relationshipTone: RelationshipTone | string;
  relationshipLabel?: string | null;
  relationshipNote: string;
  lastEncounterSummary: string;
  currentGoal?: string;
  status?: string;
  statusPersistence?: NpcStatusPersistence;
  statusStale?: boolean;
}

export function formatEffectiveNpcStatus(
  dynState?: Partial<NpcDynamicState> | null
): string {
  const status = (dynState?.status ?? "").trim();
  if (!status) return "Неизвестно";
  const persistence = dynState?.statusPersistence ?? "transient";
  if (persistence === "transient" && dynState?.statusStale === true) {
    return `Неизвестно (последний раз: ${status})`;
  }
  return status;
}

export interface LocationStaticTraits {
  region?: string;
  atmosphere?: string;
  description: string;
  landmarks: string[];
}

export interface LocationDynamicState {
  currentCondition?: string;
  latestEvents?: string;
}

export interface GenericStaticTraits {
  summary: string;
  facts: string[];
}

export interface CodexEntry {
  id: string;
  chatId: string;
  entryType: CodexEntryType;
  name: string;
  aliases: string[];
  staticTraits: NpcStaticTraits | LocationStaticTraits | GenericStaticTraits | Record<string, unknown>;
  dynamicState: NpcDynamicState | LocationDynamicState | Record<string, unknown>;
  secretNotes: string;
  avatarPath?: string | null;
  isActiveInScene: boolean;
  alwaysInclude: boolean;
  updatedByAi: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CodexLink {
  id: string;
  chatId: string;
  sourceId: string;
  targetId: string;
  relationType: CodexRelationType | string;
  note: string;
  createdAt: string;
}

export interface EncounterLog {
  id: string;
  chatId: string;
  entryId: string;
  locationId: string | null;
  sceneId: string | null;
  outcome: string;
  tone: RelationshipTone | string;
  createdAt: string;
}

export interface LinkedNpcItem {
  entry: CodexEntry;
  relationType: string;
  linkNote: string;
  lastEncounter: EncounterLog | null;
}

export interface LinkedOtherItem {
  entry: CodexEntry;
  relationType: string;
  linkNote: string;
}

export interface LocationDossier {
  location: CodexEntry;
  linkedNpcs: LinkedNpcItem[];
  otherLinkedEntries: LinkedOtherItem[];
}

export type ContextPreviewCategory =
  | "system"
  | "world_state"
  | "lore"
  | "lore_mentions"
  | "lore_radar"
  | "scenes"
  | "pinned"
  | "history"
  | "scratchpad";

export interface ContextPreviewBlock {
  id: string;
  label: string;
  category: ContextPreviewCategory | string;
  estimatedTokens: number;
  itemCount: number;
  content: string;
}

export interface ContextPreview {
  totalEstimatedTokens: number;
  contextLimit: number;
  blocks: ContextPreviewBlock[];
}

export type ArchivistScope =
  | { type: "sinceLastSync" }
  | { type: "scene"; sceneId: string }
  | { type: "lastNMessages"; count: number };

export interface WorldStatePatch {
  currentLocationName?: string | null;
  timeOfDay?: string | null;
  dateLabel?: string | null;
  protagonistStatus?: string | null;
  addInventory: string[];
  removeInventory: string[];
  addQuests: string[];
  removeQuests: string[];
}

export interface PatchNewEntry {
  tempId: string;
  entryType: "npc" | "location" | "faction" | "item" | "lore";
  name: string;
  aliases: string[];
  staticTraits: Record<string, unknown>;
  dynamicState: Record<string, unknown>;
  hiddenMotives?: string | null;
  isActiveInScene: boolean;
}

export interface PatchEntryUpdate {
  targetEntryId?: string | null;
  targetName: string;
  addAliases: string[];
  appendStaticTraits?: Record<string, unknown> | null;
  updateDynamicState?: Record<string, unknown> | null;
  hiddenMotives?: string | null;
  isActiveInScene?: boolean | null;
}

export interface PatchNewLink {
  sourceRef: string;
  targetRef: string;
  relationType: string;
  note: string;
}

export interface PatchNewEncounter {
  entryRef: string;
  locationRef?: string | null;
  outcome: string;
  tone: string;
}

export interface ArchivistPatchPayload {
  sceneSummary?: string | null;
  gmScratchpadAppend?: string | null;
  worldStatePatch?: WorldStatePatch | null;
  newEntries: PatchNewEntry[];
  entryUpdates: PatchEntryUpdate[];
  newLinks: PatchNewLink[];
  newEncounters: PatchNewEncounter[];
}

export type ArchivistPatchStatus = "pending" | "applied" | "rejected";

export interface ArchivistPatchRecord {
  id: string;
  chatId: string;
  sceneId: string | null;
  patch: ArchivistPatchPayload;
  status: ArchivistPatchStatus;
  createdAt: string;
}

export interface ApplyPatchResult {
  patchId: string;
  createdEntries: number;
  updatedEntries: number;
  createdLinks: number;
  createdEncounters: number;
  worldStateUpdated: boolean;
  sceneSummaryUpdated: boolean;
}
