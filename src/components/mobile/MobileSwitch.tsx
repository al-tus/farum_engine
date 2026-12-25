interface MobileSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
  disabled?: boolean;
}

/**
 * Large 52x32 touch-friendly toggle matching the Fatum mobile design spec.
 */
export function MobileSwitch({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
}: MobileSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={[
        "touch-hit w-[52px] h-[32px] p-1 rounded-[16px] inline-flex items-center shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-45",
        checked ? "bg-accent justify-end" : "bg-[var(--control-track-off)] justify-start",
      ].join(" ")}
    >
      <span
        className={[
          "w-6 h-6 rounded-full shadow-sm block",
          checked ? "bg-[var(--control-thumb-on)]" : "bg-[var(--control-thumb-off)]",
        ].join(" ")}
      />
    </button>
  );
}
