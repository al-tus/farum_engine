import { useEffect, useRef } from "react";

interface BackEntry {
  id: number;
  priority: number;
  handler: () => boolean | void;
}

let nextId = 1;
const entries: BackEntry[] = [];

declare global {
  interface Window {
    __fatumHandleBack?: () => boolean;
  }
}

export function dispatchAndroidBack(): boolean {
  if (entries.length === 0) return false;
  // Sort by highest priority first, then most recently registered (LIFO)
  const ordered = [...entries].sort((a, b) =>
    b.priority !== a.priority ? b.priority - a.priority : b.id - a.id
  );
  for (const entry of ordered) {
    const handled = entry.handler();
    if (handled !== false) {
      return true;
    }
  }
  return false;
}

if (typeof window !== "undefined") {
  window.__fatumHandleBack = dispatchAndroidBack;
}

/**
 * Registers an Android hardware/gesture Back handler while `active` is true.
 * Higher `priority` closes first (100: lightbox/popover, 60: modal, 40: drawer, 20: navigation).
 * Return `false` from `onBack` to fall through to the next handler.
 */
export function useBackHandler(
  active: boolean,
  onBack: () => boolean | void,
  priority = 60
): void {
  const handlerRef = useRef(onBack);
  handlerRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    const entry: BackEntry = {
      id: nextId++,
      priority,
      handler: () => handlerRef.current(),
    };
    entries.push(entry);
    return () => {
      const idx = entries.indexOf(entry);
      if (idx !== -1) {
        entries.splice(idx, 1);
      }
    };
  }, [active, priority]);
}
