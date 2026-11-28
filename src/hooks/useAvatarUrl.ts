import { useEffect, useState } from "react";
import { getAvatarDataUrl, isTauriRuntime } from "../lib/tauriApi";

const avatarCache = new Map<string, string>();

export function useAvatarUrl(avatarPath?: string | null): string | null {
  const [url, setUrl] = useState<string | null>(() => {
    if (!avatarPath) return null;
    return avatarCache.get(avatarPath) ?? null;
  });

  useEffect(() => {
    if (!avatarPath || !isTauriRuntime()) {
      setUrl(null);
      return;
    }

    const cached = avatarCache.get(avatarPath);
    if (cached) {
      setUrl(cached);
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
  }, [avatarPath]);

  return url;
}
