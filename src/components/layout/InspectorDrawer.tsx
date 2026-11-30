import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  Pencil,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { estimateTokens, getInitials } from "../../lib/format";
import { applyMessageMacros } from "../../lib/macros";
import { FADE_CRISP, SPRING_PANEL, SPRING_POP } from "../../lib/motion";
import type { CodexEntryType } from "../../types";
import { InspectorGmConsole, type GmInspectorTab } from "../gm";
import { TextArea } from "../ui";

function SplitMaximizeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="text-primary overflow-visible"
    >
      <g className="portrait-arrow-tr">
        <polyline points="15 3 21 3 21 9" />
        <line x1="21" y1="3" x2="14" y2="10" />
      </g>
      <g className="portrait-arrow-bl">
        <polyline points="9 21 3 21 3 15" />
        <line x1="3" y1="21" x2="10" y2="14" />
      </g>
    </svg>
  );
}

interface InspectorDrawerProps {
  isOpen: boolean;
  activeGmTab?: GmInspectorTab;
  onChangeGmTab?: (tab: GmInspectorTab) => void;
  onOpenCodex?: (
    entryId?: string | null,
    createType?: CodexEntryType | null
  ) => void;
  onOpenArchivistReview?: () => void;
  onOpenArchivistSettings?: () => void;
  onOpenGenerationSettings: () => void;
}

