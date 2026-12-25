import { useRef, type ReactNode } from "react";
import { ModalShell } from "./ModalShell";

interface ConfirmAction {
  label: string;
  onClick: () => void;
  /** "danger" is a filled destructive confirm; "danger-subtle" sits next to a primary one. */
  tone?: "accent" | "danger" | "danger-subtle";
  disabled?: boolean;
}

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: ReactNode;
  icon?: ReactNode;
  cancelLabel: string;
  onCancel: () => void;
  actions: ConfirmAction[];
}

const ACTION_TONES: Record<NonNullable<ConfirmAction["tone"]>, string> = {
  accent: "bg-accent hover:bg-accent-hover text-on-accent font-semibold",
  danger: "bg-danger hover:bg-danger/85 text-on-accent font-semibold",
  "danger-subtle":
    "border border-danger/45 bg-danger-subtle hover:bg-danger/25 text-danger font-medium",
};

/** Small question dialog. Focus starts on the safe (cancel) button. */
export function ConfirmDialog({
  isOpen,
  title,
  description,
  icon,
  cancelLabel,
  onCancel,
  actions,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onCancel}
      layer="top"
      ariaLabel={title}
      initialFocusRef={cancelRef}
      className="w-[440px] max-w-full"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-start gap-3">
          {icon && (
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-[var(--radius-md)] border border-accent/35 bg-accent-surface text-accent flex items-center justify-center shrink-0"
            >
              {icon}
            </span>
          )}
          <div className="space-y-1 min-w-0">
            <h2 className="text-[14px] font-semibold text-primary leading-snug">
              {title}
            </h2>
            <p className="text-[12.5px] text-secondary leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="h-8 max-md:h-11 px-3 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated text-[12px] font-medium text-primary transition-colors duration-150 cursor-pointer"
          >
            {cancelLabel}
          </button>
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              disabled={action.disabled}
              onClick={action.onClick}
              className={[
                "h-8 max-md:h-11 px-3 rounded-[var(--radius-sm)] text-[12px] transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                ACTION_TONES[action.tone ?? "accent"],
              ].join(" ")}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </ModalShell>
  );
}
