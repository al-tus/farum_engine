import type { RefObject } from "react";
import { useBackHandler } from "../lib/backHandler";
import { LAYERS, type LayerName } from "../lib/layers";
import { useDialogFocusTrap } from "./useDialogFocusTrap";
import { useLayerEscape } from "./useLayerEscape";

interface UseDialogLayerOptions {
  isOpen: boolean;
  layer: LayerName;
  containerRef: RefObject<HTMLElement | null>;
  /** Runs on `Escape` and Android Back, only while this layer is on top. */
  onDismiss: () => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

/** Focus trap, layered `Escape` and Android Back for one dialog surface. */
export function useDialogLayer({
  isOpen,
  layer,
  containerRef,
  onDismiss,
  initialFocusRef,
}: UseDialogLayerOptions): void {
  useDialogFocusTrap(isOpen, containerRef, { initialFocusRef });
  useLayerEscape(isOpen, onDismiss);
  useBackHandler(isOpen, onDismiss, LAYERS[layer].backPriority);
}
