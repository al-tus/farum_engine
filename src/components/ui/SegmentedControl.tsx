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
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: SegmentedControlProps<T>) {
  const pillLayoutId = `seg-pill-${useId()}`;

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
              "relative h-7 px-2.5 rounded-[5px] text-[12px] font-medium transition-colors duration-150 cursor-pointer",
              isActive ? "text-primary" : "text-muted hover:text-primary",
            ].join(" ")}
          >
            {isActive && (
              <motion.span
                layoutId={pillLayoutId}
                transition={SPRING_TAB}
                aria-hidden="true"
                className="absolute inset-0 rounded-[5px] bg-elevated border border-hairline pointer-events-none"
              />
            )}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
