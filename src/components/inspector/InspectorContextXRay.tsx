import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import { useBackHandler } from "../../lib/backHandler";
import { FADE_CRISP, SPRING_COLLAPSE, SPRING_POP } from "../../lib/motion";
import type { ContextPreview, ContextPreviewBlock } from "../../types";
import {
  Checkbox,
  ChevronRightIcon,
  ContextIcon,
  LockIcon,
  RefreshIcon,
} from "../ui";
import { InspectorSectionHeader } from "./InspectorSectionHeader";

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

function formatCompactTokens(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return k >= 100 ? `${Math.round(k)}k` : `${k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(n);
}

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
  const keepHiddenBtnRef = useRef<HTMLButtonElement>(null);
  const confirmDialogRef = useRef<HTMLDivElement>(null);

  useDialogFocusTrap(isRevealConfirmOpen, confirmDialogRef, {
    initialFocusRef: keepHiddenBtnRef,
  });

  useBackHandler(isRevealConfirmOpen, () => setIsRevealConfirmOpen(false), 100);

  useEffect(() => {
    if (!isRevealConfirmOpen) return;
    keepHiddenBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setIsRevealConfirmOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isRevealConfirmOpen]);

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
            className="h-6 px-2 rounded-[var(--radius-sm)] border border-[var(--inspector-border)] bg-[var(--inspector-surface)] hover:bg-[var(--inspector-surface-hover)] text-[11px] text-[var(--inspector-ink-muted)] hover:text-[var(--inspector-ink)] inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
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
                    ? "text-danger/85"
                    : isWarning
                      ? "text-warning/85"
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
                className="h-full min-w-[2px] shrink transition-all duration-300"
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
                      strokeWidth={1.7}
                    />
                    <span
                      style={{ background: dotBg }}
                      className="w-[7px] h-[7px] rounded-full shrink-0"
                    />
                    <span className="text-[12px] text-[var(--inspector-ink-secondary)] truncate">
                      {block.label}
                    </span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] font-mono text-[10.5px] text-[var(--inspector-ink-muted)] shrink-0 tabular-nums">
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
                      <div className="px-3 py-2.5 border-t border-[var(--inspector-divider)] bg-[var(--inspector-rail-bg)] text-[11.5px] leading-[1.55] font-mono text-[var(--inspector-ink-muted)] whitespace-pre-wrap [overflow-wrap:anywhere] max-h-60 overflow-y-auto">
                        {spoilerShield?.enabled
                          ? spoilerShield
                              .maskBlock(block)
                              .map((part, idx, arr) => (
                                <span key={idx}>
                                  {part}
                                  {idx < arr.length - 1 && (
                                    <span className="inline-block px-1.5 py-0.5 mx-0.5 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] text-[var(--inspector-ink-muted)] text-[10.5px] select-none [filter:blur(0.6px)]">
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

      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {isRevealConfirmOpen && spoilerShield && (
                <motion.div
                  key="xray-reveal-confirm-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={FADE_CRISP}
                  className="fixed inset-0 z-[85] bg-backdrop flex items-center justify-center p-4"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (e.target === e.currentTarget) {
                      setIsRevealConfirmOpen(false);
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <motion.div
                    ref={confirmDialogRef}
                    tabIndex={-1}
                    key="xray-reveal-confirm-card"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Подтверждение показа секретов в X-Ray"
                    initial={{ opacity: 0, scale: 0.96, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97, y: 4 }}
                    transition={SPRING_POP}
                    className="w-[420px] max-w-[92vw] rounded-[10px] bg-canvas border border-hairline p-5 space-y-4"
                  >
                    <div className="flex items-start gap-3">
                      <span className="w-8 h-8 rounded-[var(--radius-sm)] border border-accent/30 bg-accent-subtle text-accent flex items-center justify-center shrink-0">
                        <LockIcon className="w-4 h-4" strokeWidth={1.6} />
                      </span>
                      <div className="space-y-1">
                        <h3 className="text-[14px] font-medium text-primary leading-snug">
                          Показать скрытые секреты в X-Ray?
                        </h3>
                        <p className="text-[12.5px] text-secondary leading-relaxed">
                          В блоках контекста станут видны [GM SECRET] и
                          содержимое «За ширмой Мастера». Это может раскрыть
                          интригу кампании.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        ref={keepHiddenBtnRef}
                        type="button"
                        onClick={() => setIsRevealConfirmOpen(false)}
                        className="h-8 px-3 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated text-[12px] font-medium text-primary cursor-pointer"
                      >
                        Оставить скрытыми
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsRevealConfirmOpen(false);
                          spoilerShield.onToggle();
                        }}
                        className="h-8 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-on-accent text-[12px] font-semibold cursor-pointer"
                      >
                        Показать секреты
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )
        : null}
    </div>
  );
}
