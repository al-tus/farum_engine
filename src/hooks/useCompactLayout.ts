import { useEffect, useState } from "react";
import { isAndroidPlatform } from "../lib/platform";

function computeCompactLayout(): boolean {
  if (typeof window === "undefined") return false;
  if (window.innerWidth < 768) return true;
  // On Android phones in landscape (typically ~800-960px wide, < 540px tall),
  // keep overlay drawers so the chat/composer stays usable above the soft keyboard.
  if (isAndroidPlatform() && (window.innerWidth < 1024 || window.innerHeight < 540)) {
    return true;
  }
  return false;
}

/**
 * Returns true on mobile viewports (< 768px) and Android phones in landscape,
 * enabling overlay drawers and full-screen modals while preserving the exact
 * 3-column desktop layout on desktop screens (>= 768px).
 */
export function useCompactLayout(): boolean {
  const [isCompact, setIsCompact] = useState<boolean>(computeCompactLayout);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => setIsCompact(computeCompactLayout());
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return isCompact;
}
