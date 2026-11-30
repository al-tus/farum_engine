import { useEffect, useState } from "react";
import { getAvatarDataUrl, isTauriRuntime } from "../lib/tauriApi";

const avatarCache = new Map<string, string>();
const listeners = new Set<() => void>();

function notifyAvatarListeners() {
  listeners.forEach((fn) => fn());
}

export function setAvatarCacheEntry(avatarPath: string, dataUrl: string): void {
  avatarCache.set(avatarPath, dataUrl);
  notifyAvatarListeners();
}

export function invalidateAvatarCache(avatarPath?: string | null): void {
  if (avatarPath) {
    avatarCache.delete(avatarPath);
  } else {
    avatarCache.clear();
  }
  notifyAvatarListeners();
}

function resolveImmediateUrl(avatarPath?: string | null): string | null {
  if (!avatarPath) return null;
  if (avatarPath.startsWith("data:") || avatarPath.startsWith("blob:")) {
    return avatarPath;
  }
  return avatarCache.get(avatarPath) ?? null;
}

export function useAvatarUrl(avatarPath?: string | null): string | null {
  const [version, setVersion] = useState(0);
  const [url, setUrl] = useState<string | null>(() =>
    resolveImmediateUrl(avatarPath)
  );

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    if (!avatarPath) {
      setUrl(null);
      return;
    }

    const immediate = resolveImmediateUrl(avatarPath);
    if (immediate) {
      setUrl(immediate);
      return;
    }

    if (!isTauriRuntime()) {
      setUrl(null);
      return;
    }

    let cancelled = false;
    void getAvatarDataUrl(avatarPath)
      .then((dataUrl) => {
        avatarCache.set(avatarPath, dataUrl);
        if (!cancelled) {
          setUrl(dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUrl(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [avatarPath, version]);

  return resolveImmediateUrl(avatarPath) ?? url;
}
