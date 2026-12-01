import { OpenAI } from "@lobehub/icons";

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
          ? "w-9 h-9 justify-center rounded-lg bg-[#121212]"
          : compact
            ? "h-[30px] px-2.5 text-[11.5px] rounded-md bg-elevated/60"
            : "h-8 px-3 text-[12px] rounded-md bg-elevated/60",
        "border border-hairline text-muted font-medium",
        "hover:border-accent/50 hover:text-primary active:scale-[0.97] transition-all duration-150",
        "inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer",
        "disabled:opacity-50 disabled:pointer-events-none shrink-0",
        className,
      ].join(" ")}
    >
      <span
        aria-hidden="true"
        className="animate-ai-orb shrink-0"
      >
        <OpenAI size={iconOnly ? 16 : 15} aria-hidden />
      </span>
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}
