import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  motion,
  useDragControls,
  type PanInfo,
} from "motion/react";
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

function findScrollableAncestor(
  target: EventTarget | null,
  boundary: HTMLElement | null
): HTMLElement | null {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== boundary) {
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      el.scrollHeight > el.clientHeight + 2
    ) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

function isInteractiveDragExcluded(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'input, textarea, select, [role="slider"], [data-no-sheet-drag="true"]'
    )
  );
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

  const sheetRef = useRef<HTMLDivElement>(null);
  const dragControls = useDragControls();

  const pullStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollable: HTMLElement | null;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    scrollable: null,
  });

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

  const handleSheetPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (isInteractiveDragExcluded(e.target)) {
      pullStateRef.current.active = false;
      return;
    }
    const scrollable = findScrollableAncestor(e.target, sheetRef.current);
    pullStateRef.current = {
      active: !scrollable || scrollable.scrollTop <= 1,
      startX: e.clientX,
      startY: e.clientY,
      scrollable,
    };
  };

  const handleSheetPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const state = pullStateRef.current;
    if (!state.active) return;
    if (state.scrollable && state.scrollable.scrollTop > 1) {
      state.active = false;
      return;
    }
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (dy > 10 && dy > Math.abs(dx) * 1.2) {
      state.active = false;
      dragControls.start(e);
    } else if (dy < -8 || Math.abs(dx) > 16) {
      state.active = false;
    }
  };

  const handleSheetPointerEnd = () => {
    pullStateRef.current.active = false;
  };

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | globalThis.PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.y > 90 || info.velocity.y > 420) {
      onClose();
    }
  };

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
            ref={sheetRef}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={SPRING_PANEL}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.65 }}
            dragSnapToOrigin
            onDragEnd={handleDragEnd}
            onPointerDown={handleSheetPointerDown}
            onPointerMove={handleSheetPointerMove}
            onPointerUp={handleSheetPointerEnd}
            onPointerCancel={handleSheetPointerEnd}
            onClick={(e) => e.stopPropagation()}
            className={[
              "relative z-10 w-full flex flex-col rounded-t-[24px] border-t border-[#2A2A2A] text-[#F2F2F2] overflow-hidden overscroll-contain",
              isTall
                ? "bg-[#101010] h-[calc(100dvh-1rem)]"
                : "bg-[#161616] max-h-[86dvh] pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]",
            ].join(" ")}
          >
            {/* Generous touch drag handle zone */}
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                dragControls.start(e);
              }}
              className="flex justify-center pt-2.5 pb-2.5 shrink-0 touch-none cursor-grab active:cursor-grabbing"
            >
              <div
                aria-hidden="true"
                className="w-10 h-1 rounded-[2px] bg-[#4A4A4A]"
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
