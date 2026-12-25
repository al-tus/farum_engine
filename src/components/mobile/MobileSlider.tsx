import { useState } from "react";

interface MobileSliderProps {
  id?: string;
  ariaLabel?: string;
  min?: number;
  max?: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  ticks?: number;
}

/**
 * Touch-friendly Fatum gradient slider (FatumSlider from UI Kit v2.0).
 * Uses an invisible native <input type="range"> overlay for native touch, keyboard & a11y.
 */
export function MobileSlider({
  id,
  ariaLabel,
  min = 0,
  max = 100,
  step = 1,
  value,
  onChange,
  disabled = false,
  ticks = 0,
}: MobileSliderProps) {
  const [active, setActive] = useState(false);
  const safeVal = Math.max(min, Math.min(max, Number(value)));
  const percent = max > min ? ((safeVal - min) / (max - min)) * 100 : 0;

  return (
    <div
      className={[
        "relative w-full h-11 flex items-center select-none touch-pan-y",
        disabled ? "opacity-45" : "opacity-100",
      ].join(" ")}
    >
      {/* Native range input for touch & a11y */}
      <input
        id={id}
        aria-label={ariaLabel}
        type="range"
        min={min}
        max={max}
        step={step}
        value={safeVal}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerDown={() => setActive(true)}
        onPointerUp={() => setActive(false)}
        onPointerCancel={() => setActive(false)}
        onBlur={() => setActive(false)}
        className={[
          "peer absolute inset-0 w-full h-full m-0 opacity-0 z-[2]",
          disabled ? "cursor-default" : "cursor-pointer",
        ].join(" ")}
      />

      {/* Background track */}
      <div className="relative w-full h-[6px] rounded-full bg-[var(--control-track-off)] border border-[var(--control-border-off)] overflow-hidden">
        {/* Filled accent bar */}
        <div
          className="absolute left-0 top-0 bottom-0 rounded-full bg-accent"
          style={{
            width: `${percent}%`,
            transition: active ? "none" : "width 0.08s ease-out",
          }}
        />
      </div>

      {/* Optional discrete ticks */}
      {ticks > 1 && (
        <div className="absolute left-[10px] right-[10px] flex justify-between pointer-events-none">
          {Array.from({ length: ticks }).map((_, i) => (
            <span
              key={i}
              className="w-[2px] h-[2px] rounded-full bg-primary/30"
            />
          ))}
        </div>
      )}

      {/* Custom thumb */}
      <div
        aria-hidden="true"
        className="absolute w-[22px] h-[22px] rounded-full bg-elevated border-[2.5px] border-accent pointer-events-none peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)]"
        style={{
          left: `calc(${percent}% - 11px)`,
          boxShadow: active
            ? "0 0 0 7px var(--accent-subtle), var(--shadow-thumb)"
            : "var(--shadow-thumb)",
          transform: active ? "scale(1.1)" : "scale(1)",
          transition: active
            ? "transform 0.1s ease, box-shadow 0.12s ease"
            : "left 0.08s ease-out, transform 0.12s ease, box-shadow 0.12s ease",
        }}
      />
    </div>
  );
}
