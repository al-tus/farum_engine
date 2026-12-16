import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useSettings } from "../context/SettingsContext";
import { useTts } from "../context/TtsContext";
import { isAndroidPlatform } from "../lib/platform";
import { isTauriRuntime, scanMusicFolder } from "../lib/tauriApi";

export interface BackgroundMusicState {
  trackCount: number;
  isScanning: boolean;
  scanError: string | null;
}

const BackgroundMusicContext = createContext<BackgroundMusicState>({
  trackCount: 0,
  isScanning: false,
  scanError: null,
});

function shuffleTracks(items: string[], avoidFirst: string | null): string[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  if (avoidFirst && copy.length > 1 && copy[0] === avoidFirst) {
    const swapIndex = 1 + Math.floor(Math.random() * (copy.length - 1));
    [copy[0], copy[swapIndex]] = [copy[swapIndex], copy[0]];
  }

  return copy;
}

function useBackgroundMusicEngine(): BackgroundMusicState {
  const isAndroid = isAndroidPlatform();
  const { settings } = useSettings();
  const { isSpeaking } = useTts();
  const { musicEnabled, musicFolderPath, musicVolume } = settings.general;
  const shouldDuck = isSpeaking && settings.tts.duckBackgroundMusic;

  const [tracks, setTracks] = useState<string[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playlistRef = useRef<string[]>([]);
  const indexRef = useRef(0);
  const lastPlayedRef = useRef<string | null>(null);
  const consecutiveErrorsRef = useRef(0);
  const ignoreErrorRef = useRef(false);
  const shouldPlayRef = useRef(false);
  const duckFactor = shouldDuck ? 0.22 : 1;
  const targetVolume = Math.max(0, Math.min(1, (musicVolume / 100) * duckFactor));
  const volumeRef = useRef(targetVolume);
  volumeRef.current = targetVolume;

  const clearUnlockListenersRef = useRef<(() => void) | null>(null);

  const detachUnlockListeners = () => {
    if (clearUnlockListenersRef.current) {
      clearUnlockListenersRef.current();
      clearUnlockListenersRef.current = null;
    }
  };

  const safePlay = (audio: HTMLAudioElement) => {
    audio.volume = volumeRef.current;
    const playPromise = audio.play();
    if (!playPromise) return;

    playPromise.catch((err: unknown) => {
      const name =
        err && typeof err === "object" && "name" in err
          ? String((err as { name?: unknown }).name)
          : "";
      if (name !== "NotAllowedError") return;
      if (clearUnlockListenersRef.current) return;

      const resumeOnGesture = () => {
        detachUnlockListeners();
        if (shouldPlayRef.current && audioRef.current) {
          audioRef.current.volume = volumeRef.current;
          void audioRef.current.play().catch(() => {});
        }
      };

      window.addEventListener("pointerdown", resumeOnGesture, { once: true });
      window.addEventListener("keydown", resumeOnGesture, { once: true });
      clearUnlockListenersRef.current = () => {
        window.removeEventListener("pointerdown", resumeOnGesture);
        window.removeEventListener("keydown", resumeOnGesture);
      };
    });
  };

  const loadTrackAt = (trackPath: string, autoplay: boolean) => {
    const audio = audioRef.current;
    if (!audio) return;

    ignoreErrorRef.current = false;
    lastPlayedRef.current = trackPath;
    audio.src = isTauriRuntime() ? convertFileSrc(trackPath) : trackPath;
    audio.volume = volumeRef.current;
    audio.load();

    if (autoplay) {
      safePlay(audio);
    }
  };

  const advanceToNextTrack = (autoplay: boolean) => {
    const queue = playlistRef.current;
    if (queue.length === 0) return;

    let nextIndex = indexRef.current + 1;
    if (nextIndex >= queue.length) {
      const reshuffled = shuffleTracks(queue, lastPlayedRef.current);
      playlistRef.current = reshuffled;
      nextIndex = 0;
    }

    indexRef.current = nextIndex;
    const nextTrack = playlistRef.current[nextIndex];
    if (nextTrack) {
      loadTrackAt(nextTrack, autoplay);
    }
  };

  // Initialize single background Audio element once (desktop only)
  useEffect(() => {
    if (isAndroid) return;
    const audio = new Audio();
    audio.preload = "auto";
    audioRef.current = audio;

    audio.onplaying = () => {
      consecutiveErrorsRef.current = 0;
    };

    audio.oncanplay = () => {
      consecutiveErrorsRef.current = 0;
    };

    audio.onended = () => {
      consecutiveErrorsRef.current = 0;
      advanceToNextTrack(shouldPlayRef.current);
    };

    audio.onerror = () => {
      if (ignoreErrorRef.current) return;
      if (playlistRef.current.length === 0) return;

      consecutiveErrorsRef.current += 1;
      if (consecutiveErrorsRef.current >= playlistRef.current.length) {
        ignoreErrorRef.current = true;
        audio.pause();
        return;
      }

      advanceToNextTrack(shouldPlayRef.current);
    };

    return () => {
      detachUnlockListeners();
      ignoreErrorRef.current = true;
      audio.onplaying = null;
      audio.oncanplay = null;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      audioRef.current = null;
    };
  }, []);

  // Scan music folder whenever musicFolderPath changes (and on initial load)
  useEffect(() => {
    if (isAndroid) return;
    let cancelled = false;
    const audio = audioRef.current;

    const resetAudioSource = () => {
      if (!audio) return;
      ignoreErrorRef.current = true;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };

    if (!musicFolderPath) {
      playlistRef.current = [];
      indexRef.current = 0;
      lastPlayedRef.current = null;
      consecutiveErrorsRef.current = 0;
      setTracks([]);
      setScanError(null);
      setIsScanning(false);
      resetAudioSource();
      return;
    }

    if (!isTauriRuntime()) {
      playlistRef.current = [];
      indexRef.current = 0;
      lastPlayedRef.current = null;
      setTracks([]);
      setIsScanning(false);
      setScanError("Сканирование папки доступно в десктопном окне Tauri");
      resetAudioSource();
      return;
    }

    setIsScanning(true);
    setScanError(null);
    resetAudioSource();

    void scanMusicFolder(musicFolderPath)
      .then((found) => {
        if (cancelled) return;
        consecutiveErrorsRef.current = 0;
        lastPlayedRef.current = null;
        playlistRef.current = shuffleTracks(found, null);
        indexRef.current = 0;
        setTracks(found);
        setIsScanning(false);
      })
      .catch((err) => {
        if (cancelled) return;
        playlistRef.current = [];
        indexRef.current = 0;
        lastPlayedRef.current = null;
        setTracks([]);
        setIsScanning(false);
        setScanError(err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
    };
  }, [musicFolderPath]);

  // Smoothly apply volume updates and TTS audio ducking without interrupting playback
  useEffect(() => {
    if (isAndroid) return;
    const audio = audioRef.current;
    if (!audio) return;

    const startVol = audio.volume;
    const endVol = targetVolume;
    if (Math.abs(endVol - startVol) < 0.005) {
      audio.volume = endVol;
      return;
    }

    const durationMs = shouldDuck ? 220 : 420;
    const startedAt = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - startedAt) / durationMs);
      const eased = 1 - (1 - t) * (1 - t);
      audio.volume = Math.max(0, Math.min(1, startVol + (endVol - startVol) * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isAndroid, targetVolume, shouldDuck]);

  // Coordinate play / pause state
  useEffect(() => {
    if (isAndroid) return;
    const shouldPlay =
      musicEnabled && musicVolume > 0 && tracks.length > 0 && !isScanning;
    shouldPlayRef.current = shouldPlay;

    const audio = audioRef.current;
    if (!audio) return;

    if (!shouldPlay) {
      detachUnlockListeners();
      audio.pause();
      return;
    }

    if (!audio.getAttribute("src") && playlistRef.current.length > 0) {
      const target =
        playlistRef.current[indexRef.current] ?? playlistRef.current[0];
      loadTrackAt(target, true);
      return;
    }

    if (audio.paused) {
      safePlay(audio);
    }
  }, [musicEnabled, musicVolume, tracks, isScanning]);

  return {
    trackCount: tracks.length,
    isScanning,
    scanError,
  };
}

export function BackgroundMusicProvider({ children }: { children: ReactNode }) {
  const state = useBackgroundMusicEngine();
  return createElement(
    BackgroundMusicContext.Provider,
    { value: state },
    children
  );
}

export function useBackgroundMusic(): BackgroundMusicState {
  return useContext(BackgroundMusicContext);
}
