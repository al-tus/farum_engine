import { useState } from "react";
import {
  AiGenerateIcon,
  CharacterPanelIcon,
  CheckIcon,
  DeleteIcon,
  LoaderIcon,
  MoveToTopIcon,
} from "../../ui/Icons";
import type { SceneContextMode } from "../../../types";

const CONTEXT_MODES: { value: SceneContextMode; label: string }[] = [
  { value: "full", label: "Полностью" },
  { value: "summary", label: "Сводка" },
  { value: "muted", label: "Скрыто" },
];

const ITEM_CLASS =
  "w-full h-7 px-2 rounded-[var(--radius-sm)] text-[12px] flex items-center gap-2 cursor-pointer text-left disabled:opacity-50";

interface StoryChapterMenuProps {
  title: string;
  previousTitle?: string | null;
  contextMode: SceneContextMode;
  onSelectMode: (mode: SceneContextMode) => void;
  /** Omit when there is no previous chapter. */
  onMerge?: () => Promise<void>;
  /** Omit when the chapter is the only one. */
  onDelete?: () => Promise<void>;
  summary?: {
    isGenerating: boolean;
    hasSaved: boolean;
    onGenerate: () => void;
  };
  onOpenInspector?: () => void;
  onClose: () => void;
}

/** Items of the chapter `•••` menu; the caller renders the popover around it. */
export function StoryChapterMenu({
  title,
  previousTitle,
  contextMode,
  onSelectMode,
  onMerge,
  onDelete,
  summary,
  onOpenInspector,
  onClose,
}: StoryChapterMenuProps) {
  const [confirm, setConfirm] = useState<"merge" | "delete" | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  if (confirm) {
    const isDelete = confirm === "delete";
    const run = async () => {
      if (isBusy) return;
      setIsBusy(true);
      try {
        await (isDelete ? onDelete : onMerge)?.();
        onClose();
      } finally {
        setIsBusy(false);
      }
    };

    return (
      <div className="p-2 space-y-2">
        <p className="text-[12px] leading-[1.45] text-story-ink [overflow-wrap:anywhere]">
          {isDelete
            ? `Удалить «${title}»? Текст главы будет потерян.`
            : `Объединить «${title}» с «${previousTitle || "предыдущей главой"}»? Весь текст сохранится.`}
        </p>
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setConfirm(null)}
            className="h-7 px-2 rounded-[var(--radius-sm)] text-[11px] text-story-ink-muted hover:text-story-ink cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void run()}
            className={[
              "h-7 px-2.5 rounded-[var(--radius-sm)] text-[11px] font-semibold text-on-accent cursor-pointer disabled:opacity-50",
              isDelete ? "bg-danger" : "bg-accent hover:bg-accent-hover",
            ].join(" ")}
          >
            {isDelete
              ? isBusy
                ? "Удаление…"
                : "Удалить"
              : isBusy
                ? "Объединение…"
                : "Объединить"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="px-2 py-1 text-[11px] font-medium text-story-ink-muted">
        Память соавтора
      </div>
      {CONTEXT_MODES.map((opt) => {
        const isActive = contextMode === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            data-press="none"
            role="menuitemradio"
            aria-checked={isActive}
            onClick={() => {
              onClose();
              onSelectMode(opt.value);
            }}
            className={`${ITEM_CLASS} justify-between text-story-ink hover:bg-story-surface-hover`}
          >
            <span>{opt.label}</span>
            {isActive && (
              <CheckIcon
                className="w-3.5 h-3.5 text-accent shrink-0"
                strokeWidth={2}
              />
            )}
          </button>
        );
      })}

      {(summary || onOpenInspector) && (
        <div className="my-1 border-t border-story-border" />
      )}
      {summary && (
        <button
          type="button"
          data-press="none"
          role="menuitem"
          disabled={summary.isGenerating}
          onClick={() => {
            onClose();
            summary.onGenerate();
          }}
          className={`${ITEM_CLASS} text-story-ink hover:bg-story-surface-hover`}
        >
          {summary.isGenerating ? (
            <LoaderIcon className="w-3.5 h-3.5 animate-spin text-accent shrink-0" />
          ) : (
            <AiGenerateIcon
              className="w-3.5 h-3.5 text-accent shrink-0"
              strokeWidth={1.6}
            />
          )}
          <span>
            {summary.isGenerating
              ? "Генерация…"
              : summary.hasSaved
                ? "Обновить сводку"
                : "Сгенерировать сводку"}
          </span>
        </button>
      )}
      {onOpenInspector && (
        <button
          type="button"
          data-press="none"
          role="menuitem"
          onClick={() => {
            onClose();
            onOpenInspector();
          }}
          className={`${ITEM_CLASS} text-story-ink hover:bg-story-surface-hover`}
        >
          <CharacterPanelIcon
            className="w-3.5 h-3.5 text-story-ink-muted shrink-0"
            strokeWidth={1.6}
          />
          <span>Сводка в инспекторе</span>
        </button>
      )}

      {(onMerge || onDelete) && (
        <div className="my-1 border-t border-story-border" />
      )}
      {onMerge && (
        <button
          type="button"
          data-press="none"
          role="menuitem"
          onClick={() => setConfirm("merge")}
          className={`${ITEM_CLASS} text-story-ink hover:bg-story-surface-hover`}
        >
          <MoveToTopIcon
            className="w-3.5 h-3.5 text-story-ink-muted shrink-0"
            strokeWidth={1.6}
          />
          <span>Объединить с предыдущей</span>
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          data-press="none"
          role="menuitem"
          onClick={() => setConfirm("delete")}
          className={`${ITEM_CLASS} text-danger hover:bg-danger-subtle`}
        >
          <DeleteIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
          <span>Удалить главу</span>
        </button>
      )}
    </>
  );
}
