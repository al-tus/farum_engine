import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { useBackHandler } from "../../lib/backHandler";
import { estimateTokens, getInitials } from "../../lib/format";
import { applyMessageMacros } from "../../lib/macros";
import { FADE_CRISP, SPRING_PANEL, SPRING_POP } from "../../lib/motion";
import type { CodexEntryType } from "../../types";
import { InspectorGmConsole, type GmInspectorTab } from "../gm";
import { MobileCharacterInspectorSheet } from "../mobile";
import { InspectorStoryConsole, type StoryInspectorTab } from "../story";
import { SplitMaximizeIcon, TextArea } from "../ui";

interface InspectorDrawerProps {
  isOpen: boolean;
  isCompact?: boolean;
  onClose?: () => void;
  activeGmTab?: GmInspectorTab;
  onChangeGmTab?: (tab: GmInspectorTab) => void;
  activeStoryTab?: StoryInspectorTab;
  onChangeStoryTab?: (tab: StoryInspectorTab) => void;
  onOpenCodex?: (
    entryId?: string | null,
    createType?: CodexEntryType | null
  ) => void;
  onOpenArchivistReview?: () => void;
  onOpenArchivistSettings?: () => void;
  onEditCharacter?: (characterId: string) => void;
  onOpenConnectionsSettings?: () => void;
  onOpenGenerationSettings: () => void;
}

