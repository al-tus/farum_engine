import { useMemo, useState } from "react";
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  HideIcon,
  LoaderIcon,
  RefreshIcon,
  ShowIcon,
} from "../ui/Icons";
import { useSettings } from "../../context/SettingsContext";
import { readTextFromClipboard } from "../../lib/clipboard";
import { isTauriRuntime, testConnection } from "../../lib/tauriApi";
import type { ApiProfile, ModelCapabilities } from "../../types";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { MobileHeader } from "./MobileHeader";

interface ProviderTemplate {
  id: string;
  name: string;
  subtitle: string;
  baseUrl: string;
  defaultModel: string;
  keyHelpUrl?: string;
  keyHelpLabel?: string;
  matchHost: string;
}

const PROVIDER_TEMPLATES: ProviderTemplate[] = [
  {
    id: "google",
    name: "Google AI Studio",
    subtitle: "Облачный сервис",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-3.5-flash-lite",
    keyHelpUrl: "https://aistudio.google.com/apikey",
    keyHelpLabel: "Где взять ключ? Открыть Google AI Studio",
    matchHost: "generativelanguage.googleapis.com",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    subtitle: "Единый доступ ко всем моделям",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "google/gemini-2.5-flash",
    keyHelpUrl: "https://openrouter.ai/keys",
    keyHelpLabel: "Где взять ключ? Открыть OpenRouter",
    matchHost: "openrouter.ai",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    subtitle: "Облачный сервис",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    keyHelpUrl: "https://platform.deepseek.com/api_keys",
    keyHelpLabel: "Где взять ключ? Открыть DeepSeek",
    matchHost: "api.deepseek.com",
  },
  {
    id: "groq",
    name: "Groq",
    subtitle: "Облачный сервис",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    keyHelpUrl: "https://console.groq.com/keys",
    keyHelpLabel: "Где взять ключ? Открыть Groq",
    matchHost: "api.groq.com",
  },
  {
    id: "local",
    name: "Свой сервер",
    subtitle: "Ollama или llama.cpp",
    baseUrl: "http://127.0.0.1:11434/v1",
    defaultModel: "",
    matchHost: "127.0.0.1",
  },
];

function findTemplateForProfile(profile: ApiProfile): ProviderTemplate | null {
  const lowerUrl = profile.baseUrl.toLowerCase();
  return (
    PROVIDER_TEMPLATES.find((t) => lowerUrl.includes(t.matchHost)) ?? null
  );
}

interface MobileConnectionsListScreenProps {
  onBack: () => void;
  onEditProfile: (profileId: string) => void;
}

/**
 * Screen 7: Модель ИИ: подключения
 */
