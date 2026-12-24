import { CheckIcon } from "./Icons";

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  size?: "sm" | "md";
  className?: string;
}

export function Checkbox({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  size = "md",
  className = "",
}: CheckboxProps) {
  const boxSize = size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4";
  const iconSize = size === "sm" ? "w-2.5 h-2.5" : "w-3 h-3";

  return (
    <span
      className={[
        "relative inline-flex items-center justify-center shrink-0",
        disabled ? "opacity-50" : "",
        className,
      ].join(" ")}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span
        aria-hidden="true"
        className={[
          boxSize,
          "rounded-[4px] border flex items-center justify-center transition-colors duration-150",
          "peer-focus-visible:ring-1 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-canvas",
          checked
            ? "bg-accent border-accent text-on-accent"
            : "bg-[var(--inspector-input-bg)] border-[var(--inspector-border)] hover:border-accent/50",
        ].join(" ")}
      >
        {checked && <CheckIcon className={iconSize} strokeWidth={2.8} />}
      </span>
    </span>
  );
}
