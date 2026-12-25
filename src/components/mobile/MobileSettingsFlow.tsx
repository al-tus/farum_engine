import { useEffect, useMemo, useState, type ComponentType } from "react";
import {
  AppearanceIcon,
  ArrowLeftIcon,
  AssistantsIcon,
  ChevronRightIcon,
  CloseIcon,
  ConnectionsIcon,
  DataBackupsIcon,
  GeneralIcon,
  GenerationIcon,
  PersonasIcon,
  SearchIcon,
  SystemPromptsIcon,
  VoiceIcon,
} from "../ui/Icons";
import { useSettings } from "../../context/SettingsContext";
import { useLayerEscape } from "../../hooks/useLayerEscape";
import { useBackHandler } from "../../lib/backHandler";
import { LAYERS } from "../../lib/layers";
import { type SettingsSectionId } from "../settings/SettingsSections";
import { MobileAppearanceScreen } from "./MobileAppearanceScreen";
import { MobileAssistantsScreen } from "./MobileAssistantsScreen";
import {
  MobileConnectionEditScreen,
  MobileConnectionsListScreen,
} from "./MobileConnectionsScreens";
import { MobileDataResetScreen } from "./MobileDataResetScreen";
import { MobileGeneralScreen } from "./MobileGeneralScreen";
import { MobileGenerationScreen } from "./MobileGenerationScreen";
import { MobileHeader } from "./MobileHeader";
import { MobilePersonaScreen } from "./MobilePersonaScreen";
import {
  MobilePromptEditorScreen,
  MobilePromptsScreen,
  type MobilePromptEditorKind,
} from "./MobilePromptsScreens";
import { MobileVoiceScreen } from "./MobileVoiceScreen";

type MobileSettingsRoute =
  | { name: "root" }
  | { name: "connections" }
  | { name: "connection_edit"; profileId: string }
  | { name: "appearance" }
  | { name: "persona" }
  | { name: "prompts" }
  | { name: "prompt_editor"; kind: MobilePromptEditorKind }
  | { name: "generation" }
  | { name: "assistants" }
  | { name: "voice" }
  | { name: "general" }
  | { name: "data" };

interface MobileSettingsFlowProps {
  isOpen: boolean;
  initialSection?: SettingsSectionId;
  initialMobileRoute?: "persona" | null;
  onClose: () => void;
}

interface MobileSettingIndexEntry {
  id: string;
  title: string;
  description: string;
  section: string;
  keywords: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  route: MobileSettingsRoute;
}

/**
 * Static native search index for mobile settings (no desktop-only items,
 * localized Russian section badges, rich Russian/English/colloquial synonyms).
 */
