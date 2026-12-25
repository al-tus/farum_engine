import { useState } from "react";
import { CloseIcon, PlusIcon, TextInput } from "../ui";

interface InspectorChipListProps {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  /** Text of the reveal button: "Добавить", "Цель". */
  addLabel: string;
  placeholder: string;
  /** Accessible name of the input: "Новый предмет". */
  inputLabel: string;
}

/** Short text items as removable chips with an inline add field. */
export function InspectorChipList({
  label,
  items,
  onChange,
  addLabel,
  placeholder,
  inputLabel,
}: InspectorChipListProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [draft, setDraft] = useState("");

  const commit = () => {
    const value = draft.trim();
    if (!value) return;
    setDraft("");
    setIsAdding(false);
    onChange([...items, value]);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-[var(--inspector-ink-muted)]">
          {label}
        </span>
        <button
          type="button"
          onClick={() => setIsAdding((v) => !v)}
          aria-expanded={isAdding}
          className="h-7 px-2 -mr-2 rounded-[var(--radius-sm)] text-[11px] text-accent hover:bg-accent-subtle inline-flex items-center gap-1 cursor-pointer"
        >
          {!isAdding && <PlusIcon className="w-3 h-3" strokeWidth={2} />}
          <span>{isAdding ? "Скрыть" : addLabel}</span>
        </button>
      </div>

      {items.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {items.map((item, idx) => (
            <span
              key={`${item}-${idx}`}
              className="inline-flex items-center max-w-full h-7 pl-2.5 rounded-full bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] text-[11px] text-[var(--inspector-ink-secondary)]"
            >
              <span title={item} className="truncate">
                {item}
              </span>
              <button
                type="button"
                aria-label={`Убрать: ${item}`}
                title="Убрать"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                className="w-7 h-full rounded-full flex items-center justify-center text-[var(--inspector-ink-muted)] hover:text-danger cursor-pointer shrink-0"
              >
                <CloseIcon className="w-3 h-3" strokeWidth={1.6} />
              </button>
            </span>
          ))}
        </div>
      )}

      {isAdding && (
        <div className="flex gap-1.5">
          <TextInput
            aria-label={inputLabel}
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commit();
              } else if (e.key === "Escape") {
                e.stopPropagation();
                setIsAdding(false);
              }
            }}
            placeholder={placeholder}
            className="flex-1 min-w-0"
            size="sm"
          />
          <button
            type="button"
            aria-label={addLabel}
            title={addLabel}
            disabled={!draft.trim()}
            onClick={commit}
            className="w-7 h-7 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/35 text-accent flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            <PlusIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
          </button>
        </div>
      )}
    </div>
  );
}
