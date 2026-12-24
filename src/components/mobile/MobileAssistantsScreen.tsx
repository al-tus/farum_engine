import { useState } from "react";
import { AiGenerateIcon, ArrowLeftIcon, CodexIcon, LoaderIcon } from "../ui/Icons";
import { useSettings } from "../../context/SettingsContext";
import { DEFAULT_SUGGESTIONS_PROMPT } from "../../lib/settingsStorage";
import {
  isTauriRuntime,
  testArchivistConnection,
  testConnection,
} from "../../lib/tauriApi";
import type { ApiProfile, ArchivistTriggerMode } from "../../types";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { MobileHeader } from "./MobileHeader";
import { MobileSwitch } from "./MobileSwitch";

interface MobileAssistantsScreenProps {
  onBack: () => void;
  onEditConnection?: (profileId: string) => void;
}

type PickerTarget = "archivist" | "suggestions" | null;

/**
 * Screen 14: Память и подсказки (Archivist & Reply Suggestions)
 */
export function MobileAssistantsScreen({
  onBack,
  onEditConnection,
}: MobileAssistantsScreenProps) {
  const { settings, updateSettings, updateSettingsImmediate } = useSettings();
  const { archivist, suggestions } = settings;
  const profiles = settings.connections.profiles;
  const activeChatProfile =
    profiles.find((p) => p.id === settings.connections.activeProfileId) ??
    profiles[0];

  const [tab, setTab] = useState<"archivist" | "suggestions">("archivist");
  const [showSuggPrompt, setShowSuggPrompt] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [manualInput, setManualInput] = useState(false);
  const [testState, setTestState] = useState<
    | { status: "idle" }
    | { status: "testing" }
    | { status: "success"; message: string }
    | { status: "error"; message: string }
  >({ status: "idle" });

  const resolveProfile = (profileId: string | null): ApiProfile | undefined => {
    if (!profileId) return activeChatProfile;
    return profiles.find((p) => p.id === profileId) ?? activeChatProfile;
  };

  const archProfile = resolveProfile(archivist.profileId);
  const archModelName =
    archivist.modelOverride.trim() ||
    archProfile?.modelId.trim() ||
    "Как в основном чате";
  const archHasKey = Boolean(
    archProfile?.apiKey.trim() ||
      archProfile?.baseUrl.includes("localhost") ||
      archProfile?.baseUrl.includes("127.0.0.1")
  );

  const suggProfile = resolveProfile(suggestions.profileId);
  const suggModelName =
    suggestions.modelOverride?.trim() ||
    (suggestions.profileId
      ? suggProfile?.modelId.trim() || "Модель профиля"
      : activeChatProfile?.modelId.trim() || "Как в основном чате");
  const suggProfileLabel = suggestions.profileId
    ? suggProfile?.name || "Профиль"
    : `Текущий чат (${activeChatProfile?.name || "основной"})`;
  const suggHasKey = Boolean(
    suggProfile?.apiKey.trim() ||
      suggProfile?.baseUrl.includes("localhost") ||
      suggProfile?.baseUrl.includes("127.0.0.1")
  );

  const isSuggestionsPromptCustom =
    suggestions.customPrompt !== null &&
    suggestions.customPrompt.trim().length > 0 &&
    suggestions.customPrompt.trim() !== DEFAULT_SUGGESTIONS_PROMPT.trim();

  const effectiveSuggPrompt =
    suggestions.customPrompt ?? DEFAULT_SUGGESTIONS_PROMPT;

  const openPicker = (target: "archivist" | "suggestions") => {
    setPickerTarget(target);
    setManualInput(false);
    setTestState({ status: "idle" });
  };

  // Current picker bindings
  const pickerProfileId =
    pickerTarget === "suggestions"
      ? suggestions.profileId
      : archivist.profileId;
  const pickerProfile = resolveProfile(pickerProfileId);
  const pickerModelOverride =
    pickerTarget === "suggestions"
      ? (suggestions.modelOverride ?? "")
      : archivist.modelOverride;
  const pickerEffectiveModel =
    pickerModelOverride.trim() || pickerProfile?.modelId.trim() || "";
  const pickerCachedModels = pickerProfile?.cachedModels ?? [];
  const pickerHasKey = Boolean(
    pickerProfile?.apiKey.trim() ||
      pickerProfile?.baseUrl.includes("localhost") ||
      pickerProfile?.baseUrl.includes("127.0.0.1")
  );

  const setPickerProfileId = (nextId: string | null) => {
    setTestState({ status: "idle" });
    if (pickerTarget === "suggestions") {
      updateSettings((prev) => ({
        ...prev,
        suggestions: { ...prev.suggestions, profileId: nextId },
      }));
    } else if (pickerTarget === "archivist") {
      updateSettings((prev) => ({
        ...prev,
        archivist: { ...prev.archivist, profileId: nextId },
      }));
    }
  };

  const setPickerModel = (nextModel: string) => {
    setTestState({ status: "idle" });
    if (pickerTarget === "suggestions") {
      updateSettings((prev) => ({
        ...prev,
        suggestions: {
          ...prev.suggestions,
          modelOverride: nextModel.trim() ? nextModel : null,
        },
      }));
    } else if (pickerTarget === "archivist") {
      updateSettings((prev) => ({
        ...prev,
        archivist: { ...prev.archivist, modelOverride: nextModel },
      }));
    }
  };

  const handleTestPicker = async () => {
    if (!pickerProfile || testState.status === "testing") return;
    setTestState({ status: "testing" });
    try {
      await updateSettingsImmediate(settings);
      if (!isTauriRuntime()) {
        setTestState({
          status: "success",
          message: "Соединение работает (веб-режим)",
        });
        return;
      }
      if (pickerTarget === "archivist") {
        const msg = await testArchivistConnection();
        setTestState({
          status: "success",
          message: msg || "Соединение работает",
        });
      } else {
        const models = await testConnection(
          pickerProfile.baseUrl,
          pickerProfile.apiKey
        );
        updateSettings((prev) => ({
          ...prev,
          connections: {
            ...prev.connections,
            profiles: prev.connections.profiles.map((p) =>
              p.id === pickerProfile.id ? { ...p, cachedModels: models } : p
            ),
          },
        }));
        setTestState({
          status: "success",
          message:
            models.length > 0
              ? `Соединение работает · моделей: ${models.length}`
              : "Соединение работает",
        });
      }
    } catch (err) {
      setTestState({
        status: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const triggerOptions: Array<{ id: ArchivistTriggerMode; label: string }> = [
    { id: "manual", label: "Вручную" },
    { id: "on_scene_close", label: "После сцены" },
    { id: "every_n_turns", label: "Каждые N" },
  ];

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
            Память и подсказки
          </h1>
        }
      />

      {/* Segmented tabs */}
      <div className="shrink-0 mx-4 mt-4 p-1 rounded-[16px] bg-elevated flex gap-1">
        <button
          type="button"
          aria-pressed={tab === "archivist"}
          onClick={() => setTab("archivist")}
          className={[
            "flex-1 h-11 rounded-[12px] text-[15px] font-medium transition-colors cursor-pointer",
            tab === "archivist"
              ? "bg-[var(--seg-pill-bg)] text-primary"
              : "bg-transparent text-muted",
          ].join(" ")}
        >
          Архивариус
        </button>
        <button
          type="button"
          aria-pressed={tab === "suggestions"}
          onClick={() => setTab("suggestions")}
          className={[
            "flex-1 h-11 rounded-[12px] text-[15px] font-medium transition-colors cursor-pointer",
            tab === "suggestions"
              ? "bg-[var(--seg-pill-bg)] text-primary"
              : "bg-transparent text-muted",
          ].join(" ")}
        >
          Подсказки
        </button>
      </div>

      {tab === "archivist" ? (
        <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[max(1.75rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-4">
          {/* Enable Archivist */}
          <div className="w-full min-w-0 p-4 rounded-[20px] bg-surface flex items-center gap-3 shrink-0">
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <span className="text-[16px] leading-[22px] font-semibold text-primary">
                Фоновый Архивариус
              </span>
              <span className="text-[13px] leading-[18px] text-muted">
                Извлекает NPC, локации, связи и итоги сцен из кампании
              </span>
            </div>
            <MobileSwitch
              ariaLabel="Фоновый Архивариус"
              checked={archivist.enabled}
              onChange={(checked) =>
                updateSettings((prev) => ({
                  ...prev,
                  archivist: { ...prev.archivist, enabled: checked },
                }))
              }
            />
          </div>

          {/* Archivist model accent card */}
          <button
            type="button"
            onClick={() => openPicker("archivist")}
            className="w-full min-w-0 p-4 rounded-[20px] border border-accent/40 bg-accent-surface text-primary text-left flex items-center gap-3 active:opacity-90 cursor-pointer shrink-0"
          >
            <span className="w-11 h-11 rounded-[14px] bg-accent-subtle text-accent flex items-center justify-center shrink-0">
              <CodexIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
            </span>
            <span className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span className="text-[16px] leading-[20px] font-semibold">
                Модель Архивариуса
              </span>
              <span className="text-[14px] leading-[20px] text-secondary truncate">
                {archModelName}
              </span>
              <span
                className={[
                  "flex items-center gap-1.5 text-[12px] mt-0.5 truncate",
                  archHasKey ? "text-emerald-600 dark:text-emerald-400" : "text-accent",
                ].join(" ")}
              >
                <span
                  className={[
                    "w-1.5 h-1.5 rounded-full shrink-0",
                    archHasKey ? "bg-emerald-500" : "bg-accent",
                  ].join(" ")}
                />
                <span className="truncate">
                  {archProfile?.name || "Профиль"} ·{" "}
                  {archHasKey ? "ключ задан" : "нет ключа"}
                </span>
              </span>
            </span>
            <span className="text-[14px] text-accent shrink-0">Сменить</span>
          </button>

          {/* Triggers & patches */}
          <section className="flex flex-col gap-2.5 shrink-0">
            <h2 className="px-1 text-[14px] leading-[20px] font-medium text-muted">
              Триггеры и патчи
            </h2>

            <div className="w-full min-w-0 rounded-[20px] bg-surface p-4 flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[16px] font-medium text-primary">
                  Режим запуска
                </span>
                <span className="text-[13px] leading-[18px] text-muted">
                  Когда обновлять Кодекс и состояние мира
                </span>
              </div>

              <div className="p-1 rounded-[12px] bg-[var(--inspector-input-bg)] flex gap-1">
                {triggerOptions.map((opt) => {
                  const active = archivist.triggerMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateSettings((prev) => ({
                          ...prev,
                          archivist: { ...prev.archivist, triggerMode: opt.id },
                        }))
                      }
                      className={[
                        "flex-1 h-[38px] rounded-[9px] text-[13px] transition-colors cursor-pointer",
                        active
                          ? "bg-[var(--seg-pill-bg)] text-primary font-medium"
                          : "bg-transparent text-muted",
                      ].join(" ")}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {archivist.triggerMode === "every_n_turns" && (
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[14px] text-secondary">
                    Интервал разбора
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Уменьшить интервал"
                      onClick={() =>
                        updateSettings((prev) => ({
                          ...prev,
                          archivist: {
                            ...prev.archivist,
                            everyNTurns: Math.max(
                              2,
                              prev.archivist.everyNTurns - 1
                            ),
                          },
                        }))
                      }
                      className="w-11 h-11 rounded-[12px] border border-hairline bg-elevated active:bg-[var(--inspector-surface-hover)] text-primary text-[18px] cursor-pointer"
                    >
                      −
                    </button>
                    <span className="min-w-[70px] text-center text-[15px] font-medium text-accent tabular-nums">
                      {archivist.everyNTurns} ходов
                    </span>
                    <button
                      type="button"
                      aria-label="Увеличить интервал"
                      onClick={() =>
                        updateSettings((prev) => ({
                          ...prev,
                          archivist: {
                            ...prev.archivist,
                            everyNTurns: Math.min(
                              20,
                              prev.archivist.everyNTurns + 1
                            ),
                          },
                        }))
                      }
                      className="w-11 h-11 rounded-[12px] border border-hairline bg-elevated active:bg-[var(--inspector-surface-hover)] text-primary text-[18px] cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="w-full min-w-0 rounded-[20px] bg-surface px-4 flex flex-col">
              <div className="min-h-[72px] py-3 border-b border-hairline flex items-center gap-3">
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <span className="text-[15px] font-medium text-primary">
                    Применять патчи сразу
                  </span>
                  <span className="text-[13px] leading-[18px] text-muted">
                    Без очереди на проверку («Память: +N»)
                  </span>
                </div>
                <MobileSwitch
                  ariaLabel="Применять патчи сразу"
                  checked={archivist.autoApply}
                  onChange={(checked) =>
                    updateSettings((prev) => ({
                      ...prev,
                      archivist: { ...prev.archivist, autoApply: checked },
                    }))
                  }
                />
              </div>

              <div className="min-h-[72px] py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <span className="text-[15px] font-medium text-primary">
                    Сводка при закрытии сцены
                  </span>
                  <span className="text-[13px] leading-[18px] text-muted">
                    Автоматически заполнять итог сцены
                  </span>
                </div>
                <MobileSwitch
                  ariaLabel="Сводка при закрытии сцены"
                  checked={archivist.autoSummarizeOnSceneClose}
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
              </div>
            </div>
          </section>
        </main>
      ) : (
        <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[max(1.75rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-4">
          <p className="px-1 text-[15px] leading-[22px] text-secondary">
            Модель и стиль для 3 быстрых вариантов ответа по кнопке «Подсказать
            ответ».
          </p>

          {/* Suggestions model accent card */}
          <button
            type="button"
            onClick={() => openPicker("suggestions")}
            className="w-full min-w-0 p-4 rounded-[20px] border border-accent/40 bg-accent-surface text-primary text-left flex items-center gap-3 active:opacity-90 cursor-pointer shrink-0"
          >
            <span className="w-11 h-11 rounded-[14px] bg-accent-subtle text-accent flex items-center justify-center shrink-0">
              <AiGenerateIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
            </span>
            <span className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span className="text-[16px] leading-[20px] font-semibold">
                Модель подсказок
              </span>
              <span className="text-[14px] leading-[20px] text-secondary truncate">
                {suggModelName}
              </span>
              <span
                className={[
                  "flex items-center gap-1.5 text-[12px] mt-0.5 truncate",
                  suggHasKey ? "text-emerald-600 dark:text-emerald-400" : "text-accent",
                ].join(" ")}
              >
                <span
                  className={[
                    "w-1.5 h-1.5 rounded-full shrink-0",
                    suggHasKey ? "bg-emerald-500" : "bg-accent",
                  ].join(" ")}
                />
                <span className="truncate">
                  {suggProfileLabel} ·{" "}
                  {suggHasKey ? "ключ задан" : "нет ключа"}
                </span>
              </span>
            </span>
            <span className="text-[14px] text-accent shrink-0">Сменить</span>
          </button>

          {/* Suggestions prompt card */}
          <section className="w-full min-w-0 rounded-[20px] bg-surface p-4 flex flex-col gap-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[16px] font-semibold text-primary">
                Промпт подсказок
              </span>
              <button
                type="button"
                onClick={() => setShowSuggPrompt((v) => !v)}
                className="py-1 text-[14px] font-medium text-accent cursor-pointer"
              >
                {showSuggPrompt ? "Скрыть" : "Показать"}
              </button>
            </div>

            {!showSuggPrompt ? (
              <p className="text-[14px] leading-[20px] text-muted line-clamp-2">
                {effectiveSuggPrompt}
              </p>
            ) : (
              <>
                <textarea
                  value={effectiveSuggPrompt}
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
                  rows={6}
                  className="w-full p-3 rounded-[12px] border border-hairline bg-[var(--inspector-input-bg)] text-[15px] leading-[1.5] text-primary focus:border-accent focus:outline-none resize-none"
                />
                <div className="flex items-center justify-between gap-2">
                  {isSuggestionsPromptCustom ? (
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
                      className="h-10 px-3.5 rounded-[20px] border border-hairline text-[13px] text-muted active:text-primary cursor-pointer"
                    >
                      Сбросить
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => setShowSuggPrompt(false)}
                    className="h-10 px-4.5 rounded-[20px] bg-accent active:opacity-90 text-on-accent text-[14px] font-semibold cursor-pointer"
                  >
                    Готово
                  </button>
                </div>
              </>
            )}
          </section>
        </main>
      )}

      {/* Profile + Model picker Bottom Sheet */}
      <MobileBottomSheet
        isOpen={Boolean(pickerTarget)}
        onClose={() => setPickerTarget(null)}
        ariaLabel="Выбор модели помощника"
        backPriority={92}
        zIndexClass="z-[60]"
      >
        <div className="px-4 pt-1 pb-2 flex flex-col gap-4 max-h-[75dvh] overflow-y-auto">
          <h2 className="text-[18px] leading-[24px] font-semibold text-primary">
            {pickerTarget === "suggestions"
              ? "Модель подсказок"
              : "Модель Архивариуса"}
          </h2>

          {/* Profile chips */}
          <div className="flex flex-col gap-2">
            <span className="text-[13px] text-muted">
              Профиль из подключений
            </span>
            <div className="flex gap-2 flex-wrap">
              {pickerTarget === "suggestions" && (
                <button
                  type="button"
                  onClick={() => setPickerProfileId(null)}
                  className={[
                    "h-10 px-3.5 rounded-[20px] border text-[14px] cursor-pointer",
                    pickerProfileId === null
                      ? "border-accent/40 bg-accent-surface text-accent font-medium"
                      : "border-hairline bg-surface text-primary",
                  ].join(" ")}
                >
                  Текущий чат
                </button>
              )}
              {profiles.map((prof) => {
                const active =
                  pickerProfileId === prof.id ||
                  (pickerTarget === "archivist" &&
                    pickerProfileId === null &&
                    prof.id === activeChatProfile?.id);
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => setPickerProfileId(prof.id)}
                    className={[
                      "h-10 px-3.5 rounded-[20px] border text-[14px] cursor-pointer max-w-full truncate",
                      active
                        ? "border-accent/40 bg-accent-surface text-accent font-medium"
                        : "border-hairline bg-surface text-primary",
                    ].join(" ")}
                  >
                    {prof.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* API key status row */}
          {pickerProfile && (
            <div className="px-3.5 py-2.5 rounded-[14px] bg-surface border border-hairline flex items-center justify-between gap-2">
              <span
                className={[
                  "flex items-center gap-2 text-[13px]",
                  pickerHasKey ? "text-emerald-600 dark:text-emerald-400" : "text-accent",
                ].join(" ")}
              >
                <span
                  className={[
                    "w-2 h-2 rounded-full shrink-0",
                    pickerHasKey ? "bg-emerald-500" : "bg-accent",
                  ].join(" ")}
                />
                {pickerHasKey ? "API-ключ задан" : "API-ключ не задан"}
              </span>
              {onEditConnection && (
                <button
                  type="button"
                  onClick={() => {
                    const id = pickerProfile.id;
                    setPickerTarget(null);
                    onEditConnection(id);
                  }}
                  className="text-[13px] font-medium text-accent cursor-pointer"
                >
                  Изменить
                </button>
              )}
            </div>
          )}

          {/* Model selection */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] text-muted">Модель</span>
              {pickerCachedModels.length > 0 && (
                <button
                  type="button"
                  onClick={() => setManualInput((v) => !v)}
                  className="text-[13px] text-accent cursor-pointer"
                >
                  {manualInput ? "Выбрать из списка" : "Ввести вручную"}
                </button>
              )}
            </div>

            {manualInput || pickerCachedModels.length === 0 ? (
              <input
                type="text"
                value={pickerModelOverride}
                placeholder={
                  pickerProfile?.modelId || "Оставьте пустым для модели профиля"
                }
                onChange={(e) => setPickerModel(e.target.value)}
                className="w-full h-12 px-3.5 rounded-[12px] border border-hairline bg-[var(--inspector-input-bg)] font-mono text-[14px] text-primary placeholder:text-muted/70 focus:border-accent focus:outline-none"
              />
            ) : (
              <div className="flex gap-2 flex-wrap max-h-[160px] overflow-y-auto">
                {pickerCachedModels.slice(0, 24).map((m) => {
                  const active = pickerEffectiveModel === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPickerModel(m.id)}
                      className={[
                        "h-10 px-3.5 rounded-[20px] border font-mono text-[13px] cursor-pointer max-w-full truncate",
                        active
                          ? "border-accent/40 bg-accent-surface text-accent"
                          : "border-hairline bg-surface text-primary",
                      ].join(" ")}
                    >
                      {m.id}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {testState.status === "success" && (
            <p
              role="status"
              className="text-[13px] text-center text-emerald-600 dark:text-emerald-400"
            >
              {testState.message}
            </p>
          )}
          {testState.status === "error" && (
            <p
              role="alert"
              className="text-[13px] text-center text-accent [overflow-wrap:anywhere]"
            >
              {testState.message}
            </p>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              disabled={testState.status === "testing"}
              onClick={() => void handleTestPicker()}
              className="flex-1 h-[52px] rounded-[26px] border border-hairline bg-elevated active:bg-[var(--inspector-surface-hover)] text-primary text-[15px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {testState.status === "testing" && (
                <LoaderIcon className="w-4 h-4 animate-spin" strokeWidth={2} />
              )}
              <span>Проверить</span>
            </button>
            <button
              type="button"
              onClick={() => setPickerTarget(null)}
              className="flex-1 h-[52px] rounded-[26px] bg-accent active:opacity-90 text-on-accent text-[16px] font-semibold cursor-pointer"
            >
              Готово
            </button>
          </div>
        </div>
      </MobileBottomSheet>
    </div>
  );
}