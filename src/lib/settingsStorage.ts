import type {
  ApiProfile,
  AppearanceSettings,
  AppSettings,
  ArchivistSettings,
  ArchivistTriggerMode,
  GeneralSettings,
  GenerationPreset,
  GenerationSettings,
  PromptsSettings,
  SamplerKey,
  SamplerParam,
  SuggestionsSettings,
  TtsAudioFormat,
  TtsFilterMode,
  TtsProvider,
  TtsSettings,
} from "../types";
import {
  DEFAULT_CUSTOM_THEME,
  DEFAULT_THEME_PRESET,
  getThemePreset,
  isThemeSelectionId,
  normalizeHex,
} from "./themes";
import {
  isTauriRuntime,
  loadSettingsIpc,
  saveSettingsIpc,
} from "./tauriApi";

export const SETTINGS_STORAGE_KEY = "fatum_settings_v1";

export const GENERATION_PRESETS: GenerationPreset[] = [
  {
    id: "balanced",
    name: "Balanced",
    description: "Умеренная вариативность для стабильных диалогов и RP.",
    contextLength: 16384,
    max_tokens: { enabled: true, value: 1024 },
    temperature: { enabled: true, value: 0.75 },
    top_p: { enabled: false, value: 0.9 },
    min_p: { enabled: false, value: 0.05 },
    top_k: { enabled: false, value: 40 },
    repetition_penalty: { enabled: false, value: 1.05 },
    frequency_penalty: { enabled: false, value: 0.0 },
    presence_penalty: { enabled: false, value: 0.0 },
  },
  {
    id: "creative_rp",
    name: "Creative RP",
    description: "Живые описания и свободный темп с мягким Min P.",
    contextLength: 32768,
    max_tokens: { enabled: true, value: 1536 },
    temperature: { enabled: true, value: 1.0 },
    top_p: { enabled: false, value: 0.95 },
    min_p: { enabled: true, value: 0.06 },
    top_k: { enabled: false, value: 0 },
    repetition_penalty: { enabled: false, value: 1.08 },
    frequency_penalty: { enabled: false, value: 0.0 },
    presence_penalty: { enabled: false, value: 0.0 },
  },
  {
    id: "deterministic",
    name: "Deterministic",
    description: "Предсказуемые, точные ответы с минимумом случайности.",
    contextLength: 16384,
    max_tokens: { enabled: true, value: 1024 },
    temperature: { enabled: true, value: 0.2 },
    top_p: { enabled: true, value: 0.85 },
    min_p: { enabled: false, value: 0.05 },
    top_k: { enabled: false, value: 20 },
    repetition_penalty: { enabled: false, value: 1.0 },
    frequency_penalty: { enabled: false, value: 0.0 },
    presence_penalty: { enabled: false, value: 0.0 },
  },
];

export const DEFAULT_SUGGESTIONS_PROMPT = `Ты помогаешь игроку в текстовой ролевой игре придумать 3 коротких, живых варианта следующего хода от лица персонажа игрока ({{user}}).

Ключевые правила:
1. Отвечай на ГЛАВНЫЙ АКТУАЛЬНЫЙ МОМЕНТ в самом конце последнего сообщения (прямой вопрос, пауза, действие или вызов, обращённый к {{user}}). Не реагируй на шутки из начала сообщения так, будто финальной реплики не было.
2. Держись характера {{user}}, его отношений с персонажами в сцене и фактов сцены. Не выдумывай с потолка новых персонажей, предметы одежды или левые сюжетные ветки.
3. Точно подстраивайся под стиль последних реплик самого игрока (1-е или 3-е лицо, оформление диалогов и действий, длина, темп). Если игрок ещё не писал, используй естественный живой стиль без лишнего пафоса.
4. Запрещено писать 3 варианта по одному шаблону (например, начинать каждый с «Я [делаю X]. — [говорю Y]»). Меняй конструкцию: один вариант может начинаться сразу с реплики, другой — с короткого жеста и паузы, третий — с действия.
5. Запрещены заезженные ИИ-штампы («тихо хмыкаю», «отряхиваю невидимые пылинки», «понимающий взгляд», «кривая усмешка», «лениво опираясь»). Пиши на чистом, грамотном, разговорном русском без искажённых слов.
6. Три варианта должны давать реально разный выбор по смыслу (например: честный/прямой ответ, уход через иронию или встречный вопрос, неожиданное действие или перевод фокуса).
7. label — конкретный короткий ярлык хода (1–3 слова по сути выбора, например: «Выбрать её», «Отшутиться», «Перевести на капитана», а не общие слова вроде «Иронично ответить»).
8. Длина text — 1–3 готовых к отправке предложения строго от лица {{user}}, без реплик и реакций за других персонажей.`;

