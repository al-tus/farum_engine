import { OpenAI } from "@lobehub/icons";

interface AiImportTriggerButtonProps {
  onClick: () => void;
  label?: string;
  title?: string;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}

export function AiImportTriggerButton({
  onClick,
  label = "Через ИИ",
  title = "Сгенерировать и импортировать данные через внешнюю нейросеть",
  disabled = false,
  compact = false,
  className = "",
}: AiImportTriggerButtonProps) {
  return (
    <button
      type="button"
      data-press="none"
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={[
        compact ? "h-[30px] px-2.5 text-[11.5px]" : "h-8 px-3 text-[12px]",
        "rounded-md border border-hairline bg-elevated/60 text-muted font-medium",
        "hover:border-accent/50 hover:text-primary active:scale-[0.97] transition-all duration-150",
        "inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer",
        "disabled:opacity-50 disabled:pointer-events-none shrink-0",
        className,
      ].join(" ")}
    >
      <span
        aria-hidden="true"
        className="animate-ai-orb inline-flex items-center justify-center origin-center shrink-0"
      >
        <OpenAI size={15} aria-hidden />
      </span>
      <span>{label}</span>
    </button>
  );
}
