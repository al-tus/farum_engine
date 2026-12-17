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
        ? "linear-gradient(90deg, #C76F2E 0%, #F5B056 100%)"
        : "linear-gradient(90deg, #B8422E 0%, #DB5A42 55%, #F07A62 100%)";

  return (
    <div
      role="progressbar"
      aria-valuenow={indeterminate ? undefined : pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className="relative w-full rounded-full bg-[#222222] overflow-hidden"
      style={{
        height,
        boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.6)",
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
                ? "0 0 10px rgba(240, 122, 98, 0.35)"
                : "none",
          }}
        />
      )}
    </div>
  );
}