export const DEFAULT_SETTINGS: AppSettings = {
  version: 2,
  general: {
    sendShortcut: "enter",
    autoScroll: true,
    confirmDeleteChat: true,
    streaming: true,
    musicEnabled: false,
    musicFolderPath: null,
    musicVolume: 25,
  },
  appearance: {
    themePreset: DEFAULT_THEME_PRESET,
    customTheme: { ...DEFAULT_CUSTOM_THEME },
    readingFontSize: 15,
    readingLineHeight: 1.65,
    readingMaxWidth: 720,
    showTimestamps: true,
    showTokenCount: false,
  },
  connections: {
    activeProfileId: "local-ollama",
    profiles: [
      {
        id: "openrouter",
        name: "OpenRouter",
        baseUrl: "https://openrouter.ai/api/v1",
        apiKey: "",
        modelId: "meta-llama/llama-3.3-70b-instruct",
      },
      {
        id: "local-ollama",
        name: "Local (Ollama / llama.cpp)",
        baseUrl: "http://localhost:11434/v1",
        apiKey: "",
        modelId: "Llama-3.3-70B-Instruct",
      },
    ],
  },
  generation: {
    activePresetId: "balanced",
    contextLength: 16384,
    max_tokens: { enabled: true, value: 1024 },
    temperature: { enabled: true, value: 0.75 },
    top_p: { enabled: false, value: 0.9 },
    min_p: { enabled: false, value: 0.05 },
    top_k: { enabled: false, value: 40 },
    repetition_penalty: { enabled: false, value: 1.05 },
    frequency_penalty: { enabled: false, value: 0.0 },
    presence_penalty: { enabled: false, value: 0.0 },
    excludedByModel: {},
  },
  prompts: {
    persona: {
      name: "Вы",
      description: "",
    },
    globalSystemPrompt:
      "Веди повествование в спокойном литературном стиле, избегай повторов и удерживай детали сцены.",
    useBasePromptInGm: false,
    gmGlobalSystemPrompt: "",
    matureModeEnabled: false,
    maturePrompt: "",
  },
  archivist: {
    enabled: true,
    profileId: null,
    modelOverride: "",
    triggerMode: "on_scene_close",
    everyNTurns: 6,
    autoApply: false,
    autoSummarizeOnSceneClose: true,
  },
  suggestions: {
    profileId: null,
    modelOverride: null,
    customPrompt: null,
  },
  tts: {
    enabled: true,
    provider: "system",
    autoPlay: false,
    filterMode: "all",
    speed: 1.0,
    volume: 100,
    duckBackgroundMusic: true,
    systemVoiceId: null,
    baseUrl: "https://api.openai.com/v1",
    apiKey: "",
    model: "gpt-4o-mini-tts",
    voice: "alloy",
    format: "mp3",
    localServerAutoStart: false,
    localServerCommand: "",
  },
};

export const GOOGLE_AI_STUDIO_PROFILE_TEMPLATE: Omit<ApiProfile, "id"> = {
  name: "Google AI Studio (Gemini)",
  baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
  apiKey: "",
  modelId: "gemini-3.5-flash-lite",
};

