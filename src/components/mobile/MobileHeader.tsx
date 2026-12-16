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
        "shrink-0 bg-[#0A0A0A] border-b border-[#1F1F1F] px-1 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-2 flex items-center gap-1 text-[#F2F2F2]",
        className,
      ].join(" ")}
    >
      {left}
      <div className="flex-1 min-w-0 flex items-center">{center}</div>
      {right}
    </header>
  );
}
