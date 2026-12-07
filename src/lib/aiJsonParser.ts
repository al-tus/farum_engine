import {
  createDefaultHiddenRulesForParser,
  normalizeAliasList,
  normalizeStringArray,
} from "./aiJsonParserHelpers";
import { RELATIONSHIP_TONE_LIST } from "./relationshipTones";
import type {
  CodexEntry,
  CodexRelationType,
  GenericStaticTraits,
  HiddenRule,
  LocationDynamicState,
  LocationStaticTraits,
  NarrativePerson,
  NarrativeTense,
  NpcDynamicState,
  NpcStaticTraits,
  NpcStatusPersistence,
  RelationshipTone,
} from "../types";

export type ImportEntryType = "npc" | "location" | "faction" | "item" | "lore";
export type ImportConflictAction = "skip" | "update";

export interface ImportedCampaignPlan {
  title: string;
  systemPrompt: string;
  openingMessage: string;
  firstSceneTitle: string;
  hiddenRules?: HiddenRule[];
  defaultOocTtl?: number;
}

export interface ImportedStoryPlan {
  title: string;
  firstChapterTitle: string;
  synopsis: string;
  stylePassport: string;
  styleSample: string;
  defaultPerson: NarrativePerson;
  defaultTense: NarrativeTense;
  povCharacterName: string | null;
  openingPassage: string;
}

export interface ImportedWorldStatePlan {
  included: boolean;
  currentLocationName: string;
  timeOfDay: string;
  dateLabel: string;
  protagonistStatus: string;
  inventory: string[];
  activeQuests: string[];
}

export interface ImportedEntityPlan {
  tempId: string;
  included: boolean;
  existingMatchId: string | null;
  conflictAction: ImportConflictAction;
  entryType: ImportEntryType;
  name: string;
  aliases: string[];
  staticTraits: NpcStaticTraits | LocationStaticTraits | GenericStaticTraits;
  dynamicState:
    | NpcDynamicState
    | LocationDynamicState
    | Record<string, unknown>;
  currentLocationName: string | null;
  secretNotes: string;
  isActiveInScene: boolean;
  alwaysInclude: boolean;
}

export interface ImportedLinkPlan {
  tempId: string;
  included: boolean;
  fromName: string;
  toName: string;
  relationType: CodexRelationType | string;
  note: string;
  warning: string | null;
}

export interface AiImportStats {
  hasCampaign: boolean;
  hasStory: boolean;
  hasWorldState: boolean;
  totalEntities: number;
  npcCount: number;
  locationCount: number;
  otherCount: number;
  duplicatesCount: number;
  linksCount: number;
  brokenLinksCount: number;
  warningsCount: number;
}

export interface AiImportPlan {
  sourceFormat:
    | "ai_campaign"
    | "ai_story"
    | "ai_codex"
    | "ai_single"
    | "fatum_bundle";
  campaign: ImportedCampaignPlan | null;
  story: ImportedStoryPlan | null;
  worldState: ImportedWorldStatePlan | null;
  entities: ImportedEntityPlan[];
  links: ImportedLinkPlan[];
  warnings: string[];
  stats: AiImportStats;
}

export type AiImportParseResult =
  | { ok: true; plan: AiImportPlan }
  | { ok: false; error: string };

type JsonRecord = Record<string, unknown>;

function asRecord(val: unknown): JsonRecord | null {
  if (!val || typeof val !== "object" || Array.isArray(val)) return null;
  return val as JsonRecord;
}

function asTrimmedString(val: unknown): string {
  return typeof val === "string" ? val.trim() : "";
}

function asString(val: unknown): string {
  return typeof val === "string" ? val : "";
}

function asOptionalTrimmedString(val: unknown): string | undefined {
  const s = asTrimmedString(val);
  if (!s || s.toLowerCase() === "null" || s.toLowerCase() === "undefined") {
    return undefined;
  }
  return s;
}

function asBoolean(val: unknown, fallback: boolean): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  if (typeof val === "string") {
    const low = val.trim().toLowerCase();
    if (low === "true" || low === "1" || low === "да" || low === "yes") {
      return true;
    }
    if (low === "false" || low === "0" || low === "нет" || low === "no") {
      return false;
    }
  }
  return fallback;
}

