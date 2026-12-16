import type { TtsEngineAdapter } from "../context/TtsContext";
import type { TtsSettings, TtsVoiceOption } from "../types";
import {
  isTauriRuntime,
  ttsListHttpVoices,
  ttsSynthesizeHttp,
} from "./tauriApi";

type AndroidTtsEventCallback = (
  utteranceId: string,
  eventType: string,
  message: string
) => void;

declare global {
  interface FatumAndroidBridge {
    ttsIsReady?: () => boolean;
    ttsListVoices?: () => string;
    ttsSpeak?: (
      utteranceId: string,
      text: string,
      voiceId: string,
      rate: number,
      volume: number
    ) => boolean;
    ttsStop?: () => boolean;
  }

  interface Window {
    FatumAndroid?: FatumAndroidBridge;
    __fatumTtsEvent?: AndroidTtsEventCallback;
  }
}

export const OPENAI_DEFAULT_VOICES: TtsVoiceOption[] = [
  { id: "alloy", name: "Alloy (нейтральный)", lang: "multi", local: false },
  { id: "ash", name: "Ash (мужской, спокойный)", lang: "multi", local: false },
  { id: "coral", name: "Coral (женский, тёплый)", lang: "multi", local: false },
  { id: "echo", name: "Echo (мужской, глубокий)", lang: "multi", local: false },
  { id: "fable", name: "Fable (выразительный)", lang: "multi", local: false },
  { id: "nova", name: "Nova (женский, мягкий)", lang: "multi", local: false },
  { id: "onyx", name: "Onyx (мужской, низкий)", lang: "multi", local: false },
  { id: "sage", name: "Sage (спокойный)", lang: "multi", local: false },
  { id: "shimmer", name: "Shimmer (женский, чистый)", lang: "multi", local: false },
];

interface PendingAndroidUtterance {
  resolve: () => void;
  reject: (err: Error) => void;
}

const pendingAndroidUtterances = new Map<string, PendingAndroidUtterance>();
let androidUtteranceSeq = 0;

// Hold active Web Speech utterance in module scope to prevent Chromium/WebView2 GC bug
let activeWebUtterance: SpeechSynthesisUtterance | null = null;

function ensureAndroidEventDispatcher(): void {
  if (typeof window === "undefined") return;
  if (window.__fatumTtsEvent) return;

  window.__fatumTtsEvent = (utteranceId, eventType, message) => {
    const pending = pendingAndroidUtterances.get(utteranceId);
    if (!pending) return;
    pendingAndroidUtterances.delete(utteranceId);

    if (eventType === "done" || eventType === "stopped") {
      pending.resolve();
    } else {
      pending.reject(
        new Error(message || "Ошибка системного синтеза речи на Android.")
      );
    }
  };
}

function getAndroidTtsBridge(): FatumAndroidBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = window.FatumAndroid;
  if (bridge && typeof bridge.ttsSpeak === "function") {
    return bridge;
  }
  return null;
}

function hasCyrillic(text: string): boolean {
  return /[\u0400-\u04FF]/.test(text);
}

function waitForWebVoices(timeoutMs = 700): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (
      typeof window === "undefined" ||
      typeof window.speechSynthesis === "undefined"
    ) {
      resolve([]);
      return;
    }

    const synth = window.speechSynthesis;
    const immediate = synth.getVoices();
    if (immediate.length > 0) {
      resolve(immediate);
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener?.("voiceschanged", onChanged);
      resolve(synth.getVoices());
    };

    const onChanged = () => {
      if (synth.getVoices().length > 0) {
        finish();
      }
    };

    synth.addEventListener?.("voiceschanged", onChanged);
    window.setTimeout(finish, timeoutMs);
  });
}

