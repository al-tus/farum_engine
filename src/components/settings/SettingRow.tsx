import type { ReactNode } from "react";

interface SettingRowProps {
  title: string;
  description?: string;
  categoryBadge?: string;
  stacked?: boolean;
  children: ReactNode;
}

export function SettingRow({
  title,
  description,
  categoryBadge,
  stacked = false,
  children,
}: SettingRowProps) {
  if (stacked) {
    return (
      <div className="py-3.5 first:pt-0 last:pb-0 space-y-2.5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-primary">
              {title}
            </span>
            {categoryBadge && (
              <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[10.5px] font-medium">
                {categoryBadge}
              </span>
            )}
          </div>
          {description && (
            <p className="text-[12px] leading-[1.45] text-muted">
              {description}
            </p>
          )}
        </div>
        <div>{children}</div>
      </div>
    );
  }

  return (
    <div className="py-3.5 first:pt-0 last:pb-0 flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-medium text-primary">{title}</span>
          {categoryBadge && (
            <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[10.5px] font-medium">
              {categoryBadge}
            </span>
          )}
        </div>
        {description && (
          <p className="text-[12px] leading-[1.45] text-muted">{description}</p>
        )}
      </div>
      <div className="w-full sm:w-auto sm:shrink-0">{children}</div>
    </div>
  );
}

interface SettingGroupProps {
  title?: string;
  children: ReactNode;
}

export function SettingGroup({ title, children }: SettingGroupProps) {
  return (
    <section className="space-y-3">
      {title && (
        <h3 className="text-[11px] font-medium uppercase tracking-wider text-muted pb-1 border-b border-hairline">
          {title}
        </h3>
      )}
      <div className="divide-y divide-hairline">{children}</div>
    </section>
  );
}
