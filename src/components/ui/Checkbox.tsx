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
        className={[
          "absolute inset-0 w-full h-full m-0 opacity-0 peer z-[1]",
          disabled ? "cursor-not-allowed" : "cursor-pointer",
        ].join(" ")}
      />
      <span
        aria-hidden="true"
        className={[
          boxSize,
          "rounded-[var(--radius-xs)] border flex items-center justify-center transition-colors duration-150",
          "peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)]",
          checked
            ? "bg-accent border-accent text-on-accent"
            : [
                "bg-input border-hairline",
                !disabled ? "hover:border-[var(--control-border-off-hover)]" : "",
              ].join(" "),
        ].join(" ")}
      >
        {checked && <CheckIcon className={iconSize} strokeWidth={1.6} />}
      </span>
    </span>
  );
}
