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
import type { TtsAudioFormat, TtsVoiceOption } from "../../types";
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
  StopIcon,
  TextInput,
  Toggle,
  VoiceIcon,
} from "../ui";

const DEFAULT_PREVIEW_SAMPLE =
  "*Дождь стучит по стеклу маяка.* — Вы опоздали на последний паром. Проходите, пока не остыл чай.";

function isLoopbackUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes("://localhost") ||
    lower.includes("://127.0.0.1") ||
    lower.includes("://[::1]")
  );
}

export function VoiceProviderPanel() {
  const { settings, updateSettings } = useSettings();
  const { listVoices } = useTts();
  const tts = settings.tts;

  const [voices, setVoices] = useState<TtsVoiceOption[]>([]);
  const [loadingVoices, setLoadingVoices] = useState(false);

  const isDesktopTauri = isTauriRuntime() && !isAndroidPlatform();
  const [serverStatus, setServerStatus] = useState<TtsLocalServerStatus | null>(
    null
  );
  const [serverActionBusy, setServerActionBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const wasReachableRef = useRef(false);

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
      const status = await ttsGetLocalServerStatus(tts.baseUrl);
      setServerStatus(status);
      if (status.reachable && !wasReachableRef.current) {
        wasReachableRef.current = true;
        void refreshVoices();
      } else if (!status.reachable) {
        wasReachableRef.current = false;
      }
    } catch {
      // ignore status polling error
    }
  }, [isDesktopTauri, tts.provider, tts.baseUrl, refreshVoices]);

  useEffect(() => {
    if (!isDesktopTauri || tts.provider !== "openai_compatible") return;
    void refreshServerStatus();
  }, [isDesktopTauri, tts.provider, tts.baseUrl, refreshServerStatus]);

  // While the managed server is warming up (loading Silero/PyTorch model), poll until reachable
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
      // user cancelled dialog
    }
  };

  const handleStartLocalServer = async () => {
    if (!isDesktopTauri || serverActionBusy) return;
    setServerActionBusy(true);
    setServerError(null);
    try {
      const status = await ttsStartLocalServer(
        tts.localServerCommand,
        tts.baseUrl
      );
      setServerStatus(status);
      if (status.reachable) {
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
      const status = await ttsStopLocalServer();
      wasReachableRef.current = false;
      setServerStatus(status);
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Не удалось остановить TTS-сервер."
      );
    } finally {
      setServerActionBusy(false);
    }
  };

  const showAndroidLoopbackHint =
    isAndroidPlatform() &&
    tts.provider === "openai_compatible" &&
    isLoopbackUrl(tts.baseUrl);

  if (tts.provider === "system") {
    return (
      <div className="space-y-2.5 pt-1">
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
            className="flex-1 min-w-0 h-9 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent text-[13px] text-primary focus:outline-none transition-colors duration-150"
          >
            <option value="">Авто (русский / голос системы)</option>
            {voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
                {v.lang && !v.name.includes(v.lang) ? ` (${v.lang})` : ""}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void refreshVoices()}
            disabled={loadingVoices}
            title="Обновить список системных голосов"
            aria-label="Обновить список системных голосов"
            className="h-9 px-2.5 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12px] text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0 disabled:opacity-50"
          >
            <RefreshIcon
              className={["w-3.5 h-3.5 text-secondary", loadingVoices ? "animate-spin" : ""].join(" ")}
              strokeWidth={1.6}
            />
            <span className="hidden sm:inline">Обновить</span>
          </button>
        </div>

        <p className="text-[11.5px] leading-[1.45] text-secondary">
          {isAndroidPlatform()
            ? "Используются голоса Android из раздела «Настройки телефона → Синтез речи» (например, Речевые сервисы Google или RHVoice). Работает офлайн и бесплатно."
            : "Используются установленные системные голоса Windows. Работает без API-ключа."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-1">
      <div className="space-y-1.5">
        <label className="block text-[11.5px] font-medium text-secondary">
          Base URL (эндпоинт `/audio/speech`)
        </label>
        <TextInput
          value={tts.baseUrl}
          placeholder="https://api.openai.com/v1 или http://192.168.1.10:8880/v1"
          onChange={(e) =>
            updateSettings((prev) => ({
              ...prev,
              tts: { ...prev.tts, baseUrl: e.target.value },
            }))
          }
        />
        {showAndroidLoopbackHint && (
          <p className="text-[11.5px] leading-[1.45] text-accent">
            На смартфоне `localhost` указывает на сам телефон. Для локального TTS-сервера на ПК (Kokoro, AllTalk, Piper) введите Wi-Fi IP компьютера (например, `http://192.168.1.10:8880/v1`).
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label className="block text-[11.5px] font-medium text-secondary">
          API Key (оставьте пустым для локального сервера)
        </label>
        <SecretInput
          value={tts.apiKey}
          placeholder="sk-..."
          onChange={(e) =>
            updateSettings((prev) => ({
              ...prev,
              tts: { ...prev.tts, apiKey: e.target.value },
            }))
          }
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="block text-[11.5px] font-medium text-secondary">
            Модель
          </label>
          <TextInput
            value={tts.model}
            placeholder="tts-1 / kokoro / piper"
            onChange={(e) =>
              updateSettings((prev) => ({
                ...prev,
                tts: { ...prev.tts, model: e.target.value },
              }))
            }
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-[11.5px] font-medium text-secondary">
            Формат аудио
          </label>
          <SegmentedControl<TtsAudioFormat>
            ariaLabel="Формат аудио TTS"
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

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[11.5px] font-medium text-secondary">
            Голос (имя или ID)
          </label>
          <button
            type="button"
            onClick={() => void refreshVoices()}
            disabled={loadingVoices}
            className="text-[11px] text-secondary hover:text-primary inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshIcon
              className={["w-3 h-3", loadingVoices ? "animate-spin" : ""].join(" ")}
              strokeWidth={1.6}
            />
            <span>Загрузить с сервера</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <TextInput
            value={tts.voice}
            placeholder="alloy, nova, af_bella…"
            onChange={(e) =>
              updateSettings((prev) => ({
                ...prev,
                tts: { ...prev.tts, voice: e.target.value },
              }))
            }
            className="flex-1"
          />

          {voices.length > 0 && (
            <select
              aria-label="Выбрать голос из списка"
              value={voices.some((v) => v.id === tts.voice) ? tts.voice : ""}
              onChange={(e) => {
                if (e.target.value) {
                  updateSettings((prev) => ({
                    ...prev,
                    tts: { ...prev.tts, voice: e.target.value },
                  }));
                }
              }}
              className="h-9 sm:w-[200px] px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent text-[12.5px] text-primary focus:outline-none transition-colors duration-150 shrink-0"
            >
              <option value="">Пресеты…</option>
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {isDesktopTauri && (
        <div className="rounded-[var(--radius-md)] bg-recessed border border-hairline p-3 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="text-[12.5px] font-medium text-primary">
                Автозапуск локального TTS-сервера
              </div>
              <p className="text-[11px] leading-[1.45] text-secondary">
                Автоматически запускает скрипт сервера (Silero, Kokoro, Piper) в фоне при открытии Fatum и останавливает его при закрытии.
              </p>
            </div>
            <Toggle
              ariaLabel="Автозапуск локального TTS-сервера"
              checked={tts.localServerAutoStart}
              onChange={(checked) => {
                setServerError(null);
                updateSettings((prev) => ({
                  ...prev,
                  tts: { ...prev.tts, localServerAutoStart: checked },
                }));
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-medium text-secondary">
              Скрипт запуска (`start.bat` или папка сервера)
            </label>
            <div className="flex items-center gap-2">
              <TextInput
                value={tts.localServerCommand}
                placeholder="C:\Projects\silero-tts-server\start.bat"
                onChange={(e) => {
                  setServerError(null);
                  updateSettings((prev) => ({
                    ...prev,
                    tts: { ...prev.tts, localServerCommand: e.target.value },
                  }));
                }}
                className="flex-1 font-mono text-[12px]"
              />
              <button
                type="button"
                onClick={() => void handleBrowseLaunchScript()}
                title="Выбрать файл start.bat"
                className="h-9 px-2.5 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12px] text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <FolderOpenIcon className="w-3.5 h-3.5 text-secondary" strokeWidth={1.6} />
                <span>Обзор</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
            <div className="flex items-center gap-2 text-[11.5px] text-secondary min-w-0">
              <span
                aria-hidden="true"
                className={[
                  "w-2 h-2 rounded-full shrink-0",
                  serverStatus?.reachable
                    ? "bg-success"
                    : serverStatus?.running
                      ? "bg-warning animate-pulse"
                      : "bg-secondary/40",
                ].join(" ")}
              />
              <span className="truncate">
                {serverStatus?.message ?? "Проверка статуса…"}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {serverStatus?.managed ? (
                <button
                  type="button"
                  disabled={serverActionBusy}
                  onClick={() => void handleStopLocalServer()}
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:bg-elevated text-[11.5px] text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {serverActionBusy ? (
                    <LoaderIcon className="w-3 h-3 animate-spin" />
                  ) : (
                    <StopIcon className="w-3 h-3 text-accent fill-current" />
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
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:bg-elevated text-[11.5px] text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default"
                >
                  {serverActionBusy ? (
                    <LoaderIcon className="w-3 h-3 animate-spin text-accent" />
                  ) : (
                    <PowerIcon className="w-3 h-3 text-accent" strokeWidth={1.7} />
                  )}
                  <span>
                    {serverStatus?.reachable ? "Запущен" : "Запустить сейчас"}
                  </span>
                </button>
              )}
            </div>
          </div>

          {serverError && (
            <div
              role="alert"
              className="rounded-[var(--radius-sm)] bg-danger-subtle border border-danger/35 px-2.5 py-2 flex items-start gap-2 text-[11.5px] text-danger"
            >
              <AlertCircleIcon
                className="w-3.5 h-3.5 text-danger shrink-0 mt-0.5"
                strokeWidth={1.6}
              />
              <span className="[overflow-wrap:anywhere]">{serverError}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function VoiceTestAndCachePanel() {
  const { status, activeMessageId, error, speakPreview, stop, clearError } =
    useTts();
  const [sampleText, setSampleText] = useState(DEFAULT_PREVIEW_SAMPLE);
  const [cacheStats, setCacheStats] = useState<TtsCacheStats | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  const isPreviewActive =
    activeMessageId === "__tts_preview__" && status !== "idle";
  const isPreviewLoading = isPreviewActive && status === "loading";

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

  return (
    <div className="space-y-3 pt-1">
      <div className="flex flex-col sm:flex-row gap-2">
        <TextInput
          value={sampleText}
          onChange={(e) => setSampleText(e.target.value)}
          placeholder="Фраза для проверки голоса…"
          className="flex-1"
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
            "h-9 px-3.5 rounded-[var(--radius-sm)] text-[12.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer shrink-0",
            isPreviewActive
              ? "bg-accent-subtle border border-accent/50 text-accent"
              : "bg-accent hover:bg-accent-hover text-on-accent",
          ].join(" ")}
        >
          {isPreviewLoading ? (
            <>
              <LoaderIcon className="w-3.5 h-3.5 animate-spin" strokeWidth={1.7} />
              <span>Синтез…</span>
            </>
          ) : isPreviewActive ? (
            <>
              <StopIcon className="w-3 h-3 fill-current" strokeWidth={1.7} />
              <span>Остановить</span>
            </>
          ) : (
            <>
              <PlayIcon className="w-3.5 h-3.5 fill-current" strokeWidth={1.7} />
              <span>Проверить голос</span>
            </>
          )}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[var(--radius-sm)] bg-danger-subtle border border-danger/35 px-3 py-2 flex items-start gap-2 text-[12px] text-danger"
        >
          <AlertCircleIcon
            className="w-4 h-4 text-danger shrink-0 mt-0.5"
            strokeWidth={1.6}
          />
          <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">{error}</span>
        </div>
      )}

      {isTauriRuntime() && (
        <div className="rounded-[var(--radius-sm)] bg-recessed border border-hairline px-3 py-2.5 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 min-w-0 text-[12px] text-secondary">
            <VoiceIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
            <span>
              Кеш HTTP-озвучки:{" "}
              <span className="text-primary font-mono">
                {cacheStats
                  ? `${formatBytes(cacheStats.totalBytes)} (${cacheStats.fileCount} ф.)`
                  : "—"}
              </span>
            </span>
          </div>

          <button
            type="button"
            disabled={clearingCache || !cacheStats || cacheStats.fileCount === 0}
            onClick={() => void handleClearCache()}
            className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[11.5px] text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-default"
          >
            {clearingCache ? (
              <LoaderIcon className="w-3 h-3 animate-spin" strokeWidth={1.6} />
            ) : (
              <DeleteIcon className="w-3 h-3 text-secondary" strokeWidth={1.6} />
            )}
            <span>Очистить кеш</span>
          </button>
        </div>
      )}
    </div>
  );
}
