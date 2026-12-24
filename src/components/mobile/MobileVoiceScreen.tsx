import { useCallback, useEffect, useState } from "react";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  CheckIcon,
  LoaderIcon,
  PlayIcon,
  RefreshIcon,
  StopIcon,
  VoiceIcon,
} from "../ui/Icons";
import { useSettings } from "../../context/SettingsContext";
import { useTts } from "../../context/TtsContext";
import { formatBytes } from "../../lib/format";
import { isAndroidPlatform } from "../../lib/platform";
import {
  isTauriRuntime,
  ttsClearCache,
  ttsGetCacheStats,
  type TtsCacheStats,
} from "../../lib/tauriApi";
import type { TtsAudioFormat, TtsVoiceOption } from "../../types";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { MobileHeader } from "./MobileHeader";
import { MobileSlider } from "./MobileSlider";
import { MobileSwitch } from "./MobileSwitch";

interface MobileVoiceScreenProps {
  onBack: () => void;
}

const DEFAULT_PREVIEW_SAMPLE =
  "*Дождь стучит по стеклу маяка.* — Вы опоздали на последний паром.";

function isLoopbackUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes("://localhost") ||
    lower.includes("://127.0.0.1") ||
    lower.includes("://[::1]")
  );
}

/**
 * Screen 15: Озвучка (Voice / TTS)
 */
