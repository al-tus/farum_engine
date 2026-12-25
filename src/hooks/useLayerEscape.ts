import { useEffect, useRef } from "react";

const openLayerStack: symbol[] = [];

/**
 * Routes `Escape` only to the most recently opened layer (modals, confirms,
 * lightboxes, bottom sheets, fullscreen views). The callback is read through a
 * ref so that a changed handler identity never reorders the stack.
 *
 * The event is always consumed: closing a layer can flush synchronously, and an
 * unconsumed event would then reach the layer underneath.
 */
export function useLayerEscape(isOpen: boolean, onEscape: () => void): void {
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  });

  useEffect(() => {
    if (!isOpen) return;
    const layerId = Symbol("layer");
    openLayerStack.push(layerId);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (openLayerStack[openLayerStack.length - 1] !== layerId) return;
      e.preventDefault();
      e.stopPropagation();
      onEscapeRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const idx = openLayerStack.lastIndexOf(layerId);
      if (idx !== -1) openLayerStack.splice(idx, 1);
    };
  }, [isOpen]);
}