function sortVoicesRuEnFirst(voices: TtsVoiceOption[]): TtsVoiceOption[] {
  const langRank = (lang?: string) => {
    const l = (lang ?? "").toLowerCase();
    if (l.startsWith("ru")) return 0;
    if (l.startsWith("en")) return 1;
    return 2;
  };
  return [...voices].sort((a, b) => {
    const lr = langRank(a.lang) - langRank(b.lang);
    if (lr !== 0) return lr;
    const aLocal = Boolean(a.local);
    const bLocal = Boolean(b.local);
    if (aLocal !== bLocal) return aLocal ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function pickBestWebVoice(
  voices: SpeechSynthesisVoice[],
  preferredId: string | null,
  text: string
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  if (preferredId) {
    const exact = voices.find(
      (v) => v.voiceURI === preferredId || v.name === preferredId
    );
    if (exact) return exact;
  }

  const wantLang = hasCyrillic(text) ? "ru" : "en";
  const langMatches = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(wantLang)
  );
  if (langMatches.length > 0) {
    // Prefer local Windows OneCore/SAPI5 voices for instant offline response
    const local = langMatches.find((v) => v.localService);
    return local ?? langMatches[0];
  }

  return voices.find((v) => v.default) ?? voices[0];
}

async function speakAndroidChunk(
  bridge: FatumAndroidBridge,
  text: string,
  settings: TtsSettings,
  signal: AbortSignal
): Promise<void> {
  ensureAndroidEventDispatcher();

  if (signal.aborted) return;

  const utteranceId = `fatum_utt_${Date.now()}_${++androidUtteranceSeq}`;
  const rate = Math.max(0.5, Math.min(2.0, settings.speed));
  const volume = Math.max(0, Math.min(1, settings.volume / 100));
  const voiceId = settings.systemVoiceId ?? "";

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      signal.removeEventListener("abort", onAbort);
      pendingAndroidUtterances.delete(utteranceId);
    };

    const onAbort = () => {
      cleanup();
      try {
        bridge.ttsStop?.();
      } catch {
        // ignore stop errors
      }
      resolve();
    };

    signal.addEventListener("abort", onAbort, { once: true });

    pendingAndroidUtterances.set(utteranceId, {
      resolve: () => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      },
      reject: (err) => {
        signal.removeEventListener("abort", onAbort);
        if (signal.aborted) {
          resolve();
        } else {
          reject(err);
        }
      },
    });

    const started = bridge.ttsSpeak?.(utteranceId, text, voiceId, rate, volume);
    if (!started && pendingAndroidUtterances.has(utteranceId)) {
      cleanup();
      reject(
        new Error(
          "Не удалось запустить системную озвучку Android. Проверьте «Синтез речи» в настройках телефона."
        )
      );
    }
  });
}

async function speakWebSpeechChunk(
  text: string,
  settings: TtsSettings,
  signal: AbortSignal
): Promise<void> {
  if (
    typeof window === "undefined" ||
    typeof window.speechSynthesis === "undefined"
  ) {
    throw new Error("Системный синтезатор речи недоступен в этом окружении.");
  }
  if (signal.aborted) return;

  const voices = await waitForWebVoices();
  if (signal.aborted) return;

  const synth = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = Math.max(0.5, Math.min(2.0, settings.speed));
  utterance.volume = Math.max(0, Math.min(1, settings.volume / 100));

  const chosenVoice = pickBestWebVoice(voices, settings.systemVoiceId, text);
  if (chosenVoice) {
    utterance.voice = chosenVoice;
    utterance.lang = chosenVoice.lang;
  } else if (hasCyrillic(text)) {
    utterance.lang = "ru-RU";
  }

  activeWebUtterance = utterance;

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      signal.removeEventListener("abort", onAbort);
      if (activeWebUtterance === utterance) {
        activeWebUtterance = null;
      }
    };

    const onAbort = () => {
      cleanup();
      synth.cancel();
      resolve();
    };
    signal.addEventListener("abort", onAbort, { once: true });

    utterance.onend = () => {
      cleanup();
      resolve();
    };
    utterance.onerror = (ev) => {
      cleanup();
      if (
        signal.aborted ||
        ev.error === "canceled" ||
        ev.error === "interrupted"
      ) {
        resolve();
        return;
      }
      reject(new Error(`Ошибка системного TTS: ${ev.error || "unknown"}`));
    };

    synth.speak(utterance);
  });
}

