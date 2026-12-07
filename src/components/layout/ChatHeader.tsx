import {
  Activity,
  BookMarked,
  BookOpen,
  Feather,
  Loader2,
  UserStar,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { SPRING_POP } from "../../lib/motion";

interface ChatHeaderProps {
  isInspectorOpen: boolean;
  onToggleInspector: () => void;
  onOpenXRay?: () => void;
  onOpenCodex?: () => void;
  onOpenStylePassport?: () => void;
  onOpenArchivistReview?: () => void;
}

function formatCompactTokens(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return k >= 100 ? `${Math.round(k)}k` : `${k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(n);
}

export function ChatHeader({
  isInspectorOpen,
  onToggleInspector,
  onOpenXRay,
  onOpenCodex,
  onOpenStylePassport,
  onOpenArchivistReview,
}: ChatHeaderProps) {
  const {
    activeChat,
    activeCharacter,
    contextPreview,
    isArchivingActiveChat,
    pendingPatchesCount,
  } = useChat();
  const { settings } = useSettings();

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const title = activeChat?.title || activeCharacter?.name || "farum";
  const modelName = activeProfile?.modelId.trim() || activeProfile?.name || "Локальная модель";
  const isGmMode = activeChat?.mode === "gm";
  const isStoryMode = activeChat?.mode === "story";
  const hasCodexAndXRay = isGmMode || isStoryMode;
  const hasContextPreview = contextPreview !== null;
  const usedTokens = contextPreview?.totalEstimatedTokens ?? 0;
  const maxTokens =
    contextPreview?.contextLimit ?? settings.generation.contextLength;

  return (
    <header className="relative z-20 h-12 shrink-0 border-b border-hairline bg-canvas px-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <h1 className="text-[14px] font-medium text-primary truncate">
          {title}
        </h1>

        {isGmMode && (
          <span className="text-[11px] font-mono text-accent bg-accent-subtle rounded-[4px] px-1.5 py-0.5 shrink-0">
            GM
          </span>
        )}

        {isStoryMode && (
          <span className="text-[11px] font-mono text-accent bg-accent-subtle rounded-[4px] px-1.5 py-0.5 shrink-0">
            История
          </span>
        )}

        <span className="text-[11.5px] font-mono text-muted bg-recessed border border-hairline rounded-md px-2 py-0.5 truncate">
          {modelName}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <AnimatePresence>
          {isGmMode && isArchivingActiveChat && (
            <motion.span
              key="archivist-spinner"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={SPRING_POP}
              title="Архивариус анализирует новые события…"
              className="h-7 px-2 rounded-md border border-hairline bg-recessed text-[11px] font-mono text-muted inline-flex items-center gap-1.5"
            >
              <Loader2 className="w-3 h-3 animate-spin text-accent" strokeWidth={1.6} />
              <span>Архив…</span>
            </motion.span>
          )}

          {isGmMode && pendingPatchesCount > 0 && onOpenArchivistReview && (
            <motion.button
              key="archivist-badge"
              type="button"
              data-press="none"
              onClick={onOpenArchivistReview}
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.88 }}
              whileTap={{ scale: 0.95 }}
              transition={SPRING_POP}
              title="Проверить предложения Архивариуса"
              className="h-7 px-2.5 rounded-md border border-accent/40 bg-accent-subtle text-accent text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BookMarked className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Память: +{pendingPatchesCount}</span>
            </motion.button>
          )}
        </AnimatePresence>

        {isStoryMode && onOpenStylePassport && (
          <button
            type="button"
            onClick={onOpenStylePassport}
            title="Открыть Стилевой паспорт и настройки POV"
            className="h-7 px-2.5 rounded-md border border-hairline bg-recessed hover:bg-elevated text-[11.5px] text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <Feather className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
            <span>Стиль</span>
          </button>
        )}

        {hasCodexAndXRay && onOpenCodex && (
          <button
            type="button"
            onClick={onOpenCodex}
            title="Открыть Живой Кодекс"
            className="h-7 px-2.5 rounded-md border border-hairline bg-recessed hover:bg-elevated text-[11.5px] text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
            <span>Кодекс</span>
          </button>
        )}

        {hasCodexAndXRay && onOpenXRay && (
          <button
            type="button"
            onClick={onOpenXRay}
            title="Открыть Context X-Ray"
            className="h-7 px-2.5 rounded-md border border-hairline bg-recessed hover:bg-elevated text-[11.5px] font-mono text-muted hover:text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
            <span>
              {hasContextPreview ? formatCompactTokens(usedTokens) : "—"} /{" "}
              {formatCompactTokens(maxTokens)}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleInspector}
          aria-label={
            isInspectorOpen ? "Скрыть инспектор" : "Открыть инспектор"
          }
          title={isInspectorOpen ? "Скрыть инспектор" : "Открыть инспектор"}
          className={[
            "w-8 h-8 rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0",
            isInspectorOpen
              ? "bg-accent-subtle text-accent"
              : "text-muted hover:text-primary hover:bg-elevated",
          ].join(" ")}
        >
          <UserStar className="w-4 h-4" strokeWidth={1.6} />
        </button>
      </div>
    </header>
  );
}
