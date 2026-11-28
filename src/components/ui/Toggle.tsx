interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
}

export function Toggle({ checked, onChange, ariaLabel }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={[
        "relative w-9 h-5 rounded-[var(--radius-sm)] border transition-colors duration-150 cursor-pointer shrink-0",
        checked
          ? "bg-accent border-accent"
          : "bg-elevated border-hairline hover:border-primary/20",
      ].join(" ")}
    >
      <span
        aria-hidden="true"
        className={[
          "block w-3.5 h-3.5 rounded-[3px] bg-primary transition-transform duration-150",
          checked ? "translate-x-[17px]" : "translate-x-[2px]",
        ].join(" ")}
      />
    </button>
  );
}