async function synthesizeHttpBrowserFallback(
  text: string,
  settings: TtsSettings,
  signal: AbortSignal
): Promise<string> {
  const base = settings.baseUrl.trim().replace(/\/+$/, "");
  if (!base) {
    throw new Error("Не указан Base URL для TTS API.");
  }
  const url = base.toLowerCase().endsWith("/audio/speech")
    ? base
    : `${base}/audio/speech`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (settings.apiKey.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }

  const resp = await fetch(url, {
    method: "POST",
    headers,
    signal,
    body: JSON.stringify({
      model: settings.model.trim() || "tts-1",
      input: text,
      voice: settings.voice.trim() || "alloy",
      response_format: settings.format,
      speed: settings.speed,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(
      `Ошибка TTS API (HTTP ${resp.status})${errText ? `: ${errText.slice(0, 200)}` : ""}`
    );
  }

  const blob = await resp.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Не удалось декодировать аудио-ответ TTS."));
      }
    };
    reader.onerror = () =>
      reject(new Error("Ошибка чтения аудио-данных TTS."));
    reader.readAsDataURL(blob);
  });
}

async function listAndroidVoicesWithRetry(
  bridge: FatumAndroidBridge
): Promise<TtsVoiceOption[]> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      const raw = bridge.ttsListVoices?.() ?? "[]";
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter(
          (v): v is TtsVoiceOption =>
            Boolean(v) && typeof v.id === "string" && typeof v.name === "string"
        );
      }
    } catch {
      return [];
    }
    if (bridge.ttsIsReady?.()) {
      break;
    }
    await new Promise((r) => window.setTimeout(r, 200));
  }
  return [];
}

export function createFatumTtsEngineAdapter(): TtsEngineAdapter {
  return {
    synthesizeChunkUrl: async (text, settings, signal) => {
      if (isTauriRuntime()) {
        const res = await ttsSynthesizeHttp({
          text,
          baseUrl: settings.baseUrl,
          apiKey: settings.apiKey,
          model: settings.model,
          voice: settings.voice,
          speed: settings.speed,
          format: settings.format,
        });
        return res.dataUrl;
      }
      return synthesizeHttpBrowserFallback(text, settings, signal);
    },

    speakSystemChunk: async (text, settings, signal) => {
      const androidBridge = getAndroidTtsBridge();
      if (androidBridge) {
        await speakAndroidChunk(androidBridge, text, settings, signal);
        return;
      }
      await speakWebSpeechChunk(text, settings, signal);
    },

    stopSystemSpeech: () => {
      const androidBridge = getAndroidTtsBridge();
      if (androidBridge) {
        try {
          androidBridge.ttsStop?.();
        } catch {
          // ignore
        }
        for (const [id, pending] of pendingAndroidUtterances.entries()) {
          pendingAndroidUtterances.delete(id);
          pending.resolve();
        }
        return;
      }

      activeWebUtterance = null;
      if (
        typeof window !== "undefined" &&
        typeof window.speechSynthesis !== "undefined"
      ) {
        window.speechSynthesis.cancel();
      }
    },

    listVoices: async (settings) => {
      if (settings.provider === "openai_compatible") {
        if (isTauriRuntime() && settings.baseUrl.trim()) {
          try {
            const remoteVoices = await ttsListHttpVoices(
              settings.baseUrl,
              settings.apiKey
            );
            if (remoteVoices.length > 0) {
              return remoteVoices;
            }
          } catch {
            // Fall through to standard OpenAI presets
          }
        }
        return OPENAI_DEFAULT_VOICES;
      }

      const androidBridge = getAndroidTtsBridge();
      if (androidBridge) {
        return listAndroidVoicesWithRetry(androidBridge);
      }

      const webVoices = await waitForWebVoices();
      const mapped: TtsVoiceOption[] = webVoices.map((v) => ({
        id: v.voiceURI || v.name,
        name: v.localService ? v.name : `${v.name} [онлайн]`,
        lang: v.lang,
        local: v.localService,
      }));
      return sortVoicesRuEnFirst(mapped);
    },
  };
}
