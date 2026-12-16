import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useBackHandler } from "../../lib/backHandler";
import { FADE_CRISP, SPRING_PANEL } from "../../lib/motion";

interface MobileBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  /** "compact" fits content (menus/confirmations); "tall" fills most of the screen (Inspector). */
  variant?: "compact" | "tall";
  ariaLabel?: string;
  backPriority?: number;
  zIndexClass?: string;
  children: ReactNode;
}

export function MobileBottomSheet({
  isOpen,
  onClose,
  variant = "compact",
  ariaLabel,
  backPriority = 80,
  zIndexClass = "z-50",
  children,
}: MobileBottomSheetProps) {
  useBackHandler(isOpen, onClose, backPriority);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (typeof document === "undefined") return null;

  const isTall = variant === "tall";

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className={[
            "fixed inset-0 flex flex-col justify-end",
            zIndexClass,
          ].join(" ")}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
        >
          <motion.button
            type="button"
            aria-label="Закрыть"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={FADE_CRISP}
            onClick={onClose}
            className="absolute inset-0 bg-black/65 cursor-default border-0"
          />

          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            className={[
              "relative z-10 w-full flex flex-col rounded-t-[24px] border-t border-[#2A2A2A] text-[#F2F2F2] overflow-hidden",
              isTall
                ? "bg-[#101010] h-[calc(100dvh-max(2.25rem,env(safe-area-inset-top,0px)))]"
                : "bg-[#161616] max-h-[86dvh] pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]",
            ].join(" ")}
          >
            {/* Drag handle */}
            <div className="flex justify-center pt-2 pb-2 shrink-0">
              <div
                aria-hidden="true"
                className="w-9 h-1 rounded-[2px] bg-[#4A4A4A]"
              />
            </div>

            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
