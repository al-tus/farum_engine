import type { SelectHTMLAttributes } from "react";
import { ChevronDownIcon } from "./Icons";

interface SelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  /** `sm` 28px, `md` 32px, `touch` 44px for mobile screens. */
  size?: "sm" | "md" | "touch";
  tone?: "default" | "story";
  /** Applied to the wrapper: width, flex, margins. */
  className?: string;
  /** Monospace value, for model ids. */
  mono?: boolean;
}

const SIZES = {
  sm: "h-7 pl-2 pr-7 text-[12px] rounded-[var(--radius-sm)]",
  md: "h-8 pl-2.5 pr-7 text-[12.5px] rounded-[var(--radius-sm)]",
  // 16px keeps iOS from zooming the page on focus.
  touch: "h-11 pl-3.5 pr-9 text-[16px] rounded-[var(--radius-touch)]",
} as const;

const TONES = {
  default:
    "bg-input border-hairline text-primary hover:border-[var(--control-border-off-hover)]",
  story:
    "bg-story-desk border-story-border text-story-ink hover:border-[var(--control-border-off-hover)]",
} as const;

/** Native `<select>` with the shared control chrome; the list stays native. */
export function Select({
  size = "md",
  tone = "default",
  mono = false,
  className = "w-full",
  children,
  ...props
}: SelectProps) {
  return (
    <span className={`relative inline-flex min-w-0 ${className}`}>
      <select
        {...props}
        className={[
          "peer w-full min-w-0 appearance-none truncate border focus:border-accent disabled:opacity-50 disabled:cursor-not-allowed transition-[border-color,background-color] duration-150 cursor-pointer",
          SIZES[size],
          TONES[tone],
          mono ? "font-mono" : "",
        ].join(" ")}
      >
        {children}
      </select>
      <ChevronDownIcon
        aria-hidden="true"
        className={[
          "pointer-events-none absolute top-1/2 -translate-y-1/2 peer-disabled:opacity-50",
          size === "touch" ? "right-3 w-4 h-4" : "right-2 w-3.5 h-3.5",
          tone === "story" ? "text-story-ink-muted" : "text-secondary",
        ].join(" ")}
        strokeWidth={1.6}
      />
    </span>
  );
}