/**
 * Strips JS comments and trailing commas strictly outside JSON string literals
 * so valid text values containing `//` or `,}` are never corrupted.
 */
function sanitizeJsonText(raw: string): string {
  const input = raw.replace(/^\uFEFF/, "").trim();
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = input[i + 1];

    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }

    // Strip // single-line comment outside strings
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < input.length && input[i] !== "\n") {
        i += 1;
      }
      if (i < input.length && input[i] === "\n") {
        out += "\n";
      }
      continue;
    }

    // Strip /* block comment */ outside strings
    if (ch === "/" && next === "*") {
      i += 2;
      while (
        i + 1 < input.length &&
        !(input[i] === "*" && input[i + 1] === "/")
      ) {
        i += 1;
      }
      i += 1;
      continue;
    }

    out += ch;
  }

  // Second pass: drop trailing commas before `}` or `]` outside strings
  let finalOut = "";
  inString = false;
  escaped = false;

  for (let i = 0; i < out.length; i += 1) {
    const ch = out[i];

    if (inString) {
      finalOut += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      finalOut += ch;
      continue;
    }

    if (ch === ",") {
      let j = i + 1;
      while (j < out.length && /\s/.test(out[j])) {
        j += 1;
      }
      if (j < out.length && (out[j] === "}" || out[j] === "]")) {
        continue;
      }
    }

    finalOut += ch;
  }

  return finalOut.trim();
}

function extractBalancedJsonSlices(text: string): string[] {
  const candidates: string[] = [];

  for (let start = 0; start < text.length; start += 1) {
    const opener = text[start];
    if (opener !== "{" && opener !== "[") continue;

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < text.length; i += 1) {
      const ch = text[i];

      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === "{" || ch === "[") {
        depth += 1;
      } else if (ch === "}" || ch === "]") {
        depth -= 1;
        if (depth === 0) {
          candidates.push(text.slice(start, i + 1));
          break;
        }
      }
    }
  }

  return candidates;
}

function extractAndParseJson(
  rawText: string
): { ok: true; value: unknown } | { ok: false; error: string } {
  const cleanedRaw = rawText.replace(/^\uFEFF/, "").trim();
  if (!cleanedRaw) {
    return {
      ok: false,
      error: "Поле ввода пустое. Вставьте ответ нейросети с JSON-блоком.",
    };
  }

  const attempts: string[] = [];

  // 1. Markdown fenced blocks (prefer explicit ```json blocks first)
  const fenceRegex = /```([a-zA-Z0-9_-]*)\s*\n?([\s\S]*?)```/g;
  const jsonBlocks: string[] = [];
  const otherBlocks: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(cleanedRaw)) !== null) {
    const lang = (match[1] ?? "").trim().toLowerCase();
    const body = (match[2] ?? "").trim();
    if (!body) continue;
    if (lang === "json" || lang === "jsonc" || lang === "json5") {
      jsonBlocks.push(body);
    } else {
      otherBlocks.push(body);
    }
  }
  attempts.push(...jsonBlocks, ...otherBlocks);

  // 2. Balanced `{...}` or `[...]` candidates from raw text
  attempts.push(cleanedRaw, ...extractBalancedJsonSlices(cleanedRaw));

  let lastSyntaxError: string | null = null;
  const seen = new Set<string>();

  for (const candidate of attempts) {
    const normalized = sanitizeJsonText(candidate);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);

    if (!normalized.startsWith("{") && !normalized.startsWith("[")) {
      continue;
    }

    try {
      const parsed = JSON.parse(normalized);
      return { ok: true, value: parsed };
    } catch (err) {
      lastSyntaxError = err instanceof Error ? err.message : String(err);
    }
  }

  if (lastSyntaxError) {
    return {
      ok: false,
      error: `Не удалось разобрать JSON (${lastSyntaxError}). Проверьте, не обрезан ли ответ нейросети и все ли кавычки/скобки закрыты.`,
    };
  }

  return {
    ok: false,
    error:
      "В тексте не найден JSON-объект `{...}` или массив `[...]`. Убедитесь, что вставили полный ответ нейросети.",
  };
}