function migrateSampler(
  rawGen: Record<string, unknown>,
  snakeKey: SamplerKey,
  camelKey: string | null,
  fallback: SamplerParam
): SamplerParam {
  const candidate =
    rawGen[snakeKey] !== undefined
      ? rawGen[snakeKey]
      : camelKey
        ? rawGen[camelKey]
        : undefined;

  if (typeof candidate === "number" && Number.isFinite(candidate)) {
    return { enabled: fallback.enabled, value: candidate };
  }

  if (candidate && typeof candidate === "object") {
    const obj = candidate as { enabled?: unknown; value?: unknown };
    const value =
      typeof obj.value === "number" && Number.isFinite(obj.value)
        ? obj.value
        : fallback.value;
    const enabled =
      typeof obj.enabled === "boolean" ? obj.enabled : fallback.enabled;
    return { enabled, value };
  }

  return { ...fallback };
}

function mergeGeneration(rawGen: unknown): GenerationSettings {
  const def = DEFAULT_SETTINGS.generation;
  if (!rawGen || typeof rawGen !== "object" || Array.isArray(rawGen)) {
    return { ...def };
  }

  const obj = rawGen as Record<string, unknown>;
  const activePresetId =
    obj.activePresetId === "balanced" ||
    obj.activePresetId === "creative_rp" ||
    obj.activePresetId === "deterministic" ||
    obj.activePresetId === "custom"
      ? obj.activePresetId
      : def.activePresetId;

  const contextLength =
    typeof obj.contextLength === "number" && Number.isFinite(obj.contextLength)
      ? obj.contextLength
      : def.contextLength;

  const excludedByModel =
    obj.excludedByModel &&
    typeof obj.excludedByModel === "object" &&
    !Array.isArray(obj.excludedByModel)
      ? (obj.excludedByModel as Record<string, SamplerKey[]>)
      : {};

  return {
    activePresetId,
    contextLength,
    autoSyncContext:
      typeof obj.autoSyncContext === "boolean" ? obj.autoSyncContext : false,
    max_tokens: migrateSampler(obj, "max_tokens", "maxTokens", def.max_tokens),
    temperature: migrateSampler(obj, "temperature", null, def.temperature),
    top_p: migrateSampler(obj, "top_p", "topP", def.top_p),
    min_p: migrateSampler(obj, "min_p", "minP", def.min_p),
    top_k: migrateSampler(obj, "top_k", "topK", def.top_k),
    repetition_penalty: migrateSampler(
      obj,
      "repetition_penalty",
      "repetitionPenalty",
      def.repetition_penalty
    ),
    frequency_penalty: migrateSampler(
      obj,
      "frequency_penalty",
      "frequencyPenalty",
      def.frequency_penalty
    ),
    presence_penalty: migrateSampler(
      obj,
      "presence_penalty",
      "presencePenalty",
      def.presence_penalty
    ),
    excludedByModel,
  };
}

function mergeArchivist(
  rawArchivist: unknown,
  profiles: ApiProfile[]
): ArchivistSettings {
  const def = DEFAULT_SETTINGS.archivist;
  if (
    !rawArchivist ||
    typeof rawArchivist !== "object" ||
    Array.isArray(rawArchivist)
  ) {
    return { ...def };
  }

  const obj = rawArchivist as Record<string, unknown>;
  const triggerMode: ArchivistTriggerMode =
    obj.triggerMode === "manual" ||
    obj.triggerMode === "on_scene_close" ||
    obj.triggerMode === "every_n_turns"
      ? obj.triggerMode
      : def.triggerMode;

  const rawN =
    typeof obj.everyNTurns === "number" && Number.isFinite(obj.everyNTurns)
      ? Math.round(obj.everyNTurns)
      : def.everyNTurns;

  const rawProfileId =
    typeof obj.profileId === "string" &&
    profiles.some((p) => p.id === obj.profileId)
      ? obj.profileId
      : null;

  return {
    enabled: typeof obj.enabled === "boolean" ? obj.enabled : def.enabled,
    profileId: rawProfileId,
    modelOverride:
      typeof obj.modelOverride === "string"
        ? obj.modelOverride
        : def.modelOverride,
    triggerMode,
    everyNTurns: Math.max(2, Math.min(20, rawN)),
    autoApply:
      typeof obj.autoApply === "boolean" ? obj.autoApply : def.autoApply,
    autoSummarizeOnSceneClose:
      typeof obj.autoSummarizeOnSceneClose === "boolean"
        ? obj.autoSummarizeOnSceneClose
        : def.autoSummarizeOnSceneClose,
  };
}

