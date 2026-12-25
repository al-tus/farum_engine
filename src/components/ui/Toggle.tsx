import { useState } from "react";
import { motion } from "motion/react";
import { SPRING_TACTILE } from "../../lib/motion";

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
  size?: "sm" | "md";
  disabled?: boolean;
}

export function Toggle({
  checked,
  onChange,
  ariaLabel,
  size = "md",
  disabled = false,
}: ToggleProps) {
  const [isPressed, setIsPressed] = useState(false);
  const isSmall = size === "sm";

  return (
    <button
      type="button"
      disabled={disabled}
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      data-press="none"
      onPointerDown={() => setIsPressed(true)}
      onPointerUp={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
      onPointerLeave={() => setIsPressed(false)}
      onClick={() => onChange(!checked)}
      className={[
        "hit-area relative rounded-full border flex items-center transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0",
        isSmall ? "w-8 h-[18px] px-[2.5px]" : "w-9 h-5 px-[3px]",
        checked
          ? "justify-end bg-accent border-accent"
          : "justify-start bg-[var(--control-track-off)] border-[var(--control-border-off)] hover:border-[var(--control-border-off-hover)]",
      ].join(" ")}
    >
      <motion.span
        layout
        aria-hidden="true"
        animate={{
          width: isSmall ? (isPressed ? 14 : 12) : isPressed ? 16 : 14,
        }}
        transition={SPRING_TACTILE}
        className={[
          "block rounded-full shadow-[var(--shadow-thumb)]",
          isSmall ? "h-3" : "h-3.5",
          checked
            ? "bg-[var(--control-thumb-on)]"
            : "bg-[var(--control-thumb-off)]",
        ].join(" ")}
      />
    </button>
  );
}
