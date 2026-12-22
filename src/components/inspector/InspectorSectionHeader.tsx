import type { ReactNode } from "react";

interface InspectorSectionHeaderProps {
  title: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  tone?: "default" | "accent";
  className?: string;
}

export function InspectorSectionHeader({
  title,
  icon,
  action,
  tone = "default",
  className,
}: InspectorSectionHeaderProps) {
  return (
    <div
      className={[
        "flex items-center justify-between gap-2 min-w-0",
        className ?? "",
      ].join(" ")}
    >
      <div
        className={[
          "flex items-center gap-1.5 min-w-0 text-[12px] font-medium leading-tight",
          tone === "accent" ? "text-accent" : "text-[var(--inspector-ink)]",
        ].join(" ")}
      >
        {icon && (
          <span
            aria-hidden="true"
            className={[
              "shrink-0 flex items-center",
              tone === "accent"
                ? "text-accent"
                : "text-[var(--inspector-ink-muted)]",
            ].join(" ")}
          >
            {icon}
          </span>
        )}
        <span className="truncate">{title}</span>
      </div>
      {action && (
        <div className="shrink-0 flex items-center gap-1.5">{action}</div>
      )}
    </div>
  );
}
