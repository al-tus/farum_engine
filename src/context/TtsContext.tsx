import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSettings } from "./SettingsContext";
import { isAndroidPlatform } from "../lib/platform";
import { isTauriRuntime, ttsStartLocalServer } from "../lib/tauriApi";
import { createFatumTtsEngineAdapter } from "../lib/ttsEngine";
import { prepareTtsText, splitTtsChunks } from "../lib/ttsText";
import type { TtsSettings, TtsVoiceOption } from "../types";

export type TtsPlaybackStatus = "idle" | "loading" | "playing" | "paused";

export interface TtsSpeakRequest {
  messageId: string;
  swipeIndex?: number;
  speakerName?: string;
  rawText: string;
}

export interface TtsEngineAdapter {
  /** Synthesizes a chunk into a playable audio URL (data: or blob:). Used for HTTP providers. */
  synthesizeChunkUrl?: (
    text: string,
    settings: TtsSettings,
    signal: AbortSignal
  ) => Promise<string>;
  /** Speaks a chunk directly using a native/system TTS engine, resolving when finished. */
  speakSystemChunk?: (
    text: string,
    settings: TtsSettings,
    signal: AbortSignal
  ) => Promise<void>;
  /** Immediately stops any active native/system speech. */
  stopSystemSpeech?: () => void;
  /** Lists available voices for the current provider. */
  listVoices?: (settings: TtsSettings) => Promise<TtsVoiceOption[]>;
}

export interface TtsContextValue {
  status: TtsPlaybackStatus;
  isSpeaking: boolean;
  activeMessageId: string | null;
  activeSwipeIndex: number | null;
  speakerName: string | null;
  chunkIndex: number;
  totalChunks: number;
  error: string | null;
  speakMessage: (request: TtsSpeakRequest) => Promise<void>;
  speakPreview: (sampleText: string) => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  clearError: () => void;
  listVoices: () => Promise<TtsVoiceOption[]>;
  registerEngineAdapter: (adapter: TtsEngineAdapter | null) => void;
}

const TtsContext = createContext<TtsContextValue | null>(null);

