import type { ThemeColors, ThemeSelectionId } from "../lib/themes";
export type { ThemeColors, ThemeSelectionId };

export type SendShortcut = "enter" | "ctrl_enter";

export type GenerationPresetId =
  | "balanced"
  | "creative_rp"
  | "deterministic"
  | "custom";

export interface SamplerParam {
  enabled: boolean;
  value: number;
}

export type SamplerKey =
  | "max_tokens"
  | "temperature"
  | "top_p"
  | "min_p"
  | "top_k"
  | "repetition_penalty"
  | "frequency_penalty"
  | "presence_penalty";

export interface ModelCapabilities {
  id: string;
  name?: string;
  contextLength?: number;
  maxCompletionTokens?: number;
  supportedParameters?: string[];
}

export interface ApiProfile {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  cachedModels?: ModelCapabilities[];
}

export interface GenerationPreset {
  id: Exclude<GenerationPresetId, "custom">;
  name: string;
  description: string;
  contextLength: number;
  max_tokens: SamplerParam;
  temperature: SamplerParam;
  top_p: SamplerParam;
  min_p: SamplerParam;
  top_k: SamplerParam;
  repetition_penalty: SamplerParam;
  frequency_penalty: SamplerParam;
  presence_penalty: SamplerParam;
}

export interface UserPersona {
  name: string;
  description: string;
}

export interface GeneralSettings {
  sendShortcut: SendShortcut;
  autoScroll: boolean;
  confirmDeleteChat: boolean;
  streaming: boolean;
  musicEnabled: boolean;
  musicFolderPath: string | null;
  musicVolume: number;
}

export interface AppearanceSettings {
  themePreset: ThemeSelectionId;
  customTheme: ThemeColors;
  readingFontSize: number;
  readingLineHeight: number;
  readingMaxWidth: number;
  showTimestamps: boolean;
  showTokenCount: boolean;
}

export interface ConnectionsSettings {
  activeProfileId: string;
  profiles: ApiProfile[];
}

export interface GenerationSettings {
  activePresetId: GenerationPresetId;
  contextLength: number;
  autoSyncContext?: boolean;
  max_tokens: SamplerParam;
  temperature: SamplerParam;
  top_p: SamplerParam;
  min_p: SamplerParam;
  top_k: SamplerParam;
  repetition_penalty: SamplerParam;
  frequency_penalty: SamplerParam;
  presence_penalty: SamplerParam;
  excludedByModel?: Record<string, SamplerKey[]>;
}

export interface PromptsSettings {
  persona: UserPersona;
  globalSystemPrompt: string;
  useBasePromptInGm: boolean;
  gmGlobalSystemPrompt: string;
  matureModeEnabled: boolean;
  maturePrompt: string;
}

export type ArchivistTriggerMode =
  | "manual"
  | "on_scene_close"
  | "every_n_turns";

export interface ArchivistSettings {
  enabled: boolean;
  profileId: string | null;
  modelOverride: string;
  triggerMode: ArchivistTriggerMode;
  everyNTurns: number;
  autoApply: boolean;
  autoSummarizeOnSceneClose: boolean;
}

export interface SuggestionsSettings {
  profileId: string | null;
  modelOverride: string | null;
  customPrompt: string | null;
}

export type TtsProvider = "system" | "openai_compatible";

export type TtsFilterMode = "all" | "dialogue_only";

export type TtsAudioFormat = "mp3" | "opus" | "wav";

export interface TtsVoiceOption {
  id: string;
  name: string;
  lang?: string;
  local?: boolean;
}

export interface TtsSettings {
  enabled: boolean;
  provider: TtsProvider;
  autoPlay: boolean;
  filterMode: TtsFilterMode;
  speed: number;
  volume: number;
  duckBackgroundMusic: boolean;
  systemVoiceId: string | null;
  baseUrl: string;
  apiKey: string;
  model: string;
  voice: string;
  format: TtsAudioFormat;
  localServerAutoStart: boolean;
  localServerCommand: string;
}

export interface AppSettings {
  version: number;
  general: GeneralSettings;
  appearance: AppearanceSettings;
  connections: ConnectionsSettings;
  generation: GenerationSettings;
  prompts: PromptsSettings;
  archivist: ArchivistSettings;
  suggestions: SuggestionsSettings;
  tts: TtsSettings;
}
