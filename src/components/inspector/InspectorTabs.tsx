import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { motion } from "motion/react";
import { SPRING_TAB } from "../../lib/motion";

export interface InspectorTabItem<T extends string> {
  id: T;
  label: string;
}

interface InspectorTabsProps<T extends string> {
  tabs: InspectorTabItem<T>[];
  activeTab: T;
  onChangeTab: (tab: T) => void;
  ariaLabel: string;
  idPrefix: string;
  layoutId: string;
  belowTrack?: ReactNode;
}

export function InspectorTabs<T extends string>({
  tabs,
  activeTab,
  onChangeTab,
  ariaLabel,
  idPrefix,
  layoutId,
  belowTrack,
}: InspectorTabsProps<T>) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = -1;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % tabs.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex === -1) return;
    e.preventDefault();
    const nextTab = tabs[nextIndex];
    if (!nextTab) return;
    onChangeTab(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      className={[
        "px-3.5 border-b border-[var(--inspector-border)] shrink-0 flex flex-col gap-2",
        belowTrack ? "pt-[7px] pb-2.5" : "h-12 justify-center",
      ].join(" ")}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="w-full flex items-center p-[3px] rounded-[var(--radius-md)] bg-[var(--seg-track-bg)] border border-[var(--inspector-border)] gap-0.5"
      >
        {tabs.map((tab, index) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`${idPrefix}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`${idPrefix}-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChangeTab(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={[
                "relative flex-1 h-[26px] px-1.5 rounded-[var(--radius-sm)] text-[12px] font-medium transition-colors duration-150 cursor-pointer flex items-center justify-center whitespace-nowrap min-w-0",
                isActive
                  ? "text-accent"
                  : "text-[var(--inspector-ink-muted)] hover:text-[var(--inspector-ink)]",
              ].join(" ")}
            >
              {isActive && (
                <motion.span
                  layoutId={layoutId}
                  transition={SPRING_TAB}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[var(--radius-sm)] bg-accent-surface border border-accent/35 pointer-events-none"
                />
              )}
              <span className="relative z-10 truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>
      {belowTrack}
    </div>
  );
}
