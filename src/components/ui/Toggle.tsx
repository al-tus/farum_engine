import { useState } from "react";
import { motion } from "motion/react";
import { SPRING_TACTILE } from "../../lib/motion";

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
}

export function Toggle({ checked, onChange, ariaLabel }: ToggleProps) {
  const [isPressed, setIsPressed] = useState(false);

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
        "relative w-9 h-5 px-[2px] rounded-[var(--radius-sm)] border flex items-center transition-colors duration-150 cursor-pointer shrink-0",
        checked ? "justify-end bg-accent border-accent" : "justify-start bg-elevated border-hairline hover:border-primary/20",
      ].join(" ")}
    >
      <motion.span
        layout
        aria-hidden="true"
        animate={{ width: isPressed ? 17 : 14 }}
        transition={SPRING_TACTILE}
        className="block h-3.5 rounded-[3px] bg-primary"
      />
    </button>
  );
}
