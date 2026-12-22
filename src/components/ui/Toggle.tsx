import { useState } from "react";
import { motion } from "motion/react";
import { SPRING_TACTILE } from "../../lib/motion";

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
  size?: "sm" | "md";
}

export function Toggle({
  checked,
  onChange,
  ariaLabel,
  size = "md",
}: ToggleProps) {
  const [isPressed, setIsPressed] = useState(false);
  const isSmall = size === "sm";

  return (
    <button
      type="button"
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
        "relative rounded-full border flex items-center transition-colors duration-150 cursor-pointer shrink-0",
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
          "block rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.45)]",
          isSmall ? "h-3" : "h-3.5",
          checked
            ? "bg-[var(--control-thumb-on)]"
            : "bg-[var(--control-thumb-off)]",
        ].join(" ")}
      />
    </button>
  );
}
