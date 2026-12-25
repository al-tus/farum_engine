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
  AiGenerateIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  DataBackupsIcon,
  DeleteIcon,
  ExportIcon,
  ImportIcon,
  LoaderIcon,
  PlusIcon,
  RefreshIcon,
  ResetIcon,
  WifiIcon,
} from "../ui/Icons";
import { open } from "@tauri-apps/plugin-dialog";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useBackgroundMusic } from "../../hooks/useBackgroundMusic";
import { ACCEPT_CHAT_BUNDLE, ACCEPT_JSON_SETTINGS } from "../../lib/fileAccept";
import { exportTextFile } from "../../lib/fileExport";
import { isAndroidPlatform } from "../../lib/platform";
import { formatBytes, estimateTokens, formatCount } from "../../lib/format";
import { formatModelDisplayName } from "../../lib/modelBrand";
import { SPRING_COLLAPSE } from "../../lib/motion";
import { AssistantsSettingsSection } from "./AssistantsSettingsSection";
import { PersonasSettingsSection } from "./PersonasSettingsSection";
import { VoiceSettingsSection } from "./VoiceSettingsSection";
import {
  DEFAULT_SETTINGS,
  GENERATION_PRESETS,
  GOOGLE_AI_STUDIO_PROFILE_TEMPLATE,
} from "../../lib/settingsStorage";
import {
  getDbStats,
  isTauriRuntime,
  testConnection,
} from "../../lib/tauriApi";
import type {
  ApiProfile,
  DbStats,
  GenerationPresetId,
  ModelCapabilities,
  SamplerKey,
  SamplerParam,
  SendShortcut,
} from "../../types";
import { getThemePreset } from "../../lib/themes";
import {
  Select,
  ColorPickerPill,
  SecretInput,
  SegmentedControl,
  SliderField,
  TextArea,
  TextInput,
  Toggle,
} from "../ui";
import { SettingGroup, SettingRow } from "./SettingRow";
import { ThemePresetSelect } from "./ThemePresetSelect";

export type SettingsSectionId =
  | "general"
  | "appearance"
  | "personas"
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
      : "Поведение ввода, автопрокрутка, подтверждения и фоновая музыка.",
  },
  {
    id: "appearance",
    label: "Appearance",
    subtitle: "Внешний вид",
    description:
      "Типографика ленты сообщений и дополнительные метаданные. Изменения применяются сразу.",
  },
  {
    id: "personas",
    label: "Personas",
    subtitle: "Персоны",
    description:
      "Выберите персону по умолчанию или создайте новую. Каждый чат запоминает свою персону.",
  },
  {
    id: "connections",
    label: "Connections",
    subtitle: "Подключения",
    description:
      "Профили OpenAI-совместимых провайдеров и локальных серверов вывода.",
  },
  {
    id: "generation",
    label: "Generation",
    subtitle: "Генерация",
    description: "Пресеты сэмплирования и тонкие параметры выборки токенов.",
  },
  {
    id: "prompts",
    label: "Prompts",
    subtitle: "Системные промпты",
    description:
      "Глобальные директивы стиля и поведения, которые применяются поверх карточек и кампаний.",
  },
  {
    id: "assistants",
    label: "Assistants",
    subtitle: "Ассистенты",
    description:
      "Вспомогательные модели для фонового Архивариуса и быстрых подсказок ответов.",
  },
  {
    id: "voice",
    label: "Voice",
    subtitle: "Голос",
    description:
      "Параметры речи, RP-фильтр, тест голоса и подключение локального TTS-сервера.",
  },
  {
    id: "keybindings",
    label: "Keybindings",
    subtitle: "Горячие клавиши",
    description:
      "Системные сочетания клавиш для быстрой навигации по интерфейсу fatum.",
  },
  {
    id: "data",
    label: "Data",
    subtitle: "Данные и бэкапы",
    description:
      "Резервное копирование конфигурации, локальная база SQLite и сброс параметров.",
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
  { keys: ["Ctrl / Cmd", "K"], action: "Поиск и быстрые команды", context: "Глобально" },
  { keys: ["Ctrl / Cmd", "B"], action: "Свернуть или развернуть сайдбар", context: "Глобально" },
  { keys: ["Esc"], action: "Закрыть модальное окно", context: "Модальные окна" },
];

