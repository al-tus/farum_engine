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
    <div className="flex items-center gap-3 w-full sm:w-[240px] shrink-0">
      <div className="relative flex-1 h-5 flex items-center">
        <div className="w-full h-[3px] rounded-[2px] bg-elevated border border-hairline overflow-hidden">
          <div
            className="h-full bg-accent"
            style={{ width: `${percent}%` }}
          />
        </div>
        <div
          aria-hidden="true"
          className="w-3 h-3 rounded-[3px] bg-primary border border-hairline absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none"
          style={{ left: `${percent}%` }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={sliderClamped}
          aria-label={ariaLabel}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <input
          type="number"
          min={min}
          max={effectiveInputMax}
          step={step}
          value={textValue}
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
          className="w-[76px] h-7 px-2 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent font-mono text-[12px] text-primary text-right focus:outline-none transition-colors duration-150 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        />
        {unit && (
          <span className="text-[11px] font-mono text-muted w-4">{unit}</span>
        )}
      </div>
    </div>
  );
}