function mergeSuggestions(
  rawSuggestions: unknown,
  profiles: ApiProfile[]
): SuggestionsSettings {
  const def = DEFAULT_SETTINGS.suggestions;
  if (
    !rawSuggestions ||
    typeof rawSuggestions !== "object" ||
    Array.isArray(rawSuggestions)
  ) {
    return { ...def };
  }

  const obj = rawSuggestions as Record<string, unknown>;
  const rawProfileId =
    typeof obj.profileId === "string" &&
    profiles.some((p) => p.id === obj.profileId)
      ? obj.profileId
      : null;
  const modelOverride =
    typeof obj.modelOverride === "string" && obj.modelOverride.trim()
      ? obj.modelOverride
      : null;
  const customPrompt =
    typeof obj.customPrompt === "string" ? obj.customPrompt : null;

  return {
    profileId: rawProfileId,
    modelOverride,
    customPrompt,
  };
}

function mergeGeneral(rawGeneral: unknown): GeneralSettings {
  const def = DEFAULT_SETTINGS.general;
  if (
    !rawGeneral ||
    typeof rawGeneral !== "object" ||
    Array.isArray(rawGeneral)
  ) {
    return { ...def };
  }

  const obj = rawGeneral as Record<string, unknown>;
  const sendShortcut =
    obj.sendShortcut === "enter" || obj.sendShortcut === "ctrl_enter"
      ? obj.sendShortcut
      : def.sendShortcut;

  const rawVolume =
    typeof obj.musicVolume === "number" && Number.isFinite(obj.musicVolume)
      ? Math.round(obj.musicVolume)
      : def.musicVolume;

  const musicFolderPath =
    typeof obj.musicFolderPath === "string" && obj.musicFolderPath.trim()
      ? obj.musicFolderPath
      : null;

  return {
    sendShortcut,
    autoScroll:
      typeof obj.autoScroll === "boolean" ? obj.autoScroll : def.autoScroll,
    confirmDeleteChat:
      typeof obj.confirmDeleteChat === "boolean"
        ? obj.confirmDeleteChat
        : def.confirmDeleteChat,
    streaming:
      typeof obj.streaming === "boolean" ? obj.streaming : def.streaming,
    musicEnabled:
      typeof obj.musicEnabled === "boolean"
        ? obj.musicEnabled
        : def.musicEnabled,
    musicFolderPath,
    musicVolume: Math.max(0, Math.min(100, rawVolume)),
  };
}

function mergePrompts(rawPrompts: unknown): PromptsSettings {
  const def = DEFAULT_SETTINGS.prompts;
  if (!rawPrompts || typeof rawPrompts !== "object" || Array.isArray(rawPrompts)) {
    return {
      ...def,
      persona: { ...def.persona },
    };
  }

  const obj = rawPrompts as Record<string, unknown>;
  const rawPersona =
    obj.persona && typeof obj.persona === "object" && !Array.isArray(obj.persona)
      ? (obj.persona as Record<string, unknown>)
      : null;

  return {
    persona: {
      name:
        typeof rawPersona?.name === "string"
          ? rawPersona.name
          : def.persona.name,
      description:
        typeof rawPersona?.description === "string"
          ? rawPersona.description
          : def.persona.description,
    },
    globalSystemPrompt:
      typeof obj.globalSystemPrompt === "string"
        ? obj.globalSystemPrompt
        : def.globalSystemPrompt,
    useBasePromptInGm:
      typeof obj.useBasePromptInGm === "boolean"
        ? obj.useBasePromptInGm
        : def.useBasePromptInGm,
    gmGlobalSystemPrompt:
      typeof obj.gmGlobalSystemPrompt === "string"
        ? obj.gmGlobalSystemPrompt
        : def.gmGlobalSystemPrompt,
    matureModeEnabled:
      typeof obj.matureModeEnabled === "boolean"
        ? obj.matureModeEnabled
        : def.matureModeEnabled,
    maturePrompt:
      typeof obj.maturePrompt === "string"
        ? obj.maturePrompt
        : def.maturePrompt,
  };
}

