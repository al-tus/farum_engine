import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BookMarked,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  FolderOpen,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
  X,
  XCircle,
} from "lucide-react";
import { open } from "@tauri-apps/plugin-dialog";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useBackgroundMusic } from "../../hooks/useBackgroundMusic";
import { ACCEPT_CHAT_BUNDLE, ACCEPT_JSON_SETTINGS } from "../../lib/fileAccept";
import { exportTextFile } from "../../lib/fileExport";
import { isAndroidPlatform } from "../../lib/platform";
import { formatBytes } from "../../lib/format";
import { SPRING_COLLAPSE } from "../../lib/motion";
import { PersonaSettingsStrip } from "../personas/PersonaSettingsStrip";
import {
  DEFAULT_SUGGESTIONS_PROMPT,
  GENERATION_PRESETS,
  GOOGLE_AI_STUDIO_PROFILE_TEMPLATE,
} from "../../lib/settingsStorage";
import {
  getDbStats,
  isTauriRuntime,
  testArchivistConnection,
  testConnection,
} from "../../lib/tauriApi";
import type {
  ApiProfile,
  ArchivistTriggerMode,
  DbStats,
  GenerationPresetId,
  ModelCapabilities,
  SamplerKey,
  SamplerParam,
  SendShortcut,
  TtsFilterMode,
  TtsProvider,
} from "../../types";
import {
  SecretInput,
  SegmentedControl,
  SliderField,
  TextArea,
  TextInput,
  Toggle,
} from "../ui";
import { SettingGroup, SettingRow } from "./SettingRow";
import { AssistantConnectionPicker } from "./AssistantConnectionPicker";
import {
  VoiceProviderPanel,
  VoiceTestAndCachePanel,
} from "./VoiceSettingsControls";

export type SettingsSectionId =
  | "general"
  | "appearance"
  | "connections"
  | "generation"
  | "prompts"
  | "assistants"
  | "voice"
  | "keybindings"
  | "data";

export interface SettingsSectionMeta {
  id: SettingsSectionId;
  label: string;
  subtitle: string;
  description: string;
}

export const SETTINGS_SECTIONS: SettingsSectionMeta[] = [
  {
    id: "general",
    label: "General",
    subtitle: "Основные",
    description: isAndroidPlatform()
      ? "Поведение ввода, автопрокрутки и подтверждений."
      : "Поведение ввода, автопрокрутки, подтверждений и фоновой музыки.",
  },
  {
    id: "appearance",
    label: "Appearance",
    subtitle: "Внешний вид и чтение",
    description:
      "Типографика ленты сообщений и дополнительные метаданные. Изменения применяются сразу.",
  },
  {
    id: "connections",
    label: "Connections",
    subtitle: "API и модели",
    description:
      "Профили OpenAI-совместимых провайдеров и локальных серверов вывода.",
  },
  {
    id: "generation",
    label: "Generation",
    subtitle: "Параметры генерации",
    description: "Пресеты сэмплирования и тонкие параметры выборки токенов.",
  },
  {
    id: "prompts",
    label: "Prompts & Persona",
    subtitle: "Промпты и персона",
    description: "Профиль пользователя и глобальные системные инструкции.",
  },
  {
    id: "assistants",
    label: "Assistants",
    subtitle: "Архивариус и подсказки",
    description:
      "Вспомогательные модели, подключения и правила для фонового Архивариуса и быстрых подсказок ответов.",
  },
  {
    id: "voice",
    label: "Voice",
    subtitle: "Озвучка (TTS)",
    description:
      "Озвучка сообщений в чате через системный синтезатор или OpenAI-совместимый TTS API.",
  },
  {
    id: "keybindings",
    label: "Keybindings",
    subtitle: "Горячие клавиши",
    description: "Системные сочетания клавиш для быстрой навигации.",
  },
  {
    id: "data",
    label: "Data",
    subtitle: "Данные и сброс",
    description: "Резервное копирование настроек, сброс и локальное хранилище.",
  },
];

export interface SearchableSettingItem {
  id: string;
  section: SettingsSectionId;
  sectionLabel: string;
  groupTitle: string;
  title: string;
  description?: string;
  keywords: string;
  samplerKey?: SamplerKey;
  render: (categoryBadge?: string) => ReactNode;
}

interface SamplerFieldMeta {
  key: SamplerKey;
  title: string;
  groupTitle: string;
  description: string;
  keywords: string;
  min: number;
  max: number;
  inputMax?: number;
  step: number;
  precision: number;
}

const SAMPLER_CONFIGS: SamplerFieldMeta[] = [
  {
    key: "max_tokens",
    title: "Max Tokens",
    groupTitle: "Базовые параметры",
    description:
      "Максимальная длина одного ответа модели (ползунок до 32768, вручную до 131072; отключите тумблер, чтобы не ограничивать).",
    keywords: "max tokens max_tokens длина ответа лимит",
    min: 128,
    max: 32768,
    inputMax: 131072,
    step: 128,
    precision: 0,
  },
  {
    key: "temperature",
    title: "Temperature",
    groupTitle: "Базовые параметры",
    description: "Степень случайности и вариативности выбора токенов.",
    keywords: "temperature температура креативность",
    min: 0,
    max: 2,
    step: 0.05,
    precision: 2,
  },
  {
    key: "top_p",
    title: "Top P",
    groupTitle: "Сэмплеры (RP и фильтрация)",
    description: "Nucleus sampling: порог совокупной вероятности кандидатов.",
    keywords: "top p top_p nucleus sampling выборка",
    min: 0,
    max: 1,
    step: 0.05,
    precision: 2,
  },
  {
    key: "min_p",
    title: "Min P",
    groupTitle: "Сэмплеры (RP и фильтрация)",
    description: "Отсечение маловероятных токенов относительно лидера (RP-сэмплер).",
    keywords: "min p min_p сэмплер rp",
    min: 0,
    max: 1,
    step: 0.01,
    precision: 2,
  },
  {
    key: "top_k",
    title: "Top K",
    groupTitle: "Сэмплеры (RP и фильтрация)",
    description: "Ограничение выборки до K наиболее вероятных токенов (0–200).",
    keywords: "top k top_k сэмплер",
    min: 0,
    max: 200,
    step: 1,
    precision: 0,
  },
  {
    key: "repetition_penalty",
    title: "Repetition Penalty",
    groupTitle: "Штрафы за повторы",
    description: "Мультипликативный штраф за повторение уже встречавшихся токенов (1.0–2.0).",
    keywords: "repetition penalty repetition_penalty повторы штраф",
    min: 1,
    max: 2,
    step: 0.05,
    precision: 2,
  },
  {
    key: "frequency_penalty",
    title: "Frequency Penalty",
    groupTitle: "Штрафы за повторы",
    description: "Снижение вероятности часто повторяющихся слов (-2.0–2.0).",
    keywords: "frequency penalty frequency_penalty повторы штраф",
    min: -2,
    max: 2,
    step: 0.05,
    precision: 2,
  },
  {
    key: "presence_penalty",
    title: "Presence Penalty",
    groupTitle: "Штрафы за повторы",
    description: "Поощрение новых тем и слов, ещё не встречавшихся в ответе (-2.0–2.0).",
    keywords: "presence penalty presence_penalty разнообразие штраф",
    min: -2,
    max: 2,
    step: 0.05,
    precision: 2,
  },
];

interface KeybindingEntry {
  keys: string[];
  action: string;
  context: string;
}

const KEYBINDINGS: KeybindingEntry[] = [
  { keys: ["Ctrl / Cmd", ","], action: "Открыть настройки", context: "Глобально" },
  { keys: ["Ctrl / Cmd", "N"], action: "Новый чат", context: "Глобально" },
  { keys: ["Ctrl / Cmd", "B"], action: "Свернуть или развернуть сайдбар", context: "Глобально" },
  { keys: ["Esc"], action: "Закрыть модальное окно", context: "Модалки" },
];