const SETTINGS_INDEX: MobileSettingIndexEntry[] = [
  // Модель ИИ / Подключения
  {
    id: "connections-list",
    title: "Модель ИИ и подключения",
    description: "Выбор провайдера, API-ключ, Base URL и смена модели",
    section: "Модель ИИ",
    keywords:
      "модель ии подключения провайдер ключ api key token токен url endpoint openrouter gemini google ai studio deepseek groq ollama llama сервер сменить",
    icon: ConnectionsIcon,
    route: { name: "connections" },
  },
  {
    id: "connections-api-key",
    title: "Ключ доступа (API Key)",
    description: "Настройка API-ключа, проверка соединения и список моделей",
    section: "Модель ИИ",
    keywords:
      "ключ api key sk токен авторизация доступ openrouter gemini deepseek groq подключить проверить",
    icon: ConnectionsIcon,
    route: { name: "connections" },
  },

  // Стиль ответов
  {
    id: "generation-presets",
    title: "Пресет сэмплирования",
    description: "Balanced, Creative RP, Deterministic или ручной режим",
    section: "Стиль ответов",
    keywords:
      "пресет preset balanced creative rp deterministic custom стиль ответов генерация сэмплирование",
    icon: GenerationIcon,
    route: { name: "generation" },
  },
  {
    id: "generation-context",
    title: "Длина контекста и автоподстройка",
    description: "Локальный лимит памяти истории в токенах",
    section: "Стиль ответов",
    keywords:
      "контекст context length память история токены лимит автоподстройка auto sync",
    icon: GenerationIcon,
    route: { name: "generation" },
  },
  {
    id: "generation-max-tokens",
    title: "Длина ответа (Max Tokens)",
    description: "Максимум токенов в одном ответе или режим без лимита",
    section: "Стиль ответов",
    keywords:
      "длина ответа max tokens max_tokens токены объём размер без лимита ограничение",
    icon: GenerationIcon,
    route: { name: "generation" },
  },
  {
    id: "generation-temperature",
    title: "Температура",
    description: "Случайность, разнообразие и креативность ответов",
    section: "Стиль ответов",
    keywords:
      "температура temp темп temperature креатив креативность разнообразие случайность смелее точнее",
    icon: GenerationIcon,
    route: { name: "generation" },
  },
  {
    id: "generation-samplers",
    title: "Сэмплеры (RP): Top P, Min P, Top K",
    description: "Тонкая фильтрация вероятностей токенов для ролёвки",
    section: "Стиль ответов",
    keywords:
      "сэмплеры samplers rp top p top_p min p min_p top k top_k nucleus выборка фильтрация",
    icon: GenerationIcon,
    route: { name: "generation" },
  },
  {
    id: "generation-penalties",
    title: "Штрафы за повторы",
    description: "Repetition, Frequency и Presence Penalty",
    section: "Стиль ответов",
    keywords:
      "штрафы повторы repetition penalty frequency presence penalty зацикливание дубли",
    icon: GenerationIcon,
    route: { name: "generation" },
  },

  // Моя персона
  {
    id: "persona-manage",
    title: "Моя персона и профили игрока",
    description: "Имя, аватар, описание и персона по умолчанию ({{user}})",
    section: "Моя персона",
    keywords:
      "персона persona user имя профиль игрок аватар по умолчанию макрос описание",
    icon: PersonasIcon,
    route: { name: "persona" },
  },

  // Инструкции для ИИ
  {
    id: "prompts-standard",
    title: "Инструкция для обычных чатов",
    description: "Глобальный системный промпт для диалогов 1-на-1",
    section: "Инструкции для ИИ",
    keywords:
      "инструкция промпт system prompt системный глобальный стиль обычные чаты правила",
    icon: SystemPromptsIcon,
    route: { name: "prompt_editor", kind: "standard" },
  },
  {
    id: "prompts-gm",
    title: "Инструкция для приключений (GM)",
    description: "Общий системный промпт для всех GM-кампаний",
    section: "Инструкции для ИИ",
    keywords:
      "инструкция промпт gm приключения кампания мастер ведущий системный",
    icon: SystemPromptsIcon,
    route: { name: "prompt_editor", kind: "gm" },
  },
  {
    id: "prompts-mature",
    title: "Режим 18+",
    description: "Взрослая стилистическая инструкция и её текст",
    section: "Инструкции для ИИ",
    keywords:
      "18+ nsfw взрослый режим mature цензура эротика рейтинг промпт",
    icon: SystemPromptsIcon,
    route: { name: "prompts" },
  },

  // Память и подсказки
  {
    id: "assistants-archivist",
    title: "Фоновый Архивариус",
    description: "Модель, триггеры запуска, авто-патчи и сводки сцен",
    section: "Память и подсказки",
    keywords:
      "архивариус archivist память кодекс патчи триггеры сводка сцены npc локации фоновый",
    icon: AssistantsIcon,
    route: { name: "assistants" },
  },
  {
    id: "assistants-suggestions",
    title: "Подсказки ответов",
    description: "Модель и промпт для 3 быстрых вариантов ответа",
    section: "Память и подсказки",
    keywords:
      "подсказки suggestions лампочка варианты ответа идеи реплики промпт",
    icon: AssistantsIcon,
    route: { name: "assistants" },
  },

  // Озвучка
  {
    id: "voice-tts",
    title: "Озвучка и движок речи (TTS)",
    description: "Системные голоса Android или OpenAI-совместимый TTS API",
    section: "Озвучка",
    keywords:
      "озвучка tts голос речь синтез системный google rhvoice openai api kokoro silero piper",
    icon: VoiceIcon,
    route: { name: "voice" },
  },
  {
    id: "voice-playback",
    title: "Скорость, громкость и RP-фильтр",
    description: "Темп речи, громкость и режим «Только реплики»",
    section: "Озвучка",
    keywords:
      "скорость речи громкость фильтр rp только реплики курсив диалоги тест кеш очистить",
    icon: VoiceIcon,
    route: { name: "voice" },
  },

  // Внешний вид и чтение
  {
    id: "appearance-theme",
    title: "Тема оформления и палитра",
    description:
      "Светлые и тёмные пресеты, а также свои цвета фона, текста и акцента",
    section: "Внешний вид и чтение",
    keywords:
      "тема theme пресет preset палитра цвет color светлая тёмная латунь серебро полночь хвоя слива медь пергамент туман brass silver midnight pine plum copper parchment mist custom своя фон текст акцент",
    icon: AppearanceIcon,
    route: { name: "appearance" },
  },
  {
    id: "appearance-typography",
    title: "Размер текста и межстрочный интервал",
    description: "Кегль шрифта и интерлиньяж с живым предпросмотром",
    section: "Внешний вид и чтение",
    keywords:
      "шрифт размер текст кегль font size интервал межстрочный line height чтение внешний вид",
    icon: AppearanceIcon,
    route: { name: "appearance" },
  },
  {
    id: "appearance-meta",
    title: "Время сообщений и счётчик токенов",
    description: "Отображение времени отправки и токенов под репликами",
    section: "Внешний вид и чтение",
    keywords:
      "время сообщений timestamps метки счётчик токенов tokens метаданные",
    icon: AppearanceIcon,
    route: { name: "appearance" },
  },

  // Основные
  {
    id: "general-enter",
    title: "Отправка клавишей Enter",
    description: "Отправлять по Enter или делать перенос строки",
    section: "Основные",
    keywords:
      "enter энтер отправка клавиатура перенос строки сообщение ввод",
    icon: GeneralIcon,
    route: { name: "general" },
  },
  {
    id: "general-behavior",
    title: "Автопрокрутка, стриминг и подтверждение удаления",
    description: "Поведение ленты чата и защита от случайного удаления",
    section: "Основные",
    keywords:
      "автопрокрутка скролл autoscroll стриминг streaming печать удаление подтверждение основные",
    icon: GeneralIcon,
    route: { name: "general" },
  },

  // Данные и сброс
  {
    id: "data-backup",
    title: "Экспорт и импорт (JSON / .fatum.json)",
    description: "Резервная копия настроек и импорт чатов или кампаний",
    section: "Данные и сброс",
    keywords:
      "экспорт импорт бэкап backup резервная копия json fatum.json файл кампания чат",
    icon: DataBackupsIcon,
    route: { name: "data" },
  },
  {
    id: "data-storage-reset",
    title: "Локальное хранилище и сброс настроек",
    description: "Статистика базы SQLite (fatum.db) и сброс к стандарту",
    section: "Данные и сброс",
    keywords:
      "база данных sqlite fatum.db хранилище размер сброс reset по умолчанию очистить",
    icon: DataBackupsIcon,
    route: { name: "data" },
  },
];

