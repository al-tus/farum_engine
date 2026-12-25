import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  FileTextIcon,
  HideIcon,
  MoreIcon,
  PlusIcon,
} from "../../ui/Icons";
import { SPRING_PANEL, SPRING_POP } from "../../../lib/motion";
import type { Scene, SceneContextMode } from "../../../types";
import { formatCount } from "../../../lib/format";
import { StoryChapterMenu } from "./StoryChapterMenu";

export function countRussianWords(text: string | null | undefined): number {
  if (!text) return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function formatWordCount(count: number): string {
  return formatCount(count, "слово", "слова", "слов");
}

interface StoryOutlineRailProps {
  isOpen: boolean;
  scenes: Scene[];
  activeSceneId: string | null;
  saveState: "idle" | "saving" | "saved" | "error";
  onRetrySave?: () => void;
  onSelectScene: (sceneId: string) => void;
  onCreateChapterClick: () => void;
  onUpdateSceneMode: (sceneId: string, mode: SceneContextMode) => Promise<void>;
  onMergeWithPrevious: (sceneId: string) => Promise<void>;
  onDeleteScene: (sceneId: string) => Promise<void>;
}

const chapterTitle = (scene: Scene, index: number): string =>
  scene.title.trim() || `Глава ${scene.orderIndex || index + 1}`;

export function StoryOutlineRail({
  isOpen,
  scenes,
  activeSceneId,
  saveState,
  onRetrySave,
  onSelectScene,
  onCreateChapterClick,
  onUpdateSceneMode,
  onMergeWithPrevious,
  onDeleteScene,
}: StoryOutlineRailProps) {
  const [openMenuSceneId, setOpenMenuSceneId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuSceneId) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuSceneId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenuSceneId(null);
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenuSceneId]);

  const totalWords = scenes.reduce(
    (sum, s) => sum + countRussianWords(s.documentText),
    0
  );
  const readingMinutes = Math.max(1, Math.round(totalWords / 180));

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.aside
          key="story-outline-rail"
          aria-label="Оглавление рукописи"
          initial={{ width: "0px", opacity: 0 }}
          animate={{ width: "var(--story-outline-width)", opacity: 1 }}
          exit={{ width: "0px", opacity: 0 }}
          transition={SPRING_PANEL}
          className="shrink-0 bg-story-rail border-r border-story-border flex flex-col overflow-hidden"
        >
          <div className="w-[calc(var(--story-outline-width)-1px)] shrink-0 h-full flex flex-col">
            {/* Rail Header */}
            <div className="h-[var(--header-height)] px-3.5 border-b border-story-border flex items-center justify-between gap-2 shrink-0">
              <span className="text-[12px] font-medium text-story-ink-muted">
                Оглавление
              </span>
              <button
                type="button"
                onClick={onCreateChapterClick}
                title="Добавить новую главу"
                className="h-7 px-2 rounded-[var(--radius-sm)] border border-story-border bg-story-surface hover:bg-story-surface-hover text-[12px] text-story-ink inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <PlusIcon className="w-3 h-3 text-accent" strokeWidth={2} />
                <span>Глава</span>
              </button>
            </div>

            {/* Chapter List */}
            <nav className="flex-1 overflow-y-auto px-2 py-2.5 space-y-1">
              {scenes.map((scene, idx) => {
                const isActive = scene.id === activeSceneId;
                const words = countRussianWords(scene.documentText);
                const mode = (scene.contextMode as SceneContextMode) || "full";
                const title = chapterTitle(scene, idx);
                const isMenuOpen = openMenuSceneId === scene.id;

                return (
                  <div
                    key={scene.id}
                    ref={isMenuOpen ? menuContainerRef : undefined}
                    className="relative group/item"
                  >
                    <div
                      className={[
                        "w-full rounded-[var(--radius-md)] flex items-start gap-1 transition-colors",
                        isActive
                          ? "bg-story-surface text-story-ink border border-story-border"
                          : "border border-transparent text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover",
                      ].join(" ")}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectScene(scene.id)}
                        aria-current={isActive ? "true" : undefined}
                        className="flex-1 min-w-0 px-2.5 py-2 flex items-start gap-2 text-left cursor-pointer rounded-[var(--radius-md)]"
                      >
                        <span
                          className={[
                            "text-[11px] font-mono tabular-nums mt-0.5 shrink-0 w-4 text-right",
                            isActive ? "text-accent" : "text-story-ink-muted",
                          ].join(" ")}
                        >
                          {idx + 1}
                        </span>

                        <span className="min-w-0 flex-1 block">
                          <span className="block text-[12.5px] font-medium leading-[1.35] truncate">
                            {title}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-story-ink-muted tabular-nums">
                            <span>{words.toLocaleString("ru-RU")} сл.</span>
                            {mode === "summary" && (
                              <span
                                title="Глава свёрнута в сводку"
                                className="inline-flex items-center gap-0.5 text-accent"
                              >
                                · <FileTextIcon className="w-3 h-3" strokeWidth={1.6} />
                              </span>
                            )}
                            {mode === "muted" && (
                              <span
                                title="Глава скрыта от соавтора"
                                className="inline-flex items-center gap-0.5 text-story-ink-muted"
                              >
                                · <HideIcon className="w-3 h-3" strokeWidth={1.6} />
                              </span>
                            )}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuSceneId(isMenuOpen ? null : scene.id);
                        }}
                        aria-label={`Действия с главой ${title}`}
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        className={[
                          "mt-1.5 mr-1.5 w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center shrink-0 transition-opacity cursor-pointer",
                          isMenuOpen
                            ? "opacity-100 bg-story-surface-hover text-story-ink"
                            : "opacity-0 touch-ui:opacity-100 group-hover/item:opacity-100 focus-visible:opacity-100 text-story-ink-muted hover:text-story-ink hover:bg-story-surface-hover",
                        ].join(" ")}
                      >
                        <MoreIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                    </div>

                    <AnimatePresence>
                      {isMenuOpen && (
                        <motion.div
                          role="menu"
                          aria-label={`Действия с главой ${title}`}
                          initial={{ opacity: 0, y: 4, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 3, scale: 0.97 }}
                          transition={SPRING_POP}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-1 rounded-[var(--radius-lg)] bg-story-surface border border-story-border p-1.5 space-y-0.5"
                        >
                          <StoryChapterMenu
                            title={title}
                            previousTitle={
                              idx > 0 ? chapterTitle(scenes[idx - 1], idx - 1) : null
                            }
                            contextMode={mode}
                            onSelectMode={(next) =>
                              void onUpdateSceneMode(scene.id, next)
                            }
                            onMerge={
                              idx > 0
                                ? () => onMergeWithPrevious(scene.id)
                                : undefined
                            }
                            onDelete={
                              scenes.length > 1
                                ? () => onDeleteScene(scene.id)
                                : undefined
                            }
                            onClose={() => setOpenMenuSceneId(null)}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </nav>

            {/* Quiet Manuscript Status Footer */}
            <div className="px-3.5 py-2.5 border-t border-story-border text-[11px] text-story-ink-muted flex flex-wrap items-center justify-between gap-x-2 gap-y-1 shrink-0 tabular-nums whitespace-nowrap">
              <span>
                {formatWordCount(totalWords)}
                {totalWords > 0 ? ` · ~${readingMinutes} мин` : ""}
              </span>
              {saveState === "error" && onRetrySave ? (
                <button
                  type="button"
                  onClick={onRetrySave}
                  className="shrink-0 text-danger hover:underline hit-area cursor-pointer"
                >
                  Ошибка · Повторить
                </button>
              ) : (
                <span className="shrink-0">
                  {saveState === "saving"
                    ? "Сохранение…"
                    : saveState === "error"
                      ? "Ошибка"
                      : "Сохранено"}
                </span>
              )}
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