function normalizeEntryType(raw: unknown, fallbackRecord?: JsonRecord): ImportEntryType {
  const key = asTrimmedString(raw).toLowerCase();
  if (key === "npc" || key === "character" || key === "char" || key === "персонаж") {
    return "npc";
  }
  if (
    key === "location" ||
    key === "place" ||
    key === "city" ||
    key === "локация" ||
    key === "место"
  ) {
    return "location";
  }
  if (
    key === "faction" ||
    key === "org" ||
    key === "organization" ||
    key === "guild" ||
    key === "фракция"
  ) {
    return "faction";
  }
  if (
    key === "item" ||
    key === "artifact" ||
    key === "equipment" ||
    key === "предмет"
  ) {
    return "item";
  }
  if (key === "lore" || key === "other" || key === "лор") {
    return "lore";
  }

  // Infer from traits structure when entryType was omitted
  if (fallbackRecord) {
    const st = asRecord(fallbackRecord.staticTraits);
    const dyn = asRecord(fallbackRecord.dynamicState);
    if (
      st?.landmarks !== undefined ||
      st?.region !== undefined ||
      st?.atmosphere !== undefined ||
      dyn?.currentCondition !== undefined
    ) {
      return "location";
    }
    if (
      st?.role !== undefined ||
      st?.gender !== undefined ||
      st?.hair !== undefined ||
      st?.eyes !== undefined ||
      dyn?.relationshipTone !== undefined ||
      dyn?.statusPersistence !== undefined ||
      fallbackRecord.role !== undefined
    ) {
      return "npc";
    }
  }

  return "lore";
}

const ALLOWED_RELATION_TYPES = new Set<string>([
  "located_in",
  "frequent_at",
  "owns",
  "member_of",
  "allied_with",
  "rival_of",
  "met_at",
  "knows",
  "related_to",
  "works_at",
  "lives_in",
  "enemy_of",
]);

const ALLOWED_RELATIONSHIP_TONES = new Set<RelationshipTone>(
  RELATIONSHIP_TONE_LIST.map((item) => item.value)
);

const ALLOWED_STATUS_PERSISTENCE = new Set<NpcStatusPersistence>([
  "transient",
  "anchored",
]);

function normalizeStrictStatusPersistence(
  raw: unknown,
  npcName: string,
  warnings: string[]
): NpcStatusPersistence {
  const rawStr = asTrimmedString(raw);
  if (!rawStr) return "transient";
  const key = rawStr.toLowerCase();
  if (ALLOWED_STATUS_PERSISTENCE.has(key as NpcStatusPersistence)) {
    return key as NpcStatusPersistence;
  }
  warnings.push(
    `NPC «${npcName}»: неизвестный тип статуса «${rawStr}» заменён на «Моментный».`
  );
  return "transient";
}

function normalizeStrictRelationshipTone(
  raw: unknown,
  npcName: string,
  warnings: string[]
): RelationshipTone {
  const rawStr = asTrimmedString(raw);
  if (!rawStr) return "neutral";
  const key = rawStr.toLowerCase();
  if (ALLOWED_RELATIONSHIP_TONES.has(key as RelationshipTone)) {
    return key as RelationshipTone;
  }
  warnings.push(
    `NPC «${npcName}»: неизвестное отношение «${rawStr}» заменено на «Нейтральный».`
  );
  return "neutral";
}

function normalizeStrictRelationType(
  raw: unknown,
  warnings: string[]
): string {
  const rawStr = asTrimmedString(raw);
  const key = rawStr.toLowerCase();
  if (key && ALLOWED_RELATION_TYPES.has(key)) {
    return key;
  }
  if (rawStr) {
    warnings.push(
      `Неизвестный тип связи «${rawStr}» заменён на «Знает».`
    );
  } else {
    warnings.push("Не указан тип связи — использовано «Знает».");
  }
  return "knows";
}

