import { useCallback, useEffect, useRef, useState } from "react";
import { useSettings } from "../../context/SettingsContext";
import { isTauriRuntime, testConnection } from "../../lib/tauriApi";
import type { ApiProfile, ModelCapabilities } from "../../types";
import { RefreshIcon, SecretInput, TextInput } from "../ui";

interface AssistantConnectionPickerProps {
  profileId: string | null;
  modelOverride: string | null | undefined;
  allowUseCurrentChat?: boolean;
  onChangeProfileId: (nextProfileId: string | null) => void;
  onChangeModelOverride: (nextModel: string | null) => void;
}

function canAttemptModelFetch(profile: ApiProfile): boolean {
  const url = profile.baseUrl.trim();
  if (!url) return false;
  if (profile.apiKey.trim()) return true;
  return !url.toLowerCase().startsWith("https://");
}

export function AssistantConnectionPicker({
  profileId,
  modelOverride,
  allowUseCurrentChat = false,
  onChangeProfileId,
  onChangeModelOverride,
}: AssistantConnectionPickerProps) {
  const { settings, updateSettings } = useSettings();
  const profiles = settings.connections.profiles;
  const activeProfile =
    profiles.find((p) => p.id === settings.connections.activeProfileId) ??
    profiles[0];

  const selectedSpecificProfile = profileId
    ? profiles.find((p) => p.id === profileId) ?? null
    : null;
  const effectiveProfile = selectedSpecificProfile ?? activeProfile;

  const [isEditingKey, setIsEditingKey] = useState(false);
  const [isManualModel, setIsManualModel] = useState(false);
  const [isRefreshingModels, setIsRefreshingModels] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const autoFetchedIdsRef = useRef<Set<string>>(new Set());

  const trimmedOverride = (modelOverride ?? "").trim();
  const cachedModels = effectiveProfile.cachedModels ?? [];
  const hasCachedModels = cachedModels.length > 0;
  const overrideInCache =
    trimmedOverride.length > 0 &&
    cachedModels.some((m) => m.id === trimmedOverride);

  // Reset per-profile transient UI state when switching profiles
  useEffect(() => {
    setIsEditingKey(false);
    setRefreshError(null);
  }, [selectedSpecificProfile?.id]);

  // If saved modelOverride is custom and not in cached models when no cache exists, preserve visibility cleanly
  useEffect(() => {
    if (trimmedOverride && !hasCachedModels) {
      setIsManualModel(true);
    } else if (!trimmedOverride) {
      setIsManualModel(false);
    }
  }, [effectiveProfile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateProfileById = useCallback(
    (targetId: string, patch: Partial<ApiProfile>) => {
      updateSettings((prev) => ({
        ...prev,
        connections: {
          ...prev.connections,
          // Preserve prev.connections.activeProfileId untouched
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
      if (!trimmedUrl) {
        setRefreshError("У профиля не указан Base URL.");
        return;
      }

      setIsRefreshingModels(true);
      setRefreshError(null);
      try {
        let models: ModelCapabilities[];
        if (isTauriRuntime()) {
          models = await testConnection(trimmedUrl, profile.apiKey);
        } else {
          models = profile.cachedModels ?? [];
        }
        updateProfileById(profile.id, { cachedModels: models });
      } catch (err) {
        setRefreshError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsRefreshingModels(false);
      }
    },
    [updateProfileById]
  );

  // Auto-load models when choosing a specific profile without cached models
  useEffect(() => {
    if (!selectedSpecificProfile) return;
    if ((selectedSpecificProfile.cachedModels?.length ?? 0) > 0) return;
    if (!canAttemptModelFetch(selectedSpecificProfile)) return;
    if (autoFetchedIdsRef.current.has(selectedSpecificProfile.id)) return;

    autoFetchedIdsRef.current.add(selectedSpecificProfile.id);
    void handleRefreshModels(selectedSpecificProfile);
  }, [selectedSpecificProfile, handleRefreshModels]);

  const showKeySection = selectedSpecificProfile !== null;
  const hasApiKey =
    selectedSpecificProfile !== null &&
    selectedSpecificProfile.apiKey.trim().length > 0;
  const showKeyInput =
    selectedSpecificProfile !== null && (!hasApiKey || isEditingKey);

  return (
    <div className="space-y-3 pt-1">
      {/* 1. Profile Select */}
      <label className="block space-y-1">
        <span className="block text-[11.5px] text-secondary">
          Профиль из Connections
        </span>
        <select
          value={selectedSpecificProfile?.id ?? ""}
          onChange={(e) => {
            const nextId = e.target.value || null;
            onChangeProfileId(nextId);
            onChangeModelOverride(null);
            setIsManualModel(false);
          }}
          className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent text-[12.5px] text-primary focus:outline-none transition-colors duration-150"
        >
          {allowUseCurrentChat ? (
            <option value="">
              Использовать модель текущего чата ({activeProfile.name})
            </option>
          ) : (
            <option value="">
              Активный профиль по умолчанию ({activeProfile.name})
            </option>
          )}
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.modelId || "модель по умолчанию не задана"})
            </option>
          ))}
        </select>
      </label>

      {/* 2. Inline API Key editor scoped strictly to selectedSpecificProfile */}
      {showKeySection && (
        <div>
          {showKeyInput ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-secondary">API Key</span>
                {hasApiKey && (
                  <button
                    type="button"
                    onClick={() => setIsEditingKey(false)}
                    className="text-[11.5px] text-secondary hover:text-primary transition-colors cursor-pointer"
                  >
                    Скрыть
                  </button>
                )}
              </div>
              <SecretInput
                value={selectedSpecificProfile.apiKey}
                placeholder="sk-... (не требуется для локальных серверов)"
                onChange={(e) =>
                  updateProfileById(selectedSpecificProfile.id, {
                    apiKey: e.target.value,
                  })
                }
              />
              <span className="block text-[11px] text-secondary">
                Ключ сохранится в профиль «{selectedSpecificProfile.name}»
              </span>
            </div>
          ) : (
            <div className="px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-recessed border border-hairline flex items-center justify-between gap-2 text-[12px]">
              <div className="flex items-center gap-2 text-secondary min-w-0">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-success shrink-0"
                />
                <span className="truncate">
                  API-ключ задан для «{selectedSpecificProfile.name}»
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingKey(true)}
                className="text-[11.5px] text-secondary hover:text-primary transition-colors cursor-pointer shrink-0"
              >
                Изменить
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3. Model Dropdown + Refresh + Manual Fallback */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11.5px] text-secondary">Модель</span>
          <button
            type="button"
            onClick={() => setIsManualModel((v) => !v)}
            className="text-[11.5px] text-secondary hover:text-primary transition-colors cursor-pointer"
          >
            {isManualModel ? "Выбрать из списка" : "Ввести вручную"}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {isManualModel ? (
            <TextInput
              value={modelOverride ?? ""}
              placeholder="Выберите модель или оставьте по умолчанию"
              className="flex-1 font-mono text-[12px]"
              onChange={(e) => {
                const val = e.target.value;
                onChangeModelOverride(val.trim() ? val : null);
              }}
            />
          ) : (
            <select
              value={trimmedOverride}
              onChange={(e) => {
                const val = e.target.value;
                onChangeModelOverride(val ? val : null);
              }}
              className="flex-1 min-w-0 h-8 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent font-mono text-[12px] text-primary focus:outline-none transition-colors duration-150"
            >
              <option value="">
                Модель профиля по умолчанию (
                {effectiveProfile.modelId || "не задана"})
              </option>
              {trimmedOverride && !overrideInCache && (
                <option value={trimmedOverride}>{trimmedOverride}</option>
              )}
              {cachedModels.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.id}
                  {model.contextLength
                    ? ` (${Math.round(model.contextLength / 1024)}k)`
                    : ""}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            disabled={isRefreshingModels}
            onClick={() => void handleRefreshModels(effectiveProfile)}
            title="Обновить список моделей"
            aria-label="Обновить список моделей"
            className="w-8 h-8 rounded-[var(--radius-sm)] border border-hairline bg-elevated hover:border-accent/50 text-secondary hover:text-primary inline-flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-50"
          >
            <RefreshIcon
              className={[
                "w-3.5 h-3.5",
                isRefreshingModels ? "animate-spin text-accent" : "",
              ].join(" ")}
              strokeWidth={1.6}
            />
          </button>
        </div>

        {refreshError && (
          <p
            role="alert"
            className="rounded-[var(--radius-sm)] border border-danger/35 bg-danger-subtle px-3 py-2 text-[11px] text-danger [overflow-wrap:anywhere]"
          >
            {refreshError}
          </p>
        )}

        <span className="block text-[11px] text-secondary">
          Рекомендуется быстрая недорогая модель или оставьте модель профиля по умолчанию.
        </span>
      </div>
    </div>
  );
}
