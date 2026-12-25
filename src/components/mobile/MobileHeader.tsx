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
        "shrink-0 bg-canvas border-b border-hairline px-1 pb-1.5 pt-[max(0.375rem,env(safe-area-inset-top,0px))] flex items-center gap-1 text-primary",
        className,
      ].join(" ")}
    >
      {left}
      <div className="flex-1 min-w-0 flex items-center">{center}</div>
      {right}
    </header>
  );
}
