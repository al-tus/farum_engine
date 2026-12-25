import type { ReactNode } from "react";
import type { CodexEntry } from "../../types";
import { AiGenerateIcon, Toggle } from "../ui";

interface InspectorCodexRowProps {
  entry: CodexEntry;
  subtitle: ReactNode;
  /** Included only because it is the current location: shown as a badge. */
  isCurrentLocation?: boolean;
  /** "В сцене" or "В главе", for the switch label. */
  scopeLabel: string;
  onOpen: () => void;
  onToggleActive: (active: boolean) => void;
}

const BADGE_CLASS =
  "h-7 px-2 rounded-[var(--radius-sm)] border text-[11px] inline-flex items-center shrink-0";

/** Codex entry in an inspector list: open on click, include on the right. */
export function InspectorCodexRow({
  entry,
  subtitle,
  isCurrentLocation = false,
  scopeLabel,
  onOpen,
  onToggleActive,
}: InspectorCodexRowProps) {
  return (
    <div className="px-3 py-2 flex items-center justify-between gap-2.5">
      <button
        type="button"
        data-press="none"
        onClick={onOpen}
        className="group text-left min-w-0 flex-1 cursor-pointer"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <span
            title={entry.name}
            className="text-[12.5px] font-medium text-[var(--inspector-ink)] group-hover:text-accent transition-colors truncate"
          >
            {entry.name}
          </span>
          {entry.updatedByAi && (
            <AiGenerateIcon className="w-3 h-3 text-accent shrink-0" />
          )}
        </span>
        <span className="text-[11px] text-[var(--inspector-ink-muted)] flex items-center gap-1 min-w-0">
          {subtitle}
        </span>
      </button>

      {entry.alwaysInclude ? (
        <button
          type="button"
          onClick={onOpen}
          title="Всегда включено в контекст. Изменить можно в Кодексе."
          className={`${BADGE_CLASS} bg-accent-subtle border-accent/35 font-medium text-accent hover:bg-accent-surface hit-area cursor-pointer`}
        >
          Всегда
        </button>
      ) : isCurrentLocation && !entry.isActiveInScene ? (
        <span
          title="Включено как текущая локация"
          className={`${BADGE_CLASS} bg-[var(--inspector-chip-bg)] border-[var(--inspector-border)] text-[var(--inspector-ink-muted)]`}
        >
          Локация
        </span>
      ) : (
        <Toggle
          size="sm"
          ariaLabel={`${scopeLabel}: ${entry.name}`}
          checked={entry.isActiveInScene}
          onChange={onToggleActive}
        />
      )}
    </div>
  );
}
