import { AiImportIcon } from "../ui/Icons";

interface AiImportTriggerButtonProps {
  onClick: () => void;
  label?: string;
  title?: string;
  disabled?: boolean;
  compact?: boolean;
  iconOnly?: boolean;
  className?: string;
}

export function AiImportTriggerButton({
  onClick,
  label = "Через ИИ",
  title = "Сгенерировать и импортировать данные через внешнюю нейросеть",
  disabled = false,
  compact = false,
  iconOnly = false,
  className = "",
}: AiImportTriggerButtonProps) {
  return (
    <button
      type="button"
      data-press="none"
      disabled={disabled}
      title={title}
      aria-label={iconOnly ? title : undefined}
      onClick={onClick}
      className={[
        iconOnly
          ? "w-9 h-9 justify-center rounded-[var(--radius-md)] bg-surface"
          : compact
            ? "h-[30px] px-2.5 text-[11.5px] rounded-[var(--radius-sm)] bg-elevated/60"
            : "h-8 px-3 text-[12px] rounded-[var(--radius-sm)] bg-elevated/60",
        "border border-hairline text-secondary font-medium",
        "hover:border-accent/50 hover:text-primary active:scale-[0.97] transition-all duration-150",
        "inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer",
        "disabled:opacity-50 disabled:pointer-events-none shrink-0",
        className,
      ].join(" ")}
    >
      <span
        aria-hidden="true"
        className="text-accent shrink-0 inline-flex items-center justify-center"
      >
        <AiImportIcon
          className={iconOnly ? "w-4 h-4" : "w-3.5 h-3.5"}
          strokeWidth={1.7}
        />
      </span>
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}
