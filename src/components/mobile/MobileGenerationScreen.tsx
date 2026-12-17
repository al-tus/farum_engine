import { useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useSettings } from "../../context/SettingsContext";
import { GENERATION_PRESETS } from "../../lib/settingsStorage";
import { isTauriRuntime, testConnection } from "../../lib/tauriApi";
import type { GenerationPresetId, SamplerKey, SamplerParam } from "../../types";
import { MobileHeader } from "./MobileHeader";
import { MobileSlider } from "./MobileSlider";
import { MobileSwitch } from "./MobileSwitch";
import { MobileValuePillInput } from "./MobileValuePillInput";

interface MobileGenerationScreenProps {
  onBack: () => void;
}

const fmtInt = (n: number) =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");

const fmtDec = (n: number) => Number(n).toFixed(2).replace(".", ",");

/**
 * Screen 13: Стиль ответов (Generation / Sampling settings)
 */
export function MobileGenerationScreen({ onBack }: MobileGenerationScreenProps) {
  const { settings, updateSettings } = useSettings();
  const gen = settings.generation;

  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [openSamplers, setOpenSamplers] = useState(false);
  const [openPenalties, setOpenPenalties] = useState(false);

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const activeCaps = activeProfile?.cachedModels?.find(
    (m) => m.id === activeProfile.modelId
  );
  const supportedCount = activeCaps?.supportedParameters?.length ?? 0;
  const modelContext = activeCaps?.contextLength;

  const contextSliderMax = modelContext
    ? Math.max(4096, Math.min(modelContext, 1_048_576))
    : 262_144;
  const contextStep =
    contextSliderMax >= 500_000
      ? 8192
      : contextSliderMax >= 200_000
        ? 4096
        : 1024;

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

  const handleReset = () => {
    const target =
      gen.activePresetId === "custom" ? "balanced" : gen.activePresetId;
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

  const handleRefreshModelCaps = async () => {
    if (!activeProfile || refreshing) return;
    const trimmedUrl = activeProfile.baseUrl.trim().replace(/\/+$/, "");
    if (!trimmedUrl) {
      setRefreshError("Не задан Base URL профиля");
      return;
    }

    setRefreshing(true);
    setRefreshError(null);
    setRefreshStatus(null);
    try {
      if (isTauriRuntime()) {
        const models = await testConnection(trimmedUrl, activeProfile.apiKey);
        const matched = models.find((m) => m.id === activeProfile.modelId);
        updateSettings((prev) => ({
          ...prev,
          connections: {
            ...prev.connections,
            profiles: prev.connections.profiles.map((p) =>
              p.id === activeProfile.id ? { ...p, cachedModels: models } : p
            ),
          },
          generation:
            prev.generation.autoSyncContext && matched?.contextLength
              ? { ...prev.generation, contextLength: matched.contextLength }
              : prev.generation,
        }));
      }
      setRefreshStatus("Параметры обновлены");
      window.setTimeout(() => setRefreshStatus(null), 2400);
    } catch (err) {
      setRefreshError(
        err instanceof Error ? err.message : "Не удалось обновить параметры"
      );
    } finally {
      setRefreshing(false);
    }
  };

  const activeSamplersCount = [
    gen.top_p.enabled,
    gen.min_p.enabled,
    gen.top_k.enabled,
  ].filter(Boolean).length;

  const activePenaltiesCount = [
    gen.repetition_penalty.enabled,
    gen.frequency_penalty.enabled,
    gen.presence_penalty.enabled,
  ].filter(Boolean).length;

  const samplerDefs: Array<{
    key: SamplerKey;
    label: string;
    desc: string;
    min: number;
    max: number;
    step: number;
    fmt: (n: number) => string;
  }> = [
    {
      key: "top_p",
      label: "Top P",
      desc: "Порог совокупной вероятности токенов",
      min: 0,
      max: 1,
      step: 0.01,
      fmt: fmtDec,
    },
    {
      key: "min_p",
      label: "Min P",
      desc: "Отсечение маловероятных токенов (RP)",
      min: 0,
      max: 1,
      step: 0.01,
      fmt: fmtDec,
    },
    {
      key: "top_k",
      label: "Top K",
      desc: "Ограничение выборки до K лучших токенов",
      min: 0,
      max: 200,
      step: 1,
      fmt: fmtInt,
    },
  ];

  const penaltyDefs: Array<{
    key: SamplerKey;
    label: string;
    desc: string;
    min: number;
    max: number;
    step: number;
  }> = [
    {
      key: "repetition_penalty",
      label: "Repetition Penalty",
      desc: "Штраф за повторение уже встречавшихся токенов",
      min: 1,
      max: 2,
      step: 0.02,
    },
    {
      key: "frequency_penalty",
      label: "Frequency Penalty",
      desc: "Снижение вероятности частых слов",
      min: -2,
      max: 2,
      step: 0.05,
    },
    {
      key: "presence_penalty",
      label: "Presence Penalty",
      desc: "Поощрение новых тем и слов в ответе",
      min: -2,
      max: 2,
      step: 0.05,
    },
  ];

  return (
    <div className="w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-x-hidden bg-[#0A0A0A] text-[#F2F2F2]">
      <MobileHeader
        left={
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6" strokeWidth={1.8} />
          </button>
        }
        center={
          <h1 className="text-[20px] leading-[26px] font-semibold truncate">
            Стиль ответов
          </h1>
        }
        right={
          <button
            type="button"
            onClick={handleReset}
            className="h-12 px-3 text-[15px] font-medium text-[#F07A62] active:opacity-75 cursor-pointer shrink-0"
          >
            Сброс
          </button>
        }
      />

      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[max(1.75rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-5">
        {/* Active model & auto-context banner */}
        <section className="w-full min-w-0 rounded-[20px] border border-[#5A2A22] bg-[#1A100E] p-4 flex flex-col gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span className="text-[16px] leading-[22px] font-semibold text-[#F2F2F2] truncate">
                {activeProfile?.modelId.trim() ||
                  activeProfile?.name ||
                  "Модель не выбрана"}
              </span>
              <span
                className={[
                  "text-[13px] leading-[18px] truncate",
                  refreshError
                    ? "text-[#F07A62]"
                    : refreshStatus
                      ? "text-[#8FD6A0]"
                      : "text-[#9A9AA0]",
                ].join(" ")}
              >
                {refreshError
                  ? refreshError
                  : refreshStatus
                    ? refreshStatus
                    : supportedCount > 0
                      ? `Автоопределено (${supportedCount} параметров)`
                      : "Ручное управление параметрами"}
              </span>
            </div>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefreshModelCaps()}
              aria-label="Обновить параметры модели"
              className="w-11 h-11 shrink-0 rounded-[14px] border border-[#3A2420] bg-[#2A1512] active:opacity-85 text-[#F07A62] flex items-center justify-center cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={[
                  "w-5 h-5",
                  refreshing ? "animate-spin" : "",
                ].join(" ")}
                strokeWidth={1.8}
              />
            </button>
          </div>

          <div className="h-[1px] bg-[#2D1915]" />

          <div className="flex items-center justify-between gap-3">
            <span className="text-[15px] leading-[20px] text-[#F2F2F2]">
              Автоподстройка контекста
            </span>
            <MobileSwitch
              ariaLabel="Автоподстройка контекста"
              checked={Boolean(gen.autoSyncContext)}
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
          </div>
        </section>

        {/* Sampling presets horizontal chips */}
        <section className="flex flex-col gap-2.5 shrink-0">
          <h2 className="px-1 text-[14px] leading-[20px] font-medium text-[#9A9AA0]">
            Пресет сэмплирования
          </h2>
          <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {GENERATION_PRESETS.map((preset) => {
              const active = gen.activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={[
                    "shrink-0 h-11 px-4 rounded-[22px] border text-[14px] cursor-pointer transition-colors",
                    active
                      ? "border-[#5A2A22] bg-[#1E100E] text-[#F07A62] font-medium"
                      : "border-[#2A2A2A] bg-[#141414] text-[#F2F2F2]",
                  ].join(" ")}
                >
                  {preset.name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() =>
                updateSettings((prev) => ({
                  ...prev,
                  generation: { ...prev.generation, activePresetId: "custom" },
                }))
              }
              className={[
                "shrink-0 h-11 px-4 rounded-[22px] border text-[14px] cursor-pointer transition-colors",
                gen.activePresetId === "custom"
                  ? "border-[#5A2A22] bg-[#1E100E] text-[#F07A62] font-medium"
                  : "border-[#2A2A2A] bg-[#141414] text-[#F2F2F2]",
              ].join(" ")}
            >
              Custom
            </button>
          </div>
        </section>

        {/* Base parameters */}
        <section className="flex flex-col gap-2 shrink-0">
          <h2 className="px-1 text-[14px] leading-[20px] font-medium text-[#9A9AA0]">
            Базовые параметры
          </h2>

          <div className="w-full min-w-0 rounded-[20px] bg-[#141414] px-4 flex flex-col">
            {/* Context length */}
            <div className="py-3.5 border-b border-[#242424] flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[16px] font-medium text-[#F2F2F2]">
                  Длина контекста
                </span>
                <MobileValuePillInput
                  value={gen.contextLength}
                  displayValue={fmtInt(gen.contextLength)}
                  min={2048}
                  max={2_000_000}
                  onChange={(v) =>
                    updateSettings((prev) => ({
                      ...prev,
                      generation: {
                        ...prev.generation,
                        activePresetId: "custom",
                        contextLength: Math.round(v),
                      },
                    }))
                  }
                />
              </div>
              <span className="text-[13px] leading-[18px] text-[#9A9AA0]">
                Локальный лимит истории в токенах
              </span>
              <MobileSlider
                ariaLabel="Длина контекста"
                min={2048}
                max={contextSliderMax}
                step={contextStep}
                value={Math.min(gen.contextLength, contextSliderMax)}
                onChange={(v) =>
                  updateSettings((prev) => ({
                    ...prev,
                    generation: {
                      ...prev.generation,
                      activePresetId: "custom",
                      contextLength: Math.round(v),
                    },
                  }))
                }
              />
            </div>

            {/* Max tokens */}
            <div className="py-3.5 border-b border-[#242424] flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[16px] font-medium text-[#F2F2F2] flex-1 min-w-0 truncate">
                  Длина ответа
                </span>
                <MobileValuePillInput
                  value={gen.max_tokens.value}
                  displayValue={
                    gen.max_tokens.enabled
                      ? fmtInt(gen.max_tokens.value)
                      : "Без лимита"
                  }
                  min={128}
                  max={131_072}
                  disabled={!gen.max_tokens.enabled}
                  onChange={(v) =>
                    updateSampler("max_tokens", { value: Math.round(v) })
                  }
                />
                <MobileSwitch
                  ariaLabel="Ограничение длины ответа"
                  checked={gen.max_tokens.enabled}
                  onChange={(enabled) => updateSampler("max_tokens", { enabled })}
                />
              </div>
              <span className="text-[13px] leading-[18px] text-[#9A9AA0]">
                Максимум токенов в одном ответе
              </span>
              {gen.max_tokens.enabled && (
                <MobileSlider
                  ariaLabel="Длина ответа"
                  min={128}
                  max={32_768}
                  step={128}
                  value={Math.min(gen.max_tokens.value, 32_768)}
                  onChange={(v) =>
                    updateSampler("max_tokens", { value: Math.round(v) })
                  }
                />
              )}
            </div>

            {/* Temperature */}
            <div className="py-3.5 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[16px] font-medium text-[#F2F2F2] flex-1 min-w-0 truncate">
                  Температура
                </span>
                <MobileValuePillInput
                  value={gen.temperature.value}
                  displayValue={
                    gen.temperature.enabled
                      ? fmtDec(gen.temperature.value)
                      : "Не отправляется"
                  }
                  min={0}
                  max={2}
                  disabled={!gen.temperature.enabled}
                  onChange={(v) =>
                    updateSampler("temperature", {
                      value: Number(v.toFixed(2)),
                    })
                  }
                />
                <MobileSwitch
                  ariaLabel="Отправлять температуру"
                  checked={gen.temperature.enabled}
                  onChange={(enabled) =>
                    updateSampler("temperature", { enabled })
                  }
                />
              </div>
              <span className="text-[13px] leading-[18px] text-[#9A9AA0]">
                Случайность и вариативность выбора слов
              </span>
              {gen.temperature.enabled && (
                <>
                  <MobileSlider
                    ariaLabel="Температура"
                    min={0}
                    max={2}
                    step={0.05}
                    value={gen.temperature.value}
                    onChange={(v) =>
                      updateSampler("temperature", {
                        value: Number(v.toFixed(2)),
                      })
                    }
                  />
                  <div className="flex justify-between text-[12px] text-[#9A9AA0] -mt-1">
                    <span>Точнее</span>
                    <span>Смелее</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Samplers (RP) accordion */}
        <section className="w-full min-w-0 rounded-[20px] bg-[#141414] flex flex-col overflow-hidden shrink-0">
          <button
            type="button"
            aria-expanded={openSamplers}
            onClick={() => setOpenSamplers((v) => !v)}
            className="min-h-[68px] px-4 py-3 text-left text-[#F2F2F2] flex items-center justify-between gap-3 cursor-pointer"
          >
            <span className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span className="text-[16px] font-semibold">Сэмплеры (RP)</span>
              <span className="text-[13px] text-[#9A9AA0]">
                Top P, Min P, Top K · {activeSamplersCount} из 3
              </span>
            </span>
            <span className="text-[13px] font-medium text-[#F07A62] shrink-0">
              {openSamplers ? "Скрыть" : "Показать"}
            </span>
          </button>

          {openSamplers && (
            <div className="px-4 pb-2 border-t border-[#242424] flex flex-col">
              {samplerDefs.map((item, idx) => {
                const param = gen[item.key];
                return (
                  <div
                    key={item.key}
                    className={[
                      "py-3.5 flex flex-col gap-1",
                      idx < samplerDefs.length - 1
                        ? "border-b border-[#242424]"
                        : "",
                    ].join(" ")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-medium text-[#F2F2F2] flex-1 min-w-0 truncate">
                        {item.label}
                      </span>
                      <MobileValuePillInput
                        value={param.value}
                        displayValue={
                          param.enabled
                            ? item.fmt(param.value)
                            : "Не отправляется"
                        }
                        min={item.min}
                        max={item.max}
                        disabled={!param.enabled}
                        onChange={(v) =>
                          updateSampler(item.key, {
                            value:
                              item.step >= 1
                                ? Math.round(v)
                                : Number(v.toFixed(2)),
                          })
                        }
                      />
                      <MobileSwitch
                        ariaLabel={item.label}
                        checked={param.enabled}
                        onChange={(enabled) =>
                          updateSampler(item.key, { enabled })
                        }
                      />
                    </div>
                    <span className="text-[13px] leading-[18px] text-[#9A9AA0]">
                      {item.desc}
                    </span>
                    {param.enabled && (
                      <MobileSlider
                        ariaLabel={item.label}
                        min={item.min}
                        max={item.max}
                        step={item.step}
                        value={param.value}
                        onChange={(v) =>
                          updateSampler(item.key, {
                            value:
                              item.step >= 1
                                ? Math.round(v)
                                : Number(v.toFixed(2)),
                          })
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Penalties accordion */}
        <section className="w-full min-w-0 rounded-[20px] bg-[#141414] flex flex-col overflow-hidden shrink-0">
          <button
            type="button"
            aria-expanded={openPenalties}
            onClick={() => setOpenPenalties((v) => !v)}
            className="min-h-[68px] px-4 py-3 text-left text-[#F2F2F2] flex items-center justify-between gap-3 cursor-pointer"
          >
            <span className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span className="text-[16px] font-semibold">
                Штрафы за повторы
              </span>
              <span className="text-[13px] text-[#9A9AA0]">
                Repetition, Frequency, Presence · {activePenaltiesCount} из 3
              </span>
            </span>
            <span className="text-[13px] font-medium text-[#F07A62] shrink-0">
              {openPenalties ? "Скрыть" : "Показать"}
            </span>
          </button>

          {openPenalties && (
            <div className="px-4 pb-2 border-t border-[#242424] flex flex-col">
              {penaltyDefs.map((item, idx) => {
                const param = gen[item.key];
                return (
                  <div
                    key={item.key}
                    className={[
                      "py-3.5 flex flex-col gap-1",
                      idx < penaltyDefs.length - 1
                        ? "border-b border-[#242424]"
                        : "",
                    ].join(" ")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-medium text-[#F2F2F2] flex-1 min-w-0 truncate">
                        {item.label}
                      </span>
                      <MobileValuePillInput
                        value={param.value}
                        displayValue={
                          param.enabled
                            ? fmtDec(param.value)
                            : "Не отправляется"
                        }
                        min={item.min}
                        max={item.max}
                        disabled={!param.enabled}
                        onChange={(v) =>
                          updateSampler(item.key, {
                            value: Number(v.toFixed(2)),
                          })
                        }
                      />
                      <MobileSwitch
                        ariaLabel={item.label}
                        checked={param.enabled}
                        onChange={(enabled) =>
                          updateSampler(item.key, { enabled })
                        }
                      />
                    </div>
                    <span className="text-[13px] leading-[18px] text-[#9A9AA0]">
                      {item.desc}
                    </span>
                    {param.enabled && (
                      <MobileSlider
                        ariaLabel={item.label}
                        min={item.min}
                        max={item.max}
                        step={item.step}
                        value={param.value}
                        onChange={(v) =>
                          updateSampler(item.key, {
                            value: Number(v.toFixed(2)),
                          })
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