type ConnectionTestState =
  | { status: "idle" }
  | { status: "testing" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

function SearchJumpRow({
  title,
  description,
  categoryBadge,
  onClick,
}: {
  title: string;
  description?: string;
  categoryBadge?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-press="none"
      onClick={onClick}
      className="w-full px-[18px] py-3.5 flex items-center justify-between gap-4 text-left hover:bg-hover transition-colors duration-150 cursor-pointer"
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[13px] font-medium text-primary">
            {title}
          </span>
          {categoryBadge && (
            <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-accent-surface border border-accent/30 text-accent text-[11px] font-medium">
              {categoryBadge}
            </span>
          )}
        </div>
        {description && (
          <p className="text-[12.5px] leading-[1.45] text-secondary">
            {description}
          </p>
        )}
      </div>
      <span className="inline-flex items-center gap-1 text-[12px] text-secondary shrink-0">
        <span>Перейти</span>
        <ChevronRightIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
      </span>
    </button>
  );
}

export interface UseSearchableSettingsItemsOptions {
  onNavigate?: (section: SettingsSectionId, subTab?: string) => void;
}

export function useSearchableSettingsItems(
  options?: UseSearchableSettingsItemsOptions
): SearchableSettingItem[] {
  const onNavigate = options?.onNavigate;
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

  const [musicFolderError, setMusicFolderError] = useState<string | null>(null);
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
      sectionLabel: "Основные",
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
      sectionLabel: "Основные",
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
      sectionLabel: "Основные",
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
      sectionLabel: "Основные",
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
            sectionLabel: "Основные",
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
            sectionLabel: "Основные",
            groupTitle: "Фоновая музыка",
            title: "Папка с музыкой",
            description:
              "Директория с аудиофайлами (.mp3, .wav, .ogg, .flac, .m4a, .opus).",
            keywords: "папка музыка директория треки mp3 flac ogg wav m4a opus",
            render: (badge?: string) => (
              <div
                className={[
                  "px-[18px] py-3.5 transition-opacity duration-150",
                  !settings.general.musicEnabled ? "opacity-50" : "",
                ].join(" ")}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-primary">
                        Папка с музыкой
                      </span>
                      {badge && (
                        <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-accent-surface border border-accent/30 text-accent text-[11px] font-medium">
                          {badge}
                        </span>
                      )}
                    </div>
                    <div
                      title={musicFolderDisplay?.fullPath}
                      className="text-[12px] font-mono text-secondary truncate"
                    >
                      {musicFolderDisplay
                        ? `${musicFolderDisplay.fullPath} · ${
                            isScanningMusic
                              ? "сканирование…"
                              : `${musicTrackCount} треков`
                          }`
                        : "Папка не выбрана (.mp3, .wav, .ogg, .flac, .m4a, .opus)"}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {musicFolderDisplay && (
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
                        className="w-8 h-8 rounded-[var(--radius-sm)] bg-chip hover:bg-hover border border-hairline flex items-center justify-center text-secondary hover:text-primary transition-colors cursor-pointer"
                      >
                        <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handlePickMusicFolder()}
                      className="h-8 px-3 rounded-[var(--radius-sm)] bg-chip hover:bg-hover border border-hairline text-[12px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0"
                    >
                      <span>Выбрать…</span>
                    </button>
                  </div>
                </div>

                {(musicFolderError || musicScanError) && (
                  <p className="mt-2 text-[12px] text-danger">
                    {musicFolderError ?? musicScanError}
                  </p>
                )}
              </div>
            ),
          },
          {
            id: "general-music-volume",
            section: "general" as const,
            sectionLabel: "Основные",
            groupTitle: "Фоновая музыка",
            title: "Громкость",
            description: "Уровень громкости фоновой музыки.",
            keywords: "громкость звук volume музыка тише громче без звука mute",
            render: (badge?: string) => (
              <SettingRow
                title="Громкость"
                description={
                  settings.general.musicVolume === 0
                    ? "Без звука · воспроизведение на паузе."
                    : "Уровень громкости фоновой музыки."
                }
                categoryBadge={badge}
                dimmed={isVolumeDimmed}
              >
                <SliderField
                  ariaLabel="Громкость фоновой музыки"
                  value={settings.general.musicVolume}
                  min={0}
                  max={100}
                  step={1}
                  precision={0}
                  unit="%"
                  onChange={(volume) =>
                    updateSettings((prev) => ({
                      ...prev,
                      general: {
                        ...prev.general,
                        musicVolume: Math.max(
                          0,
                          Math.min(100, Math.round(volume))
                        ),
                      },
                    }))
                  }
                />
              </SettingRow>
            ),
          },
        ]),

    // 2. Appearance
    {
      id: "appearance-theme-preset",
      section: "appearance",
      sectionLabel: "Внешний вид",
      groupTitle: "Тема оформления",
      title: "Пресет",
      keywords: "theme preset тема палитра пресет оформление латунь полночь пергамент",
      render: (badge) => (
        <SettingRow title="Пресет" categoryBadge={badge}>
          <ThemePresetSelect
            value={settings.appearance.themePreset}
            onSelect={(preset) =>
              updateSettings((prev) => ({
                ...prev,
                appearance: {
                  ...prev.appearance,
                  themePreset: preset.id,
                  customTheme: { ...preset.colors },
                },
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: "appearance-theme-bg",
      section: "appearance",
      sectionLabel: "Внешний вид",
      groupTitle: "Тема оформления",
      title: "Фон",
      keywords: "background цвет фон тема оформление hex",
      render: (badge) => {
        const displayedColors =
          settings.appearance.themePreset === "custom"
            ? settings.appearance.customTheme
            : getThemePreset(settings.appearance.themePreset).colors;
        return (
          <SettingRow title="Фон" categoryBadge={badge}>
            <ColorPickerPill
              ariaLabel="Фон"
              value={displayedColors.background}
              onChange={(hex) =>
                updateSettings((prev) => {
                  const base =
                    prev.appearance.themePreset === "custom"
                      ? prev.appearance.customTheme
                      : getThemePreset(prev.appearance.themePreset).colors;
                  return {
                    ...prev,
                    appearance: {
                      ...prev.appearance,
                      themePreset: "custom",
                      customTheme: { ...base, background: hex },
                    },
                  };
                })
              }
            />
          </SettingRow>
        );
      },
    },
    {
      id: "appearance-theme-fg",
      section: "appearance",
      sectionLabel: "Внешний вид",
      groupTitle: "Тема оформления",
      title: "Текст",
      keywords: "foreground text цвет текст тема оформление hex",
      render: (badge) => {
        const displayedColors =
          settings.appearance.themePreset === "custom"
            ? settings.appearance.customTheme
            : getThemePreset(settings.appearance.themePreset).colors;
        return (
          <SettingRow title="Текст" categoryBadge={badge}>
            <ColorPickerPill
              ariaLabel="Текст"
              value={displayedColors.foreground}
              onChange={(hex) =>
                updateSettings((prev) => {
                  const base =
                    prev.appearance.themePreset === "custom"
                      ? prev.appearance.customTheme
                      : getThemePreset(prev.appearance.themePreset).colors;
                  return {
                    ...prev,
                    appearance: {
                      ...prev.appearance,
                      themePreset: "custom",
                      customTheme: { ...base, foreground: hex },
                    },
                  };
                })
              }
            />
          </SettingRow>
        );
      },
    },
    {
      id: "appearance-theme-accent",
      section: "appearance",
      sectionLabel: "Внешний вид",
      groupTitle: "Тема оформления",
      title: "Акцент",
      keywords: "accent цвет акцент латунь тема оформление hex",
      render: (badge) => {
        const displayedColors =
          settings.appearance.themePreset === "custom"
            ? settings.appearance.customTheme
            : getThemePreset(settings.appearance.themePreset).colors;
        return (
          <SettingRow title="Акцент" categoryBadge={badge}>
            <ColorPickerPill
              ariaLabel="Акцент"
              value={displayedColors.accent}
              onChange={(hex) =>
                updateSettings((prev) => {
                  const base =
                    prev.appearance.themePreset === "custom"
                      ? prev.appearance.customTheme
                      : getThemePreset(prev.appearance.themePreset).colors;
                  return {
                    ...prev,
                    appearance: {
                      ...prev.appearance,
                      themePreset: "custom",
                      customTheme: { ...base, accent: hex },
                    },
                  };
                })
              }
            />
          </SettingRow>
        );
      },
    },
    {
      id: "appearance-font-size",
      section: "appearance",
      sectionLabel: "Внешний вид",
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
      sectionLabel: "Внешний вид",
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
      sectionLabel: "Внешний вид",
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
      sectionLabel: "Внешний вид",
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
      sectionLabel: "Внешний вид",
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

    // 3. Connections (studio-rendered — search jump rows only)
    {
      id: "connections-profiles",
      section: "connections",
      sectionLabel: "Подключения",
      groupTitle: "Профили подключений",
      title: "Активный профиль API",
      description: "Выберите конфигурацию сервера или создайте новый профиль.",
      keywords:
        "api profile openrouter ollama llama.cpp endpoint подключение google gemini",
      render: (badge) => (
        <SearchJumpRow
          title="Активный профиль API"
          description="Выберите конфигурацию сервера или создайте новый профиль."
          categoryBadge={badge}
          onClick={() => onNavigate?.("connections")}
        />
      ),
    },
    {
      id: "connections-fields",
      section: "connections",
      sectionLabel: "Подключения",
      groupTitle: "Параметры выбранного профиля",
      title: "Конфигурация endpoint и модели",
      description: "Название, Base URL, API-ключ и идентификатор модели.",
      keywords:
        "base url api key model id ключ модель openrouter localhost проверить соединение",
      render: (badge) => (
        <SearchJumpRow
          title="Конфигурация endpoint и модели"
          description="Название, Base URL, API-ключ и идентификатор модели."
          categoryBadge={badge}
          onClick={() => onNavigate?.("connections")}
        />
      ),
    },

    // 4. Generation
    {
      id: "generation-presets",
      section: "generation",
      sectionLabel: "Генерация",
      groupTitle: "Пресеты",
      title: "Пресет сэмплирования",
      description:
        "Готовые наборы параметров под разные сценарии диалога и ролевой игры.",
      keywords:
        "preset balanced creative rp deterministic сброс автоподстройка контекста модель",
      render: (badge) => (
        <SearchJumpRow
          title="Пресет сэмплирования"
          description="Готовые наборы параметров под разные сценарии диалога и ролевой игры."
          categoryBadge={badge}
          onClick={() => onNavigate?.("generation")}
        />
      ),
    },
    {
      id: "generation-context-length",
      section: "generation",
      sectionLabel: "Генерация",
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
        sectionLabel: "Генерация",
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

    // 5. Personas & Prompts (studio-rendered — search jump rows only)
    {
      id: "prompts-user-persona",
      section: "personas",
      sectionLabel: "Персоны",
      groupTitle: "Персоны пользователя",
      title: "Персоны игрока",
      description:
        "Переключайтесь между несколькими персонами. Имя и описание активной персоны подставляются в контекст модели и макрос {{user}}.",
      keywords: "persona user name персона имя описание профиль аватар",
      render: (badge) => (
        <SearchJumpRow
          title="Персоны игрока"
          description="Выберите персону для просмотра или создайте новую. Каждый чат запоминает свою активную персону."
          categoryBadge={badge}
          onClick={() => onNavigate?.("personas")}
        />
      ),
    },
    {
      id: "prompts-global-system",
      section: "prompts",
      sectionLabel: "Системные промпты",
      groupTitle: "Системные инструкции",
      title: "Базовый системный промпт",
      description:
        "Базовая директива стиля и поведения для обычных чатов 1-на-1.",
      keywords: "system prompt системный промпт инструкция базовый gm",
      render: (badge) => (
        <SearchJumpRow
          title="Базовый системный промпт"
          description="Базовая директива стиля и поведения для обычных чатов 1-на-1."
          categoryBadge={badge}
          onClick={() => onNavigate?.("prompts", "standard")}
        />
      ),
    },
    {
      id: "prompts-gm-global",
      section: "prompts",
      sectionLabel: "Системные промпты",
      groupTitle: "Системные инструкции",
      title: "Базовый промпт для GM-режима",
      description:
        "Применяется ко всем приключениям и кампаниям перед системным промптом кампании.",
      keywords: "gm global system prompt приключение кампания системный промпт",
      render: (badge) => (
        <SearchJumpRow
          title="Базовый промпт для GM-режима"
          description="Применяется ко всем приключениям и кампаниям перед системным промптом кампании."
          categoryBadge={badge}
          onClick={() => onNavigate?.("prompts", "gm")}
        />
      ),
    },
    {
      id: "prompts-mature-mode",
      section: "prompts",
      sectionLabel: "Системные промпты",
      groupTitle: "Системные инструкции",
      title: "Режим 18+",
      description:
        "Добавляет взрослую стилистическую инструкцию к системному промпту для любой активной модели.",
      keywords: "18+ mature nsfw взрослый режим промпт инструкция",
      render: (badge) => (
        <SearchJumpRow
          title="Режим 18+"
          description="Добавляет взрослую стилистическую инструкцию к системному промпту для любой активной модели."
          categoryBadge={badge}
          onClick={() => onNavigate?.("prompts", "standard")}
        />
      ),
    },

    // 5.5 Assistants (studio-rendered — search jump rows only)
    {
      id: "archivist-enabled",
      section: "assistants",
      sectionLabel: "Ассистенты",
      groupTitle: "Архивариус (ИИ-память)",
      title: "Включить фонового Архивариуса",
      description:
        "Автоматически или по запросу извлекает NPC, локации, связи, итоги встреч и изменения состояния мира из GM-кампании.",
      keywords: "assistants archivist архивариус память кодекс gm ии",
      render: (badge) => (
        <SearchJumpRow
          title="Включить фонового Архивариуса"
          description="Автоматически или по запросу извлекает NPC, локации, связи, итоги встреч и изменения состояния мира из GM-кампании."
          categoryBadge={badge}
          onClick={() => onNavigate?.("assistants", "archivist")}
        />
      ),
    },
    {
      id: "archivist-connection",
      section: "assistants",
      sectionLabel: "Ассистенты",
      groupTitle: "Архивариус (ИИ-память)",
      title: "Профиль API и модель Архивариуса",
      description:
        "Можно выделить отдельный быстрый и недорогой профиль, не меняя основную модель чата.",
      keywords:
        "assistants archivist архивариус api key model profile модель быстрая",
      render: (badge) => (
        <SearchJumpRow
          title="Профиль API и модель Архивариуса"
          description="Можно выделить отдельный быстрый и недорогой профиль, не меняя основную модель чата."
          categoryBadge={badge}
          onClick={() => onNavigate?.("assistants", "archivist")}
        />
      ),
    },
    {
      id: "archivist-triggers",
      section: "assistants",
      sectionLabel: "Ассистенты",
      groupTitle: "Архивариус · Триггеры и патчи",
      title: "Режим запуска",
      description:
        "Когда запускать фоновый разбор ходов для обновления Кодекса и World State HUD.",
      keywords: "assistants trigger режим запуска сцена ходы архивариус archivist",
      render: (badge) => (
        <SearchJumpRow
          title="Режим запуска"
          description="Когда запускать фоновый разбор ходов для обновления Кодекса и World State HUD."
          categoryBadge={badge}
          onClick={() => onNavigate?.("assistants", "archivist")}
        />
      ),
    },
    {
      id: "archivist-auto-apply",
      section: "assistants",
      sectionLabel: "Ассистенты",
      groupTitle: "Архивариус · Триггеры и патчи",
      title: "Применять патчи автоматически (без подтверждения)",
      description:
        "Если выключено, патч сохраняется в очередь на проверку («Память: +N»). Если включено — применяется сразу с пометкой updated_by_ai.",
      keywords: "assistants auto apply патч подтверждение дифф архивариус archivist",
      render: (badge) => (
        <SearchJumpRow
          title="Применять патчи автоматически (без подтверждения)"
          description="Если выключено, патч сохраняется в очередь на проверку («Память: +N»). Если включено — применяется сразу с пометкой updated_by_ai."
          categoryBadge={badge}
          onClick={() => onNavigate?.("assistants", "archivist")}
        />
      ),
    },
    {
      id: "archivist-auto-summarize",
      section: "assistants",
      sectionLabel: "Ассистенты",
      groupTitle: "Архивариус · Триггеры и патчи",
      title: "Генерировать сводку при закрытии сцены",
      description:
        "Автоматически заполнять summary закрытой сцены при переходе к новой сцене.",
      keywords: "assistants summary сводка закрытие сцены архивариус archivist",
      render: (badge) => (
        <SearchJumpRow
          title="Генерировать сводку при закрытии сцены"
          description="Автоматически заполнять summary закрытой сцены при переходе к новой сцене."
          categoryBadge={badge}
          onClick={() => onNavigate?.("assistants", "archivist")}
        />
      ),
    },
    {
      id: "suggestions-settings",
      section: "assistants",
      sectionLabel: "Ассистенты",
      groupTitle: "Подсказки ответов",
      title: "Модель и стиль подсказок («Лампочка»)",
      description:
        "Настройка модели и стиля для 3 быстрых вариантов ответа по кнопке «Лампочка».",
      keywords:
        "assistants подсказки suggestions лампочка lightbulb варианты ответа стиль промпт архивариус archivist",
      render: (badge) => (
        <SearchJumpRow
          title="Модель и стиль подсказок («Лампочка»)"
          description="Настройка модели и стиля для 3 быстрых вариантов ответа по кнопке «Лампочка»."
          categoryBadge={badge}
          onClick={() => onNavigate?.("assistants", "suggestions")}
        />
      ),
    },

    // 5.7 Voice (TTS) (studio-rendered — search jump rows only)
    {
      id: "voice-enabled",
      section: "voice",
      sectionLabel: "Голос",
      groupTitle: "Озвучка сообщений (TTS)",
      title: "Кнопка озвучки на сообщениях",
      description:
        "Отображать кнопку воспроизведения на сообщениях в чате (Desktop и Android).",
      keywords: "voice tts озвучка голос речь синтез включить",
      render: (badge) => (
        <SearchJumpRow
          title="Кнопка озвучки на сообщениях"
          description="Отображать кнопку воспроизведения на сообщениях в чате (Desktop и Android)."
          categoryBadge={badge}
          onClick={() => onNavigate?.("voice", "playback")}
        />
      ),
    },
    {
      id: "voice-provider",
      section: "voice",
      sectionLabel: "Голос",
      groupTitle: "Провайдер и голос",
      title: "Движок синтеза речи",
      description:
        "Системный офлайн TTS работает без API-ключей. OpenAI-совместимый API подходит для OpenAI, Kokoro, AllTalk/XTTS, Silero и Piper.",
      keywords:
        "voice tts provider провайдер голос системный openai kokoro piper alltalk silero api url автозапуск autostart start.bat локальный сервер",
      render: (badge) => (
        <SearchJumpRow
          title="Движок синтеза речи"
          description="Системный офлайн TTS работает без API-ключей. OpenAI-совместимый API подходит для OpenAI, Kokoro, AllTalk/XTTS, Silero и Piper."
          categoryBadge={badge}
          onClick={() => onNavigate?.("voice", "engine")}
        />
      ),
    },
    {
      id: "voice-speed",
      section: "voice",
      sectionLabel: "Голос",
      groupTitle: "Воспроизведение и RP-фильтр",
      title: "Скорость речи",
      description: "Темп произношения от 0.75× до 1.50×.",
      keywords: "voice tts speed скорость темп речи",
      render: (badge) => (
        <SearchJumpRow
          title="Скорость речи"
          description="Темп произношения от 0.75× до 1.50×."
          categoryBadge={badge}
          onClick={() => onNavigate?.("voice", "playback")}
        />
      ),
    },
    {
      id: "voice-volume",
      section: "voice",
      sectionLabel: "Голос",
      groupTitle: "Воспроизведение и RP-фильтр",
      title: "Громкость озвучки",
      description: "Уровень громкости голоса при воспроизведении сообщений.",
      keywords: "voice tts volume громкость звук",
      render: (badge) => (
        <SearchJumpRow
          title="Громкость озвучки"
          description="Уровень громкости голоса при воспроизведении сообщений."
          categoryBadge={badge}
          onClick={() => onNavigate?.("voice", "playback")}
        />
      ),
    },
    {
      id: "voice-filter-mode",
      section: "voice",
      sectionLabel: "Голос",
      groupTitle: "Воспроизведение и RP-фильтр",
      title: "Режим фильтрации RP-текста",
      description:
        "«Всё сообщение» читает нарратив и реплики без символов Markdown. «Только реплики» пропускает действия в *курсиве* и озвучивает прямую речь.",
      keywords: "voice tts filter rp реплики курсив диалоги действия фильтр",
      render: (badge) => (
        <SearchJumpRow
          title="Режим фильтрации RP-текста"
          description="«Всё сообщение» читает нарратив и реплики без символов Markdown. «Только реплики» пропускает действия в *курсиве* и озвучивает прямую речь."
          categoryBadge={badge}
          onClick={() => onNavigate?.("voice", "playback")}
        />
      ),
    },
    ...(!isAndroidPlatform()
      ? [
          {
            id: "voice-duck-music",
            section: "voice" as const,
            sectionLabel: "Голос",
            groupTitle: "Воспроизведение и RP-фильтр",
            title: "Приглушать фоновую музыку",
            description:
              "Плавно снижает громкость фоновой музыки на ПК во время озвучки и возвращает её после окончания фразы.",
            keywords: "voice tts ducking музыка приглушать фоновая",
            render: (badge?: string) => (
              <SearchJumpRow
                title="Приглушать фоновую музыку"
                description="Плавно снижает громкость фоновой музыки на ПК во время озвучки и возвращает её после окончания фразы."
                categoryBadge={badge}
                onClick={() => onNavigate?.("voice", "playback")}
              />
            ),
          },
        ]
      : []),
    {
      id: "voice-preview-cache",
      section: "voice",
      sectionLabel: "Голос",
      groupTitle: "Проверка и кеш",
      title: "Тест голоса и локальный кеш",
      description:
        "Прослушайте тестовую RP-фразу с текущими параметрами и управляйте дисковым кешем HTTP-озвучки.",
      keywords: "voice tts test preview проверить голос кеш очистить",
      render: (badge) => (
        <SearchJumpRow
          title="Тест голоса и локальный кеш"
          description="Прослушайте тестовую RP-фразу с текущими параметрами и управляйте дисковым кешем HTTP-озвучки."
          categoryBadge={badge}
          onClick={() => onNavigate?.("voice", "playback")}
        />
      ),
    },

    // 6. Keybindings
    {
      id: "keybindings-table",
      section: "keybindings",
      sectionLabel: "Горячие клавиши",
      groupTitle: "Навигация",
      title: "Горячие клавиши приложения",
      description: "Быстрые команды навигации по интерфейсу fatum.",
      keywords: "keybindings shortcuts горячие клавиши ctrl cmd esc",
      render: () => (
        <div className="divide-y divide-divider">
          {KEYBINDINGS.map((item) => (
            <div
              key={item.action}
              className="px-[18px] py-3.5 flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-primary">
                  {item.action}
                </div>
                <div className="text-[12px] text-secondary mt-0.5">
                  {item.context}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {item.keys.map((keyLabel, idx) => (
                  <span
                    key={keyLabel}
                    className="inline-flex items-center gap-1.5"
                  >
                    {idx > 0 && (
                      <span className="text-[11px] text-secondary">+</span>
                    )}
                    <kbd className="px-2 py-1 rounded-[var(--radius-sm)] bg-chip border border-hairline font-mono text-[11px] text-soft">
                      {keyLabel}
                    </kbd>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ),
    },

    // 7. Data
    {
      id: "data-backup",
      section: "data",
      sectionLabel: "Данные и бэкапы",
      groupTitle: "Экспорт и импорт",
      title: "Резервная копия конфигурации",
      description:
        "Сохраните настройки в JSON или восстановите из файла.",
      keywords: "export import json backup экспорт импорт настройки",
      render: (badge) => (
        <div className="px-[18px] py-3.5 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-medium text-primary">
                  Резервная копия конфигурации
                </span>
                {badge && (
                  <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-accent-surface border border-accent/30 text-accent text-[11px] font-medium">
                    {badge}
                  </span>
                )}
              </div>
              <p className="text-[12.5px] text-secondary">
                Сохраните настройки в JSON или восстановите из файла.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportJson}
                className="h-8 px-3 rounded-[var(--radius-sm)] bg-chip hover:bg-hover border border-hairline text-[12px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
              >
                <ExportIcon className="w-3.5 h-3.5 text-secondary" strokeWidth={1.6} />
                <span>Экспорт</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 rounded-[var(--radius-sm)] bg-chip hover:bg-hover border border-hairline text-[12px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
              >
                <ImportIcon className="w-3.5 h-3.5 text-secondary" strokeWidth={1.6} />
                <span>Импорт</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_JSON_SETTINGS}
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </div>

          {dataFeedback && (
            <p
              className={[
                "text-[12px]",
                dataFeedback.type === "error" ? "text-danger" : "text-accent",
              ].join(" ")}
            >
              {dataFeedback.text}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "data-chat-bundle",
      section: "data",
      sectionLabel: "Данные и бэкапы",
      groupTitle: "Экспорт и импорт",
      title: "Импорт чата или кампании (.fatum.json)",
      description:
        "Восстанавливает диалог или GM-кампанию с Кодексом как новую копию.",
      keywords: "import chat bundle fatum.json кампания кодекс бэкап",
      render: (badge) => (
        <div className="px-[18px] py-3.5 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-medium text-primary">
                  Импорт чата или кампании (.fatum.json)
                </span>
                {badge && (
                  <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-accent-surface border border-accent/30 text-accent text-[11px] font-medium">
                    {badge}
                  </span>
                )}
              </div>
              <p className="text-[12.5px] text-secondary">
                Восстанавливает диалог или GM-кампанию с Кодексом как новую копию.
              </p>
            </div>

            <div className="shrink-0">
              <button
                type="button"
                onClick={() => chatBundleInputRef.current?.click()}
                className="h-8 px-3 rounded-[var(--radius-sm)] bg-chip hover:bg-hover border border-hairline text-[12px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
              >
                <ImportIcon className="w-3.5 h-3.5 text-secondary" strokeWidth={1.6} />
                <span>Выбрать файл…</span>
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
          </div>

          {bundleFeedback && (
            <p
              className={[
                "text-[12px]",
                bundleFeedback.type === "error" ? "text-danger" : "text-accent",
              ].join(" ")}
            >
              {bundleFeedback.text}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "data-reset",
      section: "data",
      sectionLabel: "Данные и бэкапы",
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
                className="h-8 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated text-[12px] text-secondary hover:text-primary transition-colors duration-150 cursor-pointer"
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
                className="h-8 px-3 rounded-[var(--radius-md)] bg-danger hover:bg-danger/90 text-[12px] font-medium text-on-accent transition-colors duration-150 cursor-pointer"
              >
                Подтвердить сброс
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="h-8 px-3.5 rounded-[var(--radius-md)] bg-danger-subtle hover:bg-danger text-danger hover:text-on-accent border border-danger/35 text-[12px] font-medium transition-colors duration-150 cursor-pointer"
            >
              Сбросить настройки
            </button>
          )}
        </SettingRow>
      ),
    },
    {
      id: "data-sqlite-stats",
      section: "data",
      sectionLabel: "Данные и бэкапы",
      groupTitle: "Локальная база данных (SQLite)",
      title: "Локальная база данных (SQLite)",
      description:
        "Состояние файла базы данных fatum.db и сохранённых записей на диске.",
      keywords: "sqlite database база данных хранилище tauri rust fatum.db",
      render: () => <DbStatsPanel />,
    },
  ];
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
          <DataBackupsIcon className="w-4 h-4 text-secondary shrink-0" strokeWidth={1.6} />
          <span className="text-[12.5px] text-secondary truncate">
            Режим браузера — SQLite активен в десктопном окне Tauri
          </span>
        </div>
        <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-elevated border border-hairline text-[11px] text-secondary shrink-0">
          Web preview
        </span>
      </div>
    );
  }

  return (
    <div>
      <div className="px-[18px] py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <DataBackupsIcon className="w-3.5 h-3.5 text-secondary shrink-0" strokeWidth={1.6} />
          <span
            title={stats?.dbPath}
            className="text-[12px] font-mono text-primary/90 truncate"
          >
            {stats?.dbPath ?? "Загрузка пути к БД…"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={loading}
          aria-label="Обновить статистику БД"
          className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-chip hover:bg-hover border border-hairline text-[12px] text-primary/85 hover:text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0"
        >
          <RefreshIcon
            className={["w-3 h-3 text-secondary", loading ? "animate-spin" : ""].join(" ")}
            strokeWidth={1.6}
          />
          <span>Обновить</span>
        </button>
      </div>

      {errMsg ? (
        <p className="px-[18px] pb-3 text-[12px] text-danger">{errMsg}</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-divider divide-y sm:divide-y-0 sm:divide-x divide-divider">
          <div className="px-[18px] py-3">
            <div className="text-[11px] text-secondary">Размер</div>
            <div className="text-[15px] font-mono font-medium text-primary mt-1 tabular-nums">
              {stats ? formatBytes(stats.fileSizeBytes) : "—"}
            </div>
          </div>
          <div className="px-[18px] py-3">
            <div className="text-[11px] text-secondary">Чатов</div>
            <div className="text-[15px] font-mono font-medium text-primary mt-1 tabular-nums">
              {stats ? stats.chatsCount : "—"}
            </div>
          </div>
          <div className="px-[18px] py-3">
            <div className="text-[11px] text-secondary">Сообщений</div>
            <div className="text-[15px] font-mono font-medium text-primary mt-1 tabular-nums">
              {stats ? stats.messagesCount : "—"}
            </div>
          </div>
          <div className="px-[18px] py-3">
            <div className="text-[11px] text-secondary">Персонажей</div>
            <div className="text-[15px] font-mono font-medium text-primary mt-1 tabular-nums">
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
    <div className="px-[18px] py-3.5 flex items-center justify-between gap-6">
      <div className="min-w-0 flex items-center gap-3">
        {!forceDisabled && (
          <Toggle
            ariaLabel={`Отправлять ${title}`}
            checked={param.enabled}
            onChange={onToggle}
          />
        )}
        <div
          className={[
            "min-w-0 space-y-0.5 transition-opacity duration-150",
            isActive ? "opacity-100" : "opacity-50",
          ].join(" ")}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[13px] font-medium text-primary">
              {title}
            </span>
            {forceDisabled && (
              <span className="text-[11px] text-secondary">Не поддерживается</span>
            )}
            {categoryBadge && (
              <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-accent-surface border border-accent/30 text-accent text-[11px] font-medium">
                {categoryBadge}
              </span>
            )}
          </div>
          <p className="text-[12px] leading-[1.45] text-secondary">{description}</p>
        </div>
      </div>

      <div
        className={[
          "shrink-0 transition-opacity duration-150",
          isActive ? "opacity-100" : "opacity-35 pointer-events-none",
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

  const applyPreset = (presetId: Exclude<GenerationPresetId, "custom">) => {
    const preset = GENERATION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    updateSettings((prev) => ({
      ...prev,
      generation: {
        ...prev.generation,
        activePresetId: preset.id,
        contextLength:
          prev.generation.autoSyncContext && activeCaps?.contextLength
            ? activeCaps.contextLength
            : preset.contextLength,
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

  const handleRefresh = async () => {
    const trimmedUrl = activeProfile.baseUrl.trim().replace(/\/+$/, "");
    if (!trimmedUrl) {
      setRefreshError("Не указан Base URL в Подключениях");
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
    <div className="rounded-[var(--radius-lg)] bg-card border border-hairline overflow-hidden divide-y divide-divider">
      {/* Row 1: Active Model + Auto Sync Context */}
      <div className="px-[18px] py-3.5 flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="text-[12px] text-secondary">Активная модель</div>
          <div className="flex items-center gap-2 mt-0.5">
            <span
              title={activeProfile.modelId || undefined}
              className="text-[13px] font-mono font-medium text-primary truncate"
            >
              {formatModelDisplayName(
                activeProfile.modelId,
                "Модель не выбрана"
              )}
            </span>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              title="Обновить возможности модели"
              aria-label="Обновить возможности модели"
              className="w-7 h-7 rounded-[var(--radius-sm)] hover:bg-hover flex items-center justify-center text-secondary hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshIcon
                className={["w-3 h-3", refreshing ? "animate-spin" : ""].join(" ")}
                strokeWidth={1.6}
              />
            </button>
          </div>
        </div>

        <label className="inline-flex items-center gap-2.5 text-[12px] text-secondary cursor-pointer shrink-0">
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

      {/* Row 2: Preset Pill Bar + Reset */}
      <div className="px-[18px] py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex items-center p-[3px] rounded-[var(--radius-md)] bg-[var(--seg-track-bg)] border border-hairline gap-0.5 flex-wrap">
          {GENERATION_PRESETS.map((preset) => {
            const isActive = settings.generation.activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => applyPreset(preset.id)}
                className={[
                  "h-7 px-3 rounded-[var(--radius-sm)] text-[12px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap",
                  isActive
                    ? "bg-accent-surface border border-accent/35 text-accent"
                    : "border border-transparent text-secondary hover:text-primary",
                ].join(" ")}
              >
                {preset.name}
              </button>
            );
          })}
          {settings.generation.activePresetId === "custom" && (
            <span className="h-7 px-3 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/35 text-accent text-[12px] font-medium inline-flex items-center">
              Custom
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleResetPreset}
          className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-chip hover:bg-hover border border-hairline text-[12px] text-secondary hover:text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0"
        >
          <ResetIcon className="w-3 h-3" strokeWidth={1.6} />
          <span>Сбросить</span>
        </button>
      </div>

      {(refreshError || (typeof modelContext === "number" && !isAtModelMax)) && (
        <div className="px-[18px] py-2.5 bg-recessed flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 flex-wrap">
            {supported && (
              <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-accent-surface border border-accent/30 text-accent text-[11px] font-medium">
                Автоопределено ({supported.length})
              </span>
            )}
            {typeof modelContext === "number" && (
              <span className="text-[11px] text-secondary font-mono">
                Лимит модели: {modelContext.toLocaleString("ru-RU")} tok
              </span>
            )}
          </div>

          {typeof modelContext === "number" && !isAtModelMax && (
            <button
              type="button"
              onClick={() =>
                updateSettings((prev) => ({
                  ...prev,
                  generation: {
                    ...prev.generation,
                    contextLength: modelContext,
                  },
                }))
              }
              className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-accent/40 bg-accent-surface text-accent hover:bg-accent hover:text-on-accent text-[11px] font-medium transition-colors duration-150 cursor-pointer"
            >
              Использовать макс.
            </button>
          )}

          {refreshError && (
            <p className="w-full text-[12px] text-danger">{refreshError}</p>
          )}
        </div>
      )}
    </div>
  );
}

function ConnectionsSectionView() {
  const { settings, updateSettings } = useSettings();
  const [testState, setTestState] = useState<ConnectionTestState>({
    status: "idle",
  });
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const hasGoogleAiProfile = settings.connections.profiles.some((p) =>
    p.baseUrl.toLowerCase().includes("generativelanguage.googleapis.com")
  );

  useEffect(() => {
    setTestState({ status: "idle" });
    setLatencyMs(null);
    setConfirmDelete(false);
  }, [activeProfile.id]);

  const updateActiveProfile = (patch: Partial<ApiProfile>) => {
    updateSettings((prev) => ({
      ...prev,
      connections: {
        ...prev.connections,
        profiles: prev.connections.profiles.map((p) =>
          p.id === activeProfile.id ? { ...p, ...patch } : p
        ),
      },
    }));
  };

  const handleAddProfile = () => {
    const newId = `profile-${Date.now()}`;
    const newProfile: ApiProfile = {
      id: newId,
      name: `Профиль ${settings.connections.profiles.length + 1}`,
      baseUrl: "http://localhost:11434/v1",
      apiKey: "",
      modelId: "",
    };
    updateSettings((prev) => ({
      ...prev,
      connections: {
        activeProfileId: newId,
        profiles: [...prev.connections.profiles, newProfile],
      },
    }));
  };

  const handleAddGoogleAiProfile = () => {
    const nextProfile: ApiProfile = {
      ...GOOGLE_AI_STUDIO_PROFILE_TEMPLATE,
      id: `google-ai-studio-${Date.now()}`,
    };
    updateSettings((prev) => ({
      ...prev,
      connections: {
        activeProfileId: nextProfile.id,
        profiles: [...prev.connections.profiles, nextProfile],
      },
    }));
  };

  const handleDeleteActiveProfile = () => {
    if (settings.connections.profiles.length <= 1) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const remaining = settings.connections.profiles.filter(
      (p) => p.id !== activeProfile.id
    );
    updateSettings((prev) => ({
      ...prev,
      connections: {
        activeProfileId: remaining[0].id,
        profiles: remaining,
      },
    }));
    setConfirmDelete(false);
  };

  const handleTestConnection = async () => {
    const trimmedUrl = activeProfile.baseUrl.trim().replace(/\/+$/, "");
    if (!trimmedUrl) {
      setTestState({ status: "error", message: "Укажите Base URL" });
      return;
    }
    setTestState({ status: "testing" });
    const startedAt = performance.now();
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

      const elapsed = Math.max(1, Math.round(performance.now() - startedAt));
      setLatencyMs(elapsed);

      const nextModelId = activeProfile.modelId.trim()
        ? activeProfile.modelId
        : (models[0]?.id ?? "");

      updateSettings((prev) => ({
        ...prev,
        connections: {
          ...prev.connections,
          profiles: prev.connections.profiles.map((p) =>
            p.id === activeProfile.id
              ? { ...p, cachedModels: models, modelId: nextModelId }
              : p
          ),
        },
      }));

      setTestState({
        status: "success",
        message: `Подключено · ${elapsed} ms · ${formatCount(models.length, "модель", "модели", "моделей")}`,
      });
    } catch (err) {
      setTestState({
        status: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const cachedCount = activeProfile.cachedModels?.length ?? 0;
  const statusDotClass =
    testState.status === "error"
      ? "bg-danger"
      : testState.status === "success" || cachedCount > 0
        ? "bg-success"
        : "bg-secondary/50";
  const statusLine =
    testState.status === "testing"
      ? "Проверка соединения…"
      : testState.status === "success"
        ? testState.message
        : testState.status === "error"
          ? testState.message
          : cachedCount > 0
            ? `Готово · ${formatCount(cachedCount, "модель", "модели", "моделей")}${latencyMs ? ` · ${latencyMs} ms` : ""}`
            : "Не проверено";

  return (
    <div className="space-y-6">
      {/* Profiles Strip (Clean chips without trash icons) */}
      <section className="space-y-2.5">
        <h3 className="text-[13px] font-medium text-primary">
          Активный профиль API
        </h3>
        <div className="flex flex-wrap gap-2">
          {settings.connections.profiles.map((profile) => {
            const isActive = profile.id === activeProfile.id;
            return (
              <button
                key={profile.id}
                type="button"
                data-press="card"
                onClick={() =>
                  updateSettings((prev) => ({
                    ...prev,
                    connections: {
                      ...prev.connections,
                      activeProfileId: profile.id,
                    },
                  }))
                }
                className={[
                  "h-8 px-3 rounded-[var(--radius-sm)] border text-[13px] inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer",
                  isActive
                    ? "bg-accent-surface border-accent/45 text-primary font-medium"
                    : "bg-card border-hairline hover:border-[var(--control-border-off-hover)] text-secondary hover:text-primary",
                ].join(" ")}
              >
                {isActive && (
                  <span className="w-[7px] h-[7px] rounded-full bg-accent shrink-0" />
                )}
                <span>{profile.name || "Без названия"}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleAddProfile}
            className="h-8 px-3 rounded-[var(--radius-sm)] bg-transparent border border-dashed border-[var(--control-border-off-hover)] hover:border-accent/45 text-[12.5px] text-secondary hover:text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <PlusIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Добавить</span>
          </button>

          {!hasGoogleAiProfile && (
            <button
              type="button"
              onClick={handleAddGoogleAiProfile}
              className="h-8 px-3 rounded-[var(--radius-sm)] bg-transparent border border-dashed border-accent/35 hover:border-accent/65 text-[12.5px] text-accent inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              <AiGenerateIcon className="w-3 h-3" strokeWidth={1.6} />
              <span>Google AI Studio</span>
            </button>
          )}
        </div>
      </section>

      {/* Selected Profile Configuration Card */}
      <section className="space-y-2.5">
        <h3 className="text-[13px] font-medium text-primary">
          Конфигурация профиля
        </h3>
        <div className="rounded-[var(--radius-lg)] bg-card border border-hairline overflow-hidden">
          {/* Card Header: Status + Check Button */}
          <div className="px-[18px] py-3.5 bg-surface flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={["w-2 h-2 rounded-full shrink-0", statusDotClass].join(
                  " "
                )}
              />
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-primary truncate">
                  {activeProfile.name || "Без названия"}
                </div>
                <div
                  className={[
                    "text-[11px] font-mono truncate mt-0.5",
                    testState.status === "error"
                      ? "text-danger"
                      : "text-secondary",
                  ].join(" ")}
                >
                  {statusLine}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testState.status === "testing"}
              className="h-8 px-3 rounded-[var(--radius-sm)] bg-accent-surface hover:bg-accent/20 border border-accent/40 text-accent text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0 disabled:opacity-60"
            >
              {testState.status === "testing" ? (
                <LoaderIcon className="w-3.5 h-3.5 animate-spin" strokeWidth={1.6} />
              ) : (
                <WifiIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
              )}
              <span>Проверить соединение</span>
            </button>
          </div>

          {/* Unified Form Fields */}
          <div className="px-[18px] py-4 border-t border-divider space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="block text-[12px] text-secondary">
                  Название профиля
                </span>
                <TextInput
                  value={activeProfile.name}
                  placeholder="Например, Local Llama"
                  onChange={(e) =>
                    updateActiveProfile({ name: e.target.value })
                  }
                />
              </label>

              <label className="space-y-1.5">
                <span className="block text-[12px] text-secondary">
                  Модель (выбор или ручной ввод)
                </span>
                <TextInput
                  list={`models-list-v2-${activeProfile.id}`}
                  value={activeProfile.modelId}
                  placeholder="gemini-3.5-flash-lite"
                  className="font-mono text-[12.5px]"
                  onChange={(e) =>
                    updateActiveProfile({ modelId: e.target.value })
                  }
                />
                <datalist id={`models-list-v2-${activeProfile.id}`}>
                  {(activeProfile.cachedModels ?? []).map((model) => (
                    <option key={model.id} value={model.id} />
                  ))}
                </datalist>
              </label>
            </div>

            {cachedCount > 0 && (
              <label className="block space-y-1.5">
                <span className="block text-[12px] text-secondary">
                  Быстрый выбор из списка ({cachedCount})
                </span>
                <Select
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
                  mono
                >
                  <option value="">Выбрать модель из списка…</option>
                  {(activeProfile.cachedModels ?? []).map((model) => (
                    <option key={model.id} value={model.id}>
                      {formatModelDisplayName(model.id, model.id)}
                      {model.contextLength
                        ? ` (${Math.round(model.contextLength / 1024)}k)`
                        : ""}
                    </option>
                  ))}
                </Select>
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="block text-[12px] text-secondary">Base URL</span>
              <TextInput
                value={activeProfile.baseUrl}
                placeholder="http://localhost:11434/v1"
                className="font-mono text-[12.5px]"
                onChange={(e) =>
                  updateActiveProfile({ baseUrl: e.target.value })
                }
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-[12px] text-secondary">API Key</span>
              <SecretInput
                value={activeProfile.apiKey}
                placeholder="sk-... (не требуется для локальных серверов)"
                onChange={(e) =>
                  updateActiveProfile({ apiKey: e.target.value })
                }
              />
            </label>
          </div>

          {/* Quiet Card Footer for Delete */}
          <div className="px-[18px] py-2.5 border-t border-divider bg-recessed flex items-center justify-between gap-3">
            <span className="text-[12px] text-secondary">
              Ключ хранится только локально на этом устройстве
            </span>
            {settings.connections.profiles.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteActiveProfile}
                className={[
                  "inline-flex items-center gap-1.5 text-[12px] transition-colors cursor-pointer shrink-0",
                  confirmDelete
                    ? "px-2.5 py-1 rounded-[var(--radius-sm)] bg-danger text-on-accent font-medium"
                    : "text-danger hover:text-danger/80",
                ].join(" ")}
              >
                <DeleteIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>
                  {confirmDelete ? "Подтвердить удаление" : "Удалить профиль"}
                </span>
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function AppearancePreviewCard() {
  const { settings } = useSettings();
  const {
    readingFontSize,
    readingLineHeight,
    showTimestamps,
    showTokenCount,
  } = settings.appearance;

  return (
    <div className="px-[18px] py-4 rounded-[var(--radius-lg)] bg-card border border-hairline space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-[var(--radius-xs)] bg-accent-surface border border-accent/35 text-accent text-[11px] font-semibold flex items-center justify-center">
            НК
          </span>
          <span className="text-[12.5px] font-semibold text-primary">
            Нора Корен
          </span>
          {showTimestamps && (
            <span className="text-[11px] font-mono text-secondary">13:24</span>
          )}
        </div>
        <span className="text-[11px] font-mono text-secondary">
          Предпросмотр · {readingFontSize}px / {readingLineHeight.toFixed(2)}
        </span>
      </div>

      <p
        style={{
          fontSize: `${readingFontSize}px`,
          lineHeight: readingLineHeight,
        }}
        className="text-primary/70 italic"
      >
        Дождь за переплётами архива не утихает третий час.
      </p>
      <p
        style={{
          fontSize: `${readingFontSize}px`,
          lineHeight: readingLineHeight,
        }}
        className="text-primary"
      >
        — Вы опоздали на последний паром с материка. Кто сказал вам спросить
        папку с литерой «К»?
      </p>
      {showTokenCount && (
        <div className="text-[11px] font-mono text-secondary pt-0.5">
          ~38 tok
        </div>
      )}
    </div>
  );
}

function PromptsTabbedView({
  initialTab,
  tabNonce,
}: {
  initialTab?: "standard" | "gm";
  tabNonce?: number;
} = {}) {
  const { settings, updateSettings } = useSettings();
  const [promptTab, setPromptTab] = useState<"standard" | "gm">(
    initialTab ?? "standard"
  );
  const [showMatureText, setShowMatureText] = useState(false);

  useEffect(() => {
    if (initialTab) {
      setPromptTab(initialTab);
    }
  }, [initialTab, tabNonce]);

  const isStandard = promptTab === "standard";
  const currentPrompt = isStandard
    ? settings.prompts.globalSystemPrompt
    : settings.prompts.gmGlobalSystemPrompt;
  const currentTokens = estimateTokens(currentPrompt.trim());
  const matureTokens = estimateTokens(settings.prompts.maturePrompt.trim());

  const handleResetPrompt = () => {
    updateSettings((prev) => ({
      ...prev,
      prompts: {
        ...prev.prompts,
        ...(isStandard
          ? { globalSystemPrompt: DEFAULT_SETTINGS.prompts.globalSystemPrompt }
          : {
              gmGlobalSystemPrompt:
                DEFAULT_SETTINGS.prompts.gmGlobalSystemPrompt,
            }),
      },
    }));
  };

  return (
    <div className="space-y-5">
      {/* Single Tabbed Prompt Card (1-on-1 | GM Mode) */}
      <div className="rounded-[var(--radius-lg)] bg-card border border-hairline overflow-hidden divide-y divide-divider">
        <div className="px-4 py-3 bg-surface flex items-center justify-between gap-3 flex-wrap">
          <SegmentedControl
            ariaLabel="Режим системного промпта"
            value={promptTab}
            accentActive
            options={[
              { value: "standard", label: "Чаты 1-на-1" },
              { value: "gm", label: "GM-режим" },
            ]}
            onChange={setPromptTab}
          />
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-[11px] font-mono text-secondary tabular-nums">
              ~{currentTokens} tok
            </span>
            <button
              type="button"
              onClick={handleResetPrompt}
              className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-chip hover:bg-hover border border-hairline text-[12px] text-secondary hover:text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              <ResetIcon className="w-3 h-3" strokeWidth={1.6} />
              <span>По умолчанию</span>
            </button>
          </div>
        </div>

        <div className="p-4">
          <TextArea
            aria-label="Текст инструкции"
            rows={9}
            value={currentPrompt}
            placeholder={
              isStandard
                ? "Введите общие инструкции для обычных диалогов 1-на-1…"
                : "Вставьте общие правила стиля и ведения для всех GM-кампаний (необязательно)…"
            }
            className="min-h-[210px] p-3.5 rounded-[var(--radius-md)] font-mono text-[12.5px] leading-[1.65]"
            onChange={(e) =>
              updateSettings((prev) => ({
                ...prev,
                prompts: {
                  ...prev.prompts,
                  ...(isStandard
                    ? { globalSystemPrompt: e.target.value }
                    : { gmGlobalSystemPrompt: e.target.value }),
                },
              }))
            }
          />
        </div>

        <div className="px-4 py-3 bg-recessed flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-primary">
              Наследовать в GM-режиме
            </div>
            <div className="text-[12px] text-secondary mt-0.5">
              Добавлять базовый промпт 1-на-1 перед системными инструкциями
              GM-кампании.
            </div>
          </div>
          <Toggle
            ariaLabel="Наследовать базовый промпт в GM-режиме"
            checked={settings.prompts.useBasePromptInGm}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                prompts: {
                  ...prev.prompts,
                  useBasePromptInGm: checked,
                },
              }))
            }
          />
        </div>
      </div>

      {/* 18+ Mode Card */}
      <div className="rounded-[var(--radius-lg)] bg-card border border-hairline overflow-hidden divide-y divide-divider">
        <div className="px-[18px] py-3.5 flex items-center justify-between gap-6">
          <div className="min-w-0 space-y-0.5">
            <div className="text-[13px] font-medium text-primary">
              Режим 18+
            </div>
            <p className="text-[12.5px] text-secondary leading-[1.45]">
              Добавляет взрослую стилистическую инструкцию к системному промпту
              для активной модели.
            </p>
          </div>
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

        <div className="bg-recessed">
          <button
            type="button"
            onClick={() => setShowMatureText((v) => !v)}
            aria-expanded={showMatureText}
            className="w-full px-[18px] py-2.5 flex items-center justify-between gap-2 text-[12px] text-secondary hover:text-primary transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <ChevronRightIcon
                className={[
                  "w-3.5 h-3.5 transition-transform duration-150",
                  showMatureText ? "rotate-90 text-accent" : "",
                ].join(" ")}
                strokeWidth={1.6}
              />
              <span>
                {showMatureText
                  ? "Скрыть текст инструкции"
                  : "Показать текст инструкции"}
              </span>
            </span>
            <span className="font-mono text-[11px] tabular-nums">
              ~{matureTokens} tok
            </span>
          </button>

          <AnimatePresence initial={false}>
            {showMatureText && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={SPRING_COLLAPSE}
                className="overflow-hidden"
              >
                <div className="px-[18px] pb-4">
                  <TextArea
                    aria-label="Инструкция для режима 18+"
                    rows={4}
                    value={settings.prompts.maturePrompt}
                    placeholder="Вставьте инструкцию для режима 18+…"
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
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export function SettingsSectionView({
  sectionId,
  items,
  subTab,
  subTabNonce,
}: {
  sectionId: SettingsSectionId;
  items: SearchableSettingItem[];
  subTab?: string;
  subTabNonce?: number;
}) {
  const { settings } = useSettings();
  const [showUnsupported, setShowUnsupported] = useState(false);
  const [openGenAccordions, setOpenGenAccordions] = useState<
    Record<string, boolean>
  >({});

  if (sectionId === "personas") {
    return <PersonasSettingsSection />;
  }

  if (sectionId === "connections") {
    return <ConnectionsSectionView />;
  }

  if (sectionId === "prompts") {
    return (
      <PromptsTabbedView
        initialTab={
          subTab === "gm"
            ? "gm"
            : subTab === "standard"
              ? "standard"
              : undefined
        }
        tabNonce={subTabNonce}
      />
    );
  }

  if (sectionId === "assistants") {
    return (
      <AssistantsSettingsSection
        initialTab={
          subTab === "suggestions"
            ? "suggestions"
            : subTab === "archivist"
              ? "archivist"
              : undefined
        }
        tabNonce={subTabNonce}
      />
    );
  }

  if (sectionId === "voice") {
    return (
      <VoiceSettingsSection
        initialTab={
          subTab === "engine"
            ? "engine"
            : subTab === "playback"
              ? "playback"
              : undefined
        }
        tabNonce={subTabNonce}
      />
    );
  }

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

  let orderedGroupEntries = Array.from(groups.entries());

  // Presets are now integrated into GenerationModelBanner (Card 1)
  if (sectionId === "generation") {
    orderedGroupEntries = orderedGroupEntries.filter(
      ([title]) => title !== "Пресеты"
    );
  }

  // Reorder Data groups so "Локальная база данных (SQLite)" sits above "Сброс"
  if (sectionId === "data") {
    const order = [
      "Экспорт и импорт",
      "Локальная база данных (SQLite)",
      "Сброс",
    ];
    orderedGroupEntries.sort(
      (a, b) => order.indexOf(a[0]) - order.indexOf(b[0])
    );
  }

  const COLLAPSIBLE_GEN_GROUPS = new Set([
    "Сэмплеры (RP и фильтрация)",
    "Штрафы за повторы",
  ]);

  return (
    <div className="space-y-6">
      {sectionId === "appearance" && <AppearancePreviewCard />}

      {sectionId === "generation" && <GenerationModelBanner />}

      {orderedGroupEntries.map(([groupTitle, groupItems]) => {
        if (
          sectionId === "generation" &&
          COLLAPSIBLE_GEN_GROUPS.has(groupTitle)
        ) {
          const isOpen = Boolean(openGenAccordions[groupTitle]);
          const enabledCount = groupItems.filter(
            (i) => i.samplerKey && settings.generation[i.samplerKey].enabled
          ).length;
          const subtitleHints =
            groupTitle === "Сэмплеры (RP и фильтрация)"
              ? "Top P · Min P · Top K"
              : "Repetition · Frequency · Presence";

          return (
            <div
              key={groupTitle}
              className="rounded-[var(--radius-lg)] bg-card border border-hairline overflow-hidden"
            >
              <button
                type="button"
                onClick={() =>
                  setOpenGenAccordions((prev) => ({
                    ...prev,
                    [groupTitle]: !prev[groupTitle],
                  }))
                }
                aria-expanded={isOpen}
                className="w-full px-[18px] py-3.5 flex items-center justify-between gap-3 hover:bg-hover transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ChevronRightIcon
                    className={[
                      "w-3.5 h-3.5 text-secondary shrink-0 transition-transform duration-150",
                      isOpen ? "rotate-90 text-accent" : "",
                    ].join(" ")}
                    strokeWidth={1.6}
                  />
                  <span className="text-[13px] font-medium text-primary truncate">
                    {groupTitle}
                  </span>
                  <span className="hidden sm:inline text-[12px] text-secondary truncate">
                    {subtitleHints}
                  </span>
                </div>
                <span
                  className={[
                    "px-2 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-medium shrink-0",
                    enabledCount > 0
                      ? "bg-accent-surface border border-accent/30 text-accent"
                      : "bg-hover text-secondary",
                  ].join(" ")}
                >
                  {enabledCount > 0 ? `${enabledCount} вкл` : "Все выкл"}
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING_COLLAPSE}
                    className="overflow-hidden border-t border-divider divide-y divide-divider"
                  >
                    {groupItems.map((item) => (
                      <div key={item.id}>{item.render()}</div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        }

        return (
          <SettingGroup
            key={groupTitle}
            title={groupTitle}
            danger={sectionId === "data" && groupTitle === "Сброс"}
          >
            {groupItems.map((item) => (
              <div key={item.id}>{item.render()}</div>
            ))}
          </SettingGroup>
        );
      })}

      {sectionId === "generation" && unsupportedItems.length > 0 && (
        <section className="rounded-[var(--radius-lg)] bg-card border border-hairline overflow-hidden">
          <button
            type="button"
            data-press="card"
            onClick={() => setShowUnsupported((v) => !v)}
            aria-expanded={showUnsupported}
            className="w-full px-[18px] py-3 flex items-center gap-2 text-left text-[12.5px] font-medium text-secondary hover:text-primary hover:bg-hover transition-colors duration-150 cursor-pointer"
          >
            {showUnsupported ? (
              <ChevronDownIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
            ) : (
              <ChevronRightIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
            )}
            <span>
              Не поддерживается текущей моделью ({unsupportedItems.length})
            </span>
          </button>

          {showUnsupported && (
            <div className="border-t border-divider divide-y divide-divider">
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
