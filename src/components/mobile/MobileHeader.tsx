import type { ReactNode } from "react";

interface MobileHeaderProps {
  left?: ReactNode;
  center?: ReactNode;
  right?: ReactNode;
  className?: string;
}

/**
 * Standard 48x48 touch-target mobile top bar matching the Fatum mobile design system.
 */
export function MobileHeader({
  left,
  center,
  right,
  className = "",
}: MobileHeaderProps) {
  return (
    <header
      className={[
        "shrink-0 bg-canvas border-b border-hairline px-1 py-1.5 flex items-center gap-1 text-primary",
        className,
      ].join(" ")}
    >
      {left}
      <div className="flex-1 min-w-0 flex items-center">{center}</div>
      {right}
    </header>
  );
}
