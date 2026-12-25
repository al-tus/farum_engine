import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronRightIcon,
  ContextIcon,
  ParametersIcon,
  RefreshIcon,
} from "../ui/Icons";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { SPRING_COLLAPSE } from "../../lib/motion";
import type { ContextPreviewBlock } from "../../types";

const CATEGORY_COLOR: Record<string, string> = {
  system: "bg-[var(--xray-system)]",
  world_state: "bg-[var(--xray-world-state)]",
  lore: "bg-[var(--xray-lore)]",
  lore_mentions: "bg-[var(--xray-lore)]",
  lore_radar: "bg-[var(--xray-lore-radar)]",
  scenes: "bg-[var(--xray-scenes)]",
  pinned: "bg-[var(--xray-pinned)]",
  history: "bg-[var(--xray-history)]",
  scratchpad: "bg-[var(--xray-scratchpad)]",
};

function formatCompactTokens(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return k >= 100 ? `${Math.round(k)}k` : `${k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(n);
}

interface MobileContextXRayProps {
  /** Extra control shown before the refresh button (e.g. GM spoiler toggle). */
  headerAction?: ReactNode;
  /** Overrides plain block text (e.g. GM secret masking). */
  renderBlockContent?: (block: ContextPreviewBlock) => ReactNode;
  onOpenGenerationSettings: () => void;
}

/** Shared mobile Context X-Ray tab for the GM and Story inspector sheets. */
export function MobileContextXRay({
  headerAction,
  renderBlockContent,
  onOpenGenerationSettings,
}: MobileContextXRayProps) {
  const { contextPreview, isLoadingPreview, refreshContextPreview } = useChat();
  const { settings } = useSettings();
  const { generation } = settings;
  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>(
    {}
  );

  const hasContextPreview = contextPreview !== null;
  const totalTokens = contextPreview?.totalEstimatedTokens ?? 0;
  const contextLimit = contextPreview?.contextLimit ?? generation.contextLength;
  const fillPct =
    contextLimit > 0
      ? Math.min(100, Math.round((totalTokens / contextLimit) * 100))
      : 0;

  return (
  <>
    <div className="flex items-center justify-between gap-2 px-1">
      <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary inline-flex items-center gap-1.5">
        <ContextIcon className="w-3.5 h-3.5 text-accent" />
        <span>Контекст модели</span>
      </span>

      <div className="flex items-center gap-1.5 shrink-0">
        {headerAction}
        <button
          type="button"
          disabled={isLoadingPreview}
          onClick={() => void refreshContextPreview()}
          aria-label="Обновить контекст"
          className="touch-hit w-8 h-8 rounded-full bg-elevated border border-hairline text-primary flex items-center justify-center cursor-pointer disabled:opacity-50"
        >
          <RefreshIcon
            className={[
              "w-3.5 h-3.5",
              isLoadingPreview ? "animate-spin text-accent" : "",
            ].join(" ")}
          />
        </button>
      </div>
    </div>

    {/* Segmented Token Bar Card */}
    <section className="rounded-[20px] bg-elevated border border-hairline p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[14px] text-secondary">
          Собранный контекст
        </span>
        <span className="font-mono text-[14px] font-semibold text-primary">
          {hasContextPreview ? formatCompactTokens(totalTokens) : "—"} /{" "}
          {formatCompactTokens(contextLimit)}
          {hasContextPreview && (
            <span className="text-secondary font-normal">
              {" "}
              ({fillPct}%)
            </span>
          )}
        </span>
      </div>

      <div className="h-2.5 w-full rounded-full bg-canvas overflow-hidden flex gap-0.5">
        {(contextPreview?.blocks ?? []).map((block) => {
          const widthPct =
            contextLimit > 0
              ? Math.max(
                  1.5,
                  (block.estimatedTokens / contextLimit) * 100
                )
              : 0;
          const barColor =
            CATEGORY_COLOR[block.category] ?? "bg-secondary";
          return (
            <div
              key={block.id}
              style={{ width: `${widthPct}%` }}
              className={[barColor, "h-full rounded-full"].join(" ")}
            />
          );
        })}
      </div>
    </section>

    {/* Token Breakdown Accordions */}
    <div className="space-y-2">
      {(contextPreview?.blocks ?? []).length === 0 ? (
        <div className="rounded-[18px] bg-elevated border border-hairline px-4 py-6 text-center text-[14px] text-secondary">
          Блоки контекста пока пусты.
        </div>
      ) : (
        contextPreview?.blocks.map((block) => {
          const isExpanded = Boolean(expandedBlocks[block.id]);
          const dotColor =
            CATEGORY_COLOR[block.category] ?? "bg-secondary";
          return (
            <div
              key={block.id}
              className="rounded-[18px] bg-elevated border border-hairline overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() =>
                  setExpandedBlocks((prev) => ({
                    ...prev,
                    [block.id]: !prev[block.id],
                  }))
                }
                className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-2.5 text-left active:bg-hover cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColor}`}
                  />
                  <span className="text-[14.5px] font-medium text-primary truncate">
                    {block.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[12.5px] font-mono text-secondary">
                    ~{block.estimatedTokens}
                  </span>
                  <ChevronRightIcon
                    className={[
                      "w-4 h-4 text-secondary transition-transform",
                      isExpanded ? "rotate-90" : "",
                    ].join(" ")}
                  />
                </div>
              </button>

              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING_COLLAPSE}
                    className="overflow-hidden border-t border-hairline"
                  >
                    <div className="px-4 py-3 bg-input text-[12.5px] leading-[1.55] font-mono text-secondary whitespace-pre-wrap [overflow-wrap:anywhere] max-h-64 overflow-y-auto">
                      {renderBlockContent ? renderBlockContent(block) : block.content}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })
      )}
    </div>

    {/* Model & Generation Card */}
    <section className="rounded-[20px] bg-elevated border border-hairline p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary inline-flex items-center gap-1.5">
          <ParametersIcon className="w-3.5 h-3.5 text-accent" />
          <span>Модель и генерация</span>
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-accent-subtle text-accent font-mono text-[12px] font-semibold shrink-0">
          T ={" "}
          {generation.temperature.enabled
            ? generation.temperature.value.toFixed(2)
            : "—"}
        </span>
      </div>

      <div className="w-full min-w-0 px-3.5 py-2.5 rounded-[12px] bg-input border border-hairline font-mono text-[13.5px] text-primary truncate">
        {activeProfile?.modelId || activeProfile?.name || "Не выбрана"}
      </div>

      <button
        type="button"
        onClick={onOpenGenerationSettings}
        className="w-full h-[46px] rounded-[23px] bg-divider border border-hairline text-[14.5px] font-medium text-primary active:bg-hover cursor-pointer"
      >
        Параметры генерации…
      </button>
    </section>
  </>
  );
}
