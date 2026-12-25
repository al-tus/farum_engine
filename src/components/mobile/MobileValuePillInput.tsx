import { useEffect, useState } from "react";

interface MobileValuePillInputProps {
  value: number;
  displayValue: string;
  min: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

/**
 * Tappable coral value pill that turns into a decimal/numeric text input on tap
 * (ValuePillInput from Fatum Mobile UI Kit v2.0).
 */
export function MobileValuePillInput({
  value,
  displayValue,
  min,
  max,
  onChange,
  disabled = false,
}: MobileValuePillInputProps) {
  const [editing, setEditing] = useState(false);
  const [raw, setRaw] = useState(String(value));

  useEffect(() => {
    if (!editing) setRaw(String(value));
  }, [value, editing]);

  const commit = () => {
    setEditing(false);
    const parsed = Number(String(raw).replace(",", ".").replace(/\s+/g, ""));
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(min, Math.min(max, parsed));
      onChange(clamped);
    } else {
      setRaw(String(value));
    }
  };

  if (disabled) {
    return (
      <span className="px-2.5 py-1 rounded-[var(--radius-lg)] bg-elevated text-secondary text-[13px] font-medium whitespace-nowrap shrink-0">
        {displayValue}
      </span>
    );
  }

  if (editing) {
    return (
      <input
        type="text"
        inputMode="decimal"
        autoFocus
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setRaw(String(value));
            setEditing(false);
          }
        }}
        className="w-[88px] h-[30px] px-2 rounded-[var(--radius-lg)] border border-accent bg-input text-primary text-[14px] text-right tabular-nums shrink-0"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      title="Нажмите, чтобы ввести вручную"
      className="touch-hit h-[30px] px-2.5 rounded-[var(--radius-lg)] bg-accent-subtle active:opacity-80 text-accent text-[14px] font-medium tabular-nums whitespace-nowrap cursor-pointer shrink-0"
    >
      {displayValue}
    </button>
  );
}
