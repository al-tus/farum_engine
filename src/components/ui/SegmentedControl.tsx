import { useId } from "react";
import { motion } from "motion/react";
import { SPRING_TAB } from "../../lib/motion";

interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  ariaLabel?: string;
  accentActive?: boolean;
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  accentActive = false,
}: SegmentedControlProps<T>) {
  const pillLayoutId = `seg-pill-${useId()}`;

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex items-center p-[3px] rounded-[8px] bg-[var(--seg-track-bg)] border border-hairline gap-0.5 shrink-0"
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
              "relative h-[26px] px-3 rounded-[6px] text-[12px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap",
              isActive
                ? accentActive
                  ? "text-accent"
                  : "text-primary"
                : "text-muted hover:text-primary",
            ].join(" ")}
          >
            {isActive && (
              <motion.span
                layoutId={pillLayoutId}
                transition={SPRING_TAB}
                aria-hidden="true"
                className={[
                  "absolute inset-0 rounded-[6px] pointer-events-none",
                  accentActive
                    ? "bg-accent-surface border border-accent/35"
                    : "bg-[var(--seg-pill-bg)] border border-[var(--seg-pill-border)]",
                ].join(" ")}
              />
            )}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