export function InspectorDrawer({
  isOpen,
  isCompact = false,
  onClose,
  activeGmTab = "scene",
  onChangeGmTab,
  activeStoryTab = "style",
  onChangeStoryTab,
  onOpenCodex,
  onOpenArchivistReview,
  onOpenArchivistSettings,
  onEditCharacter,
  onOpenConnectionsSettings,
  onOpenGenerationSettings,
}: InspectorDrawerProps) {
  const { activeChat, activeCharacter, activePersonaName, saveCharacter } =
    useChat();
  const { settings } = useSettings();
  const { generation } = settings;

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const isGmMode = activeChat?.mode === "gm";
  const isStoryMode = activeChat?.mode === "story";
  const isWideConsole = isGmMode || isStoryMode;

  // Standard character editing state
  const [isEditing, setIsEditing] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [scenarioDraft, setScenarioDraft] = useState("");
  const [systemPromptDraft, setSystemPromptDraft] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [areTagsExpanded, setAreTagsExpanded] = useState(false);
  const [tagAnimCycle, setTagAnimCycle] = useState(0);

  const portraitRef = useRef<HTMLDivElement>(null);
  const rightColRef = useRef<HTMLDivElement>(null);
  const headerTextRef = useRef<HTMLDivElement>(null);
  const measureContainerRef = useRef<HTMLDivElement>(null);

  const characterTags = useMemo(
    () => activeCharacter?.tags ?? [],
    [activeCharacter?.tags]
  );

  const [tagLayout, setTagLayout] = useState<{
    sideIndices: number[];
    bottomIndices: number[];
  }>({
    sideIndices: [],
    bottomIndices: characterTags.map((_, i) => i),
  });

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

  useLayoutEffect(() => {
    if (!isOpen || isWideConsole || !activeCharacter) return;

    const tags = activeCharacter.tags;
    if (tags.length === 0) {
      setTagLayout((prev) =>
        prev.sideIndices.length === 0 && prev.bottomIndices.length === 0
          ? prev
          : { sideIndices: [], bottomIndices: [] }
      );
      return;
    }

    const computeLayout = () => {
      const portraitEl = portraitRef.current;
      const rightColEl = rightColRef.current;
      const headerTextEl = headerTextRef.current;
      const measureEl = measureContainerRef.current;
      if (!portraitEl || !rightColEl || !headerTextEl || !measureEl) {
        return;
      }

      const portraitHeight = portraitEl.getBoundingClientRect().height;
      const headerTextHeight = headerTextEl.getBoundingClientRect().height;
      const sideWidth = rightColEl.getBoundingClientRect().width;
      const ptSide = 8; // pt-2 above side tag slot
      const gap = 6; // gap-1.5 (6px)

      const children = Array.from(measureEl.children) as HTMLElement[];
      if (children.length === 0 || sideWidth <= 0 || portraitHeight <= 0) {
        return;
      }

      const tagRects = children.map((el) => el.getBoundingClientRect());
      const rowHeight = Math.max(
        18,
        Math.ceil(tagRects[0]?.height ?? 20)
      );

      const availableHeight = portraitHeight - headerTextHeight - ptSide;
      const maxSideRows =
        availableHeight >= rowHeight
          ? Math.min(3, Math.floor((availableHeight + gap) / (rowHeight + gap)))
          : 0;

      const remaining = tags.map((_, idx) => idx);
      const sideIndices: number[] = [];

      for (let row = 0; row < maxSideRows; row++) {
        let usedWidth = 0;
        let isFirst = true;

        while (remaining.length > 0) {
          let chosenPos = -1;
          for (let i = 0; i < remaining.length; i++) {
            const tagIdx = remaining[i];
            const tagWidth = tagRects[tagIdx]?.width ?? sideWidth + 1;
            const needed = isFirst ? tagWidth : tagWidth + gap;
            if (usedWidth + needed <= sideWidth + 0.5) {
              chosenPos = i;
              usedWidth += needed;
              isFirst = false;
              break;
            }
          }
          if (chosenPos === -1) {
            break;
          }
          const [picked] = remaining.splice(chosenPos, 1);
          sideIndices.push(picked);
        }
      }

      const bottomIndices = remaining;

      setTagLayout((prev) => {
        const sameSide =
          prev.sideIndices.length === sideIndices.length &&
          prev.sideIndices.every((v, i) => v === sideIndices[i]);
        const sameBottom =
          prev.bottomIndices.length === bottomIndices.length &&
          prev.bottomIndices.every((v, i) => v === bottomIndices[i]);
        return sameSide && sameBottom ? prev : { sideIndices, bottomIndices };
      });
    };

    computeLayout();

    const ro = new ResizeObserver(() => {
      computeLayout();
    });
    if (portraitRef.current) ro.observe(portraitRef.current);
    if (rightColRef.current) ro.observe(rightColRef.current);
    if (headerTextRef.current) ro.observe(headerTextRef.current);

    return () => ro.disconnect();
  }, [
    isOpen,
    isWideConsole,
    activeCharacter,
    activeCharacter?.id,
    activeCharacter?.name,
    activeCharacter?.tagline,
    characterTags,
    avatarUrl,
  ]);

  useBackHandler(isLightboxOpen, () => setIsLightboxOpen(false), 100);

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

  const targetWidth = isWideConsole ? 340 : 296;

  const inspectorInnerContent = isGmMode ? (
    <InspectorGmConsole
      activeTab={activeGmTab}
      onChangeTab={(tab) => onChangeGmTab?.(tab)}
      onOpenCodex={(entryId, createType) => onOpenCodex?.(entryId, createType)}
      onOpenArchivistReview={onOpenArchivistReview}
      onOpenArchivistSettings={onOpenArchivistSettings}
      onOpenGenerationSettings={onOpenGenerationSettings}
    />
  ) : isStoryMode ? (
    <InspectorStoryConsole
      activeTab={activeStoryTab}
      onChangeTab={(tab) => onChangeStoryTab?.(tab)}
      onOpenCodex={(entryId, createType) => onOpenCodex?.(entryId, createType)}
      onOpenGenerationSettings={onOpenGenerationSettings}
    />
  ) : (
    <div className="w-full h-full overflow-y-auto overflow-x-hidden flex flex-col">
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
                        {/* Hidden DOM measurer for exact two-slot best-fit tag packing */}
                        {activeCharacter.tags.length > 0 && (
                          <div
                            ref={measureContainerRef}
                            aria-hidden="true"
                            className="fixed left-[-9999px] top-0 invisible pointer-events-none flex flex-wrap gap-1.5 w-[264px]"
                          >
                            {activeCharacter.tags.map((tag, idx) => (
                              <span
                                key={`measure-${idx}`}
                                className="inline-flex items-center max-w-full text-[11px] px-2 py-0.5 rounded-md border font-medium leading-tight whitespace-nowrap"
                              >
                                <span>{tag}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Two-column Hero Header: 3:4 Portrait + Name/Tagline/Side Tag Slot */}
                        <div>
                          <div className="flex gap-3.5 items-stretch">
                            <div
                              ref={portraitRef}
                              className="w-[116px] aspect-[3/4] shrink-0"
                            >
                              {avatarUrl ? (
                                <button
                                  type="button"
                                  data-press="none"
                                  onClick={() => setIsLightboxOpen(true)}
                                  title="Открыть изображение"
                                  aria-label="Открыть изображение"
                                  className="portrait-trigger group relative w-full h-full rounded-lg overflow-hidden border border-hairline bg-canvas active:scale-[0.97] transition-transform duration-150 cursor-pointer focus:outline-none focus-visible:border-accent"
                                >
                                  <img
                                    src={avatarUrl}
                                    alt={activeCharacter.name}
                                    draggable={false}
                                    className="w-full h-full object-cover select-none"
                                  />
                                  <span
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-black/45 opacity-0 can-hover:group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 flex items-center justify-center"
                                  >
                                    <SplitMaximizeIcon />
                                  </span>
                                </button>
                              ) : (
                                <div className="w-full h-full rounded-lg overflow-hidden border border-hairline bg-canvas flex items-center justify-center text-[24px] font-medium text-muted select-none">
                                  {getInitials(activeCharacter.name)}
                                </div>
                              )}
                            </div>

                            <div
                              ref={rightColRef}
                              className="flex-1 min-w-0 flex flex-col"
                            >
                              <div ref={headerTextRef}>
                                <h3 className="text-[15px] font-semibold text-primary leading-snug line-clamp-2 [overflow-wrap:anywhere]">
                                  {activeCharacter.name}
                                </h3>
                                {activeCharacter.tagline && (
                                  <p className="mt-1 text-[12.5px] text-[var(--text-secondary)] leading-relaxed line-clamp-4 [overflow-wrap:anywhere]">
                                    {activeCharacter.tagline}
                                  </p>
                                )}
                              </div>

                              {tagLayout.sideIndices.length > 0 && (
                                <div
                                  key={`side-${activeCharacter.id}:${tagAnimCycle}`}
                                  className="mt-auto pt-2 flex flex-wrap gap-1.5 min-w-0"
                                >
                                  {tagLayout.sideIndices.map((tagIdx, orderIdx) => {
                                    const tag = activeCharacter.tags[tagIdx];
                                    if (tag === undefined) return null;
                                    return (
                                      <span
                                        key={`${tag}-${tagIdx}`}
                                        style={{
                                          animationDelay: `${Math.min(orderIdx, 10) * 35}ms`,
                                        }}
                                        className="animate-tag-spring inline-flex items-center max-w-full min-w-0 [overflow-wrap:anywhere] text-[11px] px-2 py-0.5 rounded-md bg-accent/15 text-accent border border-accent/20 font-medium leading-tight"
                                      >
                                        <span className="truncate">{tag}</span>
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Bottom Full-Width Tag Slot */}
                          {tagLayout.bottomIndices.length > 0 &&
                            (() => {
                              const totalVisibleLimit = 8;
                              const maxBottomCollapsed = Math.max(
                                0,
                                totalVisibleLimit - tagLayout.sideIndices.length
                              );
                              const shouldCollapse =
                                !areTagsExpanded &&
                                activeCharacter.tags.length > totalVisibleLimit &&
                                tagLayout.bottomIndices.length > maxBottomCollapsed;
                              const displayedBottomIndices = shouldCollapse
                                ? tagLayout.bottomIndices.slice(0, maxBottomCollapsed)
                                : tagLayout.bottomIndices;
                              const hiddenCount =
                                tagLayout.bottomIndices.length -
                                displayedBottomIndices.length;

                              return (
                                <div
                                  key={`bottom-${activeCharacter.id}:${tagAnimCycle}`}
                                  className="mt-2 flex flex-wrap gap-1.5 min-w-0"
                                >
                                  {displayedBottomIndices.map((tagIdx, orderIdx) => {
                                    const tag = activeCharacter.tags[tagIdx];
                                    if (tag === undefined) return null;
                                    const animIdx =
                                      tagLayout.sideIndices.length + orderIdx;
                                    return (
                                      <span
                                        key={`${tag}-${tagIdx}`}
                                        style={{
                                          animationDelay: `${Math.min(animIdx, 10) * 35}ms`,
                                        }}
                                        className="animate-tag-spring inline-flex items-center max-w-full min-w-0 [overflow-wrap:anywhere] text-[11px] px-2 py-0.5 rounded-md bg-accent/15 text-accent border border-accent/20 font-medium leading-tight"
                                      >
                                        <span className="truncate">{tag}</span>
                                      </span>
                                    );
                                  })}
                                  {hiddenCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setAreTagsExpanded(true)}
                                      style={{
                                        animationDelay: `${Math.min(tagLayout.sideIndices.length + displayedBottomIndices.length, 10) * 35}ms`,
                                      }}
                                      title="Показать все теги"
                                      className="animate-tag-spring inline-flex items-center max-w-full min-w-0 text-[11px] px-2 py-0.5 rounded-md bg-elevated hover:bg-elevated/80 text-[var(--text-secondary)] hover:text-primary border border-hairline leading-tight transition-colors duration-150 cursor-pointer"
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
                            const personaName = activePersonaName;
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
                          activePersonaName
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
  );

  return (
    <>
      {isCompact && !isWideConsole ? (
        <MobileCharacterInspectorSheet
          isOpen={isOpen}
          onClose={() => onClose?.()}
          onOpenLightbox={() => setIsLightboxOpen(true)}
          onEditCharacter={onEditCharacter}
          onOpenConnectionsSettings={onOpenConnectionsSettings}
          onOpenGenerationSettings={onOpenGenerationSettings}
        />
      ) : isCompact ? (
        <AnimatePresence>
          {isOpen && (
            <motion.aside
              key="mobile-inspector-fullscreen"
              role="dialog"
              aria-modal="true"
              aria-label="Инспектор персонажа и параметров"
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.985 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-0 z-40 w-full h-full bg-recessed flex flex-col overflow-hidden"
            >
              <div className="h-12 px-4 border-b border-hairline flex items-center justify-between shrink-0 bg-canvas/80">
                <span className="text-[14px] font-medium text-primary">
                  {isGmMode
                    ? "Консоль Мастера"
                    : isStoryMode
                      ? "Паспорт и главы"
                      : "Инспектор"}
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть инспектор"
                  className="w-9 h-9 -mr-1.5 rounded-md flex items-center justify-center text-muted active:text-primary active:bg-elevated transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                {inspectorInnerContent}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      ) : (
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
                  isWideConsole
                    ? "w-[340px] shrink-0 h-full flex flex-col"
                    : "w-[296px] shrink-0 h-full flex flex-col"
                }
              >
                {inspectorInnerContent}
              </motion.div>
            </motion.aside>
          )}
        </AnimatePresence>
      )}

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