function mergeTts(rawTts: unknown): TtsSettings {
  const def = DEFAULT_SETTINGS.tts;
  if (!rawTts || typeof rawTts !== "object" || Array.isArray(rawTts)) {
    return { ...def };
  }

  const obj = rawTts as Record<string, unknown>;
  const provider: TtsProvider =
    obj.provider === "system" || obj.provider === "openai_compatible"
      ? obj.provider
      : def.provider;
  const filterMode: TtsFilterMode =
    obj.filterMode === "all" || obj.filterMode === "dialogue_only"
      ? obj.filterMode
      : def.filterMode;
  const format: TtsAudioFormat =
    obj.format === "mp3" || obj.format === "opus" || obj.format === "wav"
      ? obj.format
      : def.format;

  const rawSpeed =
    typeof obj.speed === "number" && Number.isFinite(obj.speed)
      ? obj.speed
      : def.speed;
  const rawVolume =
    typeof obj.volume === "number" && Number.isFinite(obj.volume)
      ? Math.round(obj.volume)
      : def.volume;

  return {
    enabled: typeof obj.enabled === "boolean" ? obj.enabled : def.enabled,
    provider,
    autoPlay: typeof obj.autoPlay === "boolean" ? obj.autoPlay : def.autoPlay,
    filterMode,
    speed: Math.max(0.5, Math.min(2.0, Number(rawSpeed.toFixed(2)))),
    volume: Math.max(0, Math.min(100, rawVolume)),
    duckBackgroundMusic:
      typeof obj.duckBackgroundMusic === "boolean"
        ? obj.duckBackgroundMusic
        : def.duckBackgroundMusic,
    systemVoiceId:
      typeof obj.systemVoiceId === "string" && obj.systemVoiceId.trim()
        ? obj.systemVoiceId.trim()
        : null,
    baseUrl: typeof obj.baseUrl === "string" ? obj.baseUrl : def.baseUrl,
    apiKey: typeof obj.apiKey === "string" ? obj.apiKey : def.apiKey,
    model: typeof obj.model === "string" ? obj.model : def.model,
    voice: typeof obj.voice === "string" ? obj.voice : def.voice,
    format,
    localServerAutoStart:
      typeof obj.localServerAutoStart === "boolean"
        ? obj.localServerAutoStart
        : def.localServerAutoStart,
    localServerCommand:
      typeof obj.localServerCommand === "string"
        ? obj.localServerCommand
        : def.localServerCommand,
  };
}

