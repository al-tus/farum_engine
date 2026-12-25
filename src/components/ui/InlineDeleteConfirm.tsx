interface InlineDeleteConfirmProps {
  onCancel: () => void;
  onConfirm: () => void;
  /** Pushed to the left edge; hidden in narrow rows by default. */
  prompt?: string;
  isBusy?: boolean;
  /** Adds the item name for screen readers: "Удалить: Вейра". */
  itemName?: string;
}

/** Second step of an in-row delete: "Удалить?" with Cancel and Delete. */
export function InlineDeleteConfirm({
  onCancel,
  onConfirm,
  prompt = "Удалить?",
  isBusy = false,
  itemName,
}: InlineDeleteConfirmProps) {
  return (
    <div role="group" aria-label={prompt} className="flex items-center gap-1 shrink-0">
      <span className="text-[11px] text-secondary mr-0.5 hidden sm:inline">
        {prompt}
      </span>
      <button
        type="button"
        disabled={isBusy}
        onClick={onCancel}
        className="h-7 px-2 rounded-[var(--radius-sm)] border border-hairline bg-recessed text-[11px] text-secondary hover:text-primary disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
      >
        Отмена
      </button>
      <button
        type="button"
        disabled={isBusy}
        onClick={onConfirm}
        aria-label={itemName ? `Удалить: ${itemName}` : undefined}
        className="h-7 px-2 rounded-[var(--radius-sm)] bg-danger hover:bg-danger/90 text-[11px] font-semibold text-on-accent disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
      >
        {isBusy ? "Удаление…" : "Удалить"}
      </button>
    </div>
  );
}
