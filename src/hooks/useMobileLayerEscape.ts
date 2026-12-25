import { useEffect, useRef } from "react";

const openLayerStack: symbol[] = [];

/**
 * Routes `Escape` only to the most recently opened mobile layer (bottom sheets
 * and fullscreen views). The callback is read through a ref so that a changed
 * handler identity never reorders the stack.
 */
export function useMobileLayerEscape(
  isOpen: boolean,
  onEscape: (event: KeyboardEvent) => void
): void {
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  });

  useEffect(() => {
    if (!isOpen) return;
    const layerId = Symbol("mobile-layer");
    openLayerStack.push(layerId);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (openLayerStack[openLayerStack.length - 1] !== layerId) return;
      onEscapeRef.current(e);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const idx = openLayerStack.lastIndexOf(layerId);
      if (idx !== -1) openLayerStack.splice(idx, 1);
    };
  }, [isOpen]);
}