function mergeAppearance(rawAppearance: unknown): AppearanceSettings {
  const def = DEFAULT_SETTINGS.appearance;
  if (
    !rawAppearance ||
    typeof rawAppearance !== "object" ||
    Array.isArray(rawAppearance)
  ) {
    return {
      ...def,
      customTheme: { ...def.customTheme },
    };
  }

  const obj = rawAppearance as Record<string, unknown>;
  const themePreset = isThemeSelectionId(obj.themePreset)
    ? obj.themePreset
    : def.themePreset;
  const presetFallback =
    themePreset === "custom"
      ? DEFAULT_CUSTOM_THEME
      : getThemePreset(themePreset).colors;
  const rawCustom =
    obj.customTheme &&
    typeof obj.customTheme === "object" &&
    !Array.isArray(obj.customTheme)
      ? (obj.customTheme as Record<string, unknown>)
      : null;

  return {
    themePreset,
    customTheme: {
      background:
        normalizeHex(
          typeof rawCustom?.background === "string" ? rawCustom.background : ""
        ) ?? presetFallback.background,
      foreground:
        normalizeHex(
          typeof rawCustom?.foreground === "string" ? rawCustom.foreground : ""
        ) ?? presetFallback.foreground,
      accent:
        normalizeHex(
          typeof rawCustom?.accent === "string" ? rawCustom.accent : ""
        ) ?? presetFallback.accent,
    },
    readingFontSize:
      typeof obj.readingFontSize === "number" &&
      Number.isFinite(obj.readingFontSize)
        ? obj.readingFontSize
        : def.readingFontSize,
    readingLineHeight:
      typeof obj.readingLineHeight === "number" &&
      Number.isFinite(obj.readingLineHeight)
        ? obj.readingLineHeight
        : def.readingLineHeight,
    readingMaxWidth:
      typeof obj.readingMaxWidth === "number" &&
      Number.isFinite(obj.readingMaxWidth)
        ? obj.readingMaxWidth
        : def.readingMaxWidth,
    showTimestamps:
      typeof obj.showTimestamps === "boolean"
        ? obj.showTimestamps
        : def.showTimestamps,
    showTokenCount:
      typeof obj.showTokenCount === "boolean"
        ? obj.showTokenCount
        : def.showTokenCount,
  };
}

export function mergeSettings(raw: Partial<AppSettings>): AppSettings {
  const profiles =
    Array.isArray(raw.connections?.profiles) &&
    raw.connections.profiles.length > 0
      ? raw.connections.profiles
      : DEFAULT_SETTINGS.connections.profiles;

  const activeProfileId =
    raw.connections?.activeProfileId &&
    profiles.some((p) => p.id === raw.connections?.activeProfileId)
      ? raw.connections.activeProfileId
      : profiles[0].id;

  return {
    version: 2,
    general: mergeGeneral(raw.general),
    appearance: mergeAppearance(raw.appearance),
    connections: {
      activeProfileId,
      profiles,
    },
    generation: mergeGeneration(raw.generation),
    prompts: mergePrompts(raw.prompts),
    archivist: mergeArchivist(raw.archivist, profiles),
    suggestions: mergeSuggestions(raw.suggestions, profiles),
    tts: mergeTts(raw.tts),
  };
}

export function loadSettingsLocal(): AppSettings {
  try {
    const serialized = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!serialized) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(serialized) as Partial<AppSettings>;
    if (!parsed || typeof parsed !== "object") return DEFAULT_SETTINGS;
    return mergeSettings(parsed);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function loadSettingsAsync(): Promise<AppSettings> {
  if (isTauriRuntime()) {
    try {
      const disk = await loadSettingsIpc();
      if (disk && typeof disk === "object" && !Array.isArray(disk)) {
        return mergeSettings(disk);
      }
      return DEFAULT_SETTINGS;
    } catch {
      return loadSettingsLocal();
    }
  }
  return loadSettingsLocal();
}

let saveTimer: number | null = null;

export function saveSettingsDebounced(
  settings: AppSettings,
  delayMs = 300
): void {
  if (isTauriRuntime()) {
    if (saveTimer !== null) {
      window.clearTimeout(saveTimer);
    }
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      void saveSettingsIpc(settings).catch(() => {
        saveSettingsLocal(settings);
      });
    }, delayMs);
    return;
  }

  saveSettingsLocal(settings);
}

export async function saveSettingsImmediate(
  settings: AppSettings
): Promise<void> {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }

  if (isTauriRuntime()) {
    await saveSettingsIpc(settings);
  } else {
    saveSettingsLocal(settings);
  }
}

function saveSettingsLocal(settings: AppSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function clearStoredSettings(): void {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }

  try {
    window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }

  if (isTauriRuntime()) {
    void saveSettingsIpc(DEFAULT_SETTINGS).catch(() => {});
  }
}

export function serializeSettings(settings: AppSettings): string {
  return JSON.stringify(settings, null, 2);
}

export function parseImportedSettings(json: string): AppSettings {
  const parsed = JSON.parse(json) as Partial<AppSettings>;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Некорректный формат файла настроек");
  }
  return mergeSettings(parsed);
}