function initialRouteForSection(
  section?: SettingsSectionId,
  initialMobileRoute?: "persona" | null
): MobileSettingsRoute[] {
  if (initialMobileRoute === "persona") {
    return [{ name: "root" }, { name: "persona" }];
  }
  if (!section || section === "general") {
    return [{ name: "root" }];
  }
  switch (section) {
    case "connections":
      return [{ name: "root" }, { name: "connections" }];
    case "appearance":
      return [{ name: "root" }, { name: "appearance" }];
    case "prompts":
      return [{ name: "root" }, { name: "prompts" }];
    case "generation":
      return [{ name: "root" }, { name: "generation" }];
    case "assistants":
      return [{ name: "root" }, { name: "assistants" }];
    case "voice":
      return [{ name: "root" }, { name: "voice" }];
    case "data":
      return [{ name: "root" }, { name: "data" }];
    default:
      return [{ name: "root" }];
  }
}

interface RootMenuItem {
  label: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  onClick: () => void;
}

/**
 * Screen 6: Mobile Settings root + full drill-down stack (Screens 6-17)
 */
export function MobileSettingsFlow({
  isOpen,
  initialSection,
  initialMobileRoute,
  onClose,
}: MobileSettingsFlowProps) {
  const { settings } = useSettings();
  const [stack, setStack] = useState<MobileSettingsRoute[]>(() =>
    initialRouteForSection(initialSection, initialMobileRoute)
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [openedDirectlyToSubscreen, setOpenedDirectlyToSubscreen] =
    useState(false);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery("");
      return;
    }
    const nextStack = initialRouteForSection(initialSection, initialMobileRoute);
    setStack(nextStack);
    setOpenedDirectlyToSubscreen(nextStack.length > 1);
    setSearchQuery("");
  }, [isOpen, initialSection, initialMobileRoute]);

  const current = stack[stack.length - 1] ?? { name: "root" as const };
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const push = (route: MobileSettingsRoute) => {
    setStack((prev) => [...prev, route]);
  };

  const pop = () => {
    if (searchQuery.trim() && current.name === "root") {
      setSearchQuery("");
      return;
    }
    if (openedDirectlyToSubscreen && stack.length <= 2) {
      onClose();
      return;
    }
    if (stack.length > 1) {
      setStack((prev) => prev.slice(0, -1));
      return;
    }
    onClose();
  };

  useLayerEscape(isOpen, pop);
  useBackHandler(isOpen, pop, LAYERS.modal.backPriority);

  const matchedEntries = useMemo(() => {
    if (!normalizedQuery) return [];
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    return SETTINGS_INDEX.filter((entry) => {
      const haystack = [
        entry.title,
        entry.description,
        entry.section,
        entry.keywords,
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [normalizedQuery]);

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];
  const activeModelLabel =
    activeProfile?.modelId?.trim() ||
    activeProfile?.name ||
    "Модель не выбрана";

  if (current.name === "connections") {
    return (
      <MobileConnectionsListScreen
        onBack={pop}
        onEditProfile={(profileId) =>
          push({ name: "connection_edit", profileId })
        }
      />
    );
  }

  if (current.name === "connection_edit") {
    return (
      <MobileConnectionEditScreen profileId={current.profileId} onBack={pop} />
    );
  }

  if (current.name === "appearance") {
    return <MobileAppearanceScreen onBack={pop} />;
  }

  if (current.name === "persona") {
    return <MobilePersonaScreen onBack={pop} />;
  }

  if (current.name === "prompts") {
    return (
      <MobilePromptsScreen
        onBack={pop}
        onOpenEditor={(kind) => push({ name: "prompt_editor", kind })}
      />
    );
  }

  if (current.name === "prompt_editor") {
    return <MobilePromptEditorScreen kind={current.kind} onBack={pop} />;
  }

  if (current.name === "generation") {
    return <MobileGenerationScreen onBack={pop} />;
  }

  if (current.name === "assistants") {
    return (
      <MobileAssistantsScreen
        onBack={pop}
        onEditConnection={(profileId) =>
          push({ name: "connection_edit", profileId })
        }
      />
    );
  }

  if (current.name === "voice") {
    return <MobileVoiceScreen onBack={pop} />;
  }

  if (current.name === "general") {
    return <MobileGeneralScreen onBack={pop} />;
  }

  if (current.name === "data") {
    return <MobileDataResetScreen onBack={pop} />;
  }

  // Screen 6: Root Settings menu
  const chatGroup: RootMenuItem[] = [
    {
      label: "Стиль ответов",
      icon: GenerationIcon,
      onClick: () => push({ name: "generation" }),
    },
    {
      label: "Моя персона",
      icon: PersonasIcon,
      onClick: () => push({ name: "persona" }),
    },
    {
      label: "Инструкции для ИИ",
      icon: SystemPromptsIcon,
      onClick: () => push({ name: "prompts" }),
    },
    {
      label: "Память и подсказки",
      icon: AssistantsIcon,
      onClick: () => push({ name: "assistants" }),
    },
    {
      label: "Озвучка",
      icon: VoiceIcon,
      onClick: () => push({ name: "voice" }),
    },
  ];

  const appGroup: RootMenuItem[] = [
    {
      label: "Внешний вид и чтение",
      icon: AppearanceIcon,
      onClick: () => push({ name: "appearance" }),
    },
    {
      label: "Основные",
      icon: GeneralIcon,
      onClick: () => push({ name: "general" }),
    },
    {
      label: "Данные и сброс",
      icon: DataBackupsIcon,
      onClick: () => push({ name: "data" }),
    },
  ];

  const renderGroupCard = (title: string, rows: RootMenuItem[]) => (
    <section className="flex flex-col gap-2 shrink-0">
      <h2 className="px-1 text-[14px] leading-[20px] font-medium text-secondary">
        {title}
      </h2>
      <div className="w-full min-w-0 rounded-[var(--radius-card)] bg-surface flex flex-col overflow-hidden">
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <button
              key={row.label}
              type="button"
              data-press="card"
              onClick={row.onClick}
              className="w-full min-w-0 h-[56px] px-4 text-primary text-[16px] flex items-center gap-4 text-left active:bg-hover cursor-pointer"
            >
              <Icon
                className="w-[22px] h-[22px] text-accent shrink-0"
                strokeWidth={1.8}
              />
              <span className="flex-1 min-w-0 truncate">{row.label}</span>
              <ChevronRightIcon
                className="w-[18px] h-[18px] text-secondary shrink-0"
                strokeWidth={1.8}
              />
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <div className="w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-x-hidden bg-canvas text-primary">
      <MobileHeader
        left={
          <button
            type="button"
            onClick={onClose}
            aria-label="Назад"
            className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
          >
            <ArrowLeftIcon className="w-6 h-6" strokeWidth={1.8} />
          </button>
        }
        center={
          <h1
            className="text-[20px] leading-[26px] font-semibold truncate"
          >
            Настройки
          </h1>
        }
      />

      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-5">
        {/* Pill search (type="text" avoids duplicate native browser clear button) */}
        <div className="relative flex items-center shrink-0">
          <SearchIcon
            className="w-[18px] h-[18px] text-secondary absolute left-4 pointer-events-none"
            strokeWidth={1.8}
          />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            aria-label="Поиск настроек"
            placeholder="Поиск"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-12 pl-11 pr-11 rounded-full border border-hairline bg-elevated text-[16px] text-primary placeholder:text-secondary focus:border-accent"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Очистить поиск"
              className="touch-hit absolute right-2 w-9 h-9 flex items-center justify-center text-secondary active:text-primary cursor-pointer"
            >
              <CloseIcon className="w-4 h-4" strokeWidth={1.8} />
            </button>
          )}
        </div>

        {normalizedQuery ? (
          matchedEntries.length === 0 ? (
            <div className="py-12 text-center space-y-1">
              <p className="text-[15px] text-primary">Совпадений не найдено</p>
              <p className="text-[13px] text-secondary">
                Попробуйте другой запрос, например «температура», «ключ» или
                «голос».
              </p>
            </div>
          ) : (
            <section className="flex flex-col gap-2 shrink-0">
              <div className="px-1 flex items-center justify-between text-[13px] text-secondary">
                <span>Найдено</span>
                <span className="tabular-nums">{matchedEntries.length}</span>
              </div>
              <div className="w-full min-w-0 rounded-[var(--radius-card)] bg-surface flex flex-col overflow-hidden divide-y divide-divider">
                {matchedEntries.map((entry) => {
                  const Icon = entry.icon;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      data-press="card"
                      onClick={() => {
                        setSearchQuery("");
                        push(entry.route);
                      }}
                      className="w-full min-w-0 px-4 py-3.5 text-left text-primary flex items-center gap-3.5 active:bg-hover cursor-pointer"
                    >
                      <span className="w-10 h-10 rounded-[var(--radius-touch)] bg-accent-surface text-accent flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" strokeWidth={1.8} />
                      </span>
                      <span className="flex-1 min-w-0 flex flex-col gap-1">
                        <span className="flex items-center gap-2 min-w-0 flex-wrap">
                          <span className="text-[15px] leading-[20px] font-medium text-primary">
                            {entry.title}
                          </span>
                          <span className="px-2 py-0.5 rounded-[var(--radius-md)] bg-accent-subtle text-accent text-[11px] leading-[14px] font-medium shrink-0">
                            {entry.section}
                          </span>
                        </span>
                        <span className="text-[13px] leading-[18px] text-secondary line-clamp-2">
                          {entry.description}
                        </span>
                      </span>
                      <ChevronRightIcon
                        className="w-[18px] h-[18px] text-secondary shrink-0"
                        strokeWidth={1.8}
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          )
        ) : (
          <>
            {/* Active AI Model accent card */}
            <button
              type="button"
              data-press="card"
              onClick={() => push({ name: "connections" })}
              className="w-full min-w-0 min-h-[76px] px-4 py-3.5 rounded-[var(--radius-card)] border border-accent/40 bg-accent-surface text-primary text-left flex items-center gap-3 active:opacity-90 cursor-pointer shrink-0"
            >
              <span className="w-11 h-11 rounded-[var(--radius-touch)] bg-accent-subtle text-accent flex items-center justify-center shrink-0">
                <ConnectionsIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
              </span>
              <span className="flex-1 min-w-0 flex flex-col gap-1">
                <span className="text-[16px] leading-[20px] font-semibold">
                  Модель ИИ
                </span>
                <span className="text-[14px] leading-[20px] text-secondary truncate">
                  {activeModelLabel}
                </span>
              </span>
              <span className="text-[14px] text-accent shrink-0">
                Сменить
              </span>
            </button>

            {renderGroupCard("Общение", chatGroup)}
            {renderGroupCard("Приложение", appGroup)}
          </>
        )}
      </main>
    </div>
  );
}
