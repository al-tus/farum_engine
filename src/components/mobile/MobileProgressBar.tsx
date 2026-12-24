interface MobileProgressBarProps {
  value?: number;
  variant?: "accent" | "success" | "warn";
  height?: number;
  indeterminate?: boolean;
}

/**
 * Custom progress bar from Fatum Mobile UI Kit v2.0 (FatumProgressBar).
 */
export function MobileProgressBar({
  value = 0,
  variant = "accent",
  height = 6,
  indeterminate = false,
}: MobileProgressBarProps) {
  const pct = Math.max(0, Math.min(100, value));
  const fillBg =
    variant === "success"
      ? "linear-gradient(90deg, #4E9E66 0%, #8FD6A0 100%)"
      : variant === "warn"
        ? "var(--warning)"
        : "var(--accent)";

  return (
    <div
      role="progressbar"
      aria-valuenow={indeterminate ? undefined : pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className="relative w-full rounded-full bg-[var(--control-track-off)] overflow-hidden"
      style={{
        height,
        boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.15)",
      }}
    >
      {indeterminate ? (
        <div
          className="fatum-indeterminate-bar absolute top-0 bottom-0 w-[42%] rounded-full"
          style={{ background: fillBg }}
        />
      ) : (
        <div
          className="h-full rounded-full transition-[width] duration-200 ease-out"
          style={{
            width: `${pct}%`,
            background: fillBg,
            boxShadow:
              variant === "accent"
                ? "0 0 10px var(--accent-subtle)"
                : "none",
          }}
        />
      )}
    </div>
  );
}
