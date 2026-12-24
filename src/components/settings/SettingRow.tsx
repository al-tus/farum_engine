import type { ReactNode } from "react";

interface SettingRowProps {
  title: string;
  description?: string;
  categoryBadge?: string;
  stacked?: boolean;
  dimmed?: boolean;
  children: ReactNode;
}

export function SettingRow({
  title,
  description,
  categoryBadge,
  stacked = false,
  dimmed = false,
  children,
}: SettingRowProps) {
  if (stacked) {
    return (
      <div
        className={[
          "px-[18px] py-3.5 space-y-2.5 transition-opacity duration-150",
          dimmed ? "opacity-45 pointer-events-none" : "",
        ].join(" ")}
      >
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="text-[13.5px] font-medium text-primary">
              {title}
            </span>
            {categoryBadge && (
              <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-surface border border-accent/30 text-accent text-[10.5px] font-medium">
                {categoryBadge}
              </span>
            )}
          </div>
          {description && (
            <p className="text-[12.5px] leading-[1.45] text-muted">
              {description}
            </p>
          )}
        </div>
        <div>{children}</div>
      </div>
    );
  }

  return (
    <div
      className={[
        "px-[18px] py-3.5 flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 transition-opacity duration-150",
        dimmed ? "opacity-45 pointer-events-none" : "",
      ].join(" ")}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2">
          <span className="text-[13.5px] font-medium text-primary">
            {title}
          </span>
          {categoryBadge && (
            <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-surface border border-accent/30 text-accent text-[10.5px] font-medium">
              {categoryBadge}
            </span>
          )}
        </div>
        {description && (
          <p className="text-[12.5px] leading-[1.45] text-muted">
            {description}
          </p>
        )}
      </div>
      <div className="w-full sm:w-auto sm:shrink-0">{children}</div>
    </div>
  );
}

interface SettingGroupProps {
  title?: string;
  danger?: boolean;
  children: ReactNode;
}

export function SettingGroup({
  title,
  danger = false,
  children,
}: SettingGroupProps) {
  return (
    <section className="space-y-2.5">
      {title && (
        <h3
          className={[
            "text-[13px] font-medium",
            danger ? "text-danger" : "text-primary",
          ].join(" ")}
        >
          {title}
        </h3>
      )}
      <div
        className={[
          "rounded-[12px] bg-[var(--inspector-card-bg)] border divide-y divide-[var(--inspector-divider)] overflow-hidden",
          danger ? "border-danger/30" : "border-hairline",
        ].join(" ")}
      >
        {children}
      </div>
    </section>
  );
}
