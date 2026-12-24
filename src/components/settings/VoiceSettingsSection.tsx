import { useCallback, useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useSettings } from "../../context/SettingsContext";
import { useTts } from "../../context/TtsContext";
import { formatBytes } from "../../lib/format";
import { isAndroidPlatform } from "../../lib/platform";
import {
  isTauriRuntime,
  ttsClearCache,
  ttsGetCacheStats,
  ttsGetLocalServerStatus,
  ttsStartLocalServer,
  ttsStopLocalServer,
  type TtsCacheStats,
  type TtsLocalServerStatus,
} from "../../lib/tauriApi";
import type {
  TtsAudioFormat,
  TtsFilterMode,
  TtsProvider,
  TtsVoiceOption,
} from "../../types";
import {
  AlertCircleIcon,
  DeleteIcon,
  FolderOpenIcon,
  LoaderIcon,
  PlayIcon,
  PowerIcon,
  RefreshIcon,
  SecretInput,
  SegmentedControl,
  SliderField,
  StopIcon,
  TextInput,
  Toggle,
  VoiceIcon,
} from "../ui";
import { SettingGroup, SettingRow } from "./SettingRow";

const DEFAULT_PREVIEW_SAMPLE =
  "*Дождь стучит по стеклу маяка.* — Вы опоздали на последний паром. Проходите, пока не остыл чай.";