type ConnectionTestState =
  | { status: "idle" }
  | { status: "testing" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

export function useSearchableSettingsItems(): SearchableSettingItem[] {
  const {
    settings,
    updateSettings,
    resetSettings,
    exportSettings,
    importSettings,
  } = useSettings();
  const { importChatFromFile } = useChat();
  const {
    trackCount: musicTrackCount,
    isScanning: isScanningMusic,
    scanError: musicScanError,
  } = useBackgroundMusic();

  const [testState, setTestState] = useState<ConnectionTestState>({
    status: "idle",
  });
  const [musicFolderError, setMusicFolderError] = useState<string | null>(null);
  const [isMaturePromptExpanded, setIsMaturePromptExpanded] = useState(false);
  const [isSuggestionsPromptExpanded, setIsSuggestionsPromptExpanded] =
    useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [dataFeedback, setDataFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [bundleFeedback, setBundleFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatBundleInputRef = useRef<HTMLInputElement>(null);

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const activeCaps = activeProfile.cachedModels?.find(
    (m) => m.id === activeProfile.modelId
  );

  const contextSliderMax = activeCaps?.contextLength
    ? Math.max(2048, activeCaps.contextLength)
    : 262144;
  const contextInputMax = Math.max(2_000_000, contextSliderMax);
  const contextStep =
    contextSliderMax >= 500_000
      ? 8192
      : contextSliderMax >= 200_000
        ? 4096
        : 1024;

  const updateActiveProfile = (patch: Partial<ApiProfile>) => {
    setTestState({ status: "idle" });
    updateSettings((prev) => {
      const nextProfiles = prev.connections.profiles.map((p) =>
        p.id === activeProfile.id ? { ...p, ...patch } : p
      );
      const updatedProfile = nextProfiles.find(
        (p) => p.id === activeProfile.id
      );
      const nextModelCaps = updatedProfile?.cachedModels?.find(
        (m) => m.id === updatedProfile.modelId
      );
      const nextContextLength =
        prev.generation.autoSyncContext && nextModelCaps?.contextLength
          ? nextModelCaps.contextLength
          : prev.generation.contextLength;

      return {
        ...prev,
        connections: {
          ...prev.connections,
          profiles: nextProfiles,
        },
        generation:
          nextContextLength !== prev.generation.contextLength
            ? { ...prev.generation, contextLength: nextContextLength }
            : prev.generation,
      };
    });
  };

  const handleAddProfile = () => {
    const newId = `profile-${Date.now()}`;
    const nextProfile: ApiProfile = {
      id: newId,
      name: "Новый профиль",
      baseUrl: "http://localhost:1234/v1",
      apiKey: "",
      modelId: "",
    };
    setTestState({ status: "idle" });
    updateSettings((prev) => ({
      ...prev,
      connections: {
        activeProfileId: newId,
        profiles: [...prev.connections.profiles, nextProfile],
      },
    }));
  };

  const handleAddGoogleAiProfile = (assignToArchivist = false) => {
    const existing = settings.connections.profiles.find((p) =>
      p.baseUrl.toLowerCase().includes("generativelanguage.googleapis.com")
    );
    if (existing) {
      if (assignToArchivist) {
        updateSettings((prev) => ({
          ...prev,
          archivist: { ...prev.archivist, profileId: existing.id },
        }));
      }
      return;
    }

    const newId = `google-ai-studio-${Date.now()}`;
    const nextProfile: ApiProfile = {
      id: newId,
      ...GOOGLE_AI_STUDIO_PROFILE_TEMPLATE,
    };
    setTestState({ status: "idle" });
    updateSettings((prev) => ({
      ...prev,
      connections: {
        activeProfileId: assignToArchivist
          ? prev.connections.activeProfileId
          : newId,
        profiles: [...prev.connections.profiles, nextProfile],
      },
      archivist: assignToArchivist
        ? { ...prev.archivist, profileId: newId }
        : prev.archivist,
    }));
  };

  const hasGoogleAiProfile = settings.connections.profiles.some((p) =>
    p.baseUrl.toLowerCase().includes("generativelanguage.googleapis.com")
  );

  const handleDeleteProfile = (id: string) => {
    if (settings.connections.profiles.length <= 1) return;
    setTestState({ status: "idle" });
    updateSettings((prev) => {
      const remaining = prev.connections.profiles.filter((p) => p.id !== id);
      const nextActive =
        prev.connections.activeProfileId === id
          ? remaining[0].id
          : prev.connections.activeProfileId;
      return {
        ...prev,
        connections: {
          activeProfileId: nextActive,
          profiles: remaining,
        },
      };
    });
  };

  const handleTestConnection = async () => {
    const trimmedUrl = activeProfile.baseUrl.trim().replace(/\/+$/, "");
    if (!trimmedUrl) {
      setTestState({ status: "error", message: "Укажите Base URL" });
      return;
    }

    setTestState({ status: "testing" });

    if (isTauriRuntime()) {
      try {
        const models = await testConnection(trimmedUrl, activeProfile.apiKey);
        updateActiveProfile({
          cachedModels: models,
          modelId:
            models.length > 0 && !activeProfile.modelId.trim()
              ? models[0].id
              : activeProfile.modelId,
        });
        setTestState({
          status: "success",
          message:
            models.length > 0
              ? `Соединение установлено · моделей: ${models.length}`
              : "Соединение установлено (список моделей пуст)",
        });
      } catch (err) {
        setTestState({
          status: "error",
          message: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 6000);

    try {
      const headers: Record<string, string> = {};
      if (activeProfile.apiKey.trim()) {
        headers.Authorization = `Bearer ${activeProfile.apiKey.trim()}`;
      }
      const res = await fetch(`${trimmedUrl}/models`, {
        method: "GET",
        headers,
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);

      if (!res.ok) {
        setTestState({
          status: "error",
          message: `HTTP ${res.status} (${res.statusText || "ошибка сервера"})`,
        });
        return;
      }

      const data = (await res.json()) as {
        data?: Array<{
          id?: string;
          name?: string;
          context_length?: number;
          max_context_length?: number;
          max_completion_tokens?: number;
          top_provider?: { max_completion_tokens?: number };
          supported_parameters?: string[];
        }>;
      };
      const models: ModelCapabilities[] = Array.isArray(data?.data)
        ? data.data
            .filter((m): m is typeof m & { id: string } => Boolean(m.id))
            .map((m) => ({
              id: m.id,
              name: m.name,
              contextLength: m.context_length ?? m.max_context_length,
              maxCompletionTokens:
                m.top_provider?.max_completion_tokens ??
                m.max_completion_tokens,
              supportedParameters: Array.isArray(m.supported_parameters)
                ? m.supported_parameters
                : undefined,
            }))
        : [];
      updateActiveProfile({ cachedModels: models });
      setTestState({
        status: "success",
        message:
          models.length > 0
            ? `Соединение установлено · моделей: ${models.length}`
            : `Соединение установлено (HTTP ${res.status})`,
      });
    } catch (err) {
      window.clearTimeout(timeoutId);
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      setTestState({
        status: "error",
        message: isAbort
          ? "Таймаут соединения (6 сек)"
          : "Сервер недоступен или заблокирован CORS",
      });
    }
  };

  const applyPreset = (presetId: Exclude<GenerationPresetId, "custom">) => {
    const preset = GENERATION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    updateSettings((prev) => ({
      ...prev,
      generation: {
        ...prev.generation,
        activePresetId: preset.id,
        contextLength: preset.contextLength,
        max_tokens: { ...preset.max_tokens },
        temperature: { ...preset.temperature },
        top_p: { ...preset.top_p },
        min_p: { ...preset.min_p },
        top_k: { ...preset.top_k },
        repetition_penalty: { ...preset.repetition_penalty },
        frequency_penalty: { ...preset.frequency_penalty },
        presence_penalty: { ...preset.presence_penalty },
      },
    }));
  };

  const handleResetPreset = () => {
    const target =
      settings.generation.activePresetId === "custom"
        ? "balanced"
        : settings.generation.activePresetId;
    applyPreset(target);
  };

  const updateSampler = (key: SamplerKey, patch: Partial<SamplerParam>) => {
    updateSettings((prev) => ({
      ...prev,
      generation: {
        ...prev.generation,
        activePresetId: "custom",
        [key]: {
          ...prev.generation[key],
          ...patch,
        },
      },
    }));
  };

  const handleExportJson = () => {
    try {
      const json = exportSettings();
      const outcome = exportTextFile(
        "fatum-settings.json",
        json,
        "application/json"
      );
      setDataFeedback({
        type: "success",
        text:
          outcome === "shared"
            ? "Открыто меню «Поделиться» для fatum-settings.json"
            : "Файл fatum-settings.json сохранён",
      });
    } catch (err) {
      setDataFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Не удалось экспортировать настройки",
      });
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const content = await file.text();
      importSettings(content);
      setDataFeedback({ type: "success", text: "Настройки успешно импортированы" });
    } catch {
      setDataFeedback({
        type: "error",
        text: "Не удалось прочитать JSON-файл настроек",
      });
    }
  };

  const handlePickMusicFolder = async () => {
    setMusicFolderError(null);
    if (!isTauriRuntime()) {
      setMusicFolderError(
        "Выбор локальной папки доступен в десктопном окне Tauri"
      );
      return;
    }

    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Выберите папку с музыкой",
        defaultPath: settings.general.musicFolderPath ?? undefined,
      });
      const chosen = Array.isArray(selected) ? selected[0] : selected;
      if (typeof chosen === "string" && chosen.trim()) {
        updateSettings((prev) => ({
          ...prev,
          general: {
            ...prev.general,
            musicFolderPath: chosen,
          },
        }));
      }
    } catch (err) {
      setMusicFolderError(
        err instanceof Error
          ? err.message
          : "Не удалось открыть диалог выбора папки"
      );
    }
  };

  const musicFolderDisplay = (() => {
    const raw = settings.general.musicFolderPath;
    if (!raw) return null;
    const normalized = raw.replace(/[\\/]+$/, "");
    const segments = normalized.split(/[\\/]/).filter(Boolean);
    const folderName = segments[segments.length - 1] ?? raw;
    return {
      fullPath: raw,
      folderName,
    };
  })();

  const isVolumeDimmed =
    !settings.general.musicEnabled || musicTrackCount === 0;

  return [
    // 1. General
    {
      id: "general-send-shortcut",
      section: "general",
      sectionLabel: "General",
      groupTitle: "Ввод и сообщения",
      title: "Отправка сообщения",
      description: "Сочетание клавиш для отправки из нижнего композера.",
      keywords: "enter ctrl+enter отправка клавиша сообщение",
      render: (badge) => (
        <SettingRow
          title="Отправка сообщения"
          description="Сочетание клавиш для отправки из нижнего композера."
          categoryBadge={badge}
        >
          <SegmentedControl<SendShortcut>
            ariaLabel="Отправка сообщения"
            value={settings.general.sendShortcut}
            options={[
              { value: "enter", label: "Enter" },
              { value: "ctrl_enter", label: "Ctrl+Enter" },
            ]}
            onChange={(val) =>
              updateSettings((prev) => ({
                ...prev,
                general: { ...prev.general, sendShortcut: val },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "general-auto-scroll",
      section: "general",
      sectionLabel: "General",
      groupTitle: "Ввод и сообщения",
      title: "Автопрокрутка к новым сообщениям",
      description: "Прокручивать ленту вниз при появлении новой реплики.",
      keywords: "autoscroll скролл прокрутка новые сообщения",
      render: (badge) => (
        <SettingRow
          title="Автопрокрутка к новым сообщениям"
          description="Прокручивать ленту вниз при появлении новой реплики."
          categoryBadge={badge}
        >
          <Toggle
            ariaLabel="Автопрокрутка к новым сообщениям"
            checked={settings.general.autoScroll}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                general: { ...prev.general, autoScroll: checked },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "general-streaming",
      section: "general",
      sectionLabel: "General",
      groupTitle: "Поведение",
      title: "Стриминг ответов",
      description: "Отображать текст по мере генерации токенов моделью.",
      keywords: "streaming поток токены ответ",
      render: (badge) => (
        <SettingRow
          title="Стриминг ответов"
          description="Отображать текст по мере генерации токенов моделью."
          categoryBadge={badge}
        >
          <Toggle
            ariaLabel="Стриминг ответов"
            checked={settings.general.streaming}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                general: { ...prev.general, streaming: checked },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "general-confirm-delete",
      section: "general",
      sectionLabel: "General",
      groupTitle: "Поведение",
      title: "Подтверждение перед удалением чата",
      description: "Запрашивать подтверждение перед удалением диалога.",
      keywords: "delete удаление подтверждение безопасность",
      render: (badge) => (
        <SettingRow
          title="Подтверждение перед удалением чата"
          description="Запрашивать подтверждение перед удалением диалога."
          categoryBadge={badge}
        >
          <Toggle
            ariaLabel="Подтверждение перед удалением чата"
            checked={settings.general.confirmDeleteChat}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                general: { ...prev.general, confirmDeleteChat: checked },
              }))
            }
          />
        </SettingRow>
      ),
    },
    ...(isAndroidPlatform()
      ? []
      : [
          {
            id: "general-music-enabled",
            section: "general" as const,
            sectionLabel: "General",
            groupTitle: "Фоновая музыка",
            title: "Включить фоновую музыку",
            description:
              "Автоматическое воспроизведение локальных треков в случайном порядке.",
            keywords: "музыка фоновая музыка аудио shuffle плеер music",
            render: (badge?: string) => (
              <SettingRow
                title="Включить фоновую музыку"
                description="Автоматическое воспроизведение локальных треков в случайном порядке."
                categoryBadge={badge}
              >
                <Toggle
                  ariaLabel="Включить фоновую музыку"
                  checked={settings.general.musicEnabled}
                  onChange={(checked) =>
                    updateSettings((prev) => ({
                      ...prev,
                      general: { ...prev.general, musicEnabled: checked },
                    }))
                  }
                />
              </SettingRow>
            ),
          },
          {
            id: "general-music-folder",
            section: "general" as const,
            sectionLabel: "General",
            groupTitle: "Фоновая музыка",
            title: "Папка с музыкой",
            description:
              "Директория с аудиофайлами (.mp3, .wav, .ogg, .flac, .m4a, .opus).",
            keywords: "папка музыка директория треки mp3 flac ogg wav m4a opus",
            render: (badge?: string) => (
              <SettingRow
                title="Папка с музыкой"
                description="Директория с аудиофайлами (.mp3, .wav, .ogg, .flac, .m4a, .opus)."
                categoryBadge={badge}
                stacked
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => void handlePickMusicFolder()}
                      className="h-8 px-3 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12.5px] font-medium text-primary inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer shrink-0"
                    >
                      <FolderOpen
                        className="w-3.5 h-3.5 text-accent"
                        strokeWidth={1.6}
                      />
                      <span>Выбрать папку</span>
                    </button>

                    {musicFolderDisplay && (
                      <div className="min-w-0 max-w-full flex-1 h-8 px-2.5 rounded-[var(--radius-sm)] bg-recessed border border-hairline flex items-center justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-2">
                          <span
                            title={musicFolderDisplay.fullPath}
                            className="text-[12px] font-mono text-primary truncate"
                          >
                            {musicFolderDisplay.folderName}
                          </span>
                          <span
                            title={musicFolderDisplay.fullPath}
                            className="hidden sm:inline text-[11px] font-mono text-muted truncate"
                          >
                            {musicFolderDisplay.fullPath}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11.5px] text-muted whitespace-nowrap">
                            {isScanningMusic
                              ? "Сканирование…"
                              : `Найдено треков: ${musicTrackCount}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setMusicFolderError(null);
                              updateSettings((prev) => ({
                                ...prev,
                                general: {
                                  ...prev.general,
                                  musicFolderPath: null,
                                },
                              }));
                            }}
                            title="Очистить папку с музыкой"
                            aria-label="Очистить папку с музыкой"
                            className="w-5 h-5 rounded-[4px] flex items-center justify-center text-muted hover:text-accent hover:bg-elevated transition-colors duration-150 cursor-pointer"
                          >
                            <X className="w-3 h-3" strokeWidth={1.6} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {(musicFolderError || musicScanError) && (
                    <p className="text-[12px] text-accent">
                      {musicFolderError ?? musicScanError}
                    </p>
                  )}
                </div>
              </SettingRow>
            ),
          },
          {
            id: "general-music-volume",
            section: "general" as const,
            sectionLabel: "General",
            groupTitle: "Фоновая музыка",
            title: "Громкость",
            description:
              "Уровень громкости фоновой музыки (0%–100%).",
            keywords: "громкость звук volume музыка тише громче без звука mute",
            render: (badge?: string) => (
              <SettingRow
                title="Громкость"
                description={
                  settings.general.musicVolume === 0
                    ? "Без звука · воспроизведение на паузе."
                    : "Уровень громкости фоновой музыки (0%–100%)."
                }
                categoryBadge={badge}
              >
                <div className="flex items-center gap-3">
                  {settings.general.musicVolume === 0 && (
                    <span className="text-[11px] font-medium text-accent whitespace-nowrap">
                      Без звука
                    </span>
                  )}
                  <div
                    className={[
                      "shrink-0 transition-opacity duration-150",
                      isVolumeDimmed ? "opacity-50" : "opacity-100",
                    ].join(" ")}
                  >
                    <SliderField
                      ariaLabel="Громкость фоновой музыки"
                      value={settings.general.musicVolume}
                      min={0}
                      max={100}
                      step={1}
                      unit="%"
                      onChange={(val) =>
                        updateSettings((prev) => ({
                          ...prev,
                          general: {
                            ...prev.general,
                            musicVolume: Math.max(
                              0,
                              Math.min(100, Math.round(val))
                            ),
                          },
                        }))
                      }
                    />
                  </div>
                </div>
              </SettingRow>
            ),
          },
        ]),

    // 2. Appearance
    {
      id: "appearance-font-size",
      section: "appearance",
      sectionLabel: "Appearance",
      groupTitle: "Типографика чтения",
      title: "Размер шрифта в чате",
      description: "Базовый кегль текста сообщений (13px–19px).",
      keywords: "font size шрифт размер текст чтение",
      render: (badge) => (
        <SettingRow
          title="Размер шрифта в чате"
          description="Базовый кегль текста сообщений (13px–19px)."
          categoryBadge={badge}
        >
          <SliderField
            ariaLabel="Размер шрифта в чате"
            value={settings.appearance.readingFontSize}
            min={13}
            max={19}
            step={1}
            unit="px"
            onChange={(val) =>
              updateSettings((prev) => ({
                ...prev,
                appearance: { ...prev.appearance, readingFontSize: val },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "appearance-line-height",
      section: "appearance",
      sectionLabel: "Appearance",
      groupTitle: "Типографика чтения",
      title: "Межстрочный интервал",
      description: "Интерлиньяж длинных абзацев (1.4–1.9).",
      keywords: "line height интерлиньяж межстрочный интервал",
      render: (badge) => (
        <SettingRow
          title="Межстрочный интервал"
          description="Интерлиньяж длинных абзацев (1.4–1.9)."
          categoryBadge={badge}
        >
          <SliderField
            ariaLabel="Межстрочный интервал"
            value={settings.appearance.readingLineHeight}
            min={1.4}
            max={1.9}
            step={0.05}
            precision={2}
            onChange={(val) =>
              updateSettings((prev) => ({
                ...prev,
                appearance: { ...prev.appearance, readingLineHeight: val },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "appearance-max-width",
      section: "appearance",
      sectionLabel: "Appearance",
      groupTitle: "Типографика чтения",
      title: "Максимальная ширина колонки",
      description: "Ограничение ширины ленты сообщений и композера (580px–960px).",
      keywords: "width ширина колонка чтение max-width",
      render: (badge) => (
        <SettingRow
          title="Максимальная ширина колонки"
          description="Ограничение ширины ленты сообщений и композера (580px–960px)."
          categoryBadge={badge}
        >
          <SliderField
            ariaLabel="Максимальная ширина колонки"
            value={settings.appearance.readingMaxWidth}
            min={580}
            max={960}
            step={10}
            unit="px"
            onChange={(val) =>
              updateSettings((prev) => ({
                ...prev,
                appearance: { ...prev.appearance, readingMaxWidth: val },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "appearance-timestamps",
      section: "appearance",
      sectionLabel: "Appearance",
      groupTitle: "Метаданные сообщений",
      title: "Показывать метки времени",
      description: "Отображать время отправки рядом с именем автора.",
      keywords: "timestamp время часы дата сообщения",
      render: (badge) => (
        <SettingRow
          title="Показывать метки времени"
          description="Отображать время отправки рядом с именем автора."
          categoryBadge={badge}
        >
          <Toggle
            ariaLabel="Показывать метки времени"
            checked={settings.appearance.showTimestamps}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                appearance: { ...prev.appearance, showTimestamps: checked },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "appearance-token-count",
      section: "appearance",
      sectionLabel: "Appearance",
      groupTitle: "Метаданные сообщений",
      title: "Показывать счётчик токенов",
      description: "Тихий подсчёт ориентировочного числа токенов под репликой.",
      keywords: "tokens счётчик токены длина",
      render: (badge) => (
        <SettingRow
          title="Показывать счётчик токенов"
          description="Тихий подсчёт ориентировочного числа токенов под репликой."
          categoryBadge={badge}
        >
          <Toggle
            ariaLabel="Показывать счётчик токенов"
            checked={settings.appearance.showTokenCount}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                appearance: { ...prev.appearance, showTokenCount: checked },
              }))
            }
          />
        </SettingRow>
      ),
    },

    // 3. Connections
    {
      id: "connections-profiles",
      section: "connections",
      sectionLabel: "Connections",
      groupTitle: "Профили подключений",
      title: "Активный профиль API",
      description: "Выберите конфигурацию сервера или создайте новый профиль.",
      keywords: "api profile openrouter ollama llama.cpp endpoint подключение",
      render: (badge) => (
        <SettingRow
          title="Активный профиль API"
          description="Выберите конфигурацию сервера или создайте новый профиль."
          categoryBadge={badge}
          stacked
        >
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {settings.connections.profiles.map((profile) => {
                const isActive = profile.id === activeProfile.id;
                return (
                  <div
                    key={profile.id}
                    className={[
                      "inline-flex items-center rounded-[var(--radius-sm)] border transition-colors duration-150",
                      isActive
                        ? "bg-elevated border-accent text-primary"
                        : "bg-recessed border-hairline text-muted hover:text-primary",
                    ].join(" ")}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setTestState({ status: "idle" });
                        updateSettings((prev) => ({
                          ...prev,
                          connections: {
                            ...prev.connections,
                            activeProfileId: profile.id,
                          },
                        }));
                      }}
                      className="h-7 px-2.5 text-[12px] font-medium cursor-pointer"
                    >
                      {profile.name || "Без названия"}
                    </button>
                    {settings.connections.profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProfile(profile.id)}
                        aria-label={`Удалить профиль ${profile.name}`}
                        title="Удалить профиль"
                        className="h-7 pr-2 pl-0.5 text-muted hover:text-accent transition-colors duration-150 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" strokeWidth={1.6} />
                      </button>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={handleAddProfile}
                className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated text-[12px] text-muted hover:text-primary inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Добавить</span>
              </button>

              {!hasGoogleAiProfile && (
                <button
                  type="button"
                  onClick={() => handleAddGoogleAiProfile(false)}
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated text-[12px] text-accent hover:text-accent-hover inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" strokeWidth={1.6} />
                  <span>+ Google AI Studio (Gemini)</span>
                </button>
              )}
            </div>
          </div>
        </SettingRow>
      ),
    },
    {
      id: "connections-fields",
      section: "connections",
      sectionLabel: "Connections",
      groupTitle: "Параметры выбранного профиля",
      title: "Конфигурация endpoint и модели",
      description: "Название, Base URL, API-ключ и идентификатор модели.",
      keywords: "base url api key model id ключ модель openrouter localhost",
      render: (badge) => (
        <SettingRow
          title="Конфигурация endpoint и модели"
          description="Название, Base URL, API-ключ и идентификатор модели."
          categoryBadge={badge}
          stacked
        >
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="block text-[11.5px] text-muted">Название</span>
                <TextInput
                  value={activeProfile.name}
                  placeholder="Например, Local Llama"
                  onChange={(e) =>
                    updateActiveProfile({ name: e.target.value })
                  }
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11.5px] text-muted">Model ID</span>
                <TextInput
                  list={`models-list-${activeProfile.id}`}
                  value={activeProfile.modelId}
                  placeholder="llama-3.3-70b-instruct"
                  className="font-mono text-[12.5px]"
                  onChange={(e) =>
                    updateActiveProfile({ modelId: e.target.value })
                  }
                />
                <datalist id={`models-list-${activeProfile.id}`}>
                  {(activeProfile.cachedModels ?? []).map((model) => (
                    <option key={model.id} value={model.id} />
                  ))}
                </datalist>
              </label>
            </div>

            {(activeProfile.cachedModels?.length ?? 0) > 0 && (
              <label className="block space-y-1">
                <span className="block text-[11.5px] text-muted">
                  Доступные модели (из проверки соединения)
                </span>
                <select
                  value={
                    (activeProfile.cachedModels ?? []).some(
                      (m) => m.id === activeProfile.modelId
                    )
                      ? activeProfile.modelId
                      : ""
                  }
                  onChange={(e) => {
                    if (e.target.value) {
                      updateActiveProfile({ modelId: e.target.value });
                    }
                  }}
                  className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent font-mono text-[12px] text-primary focus:outline-none transition-colors duration-150"
                >
                  <option value="">Выбрать из списка…</option>
                  {(activeProfile.cachedModels ?? []).map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.id}
                      {model.contextLength
                        ? ` (${Math.round(model.contextLength / 1024)}k)`
                        : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block space-y-1">
              <span className="block text-[11.5px] text-muted">Base URL</span>
              <TextInput
                value={activeProfile.baseUrl}
                placeholder={
                  isAndroidPlatform()
                    ? "http://192.168.1.10:11434/v1"
                    : "http://localhost:11434/v1"
                }
                className="font-mono text-[12.5px]"
                onChange={(e) =>
                  updateActiveProfile({ baseUrl: e.target.value })
                }
              />
              {isAndroidPlatform() &&
                /\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(
                  activeProfile.baseUrl.trim()
                ) && (
                  <p className="text-[11.5px] leading-[1.45] text-muted pt-1">
                    На смартфоне{" "}
                    <span className="font-mono text-primary">localhost</span>{" "}
                    указывает на сам телефон. Для подключения к Ollama / LM
                    Studio на ПК в домашней Wi-Fi сети укажите локальный IP ПК
                    (например,{" "}
                    <span className="font-mono text-primary">
                      http://192.168.1.10:11434/v1
                    </span>
                    ) и разрешите внешние подключения (
                    <span className="font-mono">OLLAMA_HOST=0.0.0.0</span> /
                    «Serve on Local Network»), либо пробросьте порт через{" "}
                    <span className="font-mono">adb reverse</span>.
                  </p>
                )}
            </label>

            <label className="block space-y-1">
              <span className="block text-[11.5px] text-muted">API Key</span>
              <SecretInput
                value={activeProfile.apiKey}
                placeholder="sk-... (не требуется для локальных серверов)"
                onChange={(e) =>
                  updateActiveProfile({ apiKey: e.target.value })
                }
              />
            </label>

            <div className="pt-1 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testState.status === "testing"}
                className="h-8 px-3 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12.5px] font-medium text-primary inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer disabled:opacity-60"
              >
                {testState.status === "testing" ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin text-accent"
                    strokeWidth={1.6}
                  />
                ) : (
                  <Wifi className="w-3.5 h-3.5 text-muted" strokeWidth={1.6} />
                )}
                <span>Проверить соединение</span>
              </button>

              {testState.status === "success" && (
                <div className="flex items-center gap-1.5 text-[12px] text-primary">
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-accent shrink-0"
                    strokeWidth={1.6}
                  />
                  <span>{testState.message}</span>
                </div>
              )}

              {testState.status === "error" && (
                <div className="flex items-center gap-1.5 text-[12px] text-accent">
                  <XCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
                  <span>{testState.message}</span>
                </div>
              )}
            </div>
          </div>
        </SettingRow>
      ),
    },

    // 4. Generation
    {
      id: "generation-presets",
      section: "generation",
      sectionLabel: "Generation",
      groupTitle: "Пресеты",
      title: "Пресет сэмплирования",
      description:
        "Готовые наборы параметров под разные сценарии диалога и ролевой игры.",
      keywords: "preset balanced creative rp deterministic сброс",
      render: (badge) => (
        <SettingRow
          title="Пресет сэмплирования"
          description="Готовые наборы параметров под разные сценарии диалога и ролевой игры."
          categoryBadge={badge}
          stacked
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {GENERATION_PRESETS.map((preset) => {
                const isActive = settings.generation.activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.description}
                    onClick={() => applyPreset(preset.id)}
                    className={[
                      "h-7 px-2.5 rounded-[var(--radius-sm)] border text-[12px] font-medium transition-colors duration-150 cursor-pointer",
                      isActive
                        ? "bg-elevated border-accent text-primary"
                        : "bg-recessed border-hairline text-muted hover:text-primary",
                    ].join(" ")}
                  >
                    {preset.name}
                  </button>
                );
              })}

              {settings.generation.activePresetId === "custom" && (
                <span className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent-subtle text-accent text-[12px] font-medium inline-flex items-center">
                  Custom
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleResetPreset}
              className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated text-[12px] text-muted hover:text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" strokeWidth={1.6} />
              <span>Сбросить пресет</span>
            </button>
          </div>
        </SettingRow>
      ),
    },
    {
      id: "generation-context-length",
      section: "generation",
      sectionLabel: "Generation",
      groupTitle: "Базовые параметры",
      title: "Context Length",
      description:
        "Локальный лимит истории контекста (не отправляется в API, до 2 000 000+).",
      keywords: "context length контекст память локальный лимит",
      render: (badge) => (
        <SettingRow
          title="Context Length"
          description={`Локальный лимит истории (до ${contextSliderMax.toLocaleString("ru-RU")} по слайдеру или вручную до 2 000 000).`}
          categoryBadge={badge}
        >
          <SliderField
            ariaLabel="Context Length"
            value={settings.generation.contextLength}
            min={2048}
            max={contextSliderMax}
            inputMax={contextInputMax}
            step={contextStep}
            onChange={(val) =>
              updateSettings((prev) => ({
                ...prev,
                generation: {
                  ...prev.generation,
                  activePresetId: "custom",
                  contextLength: val,
                },
              }))
            }
          />
        </SettingRow>
      ),
    },
    ...SAMPLER_CONFIGS.map(
      (meta): SearchableSettingItem => ({
        id: `generation-${meta.key}`,
        section: "generation",
        sectionLabel: "Generation",
        groupTitle: meta.groupTitle,
        title: meta.title,
        description: meta.description,
        keywords: meta.keywords,
        samplerKey: meta.key,
        render: (badge) => {
          const param = settings.generation[meta.key];
          return (
            <SamplerRow
              title={meta.title}
              description={meta.description}
              param={param}
              min={meta.min}
              max={meta.max}
              inputMax={meta.inputMax}
              step={meta.step}
              precision={meta.precision}
              categoryBadge={badge}
              onToggle={(enabled) => updateSampler(meta.key, { enabled })}
              onChange={(value) => updateSampler(meta.key, { value })}
            />
          );
        },
      })
    ),

    // 5. Prompts & Persona
    {
      id: "prompts-user-persona",
      section: "prompts",
      sectionLabel: "Prompts & Persona",
      groupTitle: "Персоны пользователя",
      title: "Персоны игрока",
      description:
        "Переключайтесь между несколькими персонами. Имя и описание активной персоны подставляются в контекст модели и макрос {{user}}.",
      keywords: "persona user name персона имя описание профиль аватар",
      render: (badge) => (
        <SettingRow
          title="Персоны игрока"
          description="Выберите персону для просмотра или создайте новую. Каждый чат запоминает свою активную персону."
          categoryBadge={badge}
          stacked
        >
          <div className="pt-1">
            <PersonaSettingsStrip />
          </div>
        </SettingRow>
      ),
    },
    {
      id: "prompts-global-system",
      section: "prompts",
      sectionLabel: "Prompts & Persona",
      groupTitle: "Системные инструкции",
      title: "Базовый системный промпт",
      description:
        "Базовая директива стиля и поведения для обычных чатов 1-на-1.",
      keywords: "system prompt системный промпт инструкция базовый gm",
      render: (badge) => (
        <div className="py-3.5 first:pt-0 last:pb-0 space-y-2.5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-medium text-primary">
                  Базовый системный промпт
                </span>
                {badge && (
                  <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[10.5px] font-medium">
                    {badge}
                  </span>
                )}
              </div>
              <p className="text-[12px] leading-[1.45] text-muted">
                Базовая директива стиля и поведения для обычных чатов 1-на-1.
              </p>
            </div>

            <button
              type="button"
              role="checkbox"
              aria-checked={settings.prompts.useBasePromptInGm}
              onClick={() =>
                updateSettings((prev) => ({
                  ...prev,
                  prompts: {
                    ...prev.prompts,
                    useBasePromptInGm: !prev.prompts.useBasePromptInGm,
                  },
                }))
              }
              className="inline-flex items-center gap-2 py-0.5 text-[12px] text-muted hover:text-primary transition-colors duration-150 cursor-pointer shrink-0 select-none"
            >
              <span
                aria-hidden="true"
                className={[
                  "w-4 h-4 rounded-[4px] border flex items-center justify-center transition-colors duration-150",
                  settings.prompts.useBasePromptInGm
                    ? "bg-accent border-accent text-primary"
                    : "bg-elevated border-hairline",
                ].join(" ")}
              >
                {settings.prompts.useBasePromptInGm && (
                  <Check className="w-3 h-3" strokeWidth={2.2} />
                )}
              </span>
              <span>Использовать в GM-режиме</span>
            </button>
          </div>

          <TextArea
            rows={4}
            showTokenHint
            value={settings.prompts.globalSystemPrompt}
            placeholder="Введите общие инструкции для обычных диалогов…"
            className="font-mono text-[12.5px]"
            onChange={(e) =>
              updateSettings((prev) => ({
                ...prev,
                prompts: {
                  ...prev.prompts,
                  globalSystemPrompt: e.target.value,
                },
              }))
            }
          />
        </div>
      ),
    },
    {
      id: "prompts-gm-global",
      section: "prompts",
      sectionLabel: "Prompts & Persona",
      groupTitle: "Системные инструкции",
      title: "Базовый промпт для GM-режима",
      description:
        "Применяется ко всем приключениям и кампаниям перед системным промптом кампании.",
      keywords: "gm global system prompt приключение кампания системный промпт",
      render: (badge) => (
        <SettingRow
          title="Базовый промпт для GM-режима"
          description="Применяется ко всем приключениям и кампаниям перед системным промптом кампании."
          categoryBadge={badge}
          stacked
        >
          <TextArea
            rows={4}
            showTokenHint
            value={settings.prompts.gmGlobalSystemPrompt}
            placeholder="Вставьте общие правила стиля и ведения для всех GM-кампаний (необязательно)..."
            className="font-mono text-[12.5px]"
            onChange={(e) =>
              updateSettings((prev) => ({
                ...prev,
                prompts: {
                  ...prev.prompts,
                  gmGlobalSystemPrompt: e.target.value,
                },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "prompts-mature-mode",
      section: "prompts",
      sectionLabel: "Prompts & Persona",
      groupTitle: "Системные инструкции",
      title: "Режим 18+",
      description:
        "Добавляет взрослую стилистическую инструкцию к системному промпту для любой активной модели.",
      keywords: "18+ mature nsfw взрослый режим промпт инструкция",
      render: (badge) => (
        <div className="py-3.5 first:pt-0 last:pb-0">
          <div className="flex items-center justify-between gap-6">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-medium text-primary">
                  Режим 18+
                </span>
                {badge && (
                  <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[10.5px] font-medium">
                    {badge}
                  </span>
                )}
              </div>
              <p className="text-[12px] leading-[1.45] text-[var(--text-secondary)]">
                Добавляет взрослую стилистическую инструкцию к системному промпту для любой активной модели.
              </p>
            </div>
            <div className="shrink-0">
              <Toggle
                ariaLabel="Режим 18+"
                checked={settings.prompts.matureModeEnabled}
                onChange={(checked) =>
                  updateSettings((prev) => ({
                    ...prev,
                    prompts: {
                      ...prev.prompts,
                      matureModeEnabled: checked,
                    },
                  }))
                }
              />
            </div>
          </div>

          <AnimatePresence initial={false}>
            {isMaturePromptExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0, marginTop: 0 }}
                animate={{ height: "auto", opacity: 1, marginTop: 12 }}
                exit={{ height: 0, opacity: 0, marginTop: 0 }}
                transition={SPRING_COLLAPSE}
                className="overflow-hidden"
              >
                <TextArea
                  rows={4}
                  showTokenHint
                  value={settings.prompts.maturePrompt}
                  placeholder="Вставьте инструкцию для режима 18+..."
                  className="font-mono text-[12.5px]"
                  onChange={(e) =>
                    updateSettings((prev) => ({
                      ...prev,
                      prompts: {
                        ...prev.prompts,
                        maturePrompt: e.target.value,
                      },
                    }))
                  }
                />
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex justify-end mt-2">
            <button
              type="button"
              onClick={() => setIsMaturePromptExpanded((v) => !v)}
              className="text-[11.5px] text-[var(--text-secondary)] hover:text-accent transition-colors duration-150 cursor-pointer select-none"
            >
              {isMaturePromptExpanded ? "Скрыть промпт" : "Показать промпт"}
            </button>
          </div>
        </div>
      ),
    },

    // 5.5 Assistants (Archivist & Reply Suggestions)
    {
      id: "archivist-enabled",
      section: "assistants",
      sectionLabel: "Assistants",
      groupTitle: "Архивариус (ИИ-память)",
      title: "Включить фонового Архивариуса",
      description:
        "Автоматически или по запросу извлекает NPC, локации, связи, итоги встреч и изменения состояния мира из GM-кампании.",
      keywords: "assistants archivist архивариус память кодекс gm ии",
      render: (badge) => (
        <SettingRow
          title="Включить фонового Архивариуса"
          description="Автоматически или по запросу извлекает NPC, локации, связи, итоги встреч и изменения состояния мира из GM-кампании."
          categoryBadge={badge}
        >
          <Toggle
            ariaLabel="Включить фонового Архивариуса"
            checked={settings.archivist.enabled}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                archivist: { ...prev.archivist, enabled: checked },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "archivist-connection",
      section: "assistants",
      sectionLabel: "Assistants",
      groupTitle: "Архивариус (ИИ-память)",
      title: "Профиль API и модель Архивариуса",
      description:
        "Можно выделить отдельный быстрый и недорогой профиль, не меняя основную модель чата.",
      keywords: "assistants archivist архивариус api key model profile модель быстрая",
      render: (badge) => (
        <SettingRow
          title="Профиль API и модель Архивариуса"
          description="Можно выделить отдельный быстрый и недорогой профиль, не меняя основную модель чата."
          categoryBadge={badge}
          stacked
        >
          <div className="space-y-3">
            <AssistantConnectionPicker
              allowUseCurrentChat={false}
              profileId={settings.archivist.profileId}
              modelOverride={settings.archivist.modelOverride || null}
              onChangeProfileId={(nextId) =>
                updateSettings((prev) => ({
                  ...prev,
                  archivist: { ...prev.archivist, profileId: nextId },
                }))
              }
              onChangeModelOverride={(nextModel) =>
                updateSettings((prev) => ({
                  ...prev,
                  archivist: {
                    ...prev.archivist,
                    modelOverride: nextModel ?? "",
                  },
                }))
              }
            />

            <ArchivistTestPanel />
          </div>
        </SettingRow>
      ),
    },
    {
      id: "archivist-triggers",
      section: "assistants",
      sectionLabel: "Assistants",
      groupTitle: "Архивариус · Триггеры и патчи",
      title: "Режим запуска",
      description:
        "Когда запускать фоновый разбор ходов для обновления Кодекса и World State HUD.",
      keywords: "assistants trigger режим запуска сцена ходы архивариус archivist",
      render: (badge) => (
        <SettingRow
          title="Режим запуска"
          description="Когда запускать фоновый разбор ходов для обновления Кодекса и World State HUD."
          categoryBadge={badge}
          stacked
        >
          <div className="flex items-center gap-3 flex-wrap pt-0.5">
            <SegmentedControl<ArchivistTriggerMode>
              ariaLabel="Режим запуска Архивариуса"
              value={settings.archivist.triggerMode}
              options={[
                { value: "manual", label: "Вручную" },
                { value: "on_scene_close", label: "При закрытии сцены" },
                { value: "every_n_turns", label: "Каждые N ходов" },
              ]}
              onChange={(mode) =>
                updateSettings((prev) => ({
                  ...prev,
                  archivist: { ...prev.archivist, triggerMode: mode },
                }))
              }
            />

            {settings.archivist.triggerMode === "every_n_turns" && (
              <label className="inline-flex items-center gap-2 text-[12px] text-muted">
                <span>N =</span>
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={settings.archivist.everyNTurns}
                  onChange={(e) => {
                    const n = Math.max(
                      2,
                      Math.min(20, Number(e.target.value) || 6)
                    );
                    updateSettings((prev) => ({
                      ...prev,
                      archivist: { ...prev.archivist, everyNTurns: n },
                    }));
                  }}
                  className="w-16 h-7 px-2 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent font-mono text-[12px] text-primary text-right focus:outline-none"
                />
                <span>ходов</span>
              </label>
            )}
          </div>
        </SettingRow>
      ),
    },
    {
      id: "archivist-auto-apply",
      section: "assistants",
      sectionLabel: "Assistants",
      groupTitle: "Архивариус · Триггеры и патчи",
      title: "Применять патчи автоматически (без подтверждения)",
      description:
        "Если выключено, патч сохраняется в очередь на проверку («Память: +N»). Если включено — применяется сразу с пометкой updated_by_ai.",
      keywords: "assistants auto apply патч подтверждение дифф архивариус archivist",
      render: (badge) => (
        <SettingRow
          title="Применять патчи автоматически (без подтверждения)"
          description="Если выключено, патч сохраняется в очередь на проверку («Память: +N»). Если включено — применяется сразу с пометкой updated_by_ai."
          categoryBadge={badge}
        >
          <Toggle
            ariaLabel="Применять патчи автоматически"
            checked={settings.archivist.autoApply}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                archivist: { ...prev.archivist, autoApply: checked },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "archivist-auto-summarize",
      section: "assistants",
      sectionLabel: "Assistants",
      groupTitle: "Архивариус · Триггеры и патчи",
      title: "Генерировать сводку при закрытии сцены",
      description:
        "Автоматически заполнять summary закрытой сцены при переходе к новой сцене.",
      keywords: "assistants summary сводка закрытие сцены архивариус archivist",
      render: (badge) => (
        <SettingRow
          title="Генерировать сводку при закрытии сцены"
          description="Автоматически заполнять summary закрытой сцены при переходе к новой сцене."
          categoryBadge={badge}
        >
          <Toggle
            ariaLabel="Генерировать сводку при закрытии сцены"
            checked={settings.archivist.autoSummarizeOnSceneClose}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                archivist: {
                  ...prev.archivist,
                  autoSummarizeOnSceneClose: checked,
                },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "suggestions-settings",
      section: "assistants",
      sectionLabel: "Assistants",
      groupTitle: "ПОДСКАЗКИ ОТВЕТОВ (SUGGESTIONS)",
      title: "Модель и стиль подсказок («Лампочка»)",
      description:
        "Настройка модели и стиля для 3 быстрых вариантов ответа по кнопке «Лампочка».",
      keywords:
        "assistants подсказки suggestions лампочка lightbulb варианты ответа стиль промпт архивариус archivist",
      render: (badge) => {
        const isPromptCustomized =
          settings.suggestions.customPrompt !== null &&
          settings.suggestions.customPrompt.trim().length > 0 &&
          settings.suggestions.customPrompt.trim() !==
            DEFAULT_SUGGESTIONS_PROMPT.trim();

        return (
          <SettingRow
            title="Модель и стиль подсказок («Лампочка»)"
            description="Настройка модели и стиля для 3 быстрых вариантов ответа по кнопке «Лампочка»."
            categoryBadge={badge}
            stacked
          >
            <div>
              <AssistantConnectionPicker
                allowUseCurrentChat
                profileId={settings.suggestions.profileId}
                modelOverride={settings.suggestions.modelOverride}
                onChangeProfileId={(nextId) =>
                  updateSettings((prev) => ({
                    ...prev,
                    suggestions: { ...prev.suggestions, profileId: nextId },
                  }))
                }
                onChangeModelOverride={(nextModel) =>
                  updateSettings((prev) => ({
                    ...prev,
                    suggestions: {
                      ...prev.suggestions,
                      modelOverride: nextModel,
                    },
                  }))
                }
              />

              <div className="flex justify-end mt-2.5">
                <button
                  type="button"
                  onClick={() => setIsSuggestionsPromptExpanded((v) => !v)}
                  className="text-[12px] text-[var(--text-secondary)] hover:text-primary transition-colors duration-150 cursor-pointer select-none"
                >
                  {isSuggestionsPromptExpanded
                    ? "Скрыть промпт"
                    : "Показать промпт"}
                </button>
              </div>

              <AnimatePresence initial={false}>
                {isSuggestionsPromptExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0, marginTop: 0 }}
                    animate={{ height: "auto", opacity: 1, marginTop: 10 }}
                    exit={{ height: 0, opacity: 0, marginTop: 0 }}
                    transition={SPRING_COLLAPSE}
                    className="overflow-hidden space-y-2"
                  >
                    <TextArea
                      rows={8}
                      showTokenHint
                      value={
                        settings.suggestions.customPrompt ??
                        DEFAULT_SUGGESTIONS_PROMPT
                      }
                      placeholder={DEFAULT_SUGGESTIONS_PROMPT}
                      className="font-mono text-[12px]"
                      onChange={(e) => {
                        const val = e.target.value;
                        updateSettings((prev) => ({
                          ...prev,
                          suggestions: {
                            ...prev.suggestions,
                            customPrompt:
                              val.trim() === DEFAULT_SUGGESTIONS_PROMPT.trim()
                                ? null
                                : val,
                          },
                        }));
                      }}
                    />

                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-[11px] text-muted leading-snug">
                        Формат JSON для 3 вариантов добавляется приложением автоматически — здесь можно свободно менять длину, тон и стиль.
                      </span>

                      {isPromptCustomized && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings((prev) => ({
                              ...prev,
                              suggestions: {
                                ...prev.suggestions,
                                customPrompt: null,
                              },
                            }))
                          }
                          className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated text-[11.5px] text-muted hover:text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" strokeWidth={1.6} />
                          <span>Сбросить по умолчанию</span>
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </SettingRow>
        );
      },
    },

    // 5.7 Voice (TTS)
    {
      id: "voice-enabled",
      section: "voice",
      sectionLabel: "Voice",
      groupTitle: "Озвучка сообщений (TTS)",
      title: "Кнопка озвучки на сообщениях",
      description:
        "Отображать кнопку воспроизведения на сообщениях в чате (Desktop и Android).",
      keywords: "voice tts озвучка голос речь синтез включить",
      render: (badge) => (
        <SettingRow
          title="Кнопка озвучки на сообщениях"
          description="Отображать кнопку воспроизведения на сообщениях в чате (Desktop и Android)."
          categoryBadge={badge}
        >
          <Toggle
            ariaLabel="Показывать кнопку озвучки на сообщениях"
            checked={settings.tts.enabled}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                tts: { ...prev.tts, enabled: checked },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "voice-provider",
      section: "voice",
      sectionLabel: "Voice",
      groupTitle: "Провайдер и голос",
      title: "Движок синтеза речи",
      description:
        "Системный офлайн TTS работает без API-ключей. OpenAI-совместимый API подходит для OpenAI, Kokoro, AllTalk/XTTS, Silero и Piper.",
      keywords:
        "voice tts provider провайдер голос системный openai kokoro piper alltalk silero api url автозапуск autostart start.bat локальный сервер",
      render: (badge) => (
        <SettingRow
          title="Движок синтеза речи"
          description="Системный офлайн TTS работает без API-ключей. OpenAI-совместимый API подходит для OpenAI, Kokoro, AllTalk/XTTS, Silero и Piper."
          categoryBadge={badge}
          stacked
        >
          <div className="space-y-3 pt-0.5">
            <SegmentedControl<TtsProvider>
              ariaLabel="Провайдер озвучки TTS"
              value={settings.tts.provider}
              options={[
                { value: "system", label: "Системный (офлайн)" },
                { value: "openai_compatible", label: "OpenAI-совместимый API" },
              ]}
              onChange={(provider) =>
                updateSettings((prev) => ({
                  ...prev,
                  tts: { ...prev.tts, provider },
                }))
              }
            />

            <VoiceProviderPanel />
          </div>
        </SettingRow>
      ),
    },
    {
      id: "voice-speed",
      section: "voice",
      sectionLabel: "Voice",
      groupTitle: "Воспроизведение и RP-фильтр",
      title: "Скорость речи",
      description: "Темп произношения от 0.75× до 1.50×.",
      keywords: "voice tts speed скорость темп речи",
      render: (badge) => (
        <SettingRow
          title="Скорость речи"
          description="Темп произношения от 0.75× до 1.50×."
          categoryBadge={badge}
        >
          <SliderField
            ariaLabel="Скорость речи TTS"
            value={settings.tts.speed}
            min={0.75}
            max={1.5}
            step={0.05}
            precision={2}
            unit="×"
            onChange={(speed) =>
              updateSettings((prev) => ({
                ...prev,
                tts: { ...prev.tts, speed },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "voice-volume",
      section: "voice",
      sectionLabel: "Voice",
      groupTitle: "Воспроизведение и RP-фильтр",
      title: "Громкость озвучки",
      description: "Уровень громкости голоса при воспроизведении сообщений.",
      keywords: "voice tts volume громкость звук",
      render: (badge) => (
        <SettingRow
          title="Громкость озвучки"
          description="Уровень громкости голоса при воспроизведении сообщений."
          categoryBadge={badge}
        >
          <SliderField
            ariaLabel="Громкость озвучки TTS"
            value={settings.tts.volume}
            min={0}
            max={100}
            step={5}
            precision={0}
            unit="%"
            onChange={(volume) =>
              updateSettings((prev) => ({
                ...prev,
                tts: { ...prev.tts, volume },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "voice-filter-mode",
      section: "voice",
      sectionLabel: "Voice",
      groupTitle: "Воспроизведение и RP-фильтр",
      title: "Режим фильтрации RP-текста",
      description:
        "«Всё сообщение» читает нарратив и реплики без символов Markdown. «Только реплики» пропускает действия в *курсиве* и озвучивает прямую речь.",
      keywords: "voice tts filter rp реплики курсив диалоги действия фильтр",
      render: (badge) => (
        <SettingRow
          title="Режим фильтрации RP-текста"
          description="«Всё сообщение» читает нарратив и реплики без символов Markdown. «Только реплики» пропускает действия в *курсиве* и озвучивает прямую речь."
          categoryBadge={badge}
          stacked
        >
          <div className="pt-0.5">
            <SegmentedControl<TtsFilterMode>
              ariaLabel="Режим фильтрации текста для озвучки"
              value={settings.tts.filterMode}
              options={[
                { value: "all", label: "Всё сообщение" },
                { value: "dialogue_only", label: "Только реплики" },
              ]}
              onChange={(filterMode) =>
                updateSettings((prev) => ({
                  ...prev,
                  tts: { ...prev.tts, filterMode },
                }))
              }
            />
          </div>
        </SettingRow>
      ),
    },
    ...(!isAndroidPlatform()
      ? [
          {
            id: "voice-duck-music",
            section: "voice" as const,
            sectionLabel: "Voice",
            groupTitle: "Воспроизведение и RP-фильтр",
            title: "Приглушать фоновую музыку",
            description:
              "Плавно снижает громкость фоновой музыки на ПК во время озвучки и возвращает её после окончания фразы.",
            keywords: "voice tts ducking музыка приглушать фоновая",
            render: (badge?: string) => (
              <SettingRow
                title="Приглушать фоновую музыку"
                description="Плавно снижает громкость фоновой музыки на ПК во время озвучки и возвращает её после окончания фразы."
                categoryBadge={badge}
              >
                <Toggle
                  ariaLabel="Приглушать фоновую музыку во время озвучки"
                  checked={settings.tts.duckBackgroundMusic}
                  onChange={(checked) =>
                    updateSettings((prev) => ({
                      ...prev,
                      tts: { ...prev.tts, duckBackgroundMusic: checked },
                    }))
                  }
                />
              </SettingRow>
            ),
          },
        ]
      : []),
    {
      id: "voice-preview-cache",
      section: "voice",
      sectionLabel: "Voice",
      groupTitle: "Проверка и кеш",
      title: "Тест голоса и локальный кеш",
      description:
        "Прослушайте тестовую RP-фразу с текущими параметрами и управляйте дисковым кешем HTTP-озвучки.",
      keywords: "voice tts test preview проверить голос кеш очистить",
      render: (badge) => (
        <SettingRow
          title="Тест голоса и локальный кеш"
          description="Прослушайте тестовую RP-фразу с текущими параметрами и управляйте дисковым кешем HTTP-озвучки."
          categoryBadge={badge}
          stacked
        >
          <VoiceTestAndCachePanel />
        </SettingRow>
      ),
    },

    // 6. Keybindings
    {
      id: "keybindings-table",
      section: "keybindings",
      sectionLabel: "Keybindings",
      groupTitle: "Сочетания клавиш",
      title: "Горячие клавиши приложения",
      description: "Быстрые команды навигации по интерфейсу fatum.",
      keywords: "keybindings shortcuts горячие клавиши ctrl cmd esc",
      render: (badge) => (
        <SettingRow
          title="Горячие клавиши приложения"
          description="Быстрые команды навигации по интерфейсу fatum."
          categoryBadge={badge}
          stacked
        >
          <div className="rounded-[var(--radius-sm)] border border-hairline bg-recessed overflow-hidden divide-y divide-hairline">
            {KEYBINDINGS.map((item) => (
              <div
                key={item.action}
                className="px-3 py-2.5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-[13px] text-primary">{item.action}</div>
                  <div className="text-[11px] text-muted">{item.context}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {item.keys.map((keyLabel, idx) => (
                    <span key={keyLabel} className="inline-flex items-center gap-1">
                      {idx > 0 && (
                        <span className="text-[11px] text-muted">+</span>
                      )}
                      <kbd className="px-1.5 py-0.5 rounded-[4px] bg-elevated border border-hairline font-mono text-[11px] text-primary">
                        {keyLabel}
                      </kbd>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </SettingRow>
      ),
    },

    // 7. Data
    {
      id: "data-backup",
      section: "data",
      sectionLabel: "Data",
      groupTitle: "Экспорт и импорт",
      title: "Резервная копия конфигурации",
      description:
        "Сохраните текущие настройки в JSON или восстановите из файла.",
      keywords: "export import json backup экспорт импорт настройки",
      render: (badge) => (
        <SettingRow
          title="Резервная копия конфигурации"
          description="Сохраните текущие настройки в JSON или восстановите из файла."
          categoryBadge={badge}
          stacked
        >
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleExportJson}
                className="h-8 px-3 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12.5px] font-medium text-primary inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-muted" strokeWidth={1.6} />
                <span>Экспорт в JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 rounded-[var(--radius-sm)] bg-recessed hover:bg-elevated border border-hairline text-[12.5px] font-medium text-primary inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-muted" strokeWidth={1.6} />
                <span>Импорт из JSON</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_JSON_SETTINGS}
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            {dataFeedback && (
              <p
                className={[
                  "text-[12px]",
                  dataFeedback.type === "error"
                    ? "text-accent"
                    : "text-muted",
                ].join(" ")}
              >
                {dataFeedback.text}
              </p>
            )}
          </div>
        </SettingRow>
      ),
    },
    {
      id: "data-chat-bundle",
      section: "data",
      sectionLabel: "Data",
      groupTitle: "Экспорт и импорт",
      title: "Импортировать чат / кампанию (.fatum.json)",
      description:
        "Восстанавливает одиночный чат с персонажем или полную GM-кампанию с Кодексом и секретами в виде новой независимой копии.",
      keywords: "import chat bundle fatum.json кампания кодекс бэкап",
      render: (badge) => (
        <SettingRow
          title="Импортировать чат / кампанию (.fatum.json)"
          description="Восстанавливает одиночный чат с персонажем или полную GM-кампанию с Кодексом и секретами в виде новой независимой копии."
          categoryBadge={badge}
          stacked
        >
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => chatBundleInputRef.current?.click()}
                className="h-8 px-3 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12.5px] font-medium text-primary inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                <span>Импортировать чат / кампанию</span>
              </button>
              <input
                ref={chatBundleInputRef}
                type="file"
                accept={ACCEPT_CHAT_BUNDLE}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  void importChatFromFile(file)
                    .then(() => {
                      setBundleFeedback({
                        type: "success",
                        text: `Файл «${file.name}» успешно импортирован и открыт`,
                      });
                    })
                    .catch((err) => {
                      setBundleFeedback({
                        type: "error",
                        text:
                          err instanceof Error ? err.message : String(err),
                      });
                    });
                }}
                className="hidden"
              />
            </div>
            {bundleFeedback && (
              <p
                className={[
                  "text-[12px]",
                  bundleFeedback.type === "error"
                    ? "text-accent"
                    : "text-muted",
                ].join(" ")}
              >
                {bundleFeedback.text}
              </p>
            )}
          </div>
        </SettingRow>
      ),
    },
    {
      id: "data-reset",
      section: "data",
      sectionLabel: "Data",
      groupTitle: "Сброс",
      title: "Сбросить все настройки",
      description:
        "Возвращает все разделы, профили и параметры генерации к значениям по умолчанию.",
      keywords: "reset default сброс настроек очистить",
      render: (badge) => (
        <SettingRow
          title="Сбросить все настройки"
          description="Возвращает все разделы, профили и параметры генерации к значениям по умолчанию."
          categoryBadge={badge}
        >
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-8 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated text-[12px] text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => {
                  resetSettings();
                  setConfirmReset(false);
                  setDataFeedback({
                    type: "success",
                    text: "Настройки сброшены к значениям по умолчанию",
                  });
                }}
                className="h-8 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12px] font-medium text-primary transition-colors duration-150 cursor-pointer"
              >
                Подтвердить сброс
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="h-8 px-3 rounded-[var(--radius-sm)] bg-accent-subtle hover:bg-accent text-accent hover:text-primary border border-accent/30 text-[12.5px] font-medium transition-colors duration-150 cursor-pointer"
            >
              Сбросить все настройки
            </button>
          )}
        </SettingRow>
      ),
    },
    {
      id: "data-sqlite-stats",
      section: "data",
      sectionLabel: "Data",
      groupTitle: "Локальное хранилище",
      title: "Локальная база данных (SQLite)",
      description:
        "Состояние файла базы данных fatum.db и сохранённых записей на диске.",
      keywords: "sqlite database база данных хранилище tauri rust fatum.db",
      render: (badge) => (
        <SettingRow
          title="Локальная база данных (SQLite)"
          description="Состояние файла базы данных fatum.db и сохранённых записей на диске."
          categoryBadge={badge}
          stacked
        >
          <DbStatsPanel />
        </SettingRow>
      ),
    },
  ];
}

function ArchivistTestPanel() {
  const { updateSettingsImmediate, settings } = useSettings();
  const [state, setState] = useState<ConnectionTestState>({ status: "idle" });

  const handleTest = async () => {
    setState({ status: "testing" });
    try {
      // Flush latest profile/model override to disk so Rust reads current Archivist settings
      await updateSettingsImmediate(settings);
      if (isTauriRuntime()) {
        const msg = await testArchivistConnection();
        setState({ status: "success", message: msg });
      } else {
        setState({
          status: "success",
          message: "Тест JSON-вызова доступен в десктопном окне Tauri",
        });
      }
    } catch (err) {
      setState({
        status: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return (
    <div className="pt-1 flex items-center justify-between gap-3 flex-wrap">
      <button
        type="button"
        onClick={() => void handleTest()}
        disabled={state.status === "testing"}
        className="h-8 px-3 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12.5px] font-medium text-primary inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer disabled:opacity-60"
      >
        {state.status === "testing" ? (
          <Loader2
            className="w-3.5 h-3.5 animate-spin text-accent"
            strokeWidth={1.6}
          />
        ) : (
          <BookMarked className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
        )}
        <span>Проверить модель Архивариуса</span>
      </button>

      {state.status === "success" && (
        <div className="flex items-center gap-1.5 text-[12px] text-primary">
          <CheckCircle2
            className="w-3.5 h-3.5 text-accent shrink-0"
            strokeWidth={1.6}
          />
          <span>{state.message}</span>
        </div>
      )}

      {state.status === "error" && (
        <div className="flex items-start gap-1.5 text-[12px] text-accent max-w-[380px]">
          <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.6} />
          <span>{state.message}</span>
        </div>
      )}
    </div>
  );
}

function DbStatsPanel() {
  const isTauri = isTauriRuntime();
  const [stats, setStats] = useState<DbStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    if (!isTauri) return;
    setLoading(true);
    setErrMsg(null);
    try {
      const result = await getDbStats();
      setStats(result);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [isTauri]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  if (!isTauri) {
    return (
      <div className="rounded-[var(--radius-sm)] bg-recessed border border-hairline px-3 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Database className="w-4 h-4 text-muted shrink-0" strokeWidth={1.6} />
          <span className="text-[12.5px] text-muted truncate">
            Режим браузера — SQLite активен в десктопном окне Tauri
          </span>
        </div>
        <span className="px-2 py-0.5 rounded-[4px] bg-elevated border border-hairline text-[11px] text-muted shrink-0">
          Web preview
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-[var(--radius-sm)] bg-recessed border border-hairline p-3 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Database className="w-4 h-4 text-accent shrink-0" strokeWidth={1.6} />
          <span
            title={stats?.dbPath}
            className="text-[12px] font-mono text-primary truncate"
          >
            {stats?.dbPath ?? "Загрузка пути к БД…"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={loading}
          aria-label="Обновить статистику БД"
          className="h-7 px-2 rounded-[4px] bg-elevated hover:bg-elevated/80 border border-hairline text-[11.5px] text-muted hover:text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0"
        >
          <RefreshCw
            className={["w-3 h-3", loading ? "animate-spin" : ""].join(" ")}
            strokeWidth={1.6}
          />
          <span>Обновить</span>
        </button>
      </div>

      {errMsg ? (
        <p className="text-[12px] text-accent">{errMsg}</p>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          <div className="rounded-[4px] bg-canvas border border-hairline px-2.5 py-2">
            <div className="text-[10.5px] text-muted">Размер</div>
            <div className="text-[12.5px] font-mono text-primary mt-0.5">
              {stats ? formatBytes(stats.fileSizeBytes) : "—"}
            </div>
          </div>
          <div className="rounded-[4px] bg-canvas border border-hairline px-2.5 py-2">
            <div className="text-[10.5px] text-muted">Чатов</div>
            <div className="text-[12.5px] font-mono text-primary mt-0.5">
              {stats ? stats.chatsCount : "—"}
            </div>
          </div>
          <div className="rounded-[4px] bg-canvas border border-hairline px-2.5 py-2">
            <div className="text-[10.5px] text-muted">Сообщений</div>
            <div className="text-[12.5px] font-mono text-primary mt-0.5">
              {stats ? stats.messagesCount : "—"}
            </div>
          </div>
          <div className="rounded-[4px] bg-canvas border border-hairline px-2.5 py-2">
            <div className="text-[10.5px] text-muted">Персонажей</div>
            <div className="text-[12.5px] font-mono text-primary mt-0.5">
              {stats ? stats.charactersCount : "—"}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SamplerRow({
  title,
  description,
  param,
  min,
  max,
  inputMax,
  step,
  precision,
  categoryBadge,
  forceDisabled = false,
  onToggle,
  onChange,
}: {
  title: string;
  description: string;
  param: SamplerParam;
  min: number;
  max: number;
  inputMax?: number;
  step: number;
  precision: number;
  categoryBadge?: string;
  forceDisabled?: boolean;
  onToggle: (enabled: boolean) => void;
  onChange: (value: number) => void;
}) {
  const isActive = param.enabled && !forceDisabled;

  return (
    <div className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-6">
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-[13px] font-medium text-primary">{title}</span>
          {!forceDisabled && (
            <Toggle
              ariaLabel={`Отправлять ${title}`}
              checked={param.enabled}
              onChange={onToggle}
            />
          )}
          {!isActive && (
            <span className="text-[11px] text-muted">
              {forceDisabled ? "Не поддерживается" : "Не отправляется"}
            </span>
          )}
          {categoryBadge && (
            <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[10.5px] font-medium">
              {categoryBadge}
            </span>
          )}
        </div>
        <p className="text-[12px] leading-[1.45] text-muted">{description}</p>
      </div>

      <div
        className={[
          "shrink-0 transition-opacity duration-150",
          isActive ? "opacity-100" : "opacity-45 pointer-events-none",
        ].join(" ")}
      >
        <SliderField
          ariaLabel={title}
          value={param.value}
          min={min}
          max={max}
          inputMax={inputMax}
          step={step}
          precision={precision}
          onChange={onChange}
        />
      </div>
    </div>
  );
}

function GenerationModelBanner() {
  const { settings, updateSettings } = useSettings();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const activeCaps = activeProfile.cachedModels?.find(
    (m) => m.id === activeProfile.modelId
  );
  const supported = activeCaps?.supportedParameters;

  const handleRefresh = async () => {
    const trimmedUrl = activeProfile.baseUrl.trim().replace(/\/+$/, "");
    if (!trimmedUrl) {
      setRefreshError("Не указан Base URL в Connections");
      return;
    }

    setRefreshing(true);
    setRefreshError(null);
    try {
      let models: ModelCapabilities[];
      if (isTauriRuntime()) {
        models = await testConnection(trimmedUrl, activeProfile.apiKey);
      } else {
        const headers: Record<string, string> = {};
        if (activeProfile.apiKey.trim()) {
          headers.Authorization = `Bearer ${activeProfile.apiKey.trim()}`;
        }
        const res = await fetch(`${trimmedUrl}/models`, { headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as {
          data?: Array<{
            id?: string;
            context_length?: number;
            max_context_length?: number;
            supported_parameters?: string[];
          }>;
        };
        models = (json.data ?? [])
          .filter((m): m is typeof m & { id: string } => Boolean(m.id))
          .map((m) => ({
            id: m.id,
            contextLength: m.context_length ?? m.max_context_length,
            supportedParameters: Array.isArray(m.supported_parameters)
              ? m.supported_parameters
              : undefined,
          }));
      }

      updateSettings((prev) => {
        const refreshedCaps = models.find(
          (m) => m.id === activeProfile.modelId
        );
        const nextContextLength =
          prev.generation.autoSyncContext && refreshedCaps?.contextLength
            ? refreshedCaps.contextLength
            : prev.generation.contextLength;

        return {
          ...prev,
          connections: {
            ...prev.connections,
            profiles: prev.connections.profiles.map((p) =>
              p.id === activeProfile.id ? { ...p, cachedModels: models } : p
            ),
          },
          generation:
            nextContextLength !== prev.generation.contextLength
              ? { ...prev.generation, contextLength: nextContextLength }
              : prev.generation,
        };
      });
    } catch (err) {
      setRefreshError(err instanceof Error ? err.message : String(err));
    } finally {
      setRefreshing(false);
    }
  };

  const modelContext = activeCaps?.contextLength;
  const isAtModelMax =
    typeof modelContext === "number" &&
    settings.generation.contextLength === modelContext;

  return (
    <div className="rounded-[var(--radius-md)] bg-recessed border border-hairline p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] text-muted">Активная модель</div>
          <div className="text-[13px] font-mono text-primary truncate mt-0.5">
            {activeProfile.modelId || "Модель не выбрана"}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[11.5px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw
            className={["w-3 h-3", refreshing ? "animate-spin" : ""].join(" ")}
            strokeWidth={1.6}
          />
          <span>Обновить</span>
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap">
        {supported ? (
          <span className="px-2 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[11px] font-medium">
            Автоопределено ({supported.length} параметров)
          </span>
        ) : (
          <span className="text-[11.5px] text-muted">
            Провайдер не сообщает параметры — ручное управление
          </span>
        )}

        <label className="inline-flex items-center gap-2 text-[11.5px] text-muted cursor-pointer">
          <span>Автоподстройка контекста</span>
          <Toggle
            ariaLabel="Автоматически подстраивать контекст под лимит модели"
            checked={Boolean(settings.generation.autoSyncContext)}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                generation: {
                  ...prev.generation,
                  autoSyncContext: checked,
                  contextLength:
                    checked && modelContext
                      ? modelContext
                      : prev.generation.contextLength,
                },
              }))
            }
          />
        </label>
      </div>

      {typeof modelContext === "number" && (
        <div className="pt-2 border-t border-hairline flex items-center justify-between gap-3 flex-wrap">
          <span className="text-[11.5px] text-muted font-mono">
            Контекст модели: {modelContext.toLocaleString("ru-RU")} токенов
          </span>

          <button
            type="button"
            disabled={isAtModelMax}
            onClick={() =>
              updateSettings((prev) => ({
                ...prev,
                generation: {
                  ...prev.generation,
                  contextLength: modelContext,
                },
              }))
            }
            className={[
              "h-6 px-2.5 rounded-[4px] border text-[11px] font-medium transition-colors duration-150",
              isAtModelMax
                ? "border-hairline bg-canvas text-muted cursor-default"
                : "border-accent/40 bg-accent-subtle text-accent hover:bg-accent hover:text-primary cursor-pointer",
            ].join(" ")}
          >
            {isAtModelMax ? "Используется макс." : "Использовать макс."}
          </button>
        </div>
      )}

      {refreshError && (
        <p className="text-[11.5px] text-accent">{refreshError}</p>
      )}
    </div>
  );
}

export function SettingsSectionView({
  sectionId,
  items,
}: {
  sectionId: SettingsSectionId;
  items: SearchableSettingItem[];
}) {
  const { settings } = useSettings();
  const [showUnsupported, setShowUnsupported] = useState(false);

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const activeCaps = activeProfile.cachedModels?.find(
    (m) => m.id === activeProfile.modelId
  );
  const supportedParams =
    sectionId === "generation" ? activeCaps?.supportedParameters : undefined;

  const sectionItems = items.filter((item) => item.section === sectionId);
  const supportedItems: SearchableSettingItem[] = [];
  const unsupportedItems: SearchableSettingItem[] = [];

  for (const item of sectionItems) {
    if (
      supportedParams &&
      item.samplerKey &&
      !supportedParams.includes(item.samplerKey)
    ) {
      unsupportedItems.push(item);
    } else {
      supportedItems.push(item);
    }
  }

  const groups = new Map<string, SearchableSettingItem[]>();
  for (const item of supportedItems) {
    const existing = groups.get(item.groupTitle) ?? [];
    existing.push(item);
    groups.set(item.groupTitle, existing);
  }

  return (
    <div className="space-y-6">
      {sectionId === "generation" && <GenerationModelBanner />}

      {Array.from(groups.entries()).map(([groupTitle, groupItems]) => {
        const isSuggestionsGroup =
          sectionId === "assistants" &&
          groupTitle === "ПОДСКАЗКИ ОТВЕТОВ (SUGGESTIONS)";
        return (
          <div
            key={groupTitle}
            className={
              isSuggestionsGroup ? "pt-6 border-t border-hairline" : undefined
            }
          >
            <SettingGroup title={groupTitle}>
              {groupItems.map((item) => (
                <div key={item.id}>{item.render()}</div>
              ))}
            </SettingGroup>
          </div>
        );
      })}

      {sectionId === "generation" && unsupportedItems.length > 0 && (
        <section className="pt-2 border-t border-hairline">
          <button
            type="button"
            onClick={() => setShowUnsupported((v) => !v)}
            className="w-full py-2 flex items-center gap-2 text-left text-[12px] font-medium text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
          >
            {showUnsupported ? (
              <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.6} />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.6} />
            )}
            <span>
              Не поддерживается текущей моделью ({unsupportedItems.length})
            </span>
          </button>

          {showUnsupported && (
            <div className="mt-2 pl-2 border-l border-hairline divide-y divide-hairline">
              {unsupportedItems.map((item) => {
                const meta = SAMPLER_CONFIGS.find(
                  (c) => c.key === item.samplerKey
                );
                if (!meta) return null;
                return (
                  <SamplerRow
                    key={item.id}
                    title={meta.title}
                    description={meta.description}
                    param={settings.generation[meta.key]}
                    min={meta.min}
                    max={meta.max}
                    step={meta.step}
                    precision={meta.precision}
                    forceDisabled
                    onToggle={() => {}}
                    onChange={() => {}}
                  />
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
