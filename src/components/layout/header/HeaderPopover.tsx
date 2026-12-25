import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { SPRING_POP } from "../../../lib/motion";

export type HeaderTone = "shell" | "story";

/** Shell and Story Studio palettes for everything that lives in the desktop header. */
export const HEADER_TONE = {
  shell: {
    ink: "text-primary",
    inkMuted: "text-secondary",
    inkMutedHover: "text-secondary hover:text-primary",
    border: "border-hairline",
    borderHover: "hover:border-hairline",
    surface: "bg-surface",
    surfaceHover: "hover:bg-surface",
    well: "bg-canvas",
    rowHover: "hover:bg-elevated",
  },
  story: {
    ink: "text-story-ink",
    inkMuted: "text-story-ink-muted",
    inkMutedHover: "text-story-ink-muted hover:text-story-ink",
    border: "border-story-border",
    borderHover: "hover:border-story-border",
    surface: "bg-story-surface",
    surfaceHover: "hover:bg-story-surface",
    well: "bg-story-desk",
    rowHover: "hover:bg-story-surface-hover",
  },
} as const;

interface HeaderPopoverProps {
  tone?: HeaderTone;
  /** Accessible name and tooltip of the trigger. */
  label: string;
  title?: string;
  /** Trigger content; a labelled trigger is `h-8` with padding, an icon-only one is `32×32`. */
  icon: ReactNode;
  text?: string;
  /** Width and padding of the panel. */
  panelClassName: string;
  onClosed?: () => void;
  children: (close: () => void) => ReactNode;
}

/** Desktop header trigger with an anchored popover: owns open state, outside click and Escape. */
export function HeaderPopover({
  tone = "shell",
  label,
  title = label,
  icon,
  text,
  panelClassName,
  onClosed,
  children,
}: HeaderPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;
  const t = HEADER_TONE[tone];

  const close = () => {
    setIsOpen(false);
    onClosedRef.current?.();
  };

  useEffect(() => {
    if (!isOpen) return;
    const dismiss = () => {
      setIsOpen(false);
      onClosedRef.current?.();
    };
    const handleOutside = (e: Event) => {
      if (!rootRef.current?.contains(e.target as Node)) dismiss();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("mousedown", handleOutside);
    // Keyboard activation has no mousedown: opening a neighbour still closes this one.
    // Capture runs before React swaps the menu content under the clicked row.
    window.addEventListener("click", handleOutside, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("click", handleOutside, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => (isOpen ? close() : setIsOpen(true))}
        aria-expanded={isOpen}
        aria-label={label}
        title={title}
        className={[
          "h-8 rounded-[var(--radius-sm)] border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0",
          text ? "px-2.5 gap-1.5 text-[12px]" : "w-8",
          isOpen
            ? "bg-accent-surface border-accent/40 text-accent"
            : `border-transparent ${t.borderHover} ${t.inkMutedHover} ${t.surfaceHover}`,
        ].join(" ")}
      >
        {icon}
        {text && <span className="hidden @[38rem]/header:inline">{text}</span>}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={SPRING_POP}
            className={[
              "absolute right-0 top-[calc(100%+6px)] max-h-[calc(100dvh-var(--header-height)-16px)] overflow-y-auto rounded-[var(--radius-lg)] border shadow-[var(--shadow-popover)] z-50",
              t.surface,
              t.border,
              panelClassName,
            ].join(" ")}
          >
            {children(close)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