export function TtsProvider({ children }: { children: ReactNode }) {
  const { settings, isLoaded } = useSettings();
  const ttsSettingsRef = useRef(settings.tts);
  ttsSettingsRef.current = settings.tts;
  const didAutoStartRef = useRef(false);

  const [status, setStatus] = useState<TtsPlaybackStatus>("idle");
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [activeSwipeIndex, setActiveSwipeIndex] = useState<number | null>(null);
  const [speakerName, setSpeakerName] = useState<string | null>(null);
  const [chunkIndex, setChunkIndex] = useState(0);
  const [totalChunks, setTotalChunks] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const adapterRef = useRef<TtsEngineAdapter>(createFatumTtsEngineAdapter());

  const ensureAudio = useCallback(() => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = "auto";
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    adapterRef.current.stopSystemSpeech?.();

    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }

    setStatus("idle");
    setActiveMessageId(null);
    setActiveSwipeIndex(null);
    setSpeakerName(null);
    setChunkIndex(0);
    setTotalChunks(0);
  }, []);

  // Live volume & playbackRate updates while audio element is active
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = Math.max(0, Math.min(1, settings.tts.volume / 100));
    audio.playbackRate =
      settings.tts.provider === "openai_compatible"
        ? 1.0
        : Math.max(0.5, Math.min(2.0, settings.tts.speed));
  }, [settings.tts.volume, settings.tts.speed, settings.tts.provider]);

  // Auto-start local TTS server (e.g. Silero / Kokoro / Piper start.bat) once on desktop startup
  useEffect(() => {
    if (!isLoaded || didAutoStartRef.current) return;
    if (!isTauriRuntime() || isAndroidPlatform()) return;
    const cfg = settings.tts;
    if (
      !cfg.enabled ||
      cfg.provider !== "openai_compatible" ||
      !cfg.localServerAutoStart ||
      !cfg.localServerCommand.trim()
    ) {
      return;
    }
    didAutoStartRef.current = true;
    void ttsStartLocalServer(cfg.localServerCommand, cfg.baseUrl).catch((err) => {
      console.warn("[TTS] Local server auto-start failed:", err);
    });
  }, [
    isLoaded,
    settings.tts.enabled,
    settings.tts.provider,
    settings.tts.localServerAutoStart,
    settings.tts.localServerCommand,
    settings.tts.baseUrl,
  ]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const playAudioUrl = useCallback(
    (url: string, signal: AbortSignal): Promise<void> =>
      new Promise<void>((resolve, reject) => {
        if (signal.aborted) {
          resolve();
          return;
        }
        const audio = ensureAudio();
        const cfg = ttsSettingsRef.current;
        audio.volume = Math.max(0, Math.min(1, cfg.volume / 100));
        audio.playbackRate =
          cfg.provider === "openai_compatible"
            ? 1.0
            : Math.max(0.5, Math.min(2.0, cfg.speed));

        const cleanup = () => {
          signal.removeEventListener("abort", onAbort);
          audio.onended = null;
          audio.onerror = null;
        };

        const onAbort = () => {
          cleanup();
          audio.pause();
          audio.removeAttribute("src");
          audio.load();
          resolve();
        };

        signal.addEventListener("abort", onAbort, { once: true });

        audio.onended = () => {
          cleanup();
          resolve();
        };
        audio.onerror = () => {
          cleanup();
          if (signal.aborted) {
            resolve();
            return;
          }
          reject(new Error("Не удалось воспроизвести аудио-фрагмент TTS."));
        };

        audio.src = url;
        audio.load();
        const p = audio.play();
        if (p) {
          p.catch((err: unknown) => {
            cleanup();
            if (signal.aborted) {
              resolve();
              return;
            }
            reject(
              err instanceof Error
                ? err
                : new Error("Воспроизведение TTS было заблокировано системой.")
            );
          });
        }
      }),
    [ensureAudio]
  );

  const speakMessage = useCallback(
    async (request: TtsSpeakRequest) => {
      const cfg = ttsSettingsRef.current;

      // Toggle off if clicking the already active message
      if (
        activeMessageId === request.messageId &&
        (status === "loading" || status === "playing" || status === "paused")
      ) {
        stop();
        return;
      }

      stop();
      setError(null);

      const cleaned = prepareTtsText(request.rawText, cfg.filterMode);
      const chunks = splitTtsChunks(cleaned);
      if (chunks.length === 0) {
        setError(
          cfg.filterMode === "dialogue_only"
            ? "В сообщении не найдено прямой речи для озвучки."
            : "В сообщении нет текста для озвучки."
        );
        return;
      }

      const myRunId = runIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;

      setActiveMessageId(request.messageId);
      setActiveSwipeIndex(request.swipeIndex ?? null);
      setSpeakerName(request.speakerName ?? null);
      setTotalChunks(chunks.length);
      setChunkIndex(0);
      setStatus("loading");

      const adapter = adapterRef.current;
      const useAudioUrlPipeline =
        cfg.provider !== "system" && Boolean(adapter.synthesizeChunkUrl);

      try {
        if (useAudioUrlPipeline && adapter.synthesizeChunkUrl) {
          const synthesize = adapter.synthesizeChunkUrl;
          // Prefetch map: starts synthesizing chunk i+1 while chunk i plays
          const pending = new Map<number, Promise<string>>();
          const getChunkPromise = (idx: number) => {
            let p = pending.get(idx);
            if (!p) {
              p = synthesize(chunks[idx], cfg, controller.signal);
              pending.set(idx, p);
            }
            return p;
          };

          for (let i = 0; i < chunks.length; i += 1) {
            if (runIdRef.current !== myRunId || controller.signal.aborted) {
              return;
            }
            setChunkIndex(i);
            setStatus("loading");

            const currentUrl = await getChunkPromise(i);
            if (runIdRef.current !== myRunId || controller.signal.aborted) {
              return;
            }

            // Kick off prefetch for the next chunk immediately
            if (i + 1 < chunks.length) {
              void getChunkPromise(i + 1).catch(() => {});
            }

            setStatus("playing");
            await playAudioUrl(currentUrl, controller.signal);
          }
        } else if (adapter.speakSystemChunk) {
          for (let i = 0; i < chunks.length; i += 1) {
            if (runIdRef.current !== myRunId || controller.signal.aborted) {
              return;
            }
            setChunkIndex(i);
            setStatus("playing");
            await adapter.speakSystemChunk(chunks[i], cfg, controller.signal);
          }
        } else {
          throw new Error("Выбранный провайдер TTS пока не подключён.");
        }

        if (runIdRef.current === myRunId) {
          stop();
        }
      } catch (err) {
        if (runIdRef.current === myRunId) {
          stop();
          setError(
            err instanceof Error ? err.message : "Ошибка озвучки сообщения."
          );
        }
      }
    },
    [activeMessageId, playAudioUrl, status, stop]
  );

  const speakPreview = useCallback(
    async (sampleText: string) => {
      await speakMessage({
        messageId: "__tts_preview__",
        speakerName: "Проверка голоса",
        rawText: sampleText,
      });
    },
    [speakMessage]
  );

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (status === "playing" && audio && audio.getAttribute("src")) {
      audio.pause();
      setStatus("paused");
      return;
    }
    // System TTS on Android does not support mid-utterance resume; stop cleanly
    stop();
  }, [status, stop]);

  const resume = useCallback(() => {
    const audio = audioRef.current;
    if (status === "paused" && audio && audio.getAttribute("src")) {
      void audio.play().then(
        () => setStatus("playing"),
        () => stop()
      );
    }
  }, [status, stop]);

  const clearError = useCallback(() => setError(null), []);

  const listVoices = useCallback(async (): Promise<TtsVoiceOption[]> => {
    if (!adapterRef.current.listVoices) return [];
    try {
      return await adapterRef.current.listVoices(ttsSettingsRef.current);
    } catch {
      return [];
    }
  }, []);

  const registerEngineAdapter = useCallback((adapter: TtsEngineAdapter | null) => {
    adapterRef.current = adapter ?? createFatumTtsEngineAdapter();
  }, []);

  const isSpeaking = status === "loading" || status === "playing";

  const value = useMemo<TtsContextValue>(
    () => ({
      status,
      isSpeaking,
      activeMessageId,
      activeSwipeIndex,
      speakerName,
      chunkIndex,
      totalChunks,
      error,
      speakMessage,
      speakPreview,
      pause,
      resume,
      stop,
      clearError,
      listVoices,
      registerEngineAdapter,
    }),
    [
      status,
      isSpeaking,
      activeMessageId,
      activeSwipeIndex,
      speakerName,
      chunkIndex,
      totalChunks,
      error,
      speakMessage,
      speakPreview,
      pause,
      resume,
      stop,
      clearError,
      listVoices,
      registerEngineAdapter,
    ]
  );

  return <TtsContext.Provider value={value}>{children}</TtsContext.Provider>;
}

export function useTts(): TtsContextValue {
  const ctx = useContext(TtsContext);
  if (!ctx) {
    throw new Error("useTts must be used inside TtsProvider");
  }
  return ctx;
}