export function MobileConnectionsListScreen({
  onBack,
  onEditProfile,
}: MobileConnectionsListScreenProps) {
  const { settings, updateSettings } = useSettings();
  const { profiles, activeProfileId } = settings.connections;

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0];
  const otherProfiles = profiles.filter((p) => p.id !== activeProfile?.id);

  // Show quick-add templates that aren't already configured by host
  const availableTemplates = useMemo(() => {
    const existingUrls = profiles.map((p) => p.baseUrl.toLowerCase());
    return PROVIDER_TEMPLATES.filter(
      (tpl) => !existingUrls.some((u) => u.includes(tpl.matchHost))
    );
  }, [profiles]);

  const handleCreateFromTemplate = (tpl: ProviderTemplate) => {
    const newId = `profile-${Date.now()}`;
    const nextProfile: ApiProfile = {
      id: newId,
      name: tpl.name,
      baseUrl: tpl.baseUrl,
      apiKey: "",
      modelId: tpl.defaultModel,
    };
    updateSettings((prev) => ({
      ...prev,
      connections: {
        ...prev.connections,
        profiles: [...prev.connections.profiles, nextProfile],
      },
    }));
    onEditProfile(newId);
  };

  const handleAddCustomProfile = () => {
    const newId = `profile-${Date.now()}`;
    const nextProfile: ApiProfile = {
      id: newId,
      name: `Подключение ${profiles.length + 1}`,
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "",
      modelId: "",
    };
    updateSettings((prev) => ({
      ...prev,
      connections: {
        ...prev.connections,
        profiles: [...prev.connections.profiles, nextProfile],
      },
    }));
    onEditProfile(newId);
  };

  return (
    <div className="w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-x-hidden bg-canvas text-primary">
      <MobileHeader
        left={
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
          >
            <ArrowLeftIcon className="w-6 h-6" strokeWidth={1.8} />
          </button>
        }
        center={
          <h1 className="text-[20px] leading-[26px] font-semibold truncate">
            Модель ИИ
          </h1>
        }
      />

      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-4">
        <p className="px-1 text-[15px] leading-[22px] text-secondary">
          Выберите, кто будет отвечать за ваших персонажей.
        </p>

        {/* Active connection card */}
        {activeProfile && (
          <button
            type="button"
            data-press="card"
            onClick={() => onEditProfile(activeProfile.id)}
            className="w-full min-w-0 min-h-[72px] px-4 py-3 rounded-[var(--radius-card)] border border-accent bg-accent-surface text-primary text-left flex items-center gap-3 active:opacity-90 cursor-pointer"
          >
            <span className="flex-1 min-w-0 flex flex-col gap-1">
              <span className="text-[16px] leading-[20px] font-semibold truncate">
                {activeProfile.name}
              </span>
              <span className="text-[14px] leading-[20px] text-secondary truncate">
                {activeProfile.modelId.trim() || "Модель не выбрана"}
              </span>
            </span>
            <span className="text-[13px] font-medium text-accent shrink-0">
              Выбрано
            </span>
            <CheckIcon
              className="w-5 h-5 text-accent shrink-0"
              strokeWidth={2}
            />
          </button>
        )}

        {/* Other saved profiles + quick provider presets */}
        {(otherProfiles.length > 0 || availableTemplates.length > 0) && (
          <section className="min-w-0 flex flex-col gap-2">
            <h2 className="px-1 text-[14px] leading-[20px] font-medium text-secondary">
              Другие подключения
            </h2>
            <div className="w-full min-w-0 rounded-[var(--radius-card)] bg-surface flex flex-col overflow-hidden divide-y divide-divider">
              {otherProfiles.map((profile) => {
                const tpl = findTemplateForProfile(profile);
                return (
                  <button
                    key={profile.id}
                    type="button"
                    data-press="card"
                    onClick={() => onEditProfile(profile.id)}
                    className="w-full min-w-0 min-h-[68px] px-4 py-3 text-primary text-left flex items-center gap-3 active:bg-hover cursor-pointer"
                  >
                    <span className="flex-1 min-w-0 flex flex-col gap-1">
                      <span className="text-[16px] leading-[20px] truncate">
                        {profile.name}
                      </span>
                      <span className="text-[13px] leading-[16px] text-secondary truncate">
                        {profile.modelId.trim() ||
                          tpl?.subtitle ||
                          profile.baseUrl}
                      </span>
                    </span>
                    <ChevronRightIcon
                      className="w-[18px] h-[18px] text-secondary shrink-0"
                      strokeWidth={1.8}
                    />
                  </button>
                );
              })}

              {availableTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  data-press="card"
                  onClick={() => handleCreateFromTemplate(tpl)}
                  className="w-full min-w-0 min-h-[68px] px-4 py-3 text-primary text-left flex items-center gap-3 active:bg-hover cursor-pointer"
                >
                  <span className="flex-1 min-w-0 flex flex-col gap-1">
                    <span className="text-[16px] leading-[20px] truncate">
                      {tpl.name}
                    </span>
                    <span className="text-[13px] leading-[16px] text-secondary truncate">
                      {tpl.subtitle}
                    </span>
                  </span>
                  <ChevronRightIcon
                    className="w-[18px] h-[18px] text-secondary shrink-0"
                    strokeWidth={1.8}
                  />
                </button>
              ))}
            </div>
          </section>
        )}

        <button
          type="button"
          onClick={handleAddCustomProfile}
          className="h-[52px] rounded-full border border-hairline bg-surface active:bg-hover text-primary text-[16px] font-medium cursor-pointer shrink-0"
        >
          + Добавить подключение
        </button>
      </main>
    </div>
  );
}

interface MobileConnectionEditScreenProps {
  profileId: string;
  onBack: () => void;
}

/**
 * Screen 8: Настройка подключения
 */
