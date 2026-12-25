import { useEffect, useState } from "react";

interface SliderFieldProps {
  value: number;
  min: number;
  max: number;
  inputMax?: number;
  step: number;
  unit?: string;
  precision?: number;
  ariaLabel?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function SliderField({
  value,
  min,
  max,
  inputMax,
  step,
  unit,
  precision = 0,
  ariaLabel,
  disabled = false,
  onChange,
}: SliderFieldProps) {
  const effectiveInputMax = inputMax ?? max;
  const [textValue, setTextValue] = useState(() => value.toFixed(precision));

  useEffect(() => {
    setTextValue(value.toFixed(precision));
  }, [value, precision]);

  const sliderClamped = Math.min(max, Math.max(min, value));
  const percent = max > min ? ((sliderClamped - min) / (max - min)) * 100 : 0;

  const commitText = (raw: string) => {
    const parsed = Number(raw.replace(",", "."));
    if (Number.isNaN(parsed)) {
      setTextValue(value.toFixed(precision));
      return;
    }
    const next = Math.min(effectiveInputMax, Math.max(min, parsed));
    const rounded = Number(next.toFixed(precision));
    onChange(rounded);
    setTextValue(rounded.toFixed(precision));
  };

  return (
    <div
      className={[
        "flex items-center gap-3 w-full sm:w-auto shrink-0",
        disabled ? "opacity-50" : "",
      ].join(" ")}
    >
      <div className="relative flex-1 sm:flex-none sm:w-[132px] h-5 flex items-center">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={sliderClamped}
          disabled={disabled}
          aria-label={ariaLabel}
          onChange={(e) => onChange(Number(e.target.value))}
          className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed z-[2]"
        />
        <div className="w-full h-1 rounded-full bg-[var(--control-track-off)] overflow-hidden">
          <div
            className="h-full rounded-full bg-accent"
            style={{ width: `${percent}%` }}
          />
        </div>
        <div
          aria-hidden="true"
          className="w-[13px] h-[13px] rounded-full bg-[var(--control-thumb-off)] border border-[var(--control-border-off-hover)] shadow-[var(--shadow-thumb)] absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)]"
          style={{ left: `${percent}%` }}
        />
      </div>

      {/* Fixed width: tracks stay aligned whether or not a row has a unit. */}
      <div className="h-7 w-[84px] px-2.5 rounded-[var(--radius-sm)] bg-input border border-hairline focus-within:border-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent)] flex items-center justify-end gap-1 shrink-0 transition-colors duration-150">
        <input
          type="number"
          min={min}
          max={effectiveInputMax}
          step={step}
          value={textValue}
          disabled={disabled}
          aria-label={ariaLabel ? `${ariaLabel} (значение)` : undefined}
          onChange={(e) => {
            const nextRaw = e.target.value;
            setTextValue(nextRaw);
            const parsed = Number(nextRaw);
            if (
              !Number.isNaN(parsed) &&
              parsed >= min &&
              parsed <= effectiveInputMax
            ) {
              onChange(parsed);
            }
          }}
          onBlur={() => commitText(textValue)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              commitText(textValue);
            }
          }}
          className="flex-1 min-w-0 bg-transparent disabled:cursor-not-allowed font-mono text-[12px] text-primary text-right focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        />
        {unit && (
          <span className="text-[11px] font-mono text-secondary select-none shrink-0">
            {unit}
          </span>
        )}
      </div>
    </div>
  );
}
