interface DiscardChangesBarProps {
  onContinue: () => void;
  onDiscard: () => void;
  /** Bordered card with touch-sized buttons, for mobile sheets. */
  touch?: boolean;
}

/** Inline "close without saving?" prompt shown under a dialog header. */
export function DiscardChangesBar({
  onContinue,
  onDiscard,
  touch = false,
}: DiscardChangesBarProps) {
  const button = touch
    ? "h-11 px-3.5 rounded-[var(--radius-lg)] text-[13px]"
    : "h-7 px-2.5 rounded-[var(--radius-sm)] text-[12px]";

  return (
    <div
      role="alert"
      className={
        touch
          ? "px-3.5 py-3 rounded-[var(--radius-touch)] border border-warning/35 bg-canvas flex flex-col gap-2.5 text-[13px]"
          : "px-5 py-2.5 border-b border-warning/35 bg-surface flex items-center justify-between gap-3 text-[12px] shrink-0"
      }
    >
      <span className="text-primary min-w-0">
        Есть несохранённые изменения. Закрыть без сохранения?
      </span>
      <div className="flex items-center justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onContinue}
          className={`${button} border border-hairline bg-elevated text-secondary hover:text-primary font-medium transition-colors duration-150 cursor-pointer`}
        >
          Продолжить
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className={`${button} border border-danger/35 bg-danger-subtle text-danger hover:bg-danger/25 font-medium transition-colors duration-150 cursor-pointer`}
        >
          Не сохранять
        </button>
      </div>
    </div>
  );
}
