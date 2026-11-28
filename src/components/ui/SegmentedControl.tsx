interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  ariaLabel?: string;
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex items-center p-0.5 rounded-[var(--radius-sm)] bg-recessed border border-hairline gap-0.5 shrink-0"
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => onChange(option.value)}
            className={[
              "h-7 px-2.5 rounded-[5px] text-[12px] font-medium transition-colors duration-150 cursor-pointer border",
              isActive
                ? "bg-elevated text-primary border-hairline"
                : "bg-transparent text-muted hover:text-primary border-transparent",
            ].join(" ")}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
