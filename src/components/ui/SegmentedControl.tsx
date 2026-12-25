import { useId, useRef, type KeyboardEvent } from "react";
import { motion } from "motion/react";
import { SPRING_TAB } from "../../lib/motion";

interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** For options that preview their own typeface. */
  labelClassName?: string;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  ariaLabel?: string;
  accentActive?: boolean;
  /** `sm` 28px, `md` 32px, `touch` 44px segments for mobile screens. */
  size?: "sm" | "md" | "touch";
  /** Equal segments across the whole row; always on for `touch`. */
  fullWidth?: boolean;
  /** `tabs` when the control switches panels instead of setting a value. */
  semantics?: "radio" | "tabs";
  disabled?: boolean;
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  accentActive = false,
  size = "md",
  fullWidth = false,
  semantics = "radio",
  disabled = false,
}: SegmentedControlProps<T>) {
  const pillLayoutId = `seg-pill-${useId()}`;
  const isTouch = size === "touch";
  const isWide = fullWidth || isTouch;
  const isTabs = semantics === "tabs";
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
      role={isTabs ? "tablist" : "radiogroup"}
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      className={[
        "items-center bg-[var(--seg-track-bg)] border border-[var(--seg-track-border)] shrink-0",
        isWide ? "flex w-full" : "inline-flex",
        isTouch
          ? "rounded-[var(--radius-touch)] gap-1 p-1"
          : "rounded-[var(--radius-md)] gap-0.5 p-0.5",
        isTouch ? "" : size === "sm" ? "h-7" : "h-8",
        disabled ? "opacity-50" : "",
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
            data-press="none"
            disabled={disabled}
            role={isTabs ? "tab" : "radio"}
            aria-checked={isTabs ? undefined : isActive}
            aria-selected={isTabs ? isActive : undefined}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={[
              "relative font-medium transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap",
              isWide ? "flex-1 min-w-0" : "",
              isTouch
                ? "h-11 px-2 rounded-[var(--radius-lg)] text-[14px]"
                : size === "sm"
                  ? "h-full px-2 rounded-[var(--radius-sm)] text-[11px]"
                  : "h-full px-3 rounded-[var(--radius-sm)] text-[12px]",
              isActive
                ? accentActive
                  ? "text-accent"
                  : "text-primary"
                : "text-secondary hover:text-primary",
            ].join(" ")}
          >
            {isActive && (
              <motion.span
                layoutId={pillLayoutId}
                transition={SPRING_TAB}
                aria-hidden="true"
                className={[
                  "absolute inset-0 pointer-events-none",
                  isTouch
                    ? "rounded-[var(--radius-lg)]"
                    : "rounded-[var(--radius-sm)]",
                  accentActive
                    ? "bg-accent-surface border border-accent/35"
                    : "bg-[var(--seg-pill-bg)] border border-[var(--seg-pill-border)]",
                ].join(" ")}
              />
            )}
            <span
              className={[
                "relative z-10",
                isWide ? "block truncate" : "",
                option.labelClassName ?? "",
              ].join(" ")}
            >
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