function normalizeNpcTraits(
  raw: JsonRecord,
  idToNameMap: Map<string, string>,
  npcName: string,
  warnings: string[]
): {
  staticTraits: NpcStaticTraits;
  dynamicState: NpcDynamicState;
  currentLocationName: string | null;
} {
  const st = asRecord(raw.staticTraits) ?? {};
  const dyn = asRecord(raw.dynamicState) ?? {};

  const staticTraits: NpcStaticTraits = {
    role: asOptionalTrimmedString(st.role ?? raw.role),
    gender: asOptionalTrimmedString(st.gender ?? raw.gender),
    age: asOptionalTrimmedString(st.age ?? raw.age),
    height: asOptionalTrimmedString(st.height ?? raw.height),
    hair: asOptionalTrimmedString(st.hair ?? raw.hair),
    eyes: asOptionalTrimmedString(st.eyes ?? raw.eyes),
    build: asOptionalTrimmedString(st.build ?? raw.build),
    distinctiveFeatures: asOptionalTrimmedString(
      st.distinctiveFeatures ?? raw.distinctiveFeatures
    ),
    voiceAndManner: asOptionalTrimmedString(
      st.voiceAndManner ?? st.voice ?? raw.voiceAndManner
    ),
    facts: normalizeStringArray(st.facts ?? raw.facts),
  };

  const rawLocId = asTrimmedString(dyn.currentLocationId ?? raw.currentLocationId);
  const currentLocationName =
    asOptionalTrimmedString(
      dyn.currentLocation ??
        dyn.currentLocationName ??
        raw.currentLocation ??
        raw.currentLocationName ??
        raw.location ??
        (rawLocId ? idToNameMap.get(rawLocId) : undefined)
    ) ?? null;

  const dynamicState: NpcDynamicState = {
    currentLocationId: null,
    relationshipTone: normalizeStrictRelationshipTone(
      dyn.relationshipTone ?? raw.relationshipTone,
      npcName,
      warnings
    ),
    relationshipLabel:
      asOptionalTrimmedString(dyn.relationshipLabel ?? raw.relationshipLabel) ??
      null,
    relationshipNote: asString(
      dyn.relationshipNote ?? raw.relationshipNote
    ).trim(),
    lastEncounterSummary: asString(
      dyn.lastEncounterSummary ?? dyn.lastEncounter ?? raw.lastEncounterSummary
    ).trim(),
    currentGoal: asOptionalTrimmedString(dyn.currentGoal ?? raw.currentGoal),
    status: asOptionalTrimmedString(dyn.status ?? raw.status),
    statusPersistence: normalizeStrictStatusPersistence(
      dyn.statusPersistence ?? raw.statusPersistence,
      npcName,
      warnings
    ),
    statusStale: false,
  };

  return { staticTraits, dynamicState, currentLocationName };
}

function normalizeLocationTraits(raw: JsonRecord): {
  staticTraits: LocationStaticTraits;
  dynamicState: LocationDynamicState;
} {
  const st = asRecord(raw.staticTraits) ?? {};
  const dyn = asRecord(raw.dynamicState) ?? {};

  const staticTraits: LocationStaticTraits = {
    region: asOptionalTrimmedString(st.region ?? raw.region),
    atmosphere: asOptionalTrimmedString(st.atmosphere ?? raw.atmosphere),
    description: asString(
      st.description ?? st.summary ?? raw.description ?? raw.summary
    ).trim(),
    landmarks: normalizeStringArray(st.landmarks ?? raw.landmarks),
  };

  const dynamicState: LocationDynamicState = {
    currentCondition: asOptionalTrimmedString(
      dyn.currentCondition ?? raw.currentCondition
    ),
    latestEvents: asOptionalTrimmedString(dyn.latestEvents ?? raw.latestEvents),
  };

  return { staticTraits, dynamicState };
}

function normalizeGenericTraits(raw: JsonRecord): {
  staticTraits: GenericStaticTraits;
  dynamicState: Record<string, unknown>;
} {
  const st = asRecord(raw.staticTraits) ?? {};
  const dyn = asRecord(raw.dynamicState) ?? {};

  const staticTraits: GenericStaticTraits = {
    summary: asString(
      st.summary ?? st.description ?? raw.summary ?? raw.description
    ).trim(),
    facts: normalizeStringArray(st.facts ?? raw.facts),
  };

  const status = asOptionalTrimmedString(dyn.status ?? raw.status);
  const dynamicState: Record<string, unknown> = status ? { status } : {};

  return { staticTraits, dynamicState };
}

