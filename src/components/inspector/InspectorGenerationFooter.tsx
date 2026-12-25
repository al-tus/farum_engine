import { ParametersIcon } from "../ui/Icons";

interface InspectorGenerationFooterProps {
  modelId?: string | null;
  temperature: { enabled: boolean; value: number };
  onOpenSettings: () => void;
}

export function InspectorGenerationFooter({
  modelId,
  temperature,
  onOpenSettings,
}: InspectorGenerationFooterProps) {
  const temperatureLabel = temperature.enabled
    ? temperature.value.toFixed(2)
    : "—";
  const resolvedModel = modelId?.trim() || "Модель не выбрана";

  return (
    <div className="shrink-0 border-t border-[var(--inspector-border)] bg-[var(--inspector-rail-bg)] px-3.5 py-2">
      <button
        type="button"
        data-press="card"
        onClick={onOpenSettings}
        aria-label="Параметры генерации"
        title={
          modelId?.trim()
            ? `${modelId.trim()} · Параметры генерации`
            : "Параметры генерации"
        }
        className="w-full px-2.5 py-1.5 rounded-[var(--radius-md)] bg-[var(--inspector-surface)] hover:bg-[var(--inspector-surface-hover)] border border-[var(--inspector-border)] hover:border-accent/40 flex items-center justify-between gap-2.5 text-left transition-colors duration-150 cursor-pointer"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[12px] font-mono text-[var(--inspector-ink)] truncate">
              {resolvedModel}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[var(--inspector-ink-muted)] shrink-0">
              · T {temperatureLabel}
            </span>
          </div>
          <div className="text-[11px] text-[var(--inspector-ink-muted)] leading-tight mt-0.5 truncate">
            Параметры генерации
          </div>
        </div>
        <ParametersIcon
          className="w-3.5 h-3.5 text-[var(--inspector-ink-muted)] shrink-0"
          strokeWidth={1.6}
        />
      </button>
    </div>
  );
}
