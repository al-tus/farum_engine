import { useCallback, useEffect, useRef, useState } from "react";
import { useSettings } from "../../context/SettingsContext";
import { estimateTokens, formatCount, pluralRu } from "../../lib/format";
import { formatModelDisplayName } from "../../lib/modelBrand";
import { DEFAULT_SUGGESTIONS_PROMPT } from "../../lib/settingsStorage";
import {
  isTauriRuntime,
  testArchivistConnection,
  testConnection,
} from "../../lib/tauriApi";
import type {
  ApiProfile,
  ArchivistTriggerMode,
  ModelCapabilities,
} from "../../types";
import {
  Select,
  HintIcon,
  LoaderIcon,
  RefreshIcon,
  ResetIcon,
  SecretInput,
  SegmentedControl,
  TextArea,
  TextInput,
  Toggle,
  WifiIcon,
} from "../ui";
import { SettingGroup, SettingRow } from "./SettingRow";

function canAttemptModelFetch(profile: ApiProfile): boolean {
  const url = profile.baseUrl.trim();
  if (!url) return false;
  if (profile.apiKey.trim()) return true;
  return !url.toLowerCase().startsWith("https://");
}

function CompactConnectionFields({
  profileId,
  modelOverride,
  modelLabel,
  allowUseCurrentChat = false,
  footerHint,
  testButtonLabel,
  onChangeProfileId,
  onChangeModelOverride,
}: {
  profileId: string | null;
  modelOverride: string | null | undefined;
  modelLabel: string;
  allowUseCurrentChat?: boolean;
  footerHint?: string;
  testButtonLabel: string;
  onChangeProfileId: (nextId: string | null) => void;
  onChangeModelOverride: (nextModel: string | null) => void;
}) {
  const { settings, updateSettings } = useSettings();
  const profiles = settings.connections.profiles;
  const activeProfile =
    profiles.find((p) => p.id === settings.connections.activeProfileId) ??
    profiles[0];
  const selectedProfile = profileId
    ? (profiles.find((p) => p.id === profileId) ?? null)
    : null;
  const effectiveProfile = selectedProfile ?? activeProfile;

  const [isManualModel, setIsManualModel] = useState(false);
  const [isEditingKey, setIsEditingKey] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [testState, setTestState] = useState<
    | { status: "idle" }
    | { status: "testing" }
    | { status: "success"; message: string }
    | { status: "error"; message: string }
  >({ status: "idle" });

  const autoFetchedIdsRef = useRef<Set<string>>(new Set());
  const cachedModels = effectiveProfile.cachedModels ?? [];
  const trimmedOverride = (modelOverride ?? "").trim();

  useEffect(() => {
    setIsEditingKey(false);
    setTestState({ status: "idle" });
  }, [effectiveProfile.id]);

  const updateProfileById = useCallback(
    (targetId: string, patch: Partial<ApiProfile>) => {
      updateSettings((prev) => ({
        ...prev,
        connections: {
          ...prev.connections,
          profiles: prev.connections.profiles.map((p) =>
            p.id === targetId ? { ...p, ...patch } : p
          ),
        },
      }));
    },
    [updateSettings]
  );

  const handleRefreshModels = useCallback(
    async (profile: ApiProfile) => {
      const trimmedUrl = profile.baseUrl.trim();
      if (!trimmedUrl) return;
      setIsRefreshing(true);
      try {
        let models: ModelCapabilities[];
        if (isTauriRuntime()) {
          models = await testConnection(trimmedUrl, profile.apiKey);
        } else {
          models = profile.cachedModels ?? [];
        }
        updateProfileById(profile.id, { cachedModels: models });
      } catch {
        // ignore silent refresh failure
      } finally {
        setIsRefreshing(false);
      }
    },
    [updateProfileById]
  );

  useEffect(() => {
    if (!selectedProfile) return;
    if ((selectedProfile.cachedModels?.length ?? 0) > 0) return;
    if (!canAttemptModelFetch(selectedProfile)) return;
    if (autoFetchedIdsRef.current.has(selectedProfile.id)) return;
    autoFetchedIdsRef.current.add(selectedProfile.id);
    void handleRefreshModels(selectedProfile);
  }, [selectedProfile, handleRefreshModels]);

  const handleTest = async () => {
    const targetUrl = effectiveProfile.baseUrl.trim();
    const targetModel = trimmedOverride || effectiveProfile.modelId.trim();
    if (!targetUrl) {
      setTestState({ status: "error", message: "Не указан Base URL" });
      return;
    }
    if (!targetModel) {
      setTestState({ status: "error", message: "Модель не выбрана" });
      return;
    }

    setTestState({ status: "testing" });
    try {
      if (isTauriRuntime()) {
        if (!allowUseCurrentChat) {
          const res = await testArchivistConnection();
          setTestState({ status: "success", message: res });
        } else {
          const startedAt = performance.now();
          const models = await testConnection(
            targetUrl,
            effectiveProfile.apiKey
          );
          const ms = Math.max(1, Math.round(performance.now() - startedAt));
          setTestState({
            status: "success",
            message: `Подключено · ${ms} ms · ${formatCount(models.length, "модель", "модели", "моделей")}`,
          });
        }
      } else {
        setTestState({
          status: "success",
          message: `OK (${formatModelDisplayName(targetModel)})`,
        });
      }
    } catch (err) {
      setTestState({
        status: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const hasApiKey = effectiveProfile.apiKey.trim().length > 0;
  const isLocal =
    effectiveProfile.baseUrl.includes("localhost") ||
    effectiveProfile.baseUrl.includes("127.0.0.1");

  const statusDotClass =
    testState.status === "error"
      ? "bg-danger"
      : testState.status === "success" || hasApiKey || isLocal
        ? "bg-success"
        : "bg-secondary/50";

  const statusText =
    testState.status === "testing"
      ? "Проверка модели…"
      : testState.status === "success"
        ? testState.message
        : testState.status === "error"
          ? testState.message
          : hasApiKey
            ? footerHint
              ? `API-ключ задан · ${footerHint}`
              : `API-ключ задан для «${effectiveProfile.name}»`
            : isLocal
              ? `Локальный сервер «${effectiveProfile.name}»`
              : `Ключ не задан для «${effectiveProfile.name}»`;

  return (
    <>
      <div className="px-[18px] py-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Profile Select */}
          <label className="space-y-1.5 min-w-0">
            <span className="block text-[12px] text-secondary">
              Профиль из Подключений
            </span>
            <Select
              value={selectedProfile?.id ?? ""}
              onChange={(e) => {
                const nextId = e.target.value || null;
                onChangeProfileId(nextId);
                onChangeModelOverride(null);
                setIsManualModel(false);
              }}
            >
              <option value="">
                {allowUseCurrentChat
                  ? `Модель текущего чата (${activeProfile.name})`
                  : `По умолчанию (${activeProfile.name})`}
              </option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </label>

          {/* Model Select / Manual + Refresh */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="text-secondary truncate">{modelLabel}</span>
              <button
                type="button"
                onClick={() => setIsManualModel((v) => !v)}
                className="text-accent hover:text-accent-hover transition-colors hit-area cursor-pointer shrink-0"
              >
                {isManualModel ? "Из списка" : "Ввести вручную"}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {isManualModel ? (
                <TextInput
                  aria-label="Модель"
                  value={modelOverride ?? ""}
                  placeholder={
                    formatModelDisplayName(effectiveProfile.modelId) ||
                    "gemini-3.5-flash-lite"
                  }
                  className="flex-1 font-mono text-[12px]"
                  onChange={(e) => {
                    const val = e.target.value;
                    onChangeModelOverride(val.trim() ? val : null);
                  }}
                />
              ) : (
                <Select
                  aria-label="Модель"
                  value={trimmedOverride}
                  onChange={(e) => {
                    const val = e.target.value;
                    onChangeModelOverride(val ? val : null);
                  }}
                  mono
                  className="flex-1"
                >
                  <option value="">
                    {effectiveProfile.modelId
                      ? `${formatModelDisplayName(effectiveProfile.modelId)} (из профиля)`
                      : "По умолчанию из профиля"}
                  </option>
                  {cachedModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {formatModelDisplayName(m.id, m.id)}
                    </option>
                  ))}
                  {trimmedOverride &&
                    !cachedModels.some((m) => m.id === trimmedOverride) && (
                      <option value={trimmedOverride}>
                        {formatModelDisplayName(trimmedOverride)}
                      </option>
                    )}
                </Select>
              )}

              <button
                type="button"
                onClick={() => void handleRefreshModels(effectiveProfile)}
                disabled={isRefreshing}
                title="Обновить список моделей"
                aria-label="Обновить список моделей"
                className="w-8 h-8 rounded-[var(--radius-sm)] bg-input hover:bg-hover border border-hairline flex items-center justify-center text-secondary hover:text-primary transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RefreshIcon
                  className={[
                    "w-3.5 h-3.5",
                    isRefreshing ? "animate-spin" : "",
                  ].join(" ")}
                  strokeWidth={1.6}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Inline API Key editor when requested or missing on non-local specific profile */}
        {selectedProfile && (isEditingKey || (!hasApiKey && !isLocal)) && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-secondary">
                API Key для «{selectedProfile.name}»
              </span>
              {hasApiKey && (
                <button
                  type="button"
                  onClick={() => setIsEditingKey(false)}
                  className="text-secondary hover:text-primary hit-area cursor-pointer"
                >
                  Скрыть
                </button>
              )}
            </div>
            <SecretInput
              aria-label="API-ключ"
              value={selectedProfile.apiKey}
              placeholder="sk-..."
              onChange={(e) =>
                updateProfileById(selectedProfile.id, {
                  apiKey: e.target.value,
                })
              }
            />
          </div>
        )}
      </div>

      {/* Quiet Footer: Status + Test Button */}
      <div className="px-[18px] py-2.5 bg-recessed flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={[
              "w-[7px] h-[7px] rounded-full shrink-0",
              statusDotClass,
            ].join(" ")}
          />
          <span
            className={[
              "text-[12px] truncate",
              testState.status === "error" ? "text-danger" : "text-secondary",
            ].join(" ")}
          >
            {statusText}
          </span>
          {selectedProfile && hasApiKey && !isEditingKey && (
            <button
              type="button"
              onClick={() => setIsEditingKey(true)}
              className="text-[12px] text-secondary hover:text-primary underline underline-offset-2 hit-area cursor-pointer shrink-0"
            >
              ключ
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={testState.status === "testing"}
          className="h-7 px-3 rounded-[var(--radius-sm)] bg-accent-surface hover:bg-accent/20 border border-accent/40 text-accent text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0 disabled:opacity-60"
        >
          {testState.status === "testing" ? (
            <LoaderIcon className="w-3 h-3 animate-spin" strokeWidth={1.6} />
          ) : (
            <WifiIcon className="w-3 h-3" strokeWidth={1.6} />
          )}
          <span>{testButtonLabel}</span>
        </button>
      </div>
    </>
  );
}

export interface AssistantsSettingsSectionProps {
  initialTab?: "archivist" | "suggestions";
  tabNonce?: number;
}

export function AssistantsSettingsSection({
  initialTab,
  tabNonce,
}: AssistantsSettingsSectionProps = {}) {
  const { settings, updateSettings } = useSettings();
  const [activeTab, setActiveTab] = useState<"archivist" | "suggestions">(
    initialTab ?? "archivist"
  );

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, tabNonce]);

  const archivist = settings.archivist;
  const suggestions = settings.suggestions;
  const currentSuggestionsPrompt =
    suggestions.customPrompt ?? DEFAULT_SUGGESTIONS_PROMPT;
  const promptTokens = estimateTokens(currentSuggestionsPrompt.trim());

  return (
    <div className="space-y-5">
      {/* 2-Tab Pill Switcher */}
      <SegmentedControl
        ariaLabel="Раздел ассистентов"
        value={activeTab}
        accentActive
        options={[
          { value: "archivist", label: "Архивариус (ИИ-память)" },
          { value: "suggestions", label: "Подсказки («Лампочка»)" },
        ]}
        onChange={setActiveTab}
      />

      {activeTab === "archivist" ? (
        <>
          {/* Card 1: Archivist Master + Compact Connection */}
          <div className="rounded-[var(--radius-lg)] bg-card border border-hairline overflow-hidden divide-y divide-divider">
            <SettingRow
              title="Включить фонового Архивариуса"
              description="Извлекает NPC, локации, связи и изменения мира из GM-кампании."
            >
              <Toggle
                ariaLabel="Включить фонового Архивариуса"
                checked={archivist.enabled}
                onChange={(enabled) =>
                  updateSettings((prev) => ({
                    ...prev,
                    archivist: { ...prev.archivist, enabled },
                  }))
                }
              />
            </SettingRow>

            <CompactConnectionFields
              profileId={archivist.profileId}
              modelOverride={archivist.modelOverride}
              modelLabel="Модель Архивариуса"
              testButtonLabel="Проверить модель"
              onChangeProfileId={(profileId) =>
                updateSettings((prev) => ({
                  ...prev,
                  archivist: { ...prev.archivist, profileId },
                }))
              }
              onChangeModelOverride={(next) =>
                updateSettings((prev) => ({
                  ...prev,
                  archivist: { ...prev.archivist, modelOverride: next ?? "" },
                }))
              }
            />
          </div>

          {/* Card 2: Триггеры и патчи */}
          <SettingGroup title="Триггеры и патчи">
            <div className="px-[18px] py-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[13px] font-medium text-primary">
                    Режим запуска
                  </div>
                  <p className="text-[12px] text-secondary">
                    Когда запускать фоновый разбор для обновления Кодекса.
                  </p>
                </div>
                <SegmentedControl<ArchivistTriggerMode>
                  ariaLabel="Режим запуска Архивариуса"
                  value={archivist.triggerMode}
                  options={[
                    { value: "manual", label: "Вручную" },
                    { value: "on_scene_close", label: "При закрытии сцены" },
                    { value: "every_n_turns", label: "Каждые N" },
                  ]}
                  onChange={(triggerMode) =>
                    updateSettings((prev) => ({
                      ...prev,
                      archivist: { ...prev.archivist, triggerMode },
                    }))
                  }
                />
              </div>

              {archivist.triggerMode === "every_n_turns" && (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-[12px] text-secondary">
                    Интервал ходов до запуска разбора
                  </span>
                  <div className="flex items-center gap-2">
                    <TextInput
                      aria-label="Интервал ходов до запуска разбора"
                      type="number"
                      min={2}
                      max={20}
                      value={archivist.everyNTurns}
                      onChange={(e) => {
                        const val = Math.max(
                          2,
                          Math.min(20, Number(e.target.value) || 4)
                        );
                        updateSettings((prev) => ({
                          ...prev,
                          archivist: { ...prev.archivist, everyNTurns: val },
                        }));
                      }}
                      className="w-16 font-mono text-right"
                      size="sm"
                    />
                    <span className="text-[12px] text-secondary">
                      {pluralRu(archivist.everyNTurns, "ход", "хода", "ходов")}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <SettingRow
              title="Применять патчи автоматически"
              description="Без подтверждения — иначе попадают в очередь «Память: +N»."
            >
              <Toggle
                ariaLabel="Применять патчи автоматически"
                checked={archivist.autoApply}
                onChange={(autoApply) =>
                  updateSettings((prev) => ({
                    ...prev,
                    archivist: { ...prev.archivist, autoApply },
                  }))
                }
              />
            </SettingRow>

            <SettingRow
              title="Генерировать сводку при закрытии сцены"
              description="Автоматически заполнять summary при переходе к новой сцене."
            >
              <Toggle
                ariaLabel="Генерировать сводку при закрытии сцены"
                checked={archivist.autoSummarizeOnSceneClose}
                onChange={(autoSummarizeOnSceneClose) =>
                  updateSettings((prev) => ({
                    ...prev,
                    archivist: {
                      ...prev.archivist,
                      autoSummarizeOnSceneClose,
                    },
                  }))
                }
              />
            </SettingRow>
          </SettingGroup>
        </>
      ) : (
        <>
          {/* Card 1: Suggestions Model Connection */}
          <div className="rounded-[var(--radius-lg)] bg-card border border-hairline overflow-hidden divide-y divide-divider">
            <CompactConnectionFields
              profileId={suggestions.profileId}
              modelOverride={suggestions.modelOverride}
              modelLabel="Модель подсказок"
              allowUseCurrentChat
              footerHint="Рекомендуется быстрая недорогая модель"
              testButtonLabel="Проверить"
              onChangeProfileId={(profileId) =>
                updateSettings((prev) => ({
                  ...prev,
                  suggestions: { ...prev.suggestions, profileId },
                }))
              }
              onChangeModelOverride={(modelOverride) =>
                updateSettings((prev) => ({
                  ...prev,
                  suggestions: { ...prev.suggestions, modelOverride },
                }))
              }
            />
          </div>

          {/* Card 2: Prompt & Style for 3 Suggestions */}
          <section className="space-y-2.5">
            <h3 className="text-[13px] font-medium text-primary">
              Промпт и стиль подсказок
            </h3>
            <div className="rounded-[var(--radius-lg)] bg-card border border-hairline overflow-hidden divide-y divide-divider">
              <div className="px-4 py-2.5 bg-surface flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 text-[12.5px] text-secondary">
                  <HintIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                  <span>Инструкция для 3 быстрых вариантов ответа</span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-[11px] font-mono text-secondary tabular-nums">
                    ~{promptTokens} tok
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings((prev) => ({
                        ...prev,
                        suggestions: { ...prev.suggestions, customPrompt: null },
                      }))
                    }
                    className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-chip hover:bg-hover border border-hairline text-[12px] text-secondary hover:text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ResetIcon className="w-3 h-3" strokeWidth={1.6} />
                    <span>Сбросить</span>
                  </button>
                </div>
              </div>

              <div className="p-4">
                <TextArea
                  aria-label="Промпт подсказок"
                  rows={8}
                  value={currentSuggestionsPrompt}
                  className="min-h-[180px] p-3.5 rounded-[var(--radius-md)] font-mono text-[12px] leading-[1.65]"
                  onChange={(e) =>
                    updateSettings((prev) => ({
                      ...prev,
                      suggestions: {
                        ...prev.suggestions,
                        customPrompt: e.target.value,
                      },
                    }))
                  }
                />
              </div>

              <div className="px-4 py-2.5 bg-recessed text-[12px] text-secondary">
                Формат JSON для 3 вариантов добавляется приложением автоматически
                — здесь можно свободно менять длину, тон и стиль.
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
