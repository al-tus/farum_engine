import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { SPRING_COLLAPSE } from "../../lib/motion";
import type { ContextPreview, ContextPreviewBlock } from "../../types";
import {
  ConfirmDialog,
  Checkbox,
  ChevronRightIcon,
  ContextIcon,
  LockIcon,
  RefreshIcon,
} from "../ui";
import { InspectorSectionHeader } from "./InspectorSectionHeader";
import { formatCompactTokens } from "../../lib/format";

export interface InspectorXRaySpoilerShield {
  enabled: boolean;
  onToggle: () => void;
  maskBlock: (block: ContextPreviewBlock) => string[];
  secretPlaceholder?: string;
}

interface InspectorContextXRayProps {
  contextPreview: ContextPreview | null;
  fallbackContextLimit: number;
  isLoading: boolean;
  onRefresh: () => void;
  spoilerShield?: InspectorXRaySpoilerShield;
}

const CATEGORY_COLOR: Record<string, string> = {
  system: "var(--xray-system)",
  world_state: "var(--xray-world-state)",
  lore: "var(--xray-lore)",
  lore_mentions: "var(--xray-lore)",
  lore_radar: "var(--xray-lore-radar)",
  scenes: "var(--xray-scenes)",
  pinned: "var(--xray-pinned)",
  history: "var(--xray-history)",
  scratchpad: "var(--xray-scratchpad)",
};

