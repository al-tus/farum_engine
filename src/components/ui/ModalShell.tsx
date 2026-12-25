import {
  createContext,
  useContext,
  useId,
  useRef,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useDialogLayer } from "../../hooks/useDialogLayer";
import { LAYERS, type LayerName } from "../../lib/layers";
import { FADE_CRISP, SPRING_POP } from "../../lib/motion";
import { CloseIcon } from "./Icons";

const ModalTitleContext = createContext<string | undefined>(undefined);

interface ModalShellProps {
  isOpen: boolean;
  /** Backdrop click; also `Escape` / Android Back unless `onDismiss` is set. */
  onClose: () => void;
  /** Overrides `Escape` / Android Back when they step back instead of closing. */
  onDismiss?: () => void;
  layer?: LayerName;
  /** Card size, e.g. `w-[680px] max-w-[92vw] max-h-[88vh]`. */
  className?: string;
  /** "story" remaps shell tokens to the Story Studio palette. */
  tone?: "default" | "story";
  align?: "center" | "top";
  /** Use when the dialog has no `<ModalHeader>` to label it. */
  ariaLabel?: string;
  /** Id of a custom title element, when `<ModalHeader>` is not used. */
  labelledBy?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Renders the card as a `<form>`. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}

/**
 * Desktop dialog: portal, scrim, card chrome, focus trap, layered dismissal.
 * Wrap heavy children in `{isOpen && …}` so they are not built while closed;
 * the last rendered content is kept during the exit animation.
 */
export function ModalShell({
  isOpen,
  onClose,
  onDismiss,
  layer = "modal",
  className = "",
  tone = "default",
  align = "center",
  ariaLabel,
  labelledBy,
  initialFocusRef,
  onSubmit,
  children,
}: ModalShellProps) {
  const titleId = useId();
  const cardRef = useRef<HTMLElement | null>(null);

  useDialogLayer({
    isOpen,
    layer,
    containerRef: cardRef,
    onDismiss: onDismiss ?? onClose,
    initialFocusRef,
  });

  if (typeof document === "undefined") return null;

  const cardProps = {
    tabIndex: -1,
    role: "dialog",
    "aria-modal": true,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabel ? undefined : (labelledBy ?? titleId),
    initial: { opacity: 0, scale: 0.965, y: 8 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.975, y: 4 },
    transition: SPRING_POP,
    className: [
      "relative rounded-[var(--radius-lg)] bg-canvas border border-hairline text-primary shadow-[var(--shadow-modal)] overflow-hidden flex flex-col outline-none",
      tone === "story" ? "story-studio story-modal" : "",
      className,
    ].join(" "),
  } as const;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          // Portaled events still bubble through React parents.
          onMouseDown={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) onClose();
          }}
          onClick={(e) => e.stopPropagation()}
          className={[
            "fixed inset-0 bg-backdrop flex justify-center p-4",
            align === "top" ? "items-start pt-[12vh]" : "items-center",
            LAYERS[layer].zClass,
          ].join(" ")}
        >
          <ModalTitleContext.Provider value={titleId}>
            {onSubmit ? (
              <motion.form
                {...cardProps}
                ref={(el) => {
                  cardRef.current = el;
                }}
                onSubmit={onSubmit}
              >
                {children}
              </motion.form>
            ) : (
              <motion.div
                {...cardProps}
                ref={(el) => {
                  cardRef.current = el;
                }}
              >
                {children}
              </motion.div>
            )}
          </ModalTitleContext.Provider>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

interface ModalHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** 16px icon shown in an accent badge. */
  icon?: ReactNode;
  /** Inline content right after the title (status, switcher). */
  titleExtra?: ReactNode;
  /** Buttons before the close button. */
  actions?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  closeDisabled?: boolean;
}

export function ModalHeader({
  title,
  subtitle,
  icon,
  titleExtra,
  actions,
  onClose,
  closeLabel = "Закрыть",
  closeDisabled = false,
}: ModalHeaderProps) {
  const titleId = useContext(ModalTitleContext);

  return (
    <header className="min-h-12 px-5 py-2.5 border-b border-divider flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && (
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-[var(--radius-md)] border border-accent/35 bg-accent-surface text-accent flex items-center justify-center shrink-0"
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2
            id={titleId}
            className="text-[14px] font-semibold text-primary leading-5 truncate"
          >
            {title}
          </h2>
          {subtitle && (
            <p className="text-[12px] text-secondary leading-4 truncate">
              {subtitle}
            </p>
          )}
        </div>
        {titleExtra}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {actions}
        {onClose && (
          <ModalCloseButton
            onClick={onClose}
            label={closeLabel}
            disabled={closeDisabled}
          />
        )}
      </div>
    </header>
  );
}

interface ModalCloseButtonProps {
  onClick: () => void;
  label?: string;
  disabled?: boolean;
}

export function ModalCloseButton({
  onClick,
  label = "Закрыть",
  disabled = false,
}: ModalCloseButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-secondary hover:text-primary hover:bg-hover transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
    >
      <CloseIcon className="w-4 h-4" strokeWidth={1.6} />
    </button>
  );
}
