import { useState } from "react";
import { EditIcon } from "../ui/Icons";

interface InspectorInlineFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function InspectorInlineField({
  label,
  value,
  onChange,
  onCommit,
  placeholder,
  className,
  disabled = false,
}: InspectorInlineFieldProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <label className={["block min-w-0", disabled ? "opacity-50" : "", className ?? ""].join(" ")}>
      <span className="block text-[11px] text-[var(--inspector-ink-muted)] mb-1">
        {label}
      </span>
      <span
        className={[
          "group relative flex items-center rounded-[var(--radius-sm)] border has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent)] transition-[background-color,border-color] duration-150",
          isFocused
            ? "border-accent bg-[var(--inspector-input-focus-bg)]"
            : "border-[var(--inspector-border)] bg-[var(--inspector-input-bg)]",
          !isFocused && !disabled
            ? "hover:bg-[var(--inspector-surface-hover)] hover:border-accent/40"
            : "",
        ].join(" ")}
      >
        <input
          type="text"
          value={value}
          disabled={disabled}
          title={value || undefined}
          onFocus={() => setIsFocused(true)}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            setIsFocused(false);
            onCommit();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          placeholder={placeholder}
          className="w-full min-w-0 h-7 bg-transparent pl-2 pr-6 text-[12px] text-[var(--inspector-ink)] placeholder:text-[var(--inspector-ink-muted)] focus:outline-none disabled:cursor-not-allowed text-ellipsis"
        />
        <EditIcon
          aria-hidden="true"
          className={[
            "pointer-events-none absolute right-1.5 w-2.5 h-2.5 transition-[color,opacity] duration-150",
            isFocused || disabled
              ? "opacity-0"
              : "text-[var(--inspector-ink-muted)] group-hover:text-accent",
          ].join(" ")}
          strokeWidth={1.6}
        />
      </span>
    </label>
  );
}