function normalizeWorldStatePlan(
  rawWs: unknown,
  idToNameMap: Map<string, string>
): ImportedWorldStatePlan | null {
  const ws = asRecord(rawWs);
  if (!ws) return null;

  const rawLocId = asTrimmedString(ws.currentLocationId);
  const currentLocationName = asTrimmedString(
    ws.currentLocation ??
      ws.currentLocationName ??
      (rawLocId ? idToNameMap.get(rawLocId) : undefined)
  );
  const timeOfDay = asTrimmedString(ws.timeOfDay);
  const dateLabel = asTrimmedString(ws.dateLabel);
  const protagonistStatus = asTrimmedString(ws.protagonistStatus);
  const inventory = normalizeStringArray(ws.inventory);
  const activeQuests = normalizeStringArray(ws.activeQuests);

  const hasContent = Boolean(
    currentLocationName ||
      timeOfDay ||
      dateLabel ||
      protagonistStatus ||
      inventory.length > 0 ||
      activeQuests.length > 0
  );
  if (!hasContent) return null;

  return {
    included: true,
    currentLocationName,
    timeOfDay,
    dateLabel,
    protagonistStatus,
    inventory,
    activeQuests,
  };
}

function looksLikeSingleEntity(obj: JsonRecord): boolean {
  return Boolean(
    typeof obj.name === "string" &&
      (obj.entryType !== undefined ||
        obj.type !== undefined ||
        obj.staticTraits !== undefined ||
        obj.dynamicState !== undefined ||
        obj.aliases !== undefined ||
        obj.facts !== undefined ||
        obj.description !== undefined ||
        obj.summary !== undefined) &&
      !Array.isArray(obj.entities) &&
      !Array.isArray(obj.entries) &&
      !obj.codex
  );
}

/**
 * Parses and normalizes arbitrary AI JSON output (campaign, codex batch,
 * entity array, single entity, or native `.fatum.json` export) into an editable
 * import plan with duplicate detection and link validation.
 */