export function MobileConnectionEditScreen({
  profileId,
  onBack,
}: MobileConnectionEditScreenProps) {
  const { settings, updateSettings } = useSettings();
  const profile =
    settings.connections.profiles.find((p) => p.id === profileId) ??
    settings.connections.profiles[0];

  const [showKey, setShowKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isModelPickerOpen, setIsModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [testState, setTestState] = useState<
    | { status: "idle" }
    | { status: "testing" }
    | { status: "success"; message: string }
    | { status: "error"; message: string }
  >({ status: "idle" });

  if (!profile) return null;

  const tpl = findTemplateForProfile(profile);
  const canDelete = settings.connections.profiles.length > 1;
  const cachedModels: ModelCapabilities[] = profile.cachedModels ?? [];
  const filteredModels = modelSearch.trim()
    ? cachedModels.filter((m) =>
        m.id.toLowerCase().includes(modelSearch.trim().toLowerCase())
      )
    : cachedModels;

  const updateProfile = (patch: Partial<ApiProfile>) => {
    setTestState({ status: "idle" });
    updateSettings((prev) => {
      const nextProfiles = prev.connections.profiles.map((p) =>
        p.id === profile.id ? { ...p, ...patch } : p
      );
      const updated = nextProfiles.find((p) => p.id === profile.id);
      const nextCaps = updated?.cachedModels?.find(
        (m) => m.id === updated.modelId
      );
      const nextContextLength =
        prev.generation.autoSyncContext && nextCaps?.contextLength
          ? nextCaps.contextLength
          : prev.generation.contextLength;

      return {
        ...prev,
        connections: {
          ...prev.connections,
          profiles: nextProfiles,
        },
        generation: {
          ...prev.generation,
          contextLength: nextContextLength,
        },
      };
    });
  };

  const handlePasteKey = async () => {
    const pasted = (await readTextFromClipboard()).trim();
    if (pasted) {
      updateProfile({ apiKey: pasted });
    }
  };

  const handleCheckAndConnect = async () => {
    if (testState.status === "testing") return;
    setTestState({ status: "testing" });

    // Activate this profile immediately
    updateSettings((prev) => ({
      ...prev,
      connections: {
        ...prev.connections,
        activeProfileId: profile.id,
      },
    }));

    if (!isTauriRuntime()) {
      setTestState({
        status: "success",
        message: "Подключение активировано (браузерный режим)",
      });
      return;
    }

    try {
      const models = await testConnection(profile.baseUrl, profile.apiKey);
      const resolvedModelId =
        profile.modelId.trim() || models[0]?.id || profile.modelId;
      const matchedCaps = models.find((m) => m.id === resolvedModelId);

      updateSettings((prev) => ({
        ...prev,
        connections: {
          activeProfileId: profile.id,
          profiles: prev.connections.profiles.map((p) =>
            p.id === profile.id
              ? {
                  ...p,
                  modelId: resolvedModelId,
                  cachedModels: models.length > 0 ? models : p.cachedModels,
                }
              : p
          ),
        },
        generation: {
          ...prev.generation,
          contextLength:
            prev.generation.autoSyncContext && matchedCaps?.contextLength
              ? matchedCaps.contextLength
              : prev.generation.contextLength,
        },
      }));

      setTestState({
        status: "success",
        message:
          models.length > 0
            ? `Соединение работает · моделей: ${models.length}`
            : "Соединение работает",
      });
    } catch (err) {
      setTestState({
        status: "error",
        message:
          err instanceof Error
            ? err.message
            : "Не удалось подключиться к серверу.",
      });
    }
  };

  const handleDelete = () => {
    if (!canDelete) return;
    updateSettings((prev) => {
      const remaining = prev.connections.profiles.filter(
        (p) => p.id !== profile.id
      );
      const nextActive =
        prev.connections.activeProfileId === profile.id
          ? (remaining[0]?.id ?? prev.connections.activeProfileId)
          : prev.connections.activeProfileId;
      return {
        ...prev,
        connections: {
          activeProfileId: nextActive,
          profiles: remaining,
        },
      };
    });
    onBack();
  };

  const isLocalHost =
    profile.baseUrl.includes("127.0.0.1") ||
    profile.baseUrl.includes("localhost");
  const isReadyToConnect =
    Boolean(profile.baseUrl.trim()) &&
    (Boolean(profile.apiKey.trim()) || isLocalHost);

  return (
    <div className="w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-x-hidden bg-canvas text-primary">
      <MobileHeader
        left={
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
          >
            <ArrowLeftIcon className="w-6 h-6" strokeWidth={1.8} />
          </button>
        }
        center={
          <h1 className="text-[20px] leading-[26px] font-semibold truncate">
            {profile.name}
          </h1>
        }
      />

      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-5 pb-6 flex flex-col gap-6">
        {/* API Key */}
        <section className="flex flex-col gap-2">
          <label
            htmlFor="mobile-conn-api-key"
            className="px-1 text-[16px] leading-[22px] font-semibold text-primary"
          >
            Ключ доступа (API)
          </label>
          <div className="h-[56px] pl-4 pr-1 rounded-[var(--radius-touch)] border border-hairline bg-elevated focus-within:border-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent)] flex items-center gap-1">
            <input
              id="mobile-conn-api-key"
              type={showKey ? "text" : "password"}
              value={profile.apiKey}
              onChange={(e) => updateProfile({ apiKey: e.target.value })}
              placeholder={
                isLocalHost ? "Необязательно для локального сервера" : "Вставьте ключ"
              }
              autoComplete="off"
              className="flex-1 min-w-0 h-[52px] bg-transparent border-0 text-[16px] text-primary placeholder:text-secondary focus:outline-none"
            />
            {!profile.apiKey ? (
              <button
                type="button"
                onClick={() => void handlePasteKey()}
                className="h-12 px-3.5 text-accent text-[15px] font-medium cursor-pointer shrink-0"
              >
                Вставить
              </button>
            ) : (
              <button
                type="button"
                aria-label="Показать или скрыть ключ"
                onClick={() => setShowKey((v) => !v)}
                className="w-12 h-12 flex items-center justify-center text-secondary active:text-primary cursor-pointer shrink-0"
              >
                {showKey ? (
                  <HideIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                ) : (
                  <ShowIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                )}
              </button>
            )}
          </div>

          {tpl?.keyHelpUrl && tpl.keyHelpLabel && (
            <a
              href={tpl.keyHelpUrl}
              target="_blank"
              rel="noreferrer"
              className="self-start min-h-[44px] px-1 text-[14px] text-accent inline-flex items-center"
            >
              {tpl.keyHelpLabel}
            </a>
          )}
        </section>

        {/* Model selector */}
        <section className="min-w-0 flex flex-col gap-2">
          <h2 className="px-1 text-[16px] leading-[22px] font-semibold text-primary">
            Модель
          </h2>
          <button
            type="button"
            data-press="card"
            onClick={() => {
              setModelSearch("");
              setIsModelPickerOpen(true);
            }}
            className="w-full min-w-0 min-h-[56px] px-4 rounded-[var(--radius-touch)] border border-hairline bg-elevated active:bg-hover text-primary text-[16px] flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <span className="flex-1 min-w-0 truncate">
              {profile.modelId.trim() || "Выбрать модель…"}
            </span>
            <ChevronDownIcon
              className="w-5 h-5 text-secondary shrink-0"
              strokeWidth={1.8}
            />
          </button>
        </section>

        {/* Advanced accordion */}
        <section className="rounded-[var(--radius-card)] bg-surface flex flex-col overflow-hidden">
          <button
            type="button"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((v) => !v)}
            className="h-[56px] px-4 flex items-center justify-between text-[16px] text-primary cursor-pointer"
          >
            <span>Расширенные</span>
            <span className="text-[13px] text-accent">
              {showAdvanced ? "Скрыть" : "Показать"}
            </span>
          </button>

          {showAdvanced && (
            <div className="px-4 pb-4 flex flex-col gap-3">
              <label className="flex flex-col gap-1.5 text-[13px] text-secondary">
                Название
                <input
                  type="text"
                  value={profile.name}
                  onChange={(e) => updateProfile({ name: e.target.value })}
                  className="h-12 px-3.5 rounded-[var(--radius-touch)] border border-hairline bg-input text-[16px] text-primary focus:border-accent"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-[13px] text-secondary">
                Base URL
                <input
                  type="url"
                  value={profile.baseUrl}
                  onChange={(e) => updateProfile({ baseUrl: e.target.value })}
                  className="h-12 px-3.5 rounded-[var(--radius-touch)] border border-hairline bg-input font-mono text-[14px] text-primary focus:border-accent"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-[13px] text-secondary">
                Model ID
                <input
                  type="text"
                  value={profile.modelId}
                  onChange={(e) => updateProfile({ modelId: e.target.value })}
                  className="h-12 px-3.5 rounded-[var(--radius-touch)] border border-hairline bg-input font-mono text-[14px] text-primary focus:border-accent"
                />
              </label>

              {canDelete && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="h-12 mt-2 text-danger text-[15px] font-medium cursor-pointer"
                >
                  Удалить подключение
                </button>
              )}
            </div>
          )}
        </section>
      </main>

      {/* Sticky footer */}
      <footer className="shrink-0 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-hairline flex flex-col gap-2.5">
        {testState.status === "success" && (
          <p
            role="status"
            className="text-[14px] leading-[20px] text-center text-success"
          >
            {testState.message}
          </p>
        )}
        {testState.status === "error" && (
          <p
            role="alert"
            className="rounded-[var(--radius-touch)] border border-danger/35 bg-danger-subtle px-3 py-2 text-[13px] leading-[19px] text-center text-danger [overflow-wrap:anywhere]"
          >
            {testState.message}
          </p>
        )}

        <button
          type="button"
          disabled={testState.status === "testing" || !isReadyToConnect}
          onClick={() => void handleCheckAndConnect()}
          className={[
            "h-[52px] rounded-full text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-default",
            isReadyToConnect
              ? "bg-accent text-on-accent active:opacity-90"
              : "bg-elevated text-secondary",
          ].join(" ")}
        >
          {testState.status === "testing" && (
            <LoaderIcon className="w-4 h-4 animate-spin" strokeWidth={1.8} />
          )}
          <span>
            {testState.status === "testing"
              ? "Проверка…"
              : "Проверить и подключить"}
          </span>
        </button>
      </footer>

      {/* Model picker Bottom Sheet */}
      <MobileBottomSheet
        isOpen={isModelPickerOpen}
        onClose={() => setIsModelPickerOpen(false)}
        ariaLabel="Выбор модели"
      >
        <div className="px-4 pt-1 pb-2 flex flex-col gap-3 max-h-[70dvh]">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="text-[18px] font-semibold text-primary">Модель</h2>
            <button
              type="button"
              disabled={testState.status === "testing"}
              onClick={() => void handleCheckAndConnect()}
              className="touch-hit h-9 px-3 rounded-[var(--radius-touch)] bg-elevated text-[13px] text-accent inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshIcon
                className={[
                  "w-3.5 h-3.5",
                  testState.status === "testing" ? "animate-spin" : "",
                ].join(" ")}
                strokeWidth={1.8}
              />
              <span>Загрузить список</span>
            </button>
          </div>

          <input
            aria-label="Поиск модели"
            type="text"
            value={modelSearch}
            onChange={(e) => setModelSearch(e.target.value)}
            placeholder="Поиск или введите Model ID…"
            className="h-12 px-4 rounded-[var(--radius-touch)] border border-hairline bg-input text-[16px] text-primary placeholder:text-secondary focus:border-accent"
          />

          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-1">
            {modelSearch.trim() &&
              !cachedModels.some((m) => m.id === modelSearch.trim()) && (
                <button
                  type="button"
                  data-press="card"
                  onClick={() => {
                    updateProfile({ modelId: modelSearch.trim() });
                    setIsModelPickerOpen(false);
                  }}
                  className="w-full min-w-0 min-h-[52px] px-4 py-2.5 rounded-[var(--radius-touch)] bg-accent-surface border border-accent/40 text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex-1 min-w-0 text-[15px] text-primary truncate">
                    Использовать «{modelSearch.trim()}»
                  </span>
                  <span className="text-[13px] text-accent shrink-0">
                    Выбрать
                  </span>
                </button>
              )}

            {filteredModels.length === 0 ? (
              <p className="py-6 text-center text-[14px] text-secondary">
                {cachedModels.length === 0
                  ? "Нажмите «Загрузить список» или введите ID модели выше."
                  : "Ничего не найдено."}
              </p>
            ) : (
              filteredModels.slice(0, 80).map((m) => {
                const isSelected = m.id === profile.modelId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-press="card"
                    onClick={() => {
                      updateProfile({ modelId: m.id });
                      setIsModelPickerOpen(false);
                    }}
                    className={[
                      "w-full min-w-0 min-h-[52px] px-4 py-2.5 rounded-[var(--radius-touch)] text-left flex items-center justify-between gap-3 cursor-pointer",
                      isSelected
                        ? "bg-accent-surface border border-accent/40"
                        : "active:bg-hover",
                    ].join(" ")}
                  >
                    <span className="flex-1 min-w-0 flex flex-col">
                      <span className="text-[15px] text-primary truncate">
                        {m.id}
                      </span>
                      {m.contextLength && (
                        <span className="text-[12px] text-secondary">
                          Контекст: {m.contextLength.toLocaleString("ru-RU")}
                        </span>
                      )}
                    </span>
                    {isSelected && (
                      <CheckIcon
                        className="w-5 h-5 text-accent shrink-0"
                        strokeWidth={2}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </MobileBottomSheet>
    </div>
  );
}