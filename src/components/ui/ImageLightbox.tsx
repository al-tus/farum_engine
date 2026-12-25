import { useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useDialogLayer } from "../../hooks/useDialogLayer";
import { LAYERS } from "../../lib/layers";
import { FADE_CRISP, SPRING_POP } from "../../lib/motion";
import { CloseIcon } from "./Icons";

interface ImageLightboxProps {
  isOpen: boolean;
  /** The lightbox stays closed while there is no image. */
  src: string | null | undefined;
  alt: string;
  onClose: () => void;
}

/** Fullscreen portrait viewer. */
export function ImageLightbox({ isOpen, src, alt, onClose }: ImageLightboxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const isVisible = isOpen && Boolean(src);

  useDialogLayer({
    isOpen: isVisible,
    layer: "lightbox",
    containerRef,
    onDismiss: onClose,
    initialFocusRef: closeRef,
  });

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isVisible && src && (
        <motion.div
          key="image-lightbox"
          ref={containerRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={`Портрет: ${alt}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className={`fixed inset-0 ${LAYERS.lightbox.zClass} bg-backdrop-strong backdrop-blur-sm flex items-center justify-center p-6`}
        >
          <button
            ref={closeRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Закрыть изображение"
            className="fixed top-[max(1rem,env(safe-area-inset-top,0px))] right-4 w-9 h-9 max-md:w-11 max-md:h-11 rounded-[var(--radius-sm)] bg-elevated border border-hairline text-secondary hover:text-primary hover:border-accent/50 flex items-center justify-center transition-colors duration-150 cursor-pointer z-10"
          >
            <CloseIcon className="w-4 h-4" strokeWidth={1.6} />
          </button>

          <motion.img
            src={src}
            alt={alt}
            draggable={false}
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={SPRING_POP}
            className="max-w-[90vw] max-h-[88dvh] w-auto h-auto object-contain rounded-[var(--radius-md)] border border-hairline select-none"
          />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