export function MobileVoiceScreen({ onBack }: MobileVoiceScreenProps) {
  const { settings, updateSettings } = useSettings();
  const { status, activeMessageId, error, listVoices, speakPreview, stop, clearError } =
    useTts();
  const tts = settings.tts;

  const [voices, setVoices] = useState<TtsVoiceOption[]>([]);
  const [loadingVoices, setLoadingVoices] = useState(false);
  const [voiceSheetOpen, setVoiceSheetOpen] = useState(false);
  const [sampleText, setSampleText] = useState(DEFAULT_PREVIEW_SAMPLE);
  const [cacheStats, setCacheStats] = useState<TtsCacheStats | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  const isPreviewActive =
    activeMessageId === "__tts_preview__" && status !== "idle";
  const isPreviewLoading = isPreviewActive && status === "loading";

  const refreshVoices = useCallback(async () => {
    setLoadingVoices(true);
    try {
      const result = await listVoices();
      setVoices(result);
    } finally {
      setLoadingVoices(false);
    }
  }, [listVoices]);

  useEffect(() => {
    void refreshVoices();
  }, [refreshVoices, tts.provider]);

  const loadCacheStats = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const stats = await ttsGetCacheStats();
      setCacheStats(stats);
    } catch {
      // ignore stats error
    }
  }, []);

  useEffect(() => {
    void loadCacheStats();
  }, [loadCacheStats, status]);

  const handleClearCache = async () => {
    if (!isTauriRuntime() || clearingCache) return;
    setClearingCache(true);
    try {
      const next = await ttsClearCache();
      setCacheStats(next);
    } finally {
      setClearingCache(false);
    }
  };

  const selectedVoice = tts.systemVoiceId
    ? voices.find((v) => v.id === tts.systemVoiceId) ?? null
    : null;

  const selectedVoiceTitle = selectedVoice
    ? selectedVoice.name
    : tts.systemVoiceId
      ? tts.systemVoiceId
      : "Авто (голос системы)";
  const selectedVoiceMeta = selectedVoice
    ? [
        selectedVoice.local === false ? "Онлайн" : "Офлайн",
        selectedVoice.lang ? selectedVoice.lang : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "Автоматический подбор русского голоса";

  const showAndroidLoopbackHint =
    isAndroidPlatform() &&
    tts.provider === "openai_compatible" &&
    isLoopbackUrl(tts.baseUrl);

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
            Озвучка
          </h1>
        }
      />

      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[max(1.75rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-5">
        {/* Enable TTS button in chat */}
        <div className="w-full min-w-0 p-4 rounded-[20px] bg-surface flex items-center gap-3 shrink-0">
          <div className="flex-1 min-w-0 flex flex-col gap-1">
            <span className="text-[16px] leading-[22px] font-semibold text-primary">
              Кнопка озвучки в чате
            </span>
            <span className="text-[13px] leading-[18px] text-muted">
              Показывать воспроизведение под сообщениями
            </span>
          </div>
          <MobileSwitch
            ariaLabel="Кнопка озвучки в чате"
            checked={tts.enabled}
            onChange={(enabled) =>
              updateSettings((prev) => ({
                ...prev,
                tts: { ...prev.tts, enabled },
              }))
            }
          />
        </div>

        {/* Engine & voice */}
        <section className="flex flex-col gap-2.5 shrink-0">
          <h2 className="px-1 text-[14px] leading-[20px] font-medium text-muted">
            Движок и голос
          </h2>

          <div className="p-1 rounded-[16px] bg-elevated flex gap-1">
            <button
              type="button"
              aria-pressed={tts.provider === "system"}
              onClick={() =>
                updateSettings((prev) => ({
                  ...prev,
                  tts: { ...prev.tts, provider: "system" },
                }))
              }
              className={[
                "flex-1 h-[42px] rounded-[12px] text-[14px] font-medium transition-colors cursor-pointer",
                tts.provider === "system"
                  ? "bg-[var(--seg-pill-bg)] text-primary"
                  : "bg-transparent text-muted",
              ].join(" ")}
            >
              Системный
            </button>
            <button
              type="button"
              aria-pressed={tts.provider === "openai_compatible"}
              onClick={() =>
                updateSettings((prev) => ({
                  ...prev,
                  tts: { ...prev.tts, provider: "openai_compatible" },
                }))
              }
              className={[
                "flex-1 h-[42px] rounded-[12px] text-[14px] font-medium transition-colors cursor-pointer",
                tts.provider === "openai_compatible"
                  ? "bg-[var(--seg-pill-bg)] text-primary"
                  : "bg-transparent text-muted",
              ].join(" ")}
            >
              OpenAI API
            </button>
          </div>

          {tts.provider === "system" ? (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setVoiceSheetOpen(true);
                  if (voices.length === 0) void refreshVoices();
                }}
                className="w-full min-w-0 p-4 rounded-[20px] border border-accent/40 bg-accent-surface text-primary text-left flex items-center gap-3 active:opacity-90 cursor-pointer"
              >
                <span className="w-11 h-11 rounded-[14px] bg-accent-subtle text-accent flex items-center justify-center shrink-0">
                  <VoiceIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <span className="text-[15px] leading-[20px] font-semibold truncate">
                    {selectedVoiceTitle}
                  </span>
                  <span className="text-[13px] leading-[18px] text-secondary truncate">
                    {selectedVoiceMeta}
                  </span>
                </span>
                <span className="text-[14px] text-accent shrink-0">
                  Сменить
                </span>
              </button>
              <p className="px-1 text-[13px] leading-[18px] text-muted">
                {isAndroidPlatform()
                  ? "Используются голоса Android (Google TTS, RHVoice). Работает бесплатно и без API-ключей."
                  : "Используются системные голоса устройства. Работает бесплатно и без API-ключей."}
              </p>
            </div>
          ) : (
            <div className="w-full min-w-0 rounded-[20px] bg-surface p-4 flex flex-col gap-3">
              <p className="text-[13px] leading-[18px] text-muted">
                Подходит для OpenAI, Kokoro, AllTalk/XTTS, Silero и Piper.
              </p>

              <label className="flex flex-col gap-1.5 text-[13px] text-muted min-w-0">
                Base URL (эндпоинт /audio/speech)
                <input
                  type="url"
                  value={tts.baseUrl}
                  placeholder="http://192.168.1.10:8880/v1"
                  onChange={(e) =>
                    updateSettings((prev) => ({
                      ...prev,
                      tts: { ...prev.tts, baseUrl: e.target.value },
                    }))
                  }
                  className="w-full min-w-0 h-12 px-3.5 rounded-[12px] border border-hairline bg-[var(--inspector-input-bg)] font-mono text-[13px] text-primary focus:border-accent focus:outline-none"
                />
              </label>

              {showAndroidLoopbackHint && (
                <p className="text-[12.5px] leading-[18px] text-accent">
                  На смартфоне `localhost` указывает на сам телефон. Для
                  локального сервера на ПК укажите его Wi-Fi IP (например,
                  `http://192.168.1.10:8880/v1`).
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1.5 text-[13px] text-muted min-w-0">
                  Модель
                  <input
                    type="text"
                    value={tts.model}
                    placeholder="kokoro / tts-1"
                    onChange={(e) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tts: { ...prev.tts, model: e.target.value },
                      }))
                    }
                    className="w-full min-w-0 h-12 px-3.5 rounded-[12px] border border-hairline bg-[var(--inspector-input-bg)] font-mono text-[14px] text-primary focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-[13px] text-muted min-w-0">
                  Голос (Voice ID)
                  <input
                    type="text"
                    value={tts.voice}
                    placeholder="baya / alloy"
                    onChange={(e) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tts: { ...prev.tts, voice: e.target.value },
                      }))
                    }
                    className="w-full min-w-0 h-12 px-3.5 rounded-[12px] border border-hairline bg-[var(--inspector-input-bg)] font-mono text-[14px] text-primary focus:border-accent focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] text-muted">Формат аудио</span>
                <div className="p-1 rounded-[12px] bg-[var(--inspector-input-bg)] flex gap-1">
                  {(["mp3", "opus", "wav"] as TtsAudioFormat[]).map((fmt) => {
                    const active = tts.format === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() =>
                          updateSettings((prev) => ({
                            ...prev,
                            tts: { ...prev.tts, format: fmt },
                          }))
                        }
                        className={[
                          "flex-1 h-9 rounded-[9px] text-[13px] uppercase cursor-pointer",
                          active
                            ? "bg-[var(--seg-pill-bg)] text-primary font-medium"
                            : "bg-transparent text-muted",
                        ].join(" ")}
                      >
                        {fmt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex flex-col gap-1.5 text-[13px] text-muted min-w-0">
                API-ключ (если требуется)
                <input
                  type="password"
                  placeholder="Опционально"
                  value={tts.apiKey}
                  onChange={(e) =>
                    updateSettings((prev) => ({
                      ...prev,
                      tts: { ...prev.tts, apiKey: e.target.value },
                    }))
                  }
                  className="w-full min-w-0 h-12 px-3.5 rounded-[12px] border border-hairline bg-[var(--inspector-input-bg)] text-[15px] text-primary placeholder:text-muted/70 focus:border-accent focus:outline-none"
                />
              </label>
            </div>
          )}
        </section>

        {/* Playback & RP filter */}
        <section className="flex flex-col gap-2.5 shrink-0">
          <h2 className="px-1 text-[14px] leading-[20px] font-medium text-muted">
            Воспроизведение и RP-фильтр
          </h2>

          <div className="w-full min-w-0 rounded-[20px] bg-surface px-4 flex flex-col">
            <div className="py-3.5 border-b border-hairline flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[16px] font-medium text-primary">
                  Скорость речи
                </span>
                <span className="px-2.5 py-0.5 rounded-[10px] bg-accent-subtle text-accent text-[14px] font-medium tabular-nums">
                  {tts.speed.toFixed(2).replace(".", ",")}×
                </span>
              </div>
              <MobileSlider
                ariaLabel="Скорость речи"
                min={0.75}
                max={1.5}
                step={0.05}
                value={tts.speed}
                onChange={(raw) =>
                  updateSettings((prev) => ({
                    ...prev,
                    tts: { ...prev.tts, speed: Number(raw.toFixed(2)) },
                  }))
                }
              />
            </div>

            <div className="py-3.5 border-b border-hairline flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[16px] font-medium text-primary">
                  Громкость
                </span>
                <span className="px-2.5 py-0.5 rounded-[10px] bg-accent-subtle text-accent text-[14px] font-medium tabular-nums">
                  {Math.round(tts.volume)}%
                </span>
              </div>
              <MobileSlider
                ariaLabel="Громкость озвучки"
                min={0}
                max={100}
                step={5}
                value={tts.volume}
                onChange={(raw) =>
                  updateSettings((prev) => ({
                    ...prev,
                    tts: { ...prev.tts, volume: Math.round(raw) },
                  }))
                }
              />
            </div>

            <div className="py-3.5 flex flex-col gap-2.5">
              <span className="text-[16px] font-medium text-primary">
                Что озвучивать
              </span>
              <div className="p-1 rounded-[12px] bg-[var(--inspector-input-bg)] flex gap-1">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings((prev) => ({
                      ...prev,
                      tts: { ...prev.tts, filterMode: "all" },
                    }))
                  }
                  className={[
                    "flex-1 h-[38px] rounded-[9px] text-[14px] cursor-pointer",
                    tts.filterMode === "all"
                      ? "bg-[var(--seg-pill-bg)] text-primary font-medium"
                      : "bg-transparent text-muted",
                  ].join(" ")}
                >
                  Всё сообщение
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings((prev) => ({
                      ...prev,
                      tts: { ...prev.tts, filterMode: "dialogue_only" },
                    }))
                  }
                  className={[
                    "flex-1 h-[38px] rounded-[9px] text-[14px] cursor-pointer",
                    tts.filterMode === "dialogue_only"
                      ? "bg-[var(--seg-pill-bg)] text-primary font-medium"
                      : "bg-transparent text-muted",
                  ].join(" ")}
                >
                  Только реплики
                </button>
              </div>
              <span className="text-[13px] leading-[18px] text-muted">
                {tts.filterMode === "all"
                  ? "Читает нарратив и прямую речь без символов разметки."
                  : "Пропускает описания в *курсиве* и озвучивает только реплики."}
              </span>
            </div>
          </div>
        </section>

        {/* Preview & HTTP cache */}
        <section className="flex flex-col gap-2.5 shrink-0">
          <h2 className="px-1 text-[14px] leading-[20px] font-medium text-muted">
            Проверка и кеш
          </h2>

          <div className="w-full min-w-0 rounded-[20px] bg-surface p-4 flex flex-col gap-3">
            <textarea
              aria-label="Тестовая фраза"
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              rows={2}
              className="w-full px-3.5 py-3 rounded-[14px] border border-hairline bg-[var(--inspector-input-bg)] text-[15px] leading-[1.45] text-primary resize-none focus:border-accent focus:outline-none"
            />

            <button
              type="button"
              onClick={() => {
                if (isPreviewActive) {
                  stop();
                } else {
                  clearError();
                  void speakPreview(sampleText.trim() || DEFAULT_PREVIEW_SAMPLE);
                }
              }}
              className={[
                "w-full h-[52px] rounded-[26px] text-[16px] font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer",
                isPreviewActive
                  ? "bg-accent-subtle text-accent"
                  : "bg-accent active:opacity-90 text-on-accent",
              ].join(" ")}
            >
              {isPreviewLoading ? (
                <>
                  <LoaderIcon className="w-[18px] h-[18px] animate-spin" strokeWidth={2} />
                  <span>Синтез…</span>
                </>
              ) : isPreviewActive ? (
                <>
                  <StopIcon className="w-4 h-4 fill-current" strokeWidth={2} />
                  <span>Остановить</span>
                </>
              ) : (
                <>
                  <PlayIcon className="w-[18px] h-[18px] fill-current" strokeWidth={2} />
                  <span>Проверить голос</span>
                </>
              )}
            </button>

            {error && (
              <div className="rounded-[12px] border border-accent/40 bg-accent-surface px-3 py-2 flex items-start gap-2 text-[13px] text-accent">
                <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.8} />
                <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">
                  {error}
                </span>
              </div>
            )}
          </div>

          {isTauriRuntime() && (
            <div className="w-full min-w-0 rounded-[20px] bg-surface px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex flex-col gap-0.5">
                <span className="text-[15px] font-medium text-primary">
                  Кеш HTTP-озвучки
                </span>
                <span className="text-[13px] text-muted tabular-nums">
                  {cacheStats
                    ? `${formatBytes(cacheStats.totalBytes)} · ${cacheStats.fileCount} ф.`
                    : "0 B · 0 ф."}
                </span>
              </div>
              <button
                type="button"
                disabled={
                  clearingCache || !cacheStats || cacheStats.fileCount === 0
                }
                onClick={() => void handleClearCache()}
                className="h-10 px-3.5 rounded-[20px] border border-hairline bg-transparent active:bg-[var(--inspector-surface-hover)] text-[14px] font-medium text-accent disabled:text-muted/50 disabled:cursor-default cursor-pointer shrink-0"
              >
                {clearingCache ? "Очистка…" : "Очистить"}
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Device Voices Bottom Sheet */}
      <MobileBottomSheet
        isOpen={voiceSheetOpen}
        onClose={() => setVoiceSheetOpen(false)}
        ariaLabel="Голос устройства"
        backPriority={92}
        zIndexClass="z-[60]"
      >
        <div className="px-4 pt-1 pb-2 flex flex-col gap-3 max-h-[72dvh]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] leading-[24px] font-semibold text-primary">
              Голос устройства
            </h2>
            <button
              type="button"
              disabled={loadingVoices}
              onClick={() => void refreshVoices()}
              aria-label="Обновить список голосов"
              className="w-11 h-11 rounded-[12px] border border-hairline bg-elevated active:bg-[var(--inspector-surface-hover)] text-accent flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <RefreshIcon
                className={[
                  "w-[18px] h-[18px]",
                  loadingVoices ? "animate-spin" : "",
                ].join(" ")}
                strokeWidth={1.8}
              />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2">
            {/* Auto option */}
            <button
              type="button"
              onClick={() => {
                updateSettings((prev) => ({
                  ...prev,
                  tts: { ...prev.tts, systemVoiceId: null },
                }));
                setVoiceSheetOpen(false);
              }}
              className={[
                "w-full min-w-0 px-3.5 py-3 rounded-[16px] border text-left flex items-center justify-between gap-3 cursor-pointer",
                !tts.systemVoiceId
                  ? "border-accent bg-accent-surface"
                  : "border-hairline bg-surface active:bg-[var(--inspector-surface-hover)]",
              ].join(" ")}
            >
              <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                <span className="text-[15px] font-semibold text-primary truncate">
                  Авто (голос системы)
                </span>
                <span className="text-[13px] text-muted truncate">
                  Автоматический подбор русского голоса
                </span>
              </span>
              {!tts.systemVoiceId && (
                <CheckIcon
                  className="w-5 h-5 text-accent shrink-0"
                  strokeWidth={2.2}
                />
              )}
            </button>

            {voices.map((v) => {
              const active = tts.systemVoiceId === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    updateSettings((prev) => ({
                      ...prev,
                      tts: { ...prev.tts, systemVoiceId: v.id },
                    }));
                    setVoiceSheetOpen(false);
                  }}
                  className={[
                    "w-full min-w-0 px-3.5 py-3 rounded-[16px] border text-left flex items-center justify-between gap-3 cursor-pointer",
                    active
                      ? "border-accent bg-accent-surface"
                      : "border-hairline bg-surface active:bg-[var(--inspector-surface-hover)]",
                  ].join(" ")}
                >
                  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="text-[15px] font-medium text-primary truncate">
                      {v.name}
                    </span>
                    {v.lang && (
                      <span className="text-[13px] text-muted truncate">
                        {v.local === false ? "Онлайн" : "Офлайн"} · {v.lang}
                      </span>
                    )}
                  </span>
                  {active && (
                    <CheckIcon
                      className="w-5 h-5 text-accent shrink-0"
                      strokeWidth={2.2}
                    />
                  )}
                </button>
              );
            })}

            {!loadingVoices && voices.length === 0 && (
              <p className="py-4 text-center text-[13px] text-muted">
                Дополнительные голоса не обнаружены — будет использован голос по
                умолчанию.
              </p>
            )}
          </div>
        </div>
      </MobileBottomSheet>
    </div>
  );
}