export function InspectorContextXRay({
  contextPreview,
  fallbackContextLimit,
  isLoading,
  onRefresh,
  spoilerShield,
}: InspectorContextXRayProps) {
  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>(
    {}
  );
  const [isRevealConfirmOpen, setIsRevealConfirmOpen] = useState(false);

  useEffect(() => {
    if (!spoilerShield?.enabled) {
      setIsRevealConfirmOpen(false);
    }
  }, [spoilerShield?.enabled]);

  const toggleBlock = (id: string) => {
    setExpandedBlocks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const hasContextPreview = contextPreview !== null;
  const blocks = contextPreview?.blocks ?? [];
  const totalTokens = contextPreview?.totalEstimatedTokens ?? 0;
  const contextLimit = contextPreview?.contextLimit ?? fallbackContextLimit;
  const ratio = contextLimit > 0 ? totalTokens / contextLimit : 0;
  const fillPct =
    contextLimit > 0 ? Math.min(100, Math.round(ratio * 100)) : 0;
  const isDanger = hasContextPreview && ratio >= 0.95;
  const isWarning = hasContextPreview && !isDanger && ratio >= 0.85;

  const totalBarPct =
    hasContextPreview && contextLimit > 0
      ? Math.min(100, ratio * 100)
      : 0;
  const visibleSegments = blocks.filter((b) => b.estimatedTokens > 0);
  const rawWidths = visibleSegments.map((b) =>
    contextLimit > 0 ? Math.max(1.5, (b.estimatedTokens / contextLimit) * 100) : 0
  );
  const rawSum = rawWidths.reduce((acc, w) => acc + w, 0);
  const targetCap = Math.min(100, totalBarPct);
  const scaleFactor =
    rawSum > 0 && rawSum > targetCap ? targetCap / rawSum : 1;

  const barAriaLabel = hasContextPreview
    ? `Заполнение контекста: ${formatCompactTokens(totalTokens)} из ${formatCompactTokens(contextLimit)} токенов (${fillPct}%)`
    : isLoading
      ? "Сборка снимка контекста"
      : "Снимок контекста пуст";

  const secretLabel = spoilerShield?.secretPlaceholder ?? "[Секрет ГМа скрыт]";

  return (
    <div className="min-h-full px-3.5 py-3 flex-1 flex flex-col gap-3">
      <InspectorSectionHeader
        icon={<ContextIcon className="w-3.5 h-3.5" strokeWidth={1.6} />}
        title="Состав контекста"
        action={
          <button
            type="button"
            disabled={isLoading}
            onClick={onRefresh}
            className="h-7 px-2 rounded-[var(--radius-sm)] border border-[var(--inspector-border)] bg-[var(--inspector-surface)] hover:bg-[var(--inspector-surface-hover)] text-[11px] text-[var(--inspector-ink-muted)] hover:text-[var(--inspector-ink)] inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshIcon
              className={`w-3 h-3 ${isLoading ? "animate-spin" : ""}`}
              strokeWidth={1.6}
            />
            <span>Обновить</span>
          </button>
        }
      />

      {/* Summary & Normalized Multi-Segment Progress Bar */}
      <div
        className={[
          "rounded-[var(--radius-md)] border bg-[var(--inspector-card-bg)] p-3 flex flex-col gap-2",
          isDanger
            ? "border-danger/45"
            : isWarning
              ? "border-warning/45"
              : "border-[var(--inspector-border)]",
        ].join(" ")}
      >
        <div className="flex items-baseline justify-between gap-2 text-[12px]">
          <span className="text-[var(--inspector-ink-muted)]">
            Собранный контекст
          </span>
          <span
            className={[
              "font-mono tabular-nums",
              isDanger
                ? "text-danger"
                : isWarning
                  ? "text-warning"
                  : "text-[var(--inspector-ink)]",
            ].join(" ")}
          >
            {hasContextPreview
              ? formatCompactTokens(totalTokens)
              : isLoading
                ? "Загрузка…"
                : "—"}{" "}
            / {formatCompactTokens(contextLimit)}
            {hasContextPreview && (
              <span
                className={
                  isDanger
                    ? "text-danger"
                    : isWarning
                      ? "text-warning"
                      : "text-[var(--inspector-ink-muted)]"
                }
              >
                {" "}
                ({fillPct}%)
              </span>
            )}
          </span>
        </div>

        <div
          role="img"
          aria-label={barAriaLabel}
          className="h-1.5 w-full rounded-full bg-[var(--inspector-track-bg)] overflow-hidden flex gap-[2px]"
        >
          {visibleSegments.map((block, index) => {
            const normPct = rawWidths[index] * scaleFactor;
            const barBg = CATEGORY_COLOR[block.category] ?? "var(--xray-system)";
            return (
              <div
                key={block.id}
                style={{
                  flexBasis: `${normPct}%`,
                  background: barBg,
                }}
                title={`${block.label}: ~${block.estimatedTokens} ток.`}
                className="h-full min-w-[2px] shrink transition-[width] duration-300"
              />
            );
          })}
        </div>

        {spoilerShield && (
          <div className="pt-2 border-t border-[var(--inspector-divider)] flex items-center justify-between gap-2">
            <label
              title="Скрывать [GM SECRET] и блок За ширмой Мастера"
              className="text-[11px] text-[var(--inspector-ink-muted)] hover:text-[var(--inspector-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer select-none"
            >
              <Checkbox
                size="sm"
                checked={spoilerShield.enabled}
                onChange={() => {
                  if (spoilerShield.enabled) {
                    setIsRevealConfirmOpen(true);
                  } else {
                    spoilerShield.onToggle();
                  }
                }}
              />
              <span>Скрыть секреты</span>
            </label>
          </div>
        )}
      </div>

      {/* Block List / Loading / Empty States */}
      {isLoading && blocks.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--inspector-border)] bg-[var(--inspector-card-bg)] px-3 py-5 text-center text-[12px] text-[var(--inspector-ink-muted)]">
          Сборка снимка контекста…
        </div>
      ) : !hasContextPreview || blocks.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--inspector-border)] bg-[var(--inspector-card-bg)] px-3 py-5 text-center text-[12px] text-[var(--inspector-ink-muted)]">
          Блоки контекста пока пусты.
        </div>
      ) : (
        <div className="rounded-[var(--radius-md)] border border-[var(--inspector-border)] bg-[var(--inspector-card-bg)] divide-y divide-[var(--inspector-divider)] overflow-hidden">
          {blocks.map((block) => {
            const isExpanded = Boolean(expandedBlocks[block.id]);
            const dotBg = CATEGORY_COLOR[block.category] ?? "var(--xray-system)";
            return (
              <div key={block.id}>
                <button
                  type="button"
                  data-press="card"
                  aria-expanded={isExpanded}
                  onClick={() => toggleBlock(block.id)}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--inspector-surface-hover)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-[7px] min-w-0">
                    <ChevronRightIcon
                      className={[
                        "w-[13px] h-[13px] text-[var(--inspector-ink-muted)] shrink-0 transition-transform duration-150",
                        isExpanded ? "rotate-90" : "",
                      ].join(" ")}
                      strokeWidth={1.6}
                    />
                    <span
                      style={{ background: dotBg }}
                      className="w-[7px] h-[7px] rounded-full shrink-0"
                    />
                    <span className="text-[12px] text-[var(--inspector-ink-secondary)] truncate">
                      {block.label}
                    </span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] font-mono text-[11px] text-[var(--inspector-ink-muted)] shrink-0 tabular-nums">
                    ~{block.estimatedTokens}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={SPRING_COLLAPSE}
                      className="overflow-hidden"
                    >
                      <div className="px-3 py-2.5 border-t border-[var(--inspector-divider)] bg-[var(--inspector-rail-bg)] text-[11px] leading-[1.55] font-mono text-[var(--inspector-ink-muted)] whitespace-pre-wrap [overflow-wrap:anywhere] max-h-60 overflow-y-auto">
                        {spoilerShield?.enabled
                          ? spoilerShield
                              .maskBlock(block)
                              .map((part, idx, arr) => (
                                <span key={idx}>
                                  {part}
                                  {idx < arr.length - 1 && (
                                    <span className="inline-block px-1.5 py-0.5 mx-0.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] text-[var(--inspector-ink-muted)] text-[11px] select-none [filter:blur(0.6px)]">
                                      {secretLabel}
                                    </span>
                                  )}
                                </span>
                              ))
                          : block.content}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={isRevealConfirmOpen && Boolean(spoilerShield)}
        icon={<LockIcon className="w-4 h-4" strokeWidth={1.6} />}
        title="Показать скрытые секреты в X-Ray?"
        description="В блоках контекста станут видны [GM SECRET] и содержимое «За ширмой Мастера». Это может раскрыть интригу кампании."
        cancelLabel="Оставить скрытыми"
        onCancel={() => setIsRevealConfirmOpen(false)}
        actions={[
          {
            label: "Показать секреты",
            onClick: () => {
              setIsRevealConfirmOpen(false);
              spoilerShield?.onToggle();
            },
          },
        ]}
      />
    </div>
  );
}