export function VoiceSettingsSection() {
  const { settings, updateSettings } = useSettings();
  const {
    status,
    activeMessageId,
    error: ttsError,
    listVoices,
    speakPreview,
    stop,
    clearError,
  } = useTts();
  const tts = settings.tts;

  const [activeTab, setActiveTab] = useState<"playback" | "engine">("playback");
  const [sampleText, setSampleText] = useState(DEFAULT_PREVIEW_SAMPLE);
  const [cacheStats, setCacheStats] = useState<TtsCacheStats | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  const [voices, setVoices] = useState<TtsVoiceOption[]>([]);
  const [loadingVoices, setLoadingVoices] = useState(false);

  const isDesktopTauri = isTauriRuntime() && !isAndroidPlatform();
  const [serverStatus, setServerStatus] = useState<TtsLocalServerStatus | null>(
    null
  );
  const [serverActionBusy, setServerActionBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const wasReachableRef = useRef(false);

  const isPreviewActive =
    activeMessageId === "__tts_preview__" && status !== "idle";
  const isPreviewLoading = isPreviewActive && status === "loading";

  const loadCacheStats = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const stats = await ttsGetCacheStats();
      setCacheStats(stats);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadCacheStats();
  }, [loadCacheStats, status]);

  const handleClearCache = async () => {
    if (!isTauriRuntime() || clearingCache) return;
    setClearingCache(true);
    try {
      await ttsClearCache();
      await loadCacheStats();
    } finally {
      setClearingCache(false);
    }
  };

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
  }, [refreshVoices, tts.provider, tts.baseUrl]);

  const refreshServerStatus = useCallback(async () => {
    if (!isDesktopTauri || tts.provider !== "openai_compatible") return;
    try {
      const st = await ttsGetLocalServerStatus(tts.baseUrl);
      setServerStatus(st);
      if (st.reachable && !wasReachableRef.current) {
        wasReachableRef.current = true;
        void refreshVoices();
      } else if (!st.reachable) {
        wasReachableRef.current = false;
      }
    } catch {
      // ignore
    }
  }, [isDesktopTauri, tts.provider, tts.baseUrl, refreshVoices]);

  useEffect(() => {
    if (!isDesktopTauri || tts.provider !== "openai_compatible") return;
    void refreshServerStatus();
  }, [isDesktopTauri, tts.provider, tts.baseUrl, refreshServerStatus]);

  useEffect(() => {
    if (
      !isDesktopTauri ||
      tts.provider !== "openai_compatible" ||
      !serverStatus?.running ||
      serverStatus.reachable
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      void refreshServerStatus();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [isDesktopTauri, tts.provider, serverStatus, refreshServerStatus]);

  const handleBrowseLaunchScript = async () => {
    if (!isDesktopTauri) return;
    try {
      const selected = await open({
        multiple: false,
        title: "Выберите скрипт запуска TTS-сервера (например, start.bat)",
        filters: [
          {
            name: "Скрипт или программа запуска",
            extensions: ["bat", "cmd", "exe", "ps1", "sh"],
          },
        ],
      });
      if (typeof selected === "string" && selected.trim()) {
        setServerError(null);
        updateSettings((prev) => ({
          ...prev,
          tts: { ...prev.tts, localServerCommand: selected.trim() },
        }));
      }
    } catch {
      // cancelled
    }
  };

  const handleStartLocalServer = async () => {
    if (!isDesktopTauri || serverActionBusy) return;
    setServerActionBusy(true);
    setServerError(null);
    try {
      const st = await ttsStartLocalServer(tts.localServerCommand, tts.baseUrl);
      setServerStatus(st);
      if (st.reachable) {
        wasReachableRef.current = true;
        void refreshVoices();
      }
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Не удалось запустить TTS-сервер."
      );
    } finally {
      setServerActionBusy(false);
    }
  };

  const handleStopLocalServer = async () => {
    if (!isDesktopTauri || serverActionBusy) return;
    setServerActionBusy(true);
    setServerError(null);
    try {
      const st = await ttsStopLocalServer();
      wasReachableRef.current = false;
      setServerStatus(st);
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Не удалось остановить TTS-сервер."
      );
    } finally {
      setServerActionBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 2-Tab Pill Switcher */}
      <SegmentedControl
        ariaLabel="Раздел озвучки"
        value={activeTab}
        accentActive
        options={[
          { value: "playback", label: "Воспроизведение и тест" },
          { value: "engine", label: "Движок и сервер" },
        ]}
        onChange={setActiveTab}
      />

      {activeTab === "playback" ? (
        <>
          {/* Card 1: Воспроизведение и RP-фильтр */}
          <SettingGroup title="Воспроизведение и RP-фильтр">
            <SettingRow
              title="Озвучка сообщений в чате"
              description="Показывать кнопку озвучки в сообщениях персонажа."
            >
              <Toggle
                ariaLabel="Включить озвучку сообщений"
                checked={tts.enabled}
                onChange={(enabled) =>
                  updateSettings((prev) => ({
                    ...prev,
                    tts: { ...prev.tts, enabled },
                  }))
                }
              />
            </SettingRow>

            <SettingRow
              title="Скорость речи"
              description="Темп произношения от 0.75× до 1.50×."
              dimmed={!tts.enabled}
            >
              <SliderField
                ariaLabel="Скорость речи"
                value={tts.speed}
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

            <SettingRow
              title="Громкость озвучки"
              description="Уровень громкости голоса при воспроизведении."
              dimmed={!tts.enabled}
            >
              <SliderField
                ariaLabel="Громкость озвучки"
                value={Math.round(tts.volume * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(pct) =>
                  updateSettings((prev) => ({
                    ...prev,
                    tts: {
                      ...prev.tts,
                      volume: Math.max(0, Math.min(1, pct / 100)),
                    },
                  }))
                }
              />
            </SettingRow>

            <SettingRow
              title="Фильтрация RP-текста"
              description="«Только реплики» пропускает действия в *курсиве*."
              dimmed={!tts.enabled}
            >
              <SegmentedControl<TtsFilterMode>
                ariaLabel="Фильтрация RP-текста"
                value={tts.filterMode}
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
            </SettingRow>

            {!isAndroidPlatform() && (
              <SettingRow
                title="Приглушать фоновую музыку"
                description="Плавно снижает громкость музыки во время озвучки фразы."
                dimmed={!tts.enabled}
              >
                <Toggle
                  ariaLabel="Приглушать фоновую музыку при озвучке"
                  checked={tts.duckBackgroundMusic}
                  onChange={(duckBackgroundMusic) =>
                    updateSettings((prev) => ({
                      ...prev,
                      tts: { ...prev.tts, duckBackgroundMusic },
                    }))
                  }
                />
              </SettingRow>
            )}
          </SettingGroup>

          {/* Card 2: Проверка и кеш */}
          <section className="space-y-2.5">
            <h3 className="text-[13px] font-medium text-primary">
              Проверка и кеш
            </h3>
            <div className="rounded-[12px] bg-[var(--inspector-card-bg)] border border-hairline overflow-hidden divide-y divide-[var(--inspector-divider)]">
              <div className="px-[18px] py-3.5 space-y-2">
                <div className="flex items-center gap-2.5">
                  <TextInput
                    value={sampleText}
                    onChange={(e) => setSampleText(e.target.value)}
                    placeholder="Введите тестовую фразу…"
                    className="flex-1 h-9 rounded-[8px] bg-[var(--inspector-input-bg)] text-[12.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      clearError();
                      if (isPreviewActive) {
                        stop();
                      } else {
                        void speakPreview(sampleText);
                      }
                    }}
                    className="h-9 px-4 rounded-[8px] bg-accent hover:bg-accent-hover text-on-accent text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0"
                  >
                    {isPreviewLoading ? (
                      <LoaderIcon className="w-3.5 h-3.5 animate-spin" />
                    ) : isPreviewActive ? (
                      <StopIcon className="w-3 h-3 fill-current" />
                    ) : (
                      <PlayIcon className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>
                      {isPreviewActive ? "Остановить" : "Проверить голос"}
                    </span>
                  </button>
                </div>

                {ttsError && (
                  <p className="text-[12px] text-danger">{ttsError}</p>
                )}
              </div>

              <div className="px-[18px] py-2.5 bg-recessed flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[12px] text-muted min-w-0">
                  <VoiceIcon
                    className="w-3.5 h-3.5 text-accent shrink-0"
                    strokeWidth={1.7}
                  />
                  <span className="truncate">
                    Кеш HTTP-озвучки:{" "}
                    <strong className="font-mono font-medium text-primary">
                      {cacheStats ? formatBytes(cacheStats.totalBytes) : "0 B"}
                    </strong>{" "}
                    ({cacheStats?.fileCount ?? 0} файлов)
                  </span>
                </div>

                <button
                  type="button"
                  disabled={
                    clearingCache || !cacheStats || cacheStats.fileCount === 0
                  }
                  onClick={() => void handleClearCache()}
                  className="inline-flex items-center gap-1.5 text-[12px] text-danger hover:text-danger/80 disabled:opacity-40 disabled:cursor-default transition-colors cursor-pointer shrink-0"
                >
                  <DeleteIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Очистить кеш</span>
                </button>
              </div>
            </div>
          </section>
        </>
      ) : (
        <>
          {/* Card 1: Движок озвучки и голос */}
          <div className="rounded-[12px] bg-[var(--inspector-card-bg)] border border-hairline overflow-hidden divide-y divide-[var(--inspector-divider)]">
            <SettingRow
              title="Движок озвучки"
              description="Системный синтезатор или локальный/внешний OpenAI-совместимый сервер."
            >
              <SegmentedControl<TtsProvider>
                ariaLabel="Движок озвучки"
                value={tts.provider}
                options={[
                  { value: "system", label: "Системный" },
                  { value: "openai_compatible", label: "OpenAI TTS API" },
                ]}
                onChange={(provider) =>
                  updateSettings((prev) => ({
                    ...prev,
                    tts: { ...prev.tts, provider },
                  }))
                }
              />
            </SettingRow>

            {tts.provider === "system" ? (
              <div className="px-[18px] py-3.5 space-y-2.5">
                <span className="block text-[11.5px] text-muted">
                  Системный голос
                </span>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Системный голос"
                    value={tts.systemVoiceId ?? ""}
                    onChange={(e) => {
                      const nextVal = e.target.value.trim();
                      updateSettings((prev) => ({
                        ...prev,
                        tts: {
                          ...prev.tts,
                          systemVoiceId: nextVal ? nextVal : null,
                        },
                      }));
                    }}
                    className="flex-1 min-w-0 h-[34px] px-3 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent text-[12.5px] text-primary focus:outline-none transition-colors duration-150"
                  >
                    <option value="">Авто (русский / голос системы)</option>
                    {voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                        {v.lang && !v.name.includes(v.lang)
                          ? ` (${v.lang})`
                          : ""}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void refreshVoices()}
                    disabled={loadingVoices}
                    title="Обновить список голосов"
                    className="w-[34px] h-[34px] rounded-[8px] bg-[var(--inspector-input-bg)] hover:bg-[var(--inspector-surface-hover)] border border-hairline flex items-center justify-center text-muted hover:text-primary transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <RefreshIcon
                      className={[
                        "w-3.5 h-3.5",
                        loadingVoices ? "animate-spin" : "",
                      ].join(" ")}
                      strokeWidth={1.6}
                    />
                  </button>
                </div>
                <p className="text-[11.5px] text-muted">
                  Используются установленные системные голоса Windows. Работает
                  офлайн без API-ключа.
                </p>
              </div>
            ) : (
              <div className="px-[18px] py-3.5 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1.5 min-w-0">
                    <span className="block text-[11.5px] text-muted">
                      Endpoint URL
                    </span>
                    <TextInput
                      value={tts.baseUrl}
                      placeholder="http://127.0.0.1:8880/v1"
                      className="h-[34px] rounded-[8px] bg-[var(--inspector-input-bg)] font-mono text-[12px]"
                      onChange={(e) =>
                        updateSettings((prev) => ({
                          ...prev,
                          tts: { ...prev.tts, baseUrl: e.target.value },
                        }))
                      }
                    />
                  </label>

                  <div className="space-y-1.5 min-w-0">
                    <span className="block text-[11.5px] text-muted">
                      Голос по умолчанию
                    </span>
                    <div className="flex items-center gap-1.5">
                      {voices.length > 0 ? (
                        <select
                          aria-label="Голос по умолчанию"
                          value={
                            voices.some((v) => v.id === tts.voice)
                              ? tts.voice
                              : ""
                          }
                          onChange={(e) => {
                            if (e.target.value) {
                              updateSettings((prev) => ({
                                ...prev,
                                tts: { ...prev.tts, voice: e.target.value },
                              }));
                            }
                          }}
                          className="flex-1 min-w-0 h-[34px] px-2.5 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent text-[12.5px] text-primary focus:outline-none transition-colors"
                        >
                          {!voices.some((v) => v.id === tts.voice) && (
                            <option value="">{tts.voice || "Выбрать…"}</option>
                          )}
                          {voices.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <TextInput
                          value={tts.voice}
                          placeholder="xenia, alloy, nova…"
                          className="flex-1 h-[34px] rounded-[8px] bg-[var(--inspector-input-bg)] font-mono text-[12px]"
                          onChange={(e) =>
                            updateSettings((prev) => ({
                              ...prev,
                              tts: { ...prev.tts, voice: e.target.value },
                            }))
                          }
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => void refreshVoices()}
                        disabled={loadingVoices}
                        title="Загрузить голоса с сервера"
                        aria-label="Загрузить голоса с сервера"
                        className="w-[34px] h-[34px] rounded-[8px] bg-[var(--inspector-input-bg)] hover:bg-[var(--inspector-surface-hover)] border border-hairline flex items-center justify-center text-muted hover:text-primary transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        <RefreshIcon
                          className={[
                            "w-3.5 h-3.5",
                            loadingVoices ? "animate-spin" : "",
                          ].join(" ")}
                          strokeWidth={1.6}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1.5 min-w-0">
                    <span className="block text-[11.5px] text-muted">
                      Модель TTS
                    </span>
                    <TextInput
                      value={tts.model}
                      placeholder="tts-1 / kokoro"
                      className="h-[34px] rounded-[8px] bg-[var(--inspector-input-bg)] font-mono text-[12px]"
                      onChange={(e) =>
                        updateSettings((prev) => ({
                          ...prev,
                          tts: { ...prev.tts, model: e.target.value },
                        }))
                      }
                    />
                  </label>

                  <label className="space-y-1.5 min-w-0">
                    <span className="block text-[11.5px] text-muted">
                      API Key (опционально)
                    </span>
                    <SecretInput
                      value={tts.apiKey}
                      placeholder="sk-…"
                      onChange={(e) =>
                        updateSettings((prev) => ({
                          ...prev,
                          tts: { ...prev.tts, apiKey: e.target.value },
                        }))
                      }
                    />
                  </label>

                  <div className="space-y-1.5 min-w-0">
                    <span className="block text-[11.5px] text-muted">
                      Формат аудио
                    </span>
                    <SegmentedControl<TtsAudioFormat>
                      ariaLabel="Формат аудио"
                      value={tts.format}
                      options={[
                        { value: "mp3", label: "MP3" },
                        { value: "opus", label: "Opus" },
                        { value: "wav", label: "WAV" },
                      ]}
                      onChange={(format) =>
                        updateSettings((prev) => ({
                          ...prev,
                          tts: { ...prev.tts, format },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Локальный TTS-сервер */}
          {isDesktopTauri && tts.provider === "openai_compatible" && (
            <section className="space-y-2.5">
              <h3 className="text-[13px] font-medium text-primary">
                Локальный TTS-сервер
              </h3>
              <div className="rounded-[12px] bg-[var(--inspector-card-bg)] border border-hairline overflow-hidden divide-y divide-[var(--inspector-divider)]">
                <SettingRow
                  title="Автозапуск локального сервера"
                  description="Запускает Silero / Kokoro / Piper в фоне при открытии Fatum."
                >
                  <Toggle
                    ariaLabel="Автозапуск локального сервера"
                    checked={tts.localServerAutoStart}
                    onChange={(localServerAutoStart) => {
                      setServerError(null);
                      updateSettings((prev) => ({
                        ...prev,
                        tts: { ...prev.tts, localServerAutoStart },
                      }));
                    }}
                  />
                </SettingRow>

                <div className="px-[18px] py-3.5 space-y-1.5">
                  <span className="block text-[11.5px] text-muted">
                    Скрипт запуска (start.bat или папка сервера)
                  </span>
                  <div className="flex items-center gap-2">
                    <TextInput
                      value={tts.localServerCommand}
                      placeholder="C:\projects\silero-tts-server\start.bat"
                      className="flex-1 h-[34px] rounded-[8px] bg-[var(--inspector-input-bg)] font-mono text-[12px]"
                      onChange={(e) => {
                        setServerError(null);
                        updateSettings((prev) => ({
                          ...prev,
                          tts: {
                            ...prev.tts,
                            localServerCommand: e.target.value,
                          },
                        }));
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => void handleBrowseLaunchScript()}
                      className="h-[34px] px-3 rounded-[8px] bg-[var(--inspector-chip-bg)] hover:bg-[var(--inspector-surface-hover)] border border-hairline text-[12px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <FolderOpenIcon
                        className="w-3.5 h-3.5 text-muted"
                        strokeWidth={1.6}
                      />
                      <span>Обзор</span>
                    </button>
                  </div>

                  {serverError && (
                    <div className="mt-2 rounded-[8px] bg-danger-subtle border border-danger/35 px-3 py-2 flex items-start gap-2 text-[11.5px] text-primary">
                      <AlertCircleIcon
                        className="w-3.5 h-3.5 text-danger shrink-0 mt-0.5"
                        strokeWidth={1.6}
                      />
                      <span>{serverError}</span>
                    </div>
                  )}
                </div>

                {/* Quiet Server Status Footer */}
                <div className="px-[18px] py-2.5 bg-recessed flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[12px] text-muted min-w-0">
                    <span
                      className={[
                        "w-[7px] h-[7px] rounded-full shrink-0",
                        serverStatus?.reachable
                          ? "bg-[#4ade80]"
                          : serverStatus?.running
                            ? "bg-accent animate-pulse"
                            : "bg-muted/40",
                      ].join(" ")}
                    />
                    <span className="truncate">
                      {serverStatus?.message ?? "Проверка статуса…"}
                    </span>
                  </div>

                  {serverStatus?.managed ? (
                    <button
                      type="button"
                      disabled={serverActionBusy}
                      onClick={() => void handleStopLocalServer()}
                      className="h-7 px-3 rounded-[7px] bg-[var(--inspector-chip-bg)] hover:bg-[var(--inspector-surface-hover)] border border-hairline text-[11.5px] text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {serverActionBusy ? (
                        <LoaderIcon className="w-3 h-3 animate-spin" />
                      ) : (
                        <StopIcon className="w-3 h-3 text-danger fill-current" />
                      )}
                      <span>Остановить</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        serverActionBusy ||
                        !tts.localServerCommand.trim() ||
                        Boolean(serverStatus?.reachable)
                      }
                      onClick={() => void handleStartLocalServer()}
                      className="h-7 px-3 rounded-[7px] bg-[var(--inspector-chip-bg)] hover:bg-[var(--inspector-surface-hover)] border border-hairline text-[11.5px] text-muted hover:text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-default"
                    >
                      {serverActionBusy ? (
                        <LoaderIcon className="w-3 h-3 animate-spin text-accent" />
                      ) : (
                        <PowerIcon
                          className="w-3 h-3 text-accent"
                          strokeWidth={1.7}
                        />
                      )}
                      <span>
                        {serverStatus?.reachable ? "Запущен" : "Запустить"}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
