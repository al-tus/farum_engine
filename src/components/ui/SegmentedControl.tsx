import { useId, useRef, type KeyboardEvent } from "react";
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
  size?: "sm" | "md";
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  accentActive = false,
  size = "md",
}: SegmentedControlProps<T>) {
  const pillLayoutId = `seg-pill-${useId()}`;
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIndex = (index + 1) % options.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIndex = (index - 1 + options.length) % options.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = options.length - 1;
    }

    if (nextIndex === -1) return;
    e.preventDefault();
    const nextOption = options[nextIndex];
    if (!nextOption) return;
    onChange(nextOption.value);
    optionRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={[
        "inline-flex items-center rounded-[var(--radius-md)] bg-[var(--seg-track-bg)] border border-[var(--seg-track-border)] gap-0.5 shrink-0",
        size === "sm" ? "p-[2px]" : "p-[3px]",
      ].join(" ")}
    >
      {options.map((option, index) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              optionRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={[
              "relative rounded-[var(--radius-sm)] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap",
              size === "sm"
                ? "h-[22px] px-2 text-[11px]"
                : "h-[26px] px-3 text-[12px]",
              isActive
                ? accentActive
                  ? "text-accent"
                  : "text-[var(--inspector-ink)]"
                : "text-[var(--inspector-ink-muted)] hover:text-[var(--inspector-ink)]",
            ].join(" ")}
          >
            {isActive && (
              <motion.span
                layoutId={pillLayoutId}
                transition={SPRING_TAB}
                aria-hidden="true"
                className={[
                  "absolute inset-0 rounded-[var(--radius-sm)] pointer-events-none",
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