export function parseAiImportInput(
  rawText: string,
  existingEntries: CodexEntry[]
): AiImportParseResult {
  const parsedRes = extractAndParseJson(rawText);
  if (!parsedRes.ok) {
    return parsedRes;
  }

  const rootVal = parsedRes.value;
  const warnings: string[] = [];

  let sourceFormat: AiImportPlan["sourceFormat"] = "ai_codex";
  let campaign: ImportedCampaignPlan | null = null;
  let story: ImportedStoryPlan | null = null;
  let rawWorldState: unknown = null;
  let rawEntities: unknown[] = [];
  let rawLinks: unknown[] = [];
  const bundleIdToName = new Map<string, string>();

  const normalizePersonVal = (val: unknown): NarrativePerson => {
    const s = asTrimmedString(val).toLowerCase();
    return s === "first" || s === "1" || s === "1st" ? "first" : "third";
  };

  const normalizeTenseVal = (val: unknown): NarrativeTense => {
    const s = asTrimmedString(val).toLowerCase();
    return s === "present" ? "present" : "past";
  };

  if (Array.isArray(rootVal)) {
    sourceFormat = rootVal.length === 1 ? "ai_single" : "ai_codex";
    rawEntities = rootVal;
  } else {
    const obj = asRecord(rootVal);
    if (!obj) {
      return {
        ok: false,
        error:
          "Корневой элемент JSON должен быть объектом `{...}` или массивом сущностей `[...]`.",
      };
    }

    if (obj.format === "fatum_chat_bundle") {
      sourceFormat = "fatum_bundle";
      const chatMeta = asRecord(obj.chat);
      const codexObj = asRecord(obj.codex);
      const gmConfig = asRecord(chatMeta?.gmConfig);
      const storyConfig = asRecord(chatMeta?.storyConfig);
      const scenesArr = Array.isArray(obj.scenes) ? obj.scenes : [];
      const firstSceneObj = asRecord(scenesArr[0]);

      rawWorldState = obj.worldState ?? null;
      rawEntities = Array.isArray(codexObj?.entities) ? codexObj.entities : [];
      rawLinks = Array.isArray(codexObj?.links) ? codexObj.links : [];

      for (const item of rawEntities) {
        const rec = asRecord(item);
        const id = asTrimmedString(rec?.id);
        const name = asTrimmedString(rec?.name);
        if (id && name) {
          bundleIdToName.set(id, name);
        }
      }

      if (obj.mode === "story" || storyConfig) {
        const povId = asTrimmedString(storyConfig?.defaultPovEntryId);
        story = {
          title: asTrimmedString(chatMeta?.title) || "Импортированная История",
          firstChapterTitle:
            asTrimmedString(firstSceneObj?.title) || "Глава 1",
          synopsis: asString(storyConfig?.synopsis).trim(),
          stylePassport: asString(storyConfig?.stylePassport).trim(),
          styleSample: asString(storyConfig?.styleSample).trim(),
          defaultPerson: normalizePersonVal(storyConfig?.defaultPerson),
          defaultTense: normalizeTenseVal(storyConfig?.defaultTense),
          povCharacterName: povId ? (bundleIdToName.get(povId) ?? null) : null,
          openingPassage: "",
        };
      } else if (obj.mode === "gm" || gmConfig) {
        campaign = {
          title: asTrimmedString(chatMeta?.title) || "Импортированная кампания",
          systemPrompt: asString(gmConfig?.systemPrompt).trim(),
          openingMessage: asString(gmConfig?.openingPrompt).trim(),
          firstSceneTitle:
            asTrimmedString(firstSceneObj?.title) || "Сцена 1",
          hiddenRules: Array.isArray(gmConfig?.hiddenRules)
            ? createDefaultHiddenRulesForParser(gmConfig.hiddenRules)
            : undefined,
          defaultOocTtl:
            typeof gmConfig?.defaultOocTtl === "number"
              ? gmConfig.defaultOocTtl
              : undefined,
        };
      }
    } else if (looksLikeSingleEntity(obj)) {
      sourceFormat = "ai_single";
      rawEntities = [obj];
    } else {
      const storyObj = asRecord(obj.story) ?? obj;
      const campaignObj = asRecord(obj.campaign) ?? obj;
      const codexObj = asRecord(obj.codex);

      const hasStoryFields = Boolean(
        asRecord(obj.story) ||
          asTrimmedString(storyObj.stylePassport) ||
          asTrimmedString(storyObj.styleSample) ||
          asTrimmedString(storyObj.synopsis) ||
          asTrimmedString(storyObj.firstChapterTitle) ||
          asTrimmedString(storyObj.openingPassage) ||
          asTrimmedString(storyObj.povCharacterName) ||
          storyObj.defaultPerson !== undefined ||
          storyObj.defaultTense !== undefined
      );

      const hasCampaignFields = Boolean(
        !hasStoryFields &&
          (asRecord(obj.campaign) ||
            asTrimmedString(campaignObj.systemPrompt) ||
            asTrimmedString(campaignObj.openingMessage) ||
            asTrimmedString(campaignObj.openingPrompt) ||
            (asTrimmedString(campaignObj.title) &&
              (obj.entities !== undefined ||
                codexObj !== null ||
                obj.worldState !== undefined)))
      );

      if (hasStoryFields) {
        sourceFormat = "ai_story";
        story = {
          title:
            asTrimmedString(storyObj.title ?? storyObj.name) ||
            "Новая История",
          firstChapterTitle:
            asTrimmedString(
              storyObj.firstChapterTitle ??
                storyObj.chapterTitle ??
                storyObj.firstSceneTitle
            ) || "Глава 1",
          synopsis: asString(
            storyObj.synopsis ?? storyObj.premise ?? storyObj.systemPrompt
          ).trim(),
          stylePassport: asString(
            storyObj.stylePassport ?? storyObj.style ?? storyObj.styleRules
          ).trim(),
          styleSample: asString(
            storyObj.styleSample ?? storyObj.sample ?? storyObj.proseSample
          ).trim(),
          defaultPerson: normalizePersonVal(
            storyObj.defaultPerson ?? storyObj.narrativePerson ?? storyObj.person
          ),
          defaultTense: normalizeTenseVal(
            storyObj.defaultTense ?? storyObj.narrativeTense ?? storyObj.tense
          ),
          povCharacterName:
            asOptionalTrimmedString(
              storyObj.povCharacterName ??
                storyObj.povCharacter ??
                storyObj.focalCharacter
            ) ?? null,
          openingPassage: asString(
            storyObj.openingPassage ??
              storyObj.openingMessage ??
              storyObj.firstPassage
          ).trim(),
        };
      } else if (hasCampaignFields) {
        sourceFormat = "ai_campaign";
        campaign = {
          title:
            asTrimmedString(campaignObj.title ?? campaignObj.name) ||
            "Новая кампания",
          systemPrompt: asString(campaignObj.systemPrompt).trim(),
          openingMessage: asString(
            campaignObj.openingMessage ??
              campaignObj.openingPrompt ??
              campaignObj.firstMessage
          ).trim(),
          firstSceneTitle:
            asTrimmedString(
              campaignObj.firstSceneTitle ?? campaignObj.sceneTitle
            ) || "Сцена 1",
        };
      }

      rawWorldState =
        obj.worldState ?? asRecord(obj.campaign)?.worldState ?? null;

      if (Array.isArray(obj.entities)) {
        rawEntities = obj.entities;
      } else if (Array.isArray(codexObj?.entities)) {
        rawEntities = codexObj.entities;
      } else if (Array.isArray(obj.entries)) {
        rawEntities = obj.entries;
      } else if (Array.isArray(obj.items)) {
        rawEntities = obj.items;
      } else {
        // Support split arrays like { npcs: [...], locations: [...] } if a chatbot emitted them
        const splitLists: unknown[] = [];
        for (const [key, fallbackType] of [
          ["npcs", "npc"],
          ["locations", "location"],
          ["factions", "faction"],
          ["lore", "lore"],
        ] as const) {
          const arr = obj[key];
          if (Array.isArray(arr)) {
            for (const entry of arr) {
              const rec = asRecord(entry);
              if (rec) {
                splitLists.push({
                  ...rec,
                  entryType: rec.entryType ?? fallbackType,
                });
              }
            }
          }
        }
        rawEntities = splitLists;
      }

      if (Array.isArray(obj.links)) {
        rawLinks = obj.links;
      } else if (Array.isArray(codexObj?.links)) {
        rawLinks = codexObj.links;
      }
    }
  }

  // Build existing lookup (trimmed, case-insensitive)
  const existingByName = new Map<string, CodexEntry>();
  for (const existing of existingEntries) {
    const key = existing.name.trim().toLowerCase();
    if (key && !existingByName.has(key)) {
      existingByName.set(key, existing);
    }
    if (existing.id && existing.name.trim()) {
      bundleIdToName.set(existing.id, existing.name.trim());
    }
  }

  const entities: ImportedEntityPlan[] = [];
  const seenImportedNames = new Set<string>();

  rawEntities.forEach((rawItem, idx) => {
    const rec = asRecord(rawItem);
    if (!rec) return;

    const name = asTrimmedString(rec.name ?? rec.title);
    if (!name) {
      warnings.push(`Пропущена запись Кодекса #${idx + 1}: не указано имя.`);
      return;
    }

    const nameKey = name.toLowerCase();
    if (seenImportedNames.has(nameKey)) {
      warnings.push(
        `Повторяющаяся запись в JSON «${name}» — оставлен первый вариант.`
      );
      return;
    }
    seenImportedNames.add(nameKey);

    const entryType = normalizeEntryType(rec.entryType ?? rec.type, rec);
    const aliases = normalizeAliasList(rec.aliases, name);
    const isActiveInScene = asBoolean(
      rec.isActiveInScene,
      entryType === "npc" || entryType === "location"
    );
    const alwaysInclude = asBoolean(rec.alwaysInclude, false);
    const secretNotes = asString(
      rec.secretNotes ?? rec.hiddenMotives ?? rec.secrets
    ).trim();

    let staticTraits:
      | NpcStaticTraits
      | LocationStaticTraits
      | GenericStaticTraits;
    let dynamicState:
      | NpcDynamicState
      | LocationDynamicState
      | Record<string, unknown>;
    let currentLocationName: string | null = null;

    if (entryType === "npc") {
      const normalized = normalizeNpcTraits(rec, bundleIdToName, name, warnings);
      staticTraits = normalized.staticTraits;
      dynamicState = normalized.dynamicState;
      currentLocationName = normalized.currentLocationName;
    } else if (entryType === "location") {
      const normalized = normalizeLocationTraits(rec);
      staticTraits = normalized.staticTraits;
      dynamicState = normalized.dynamicState;
    } else {
      const normalized = normalizeGenericTraits(rec);
      staticTraits = normalized.staticTraits;
      dynamicState = normalized.dynamicState;
    }

    const existingMatch = existingByName.get(nameKey) ?? null;

    entities.push({
      tempId: `import-entity-${idx}-${nameKey}`,
      included: true,
      existingMatchId: existingMatch ? existingMatch.id : null,
      conflictAction: "skip",
      entryType,
      name,
      aliases,
      staticTraits,
      dynamicState,
      currentLocationName,
      secretNotes,
      isActiveInScene,
      alwaysInclude,
    });
  });

  const knownNames = new Set<string>([
    ...existingByName.keys(),
    ...entities.map((e) => e.name.trim().toLowerCase()),
  ]);

  const links: ImportedLinkPlan[] = [];
  let brokenLinksCount = 0;

  rawLinks.forEach((rawLink, idx) => {
    const rec = asRecord(rawLink);
    if (!rec) return;

    const rawSourceId = asTrimmedString(rec.sourceId);
    const rawTargetId = asTrimmedString(rec.targetId);

    const fromName = asTrimmedString(
      rec.from ??
        rec.fromName ??
        rec.sourceName ??
        rec.source ??
        (rawSourceId ? bundleIdToName.get(rawSourceId) : undefined)
    );
    const toName = asTrimmedString(
      rec.to ??
        rec.toName ??
        rec.targetName ??
        rec.target ??
        (rawTargetId ? bundleIdToName.get(rawTargetId) : undefined)
    );
    const note = asString(rec.note ?? rec.description).trim();

    if (!fromName || !toName) {
      brokenLinksCount += 1;
      warnings.push(
        `Пропущена связь #${idx + 1}: не указаны оба имени (from / to).`
      );
      return;
    }

    const relationType = normalizeStrictRelationType(
      rec.relationType ?? rec.type,
      warnings
    );

    let warning: string | null = null;
    const fromKey = fromName.toLowerCase();
    const toKey = toName.toLowerCase();

    if (fromKey === toKey) {
      warning = `Связь «${fromName}» ссылается сама на себя.`;
    } else if (!knownNames.has(fromKey) || !knownNames.has(toKey)) {
      const missing: string[] = [];
      if (!knownNames.has(fromKey)) missing.push(`«${fromName}»`);
      if (!knownNames.has(toKey)) missing.push(`«${toName}»`);
      warning = `Не найдена сущность для связи: ${missing.join(", ")}.`;
    }

    if (warning) {
      brokenLinksCount += 1;
      warnings.push(warning);
    }

    links.push({
      tempId: `import-link-${idx}-${fromKey}-${toKey}`,
      included: warning === null,
      fromName,
      toName,
      relationType,
      note,
      warning,
    });
  });

  const worldState = normalizeWorldStatePlan(rawWorldState, bundleIdToName);

  if (
    !campaign &&
    !story &&
    !worldState &&
    entities.length === 0 &&
    links.length === 0
  ) {
    return {
      ok: false,
      error:
        "JSON распознан, но в нём нет данных проекта, World State или записей Кодекса (ожидаются поля `title`/`synopsis`/`systemPrompt` или `entities`/`name`).",
    };
  }

  const npcCount = entities.filter((e) => e.entryType === "npc").length;
  const locationCount = entities.filter(
    (e) => e.entryType === "location"
  ).length;
  const otherCount = entities.length - npcCount - locationCount;
  const duplicatesCount = entities.filter(
    (e) => e.existingMatchId !== null
  ).length;
  const validLinksCount = links.filter((l) => l.warning === null).length;

  return {
    ok: true,
    plan: {
      sourceFormat,
      campaign,
      story,
      worldState,
      entities,
      links,
      warnings,
      stats: {
        hasCampaign: campaign !== null,
        hasStory: story !== null,
        hasWorldState: worldState !== null,
        totalEntities: entities.length,
        npcCount,
        locationCount,
        otherCount,
        duplicatesCount,
        linksCount: validLinksCount,
        brokenLinksCount,
        warningsCount: warnings.length,
      },
    },
  };
}