export function InspectorDrawer({
  isOpen,
  activeGmTab = "scene",
  onChangeGmTab,
  onOpenCodex,
  onOpenArchivistReview,
  onOpenArchivistSettings,
  onOpenGenerationSettings,
}: InspectorDrawerProps) {
  const { activeChat, activeCharacter, saveCharacter } = useChat();
  const { settings } = useSettings();
  const { generation } = settings;

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const isGmMode = activeChat?.mode === "gm";

  // Standard character editing state
  const [isEditing, setIsEditing] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [scenarioDraft, setScenarioDraft] = useState("");
  const [systemPromptDraft, setSystemPromptDraft] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [areTagsExpanded, setAreTagsExpanded] = useState(false);
  const [tagAnimCycle, setTagAnimCycle] = useState(0);

  const avatarUrl = useAvatarUrl(activeCharacter?.avatarPath);

  useEffect(() => {
    setIsEditing(false);
    setAreTagsExpanded(false);
    setIsLightboxOpen(false);
  }, [activeCharacter?.id]);

  useEffect(() => {
    if (isOpen) {
      setTagAnimCycle((c) => c + 1);
    } else {
      setIsLightboxOpen(false);
    }
  }, [isOpen, activeCharacter?.id]);

  useEffect(() => {
    if (!isLightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setIsLightboxOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isLightboxOpen]);

  const startEditing = () => {
    if (!activeCharacter) return;
    setDescriptionDraft(activeCharacter.description);
    setScenarioDraft(activeCharacter.scenario);
    setSystemPromptDraft(activeCharacter.systemPrompt);
    setIsEditing(true);
  };

  const handleSaveCharacter = async () => {
    if (!activeCharacter) return;
    setIsSaving(true);
    try {
      await saveCharacter({
        ...activeCharacter,
        description: descriptionDraft,
        scenario: scenarioDraft,
        systemPrompt: systemPromptDraft,
      });
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const targetWidth = isGmMode ? 340 : 296;

  return (
    <>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.aside
            aria-label="Инспектор персонажа и параметров"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: targetWidth, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={SPRING_PANEL}
            className="shrink-0 bg-recessed border-l border-hairline flex flex-col overflow-hidden"
          >
            <motion.div
              initial={{ x: 16, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 12, opacity: 0 }}
              transition={SPRING_PANEL}
              className={
                isGmMode
                  ? "w-[340px] shrink-0 h-full flex flex-col"
                  : "w-[296px] shrink-0 h-full flex flex-col"
              }
            >
              {isGmMode ? (
                <InspectorGmConsole
                  activeTab={activeGmTab}
                  onChangeTab={(tab) => onChangeGmTab?.(tab)}
                  onOpenCodex={(entryId, createType) =>
                    onOpenCodex?.(entryId, createType)
                  }
                  onOpenArchivistReview={onOpenArchivistReview}
                  onOpenArchivistSettings={onOpenArchivistSettings}
                  onOpenGenerationSettings={onOpenGenerationSettings}
                />
              ) : (
                <div className="w-[296px] h-full overflow-y-auto overflow-x-hidden flex flex-col">
                  {/* Character summary */}
                  <section className="p-4 border-b border-hairline space-y-3.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-muted">
                        <UserRound className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>Персонаж</span>
                      </div>

                      {activeCharacter && !isEditing && (
                        <button
                          type="button"
                          onClick={startEditing}
                          aria-label="Редактировать персонажа"
                          title="Быстрое редактирование"
                          className="w-6 h-6 rounded-[4px] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" strokeWidth={1.6} />
                        </button>
                      )}
                    </div>

                    {activeCharacter ? (
                      <>
                        {/* Hero: float-left portrait wrapped by name, tagline and tags */}
                        <div className="flow-root">
                          {avatarUrl ? (
                            <button
                              type="button"
                              data-press="none"
                              onClick={() => setIsLightboxOpen(true)}
                              title="Открыть изображение"
                              aria-label="Открыть изображение"
                              className="portrait-trigger group relative float-left mr-3.5 w-[116px] aspect-[3/4] rounded-lg overflow-hidden border border-hairline bg-canvas active:scale-[0.97] transition-transform duration-150 cursor-pointer focus:outline-none focus-visible:border-accent"
                            >
                              <img
                                src={avatarUrl}
                                alt={activeCharacter.name}
                                draggable={false}
                                className="w-full h-full object-cover select-none"
                              />
                              <span
                                aria-hidden="true"
                                className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 flex items-center justify-center"
                              >
                                <SplitMaximizeIcon />
                              </span>
                            </button>
                          ) : (
                            <div className="float-left mr-3.5 mb-2 w-[116px] aspect-[3/4] rounded-lg overflow-hidden border border-hairline bg-canvas flex items-center justify-center text-[24px] font-medium text-muted select-none">
                              {getInitials(activeCharacter.name)}
                            </div>
                          )}

                          <h3 className="text-[15px] font-semibold text-primary leading-snug line-clamp-2 [overflow-wrap:anywhere]">
                            {activeCharacter.name}
                          </h3>
                          {activeCharacter.tagline && (
                            <p className="mt-1 text-[12.5px] text-[var(--text-secondary)] leading-relaxed line-clamp-4 [overflow-wrap:anywhere]">
                              {activeCharacter.tagline}
                            </p>
                          )}

                          {activeCharacter.tags.length > 0 &&
                            (() => {
                              const visibleLimit = 6;
                              const displayedTags = areTagsExpanded
                                ? activeCharacter.tags
                                : activeCharacter.tags.slice(0, visibleLimit);
                              const hiddenCount =
                                activeCharacter.tags.length -
                                displayedTags.length;

                              return (
                                <div
                                  key={`${activeCharacter.id}:${tagAnimCycle}`}
                                  className="mt-2.5"
                                >
                                  {displayedTags.map((tag, idx) => (
                                    <span
                                      key={`${tag}-${idx}`}
                                      style={{
                                        animationDelay: `${Math.min(idx, 10) * 35}ms`,
                                      }}
                                      className="animate-tag-spring inline-flex items-center align-top mr-1.5 mb-1.5 max-w-full text-[11px] px-2 py-0.5 rounded-md bg-accent/15 text-accent border border-accent/20 font-medium leading-tight"
                                    >
                                      <span className="truncate">{tag}</span>
                                    </span>
                                  ))}
                                  {hiddenCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setAreTagsExpanded(true)}
                                      style={{
                                        animationDelay: `${Math.min(displayedTags.length, 10) * 35}ms`,
                                      }}
                                      title="Показать все теги"
                                      className="animate-tag-spring inline-flex items-center align-top mr-1.5 mb-1.5 max-w-full text-[11px] px-2 py-0.5 rounded-md bg-elevated hover:bg-elevated/80 text-[var(--text-secondary)] hover:text-primary border border-hairline leading-tight transition-colors duration-150 cursor-pointer"
                                    >
                                      <span>+{hiddenCount}</span>
                                    </button>
                                  )}
                                </div>
                              );
                            })()}
                        </div>

                        {isEditing ? (
                          <div className="space-y-2.5 pt-1">
                            <label className="block space-y-1">
                              <span className="block text-[11px] text-muted">
                                Описание
                              </span>
                              <TextArea
                                rows={3}
                                value={descriptionDraft}
                                onChange={(e) =>
                                  setDescriptionDraft(e.target.value)
                                }
                                className="text-[12px]"
                              />
                            </label>

                            <label className="block space-y-1">
                              <span className="block text-[11px] text-muted">
                                Сценарий
                              </span>
                              <TextArea
                                rows={2}
                                value={scenarioDraft}
                                onChange={(e) => setScenarioDraft(e.target.value)}
                                className="text-[12px]"
                              />
                            </label>

                            <label className="block space-y-1">
                              <span className="block text-[11px] text-muted">
                                Системный промпт
                              </span>
                              <TextArea
                                rows={3}
                                value={systemPromptDraft}
                                onChange={(e) =>
                                  setSystemPromptDraft(e.target.value)
                                }
                                className="font-mono text-[11.5px]"
                              />
                            </label>

                            <div className="flex items-center justify-end gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => setIsEditing(false)}
                                className="h-7 px-2 rounded-[4px] border border-hairline text-[11.5px] text-muted hover:text-primary inline-flex items-center gap-1 cursor-pointer"
                              >
                                <X className="w-3 h-3" strokeWidth={1.6} />
                                <span>Отмена</span>
                              </button>
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => void handleSaveCharacter()}
                                className="h-7 px-2.5 rounded-[4px] bg-accent hover:bg-accent-hover text-[11.5px] font-medium text-primary inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                              >
                                <Check className="w-3 h-3" strokeWidth={1.8} />
                                <span>Сохранить</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          (() => {
                            const personaName = settings.prompts.persona.name;
                            const resolvedDescription = activeCharacter.description.trim()
                              ? applyMessageMacros(
                                  activeCharacter.description.trim(),
                                  activeCharacter.name,
                                  personaName
                                )
                              : "";
                            const descriptionTokens =
                              estimateTokens(resolvedDescription);

                            const cardPromptParts: string[] = [];
                            if (activeCharacter.systemPrompt.trim()) {
                              cardPromptParts.push(
                                applyMessageMacros(
                                  activeCharacter.systemPrompt.trim(),
                                  activeCharacter.name,
                                  personaName
                                )
                              );
                            }
                            cardPromptParts.push(
                              `Character: ${activeCharacter.name}`
                            );
                            if (resolvedDescription) {
                              cardPromptParts.push(
                                `Description: ${resolvedDescription}`
                              );
                            }
                            if (activeCharacter.personality.trim()) {
                              cardPromptParts.push(
                                `Personality: ${applyMessageMacros(
                                  activeCharacter.personality.trim(),
                                  activeCharacter.name,
                                  personaName
                                )}`
                              );
                            }
                            if (activeCharacter.scenario.trim()) {
                              cardPromptParts.push(
                                `Scenario: ${applyMessageMacros(
                                  activeCharacter.scenario.trim(),
                                  activeCharacter.name,
                                  personaName
                                )}`
                              );
                            }
                            if (activeCharacter.exampleDialogue.trim()) {
                              cardPromptParts.push(
                                `Example Dialogue:\n${applyMessageMacros(
                                  activeCharacter.exampleDialogue.trim(),
                                  activeCharacter.name,
                                  personaName
                                )}`
                              );
                            }
                            const postHistory =
                              activeCharacter.postHistoryInstructions?.trim() ??
                              "";
                            if (postHistory) {
                              cardPromptParts.push(
                                applyMessageMacros(
                                  postHistory,
                                  activeCharacter.name,
                                  personaName
                                )
                              );
                            }
                            const totalCardTokens = estimateTokens(
                              cardPromptParts.join("\n")
                            );

                            return (
                              <>
                                {activeCharacter.description && (
                                  <div className="min-w-0">
                                    <p className="text-[12.5px] leading-[1.55] text-muted whitespace-pre-wrap [overflow-wrap:anywhere]">
                                      {applyMessageMacros(
                                        activeCharacter.description,
                                        activeCharacter.name,
                                        personaName
                                      )}
                                    </p>
                                    <div className="text-[11px] text-[var(--text-secondary)] tabular-nums mt-1.5">
                                      {totalCardTokens > descriptionTokens
                                        ? `Описание: ~${descriptionTokens} · Вся карточка: ~${totalCardTokens} токенов`
                                        : `~${descriptionTokens} токенов`}
                                    </div>
                                  </div>
                                )}

                                {!activeCharacter.description &&
                                  totalCardTokens > 0 && (
                                    <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                                      Вся карточка: ~{totalCardTokens} токенов
                                    </div>
                                  )}

                                {activeCharacter.scenario && (
                                  <div className="space-y-1 min-w-0">
                                    <div className="text-[11px] font-medium text-muted">
                                      Сценарий
                                    </div>
                                    <p className="text-[12px] leading-[1.5] text-muted whitespace-pre-wrap [overflow-wrap:anywhere]">
                                      {applyMessageMacros(
                                        activeCharacter.scenario,
                                        activeCharacter.name,
                                        personaName
                                      )}
                                    </p>
                                  </div>
                                )}
                              </>
                            );
                          })()
                        )}
                      </>
                    ) : (
                      <p className="text-[12.5px] text-muted">Персонаж не выбран</p>
                    )}
                  </section>

                  {/* System prompt preview */}
                  {!isEditing && (
                    <section className="p-4 border-b border-hairline space-y-2.5 min-w-0">
                      <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-muted">
                        <Sparkles className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>Системный промпт</span>
                      </div>

                      <div className="rounded-md bg-canvas border border-hairline p-2.5 text-[12px] leading-[1.55] text-muted max-h-40 overflow-y-auto overflow-x-hidden whitespace-pre-wrap [overflow-wrap:anywhere]">
                        {applyMessageMacros(
                          activeCharacter?.systemPrompt ||
                            settings.prompts.globalSystemPrompt ||
                            "—",
                          activeCharacter?.name,
                          settings.prompts.persona.name
                        )}
                      </div>
                    </section>
                  )}

                  {/* Active model & generation summary */}
                  <section className="p-4 space-y-3">
                    <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-muted">
                      <SlidersHorizontal
                        className="w-3.5 h-3.5"
                        strokeWidth={1.6}
                      />
                      <span>Модель и параметры</span>
                    </div>

                    <div className="rounded-md bg-canvas border border-hairline px-2.5 py-2">
                      <div className="text-[11px] text-muted">
                        Активная модель
                      </div>
                      <div className="text-[12px] font-mono text-primary truncate mt-0.5">
                        {activeProfile?.modelId || "Не выбрана"}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-md bg-canvas border border-hairline px-2.5 py-2">
                        <div className="text-[11px] text-muted">Temperature</div>
                        <div className="text-[13px] font-mono text-primary mt-0.5">
                          {generation.temperature.enabled
                            ? generation.temperature.value.toFixed(2)
                            : "Выкл"}
                        </div>
                      </div>
                      <div className="rounded-md bg-canvas border border-hairline px-2.5 py-2">
                        <div className="text-[11px] text-muted">Контекст</div>
                        <div className="text-[13px] font-mono text-primary mt-0.5">
                          {generation.contextLength}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onOpenGenerationSettings}
                      className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12px] font-medium text-primary transition-colors duration-150 cursor-pointer"
                    >
                      Параметры генерации…
                    </button>
                  </section>
                </div>
              )}
            </motion.div>
          </motion.aside>
        )}
      </AnimatePresence>

      {createPortal(
        <AnimatePresence>
          {isLightboxOpen && avatarUrl && activeCharacter && (
            <motion.div
              key="character-avatar-lightbox"
              role="dialog"
              aria-modal="true"
              aria-label={`Портрет: ${activeCharacter.name}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE_CRISP}
              onClick={() => setIsLightboxOpen(false)}
              className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-sm flex items-center justify-center p-6"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsLightboxOpen(false);
                }}
                aria-label="Закрыть изображение"
                className="fixed top-4 right-4 w-9 h-9 rounded-md bg-elevated/90 border border-hairline text-muted hover:text-primary hover:border-accent/50 flex items-center justify-center transition-colors duration-150 cursor-pointer z-10"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>

              <motion.img
                src={avatarUrl}
                alt={activeCharacter.name}
                draggable={false}
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={SPRING_POP}
                className="max-w-[90vw] max-h-[90vh] w-auto h-auto object-contain rounded-lg border border-hairline select-none"
              />
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
