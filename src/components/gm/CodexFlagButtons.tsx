import { PinIcon, ShowIcon } from "../ui/Icons";

interface CodexFlagButtonsProps {
  isActive: boolean;
  isPinned: boolean;
  onToggleActive: () => void;
  onTogglePinned: () => void;
  /** `sm` 28px for the modal header (icon-only pin), `md` 32px in the form. */
  size?: "sm" | "md";
}

const flagClass = (isOn: boolean, layout: string) =>
  [
    layout,
    "rounded-[var(--radius-sm)] border text-[12px] font-medium whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0",
    isOn
      ? "border-accent/50 bg-accent-surface text-primary"
      : "bg-recessed border-hairline text-secondary hover:text-primary",
  ].join(" ");

/** "В сцене" and "Закреплён" switches of a Codex entry. */
export function CodexFlagButtons({
  isActive,
  isPinned,
  onToggleActive,
  onTogglePinned,
  size = "md",
}: CodexFlagButtonsProps) {
  const isSmall = size === "sm";

  return (
    <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
      <button
        type="button"
        aria-pressed={isActive}
        onClick={onToggleActive}
        title="Включить в текущую сцену или убрать из неё"
        className={flagClass(isActive, isSmall ? "h-7 px-2" : "h-8 px-2.5")}
      >
        <ShowIcon
          className={`w-3.5 h-3.5 shrink-0 ${isActive ? "text-accent" : ""}`}
          strokeWidth={1.6}
        />
        <span>В сцене</span>
      </button>
      <button
        type="button"
        aria-pressed={isPinned}
        aria-label="Всегда в промпте (закрепить)"
        title="Всегда в промпте (закрепить)"
        onClick={onTogglePinned}
        className={flagClass(
          isPinned,
          isSmall ? "h-7 w-7" : "h-8 w-8 sm:w-auto sm:px-2.5"
        )}
      >
        <PinIcon
          className={`w-3.5 h-3.5 shrink-0 ${isPinned ? "text-accent" : ""}`}
          strokeWidth={1.6}
        />
        {!isSmall && <span className="hidden sm:inline">Закреплён</span>}
      </button>
    </div>
  );
}
