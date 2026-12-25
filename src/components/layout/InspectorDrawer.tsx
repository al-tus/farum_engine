import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import { useBackHandler } from "../../lib/backHandler";
import { estimateTokens, getInitials } from "../../lib/format";
import { applyMessageMacros } from "../../lib/macros";
import {
  FADE_CRISP,
  SPRING_COLLAPSE,
  SPRING_PANEL,
  SPRING_POP,
} from "../../lib/motion";
import type { CodexEntryType } from "../../types";
import { InspectorGmConsole, type GmInspectorTab } from "../gm";
import {
  InspectorContextXRay,
  InspectorGenerationFooter,
  InspectorSectionHeader,
  InspectorTabs,
  type InspectorTabItem,
} from "../inspector";
import {
  MobileCharacterInspectorSheet,
  MobileGmInspectorSheet,
  MobileStoryInspectorSheet,
} from "../mobile";
import { PersonaAvatarCircle } from "../personas/PersonaAvatar";
import { InspectorStoryConsole, type StoryInspectorTab } from "../story";
import {
  AiImportIcon,
  CharacterIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  ContextIcon,
  EditIcon,
  OpenCardIcon,
  SplitMaximizeIcon,
  TextArea,
} from "../ui";

function formatCompactTokens(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return k >= 100
      ? `${Math.round(k)}k`
      : `${k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(n);
}

export type DialogInspectorTab = "character" | "xray";

const DIALOG_TABS: InspectorTabItem<DialogInspectorTab>[] = [
  { id: "character", label: "Персонаж" },
  { id: "xray", label: "Контекст" },
];

interface InspectorDrawerProps {
  isOpen: boolean;
  isCompact?: boolean;
  onClose?: () => void;
  activeDialogTab?: DialogInspectorTab;
  onChangeDialogTab?: (tab: DialogInspectorTab) => void;
  activeGmTab?: GmInspectorTab;
  onChangeGmTab?: (tab: GmInspectorTab) => void;
  activeStoryTab?: StoryInspectorTab;
  onChangeStoryTab?: (tab: StoryInspectorTab) => void;
  activeStorySceneId?: string | null;
  onOpenCodex?: (
    entryId?: string | null,
    createType?: CodexEntryType | null
  ) => void;
  onOpenArchivistReview?: () => void;
  onOpenArchivistSettings?: () => void;
  hideArchivistErrorBanner?: boolean;
  onEditCharacter?: (characterId: string) => void;
  onOpenConnectionsSettings?: () => void;
  onOpenGenerationSettings: () => void;
}

export function InspectorDrawer({
  isOpen,
  isCompact = false,
  onClose,
  activeDialogTab,
  onChangeDialogTab,
  activeGmTab = "scene",
  onChangeGmTab,
  activeStoryTab = "style",
  onChangeStoryTab,
  activeStorySceneId = null,
  onOpenCodex,
  onOpenArchivistReview,
  onOpenArchivistSettings,
  hideArchivistErrorBanner = false,
  onEditCharacter,
  onOpenConnectionsSettings,
  onOpenGenerationSettings,
}: InspectorDrawerProps) {
  const {
    activeChat,
    activeCharacter,
    personas,
    activePersona,
    activePersonaName,
    messages,
    contextPreview,
    isLoadingPreview,
    refreshContextPreview,
    saveCharacter,
    setChatPersona,
  } = useChat();
  const { settings } = useSettings();
  const { generation } = settings;
  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const isGmMode = activeChat?.mode === "gm";
  const isStoryMode = activeChat?.mode === "story";
  const isWideConsole = isGmMode || isStoryMode;

  // 1-on-1 Inspector tab (controlled if activeDialogTab is supplied)
  const [internalDialogTab, setInternalDialogTab] =
    useState<DialogInspectorTab>("character");
  const isDialogTabControlled = activeDialogTab !== undefined;
  const effectiveDialogTab = isDialogTabControlled
    ? activeDialogTab
    : internalDialogTab;
  const handleChangeDialogTab = (tab: DialogInspectorTab) => {
    if (!isDialogTabControlled) {
      setInternalDialogTab(tab);
    }
    onChangeDialogTab?.(tab);
  };

  // Standard character editing state
  const [isEditing, setIsEditing] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [scenarioDraft, setScenarioDraft] = useState("");
  const [systemPromptDraft, setSystemPromptDraft] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const saveSuccessTimerRef = useRef<number | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [areTagsExpanded, setAreTagsExpanded] = useState(false);
  const [tagAnimCycle, setTagAnimCycle] = useState(0);
  const [isSystemPromptOpen, setIsSystemPromptOpen] = useState(false);
  const [isPersonaPickerOpen, setIsPersonaPickerOpen] = useState(false);

  const portraitRef = useRef<HTMLDivElement>(null);
  const rightColRef = useRef<HTMLDivElement>(null);
  const headerTextRef = useRef<HTMLDivElement>(null);
  const measureContainerRef = useRef<HTMLDivElement>(null);
  const tagSlotContainerRef = useRef<HTMLDivElement>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const lightboxCloseBtnRef = useRef<HTMLButtonElement>(null);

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
    return () => {
      if (saveSuccessTimerRef.current !== null) {
        window.clearTimeout(saveSuccessTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setIsEditing(false);
    setSaveError(null);
    setSaveSuccess(false);
    if (saveSuccessTimerRef.current !== null) {
      window.clearTimeout(saveSuccessTimerRef.current);
      saveSuccessTimerRef.current = null;
    }
    setAreTagsExpanded(false);
    setIsLightboxOpen(false);
    setIsPersonaPickerOpen(false);
  }, [activeCharacter?.id, activeChat?.id]);

  useEffect(() => {
    if (isOpen) {
      setTagAnimCycle((c) => c + 1);
    } else {
      setIsLightboxOpen(false);
    }
  }, [isOpen, activeCharacter?.id]);

  useLayoutEffect(() => {
    if (!isOpen || isWideConsole || effectiveDialogTab !== "character" || !activeCharacter) return;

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

      const slotWidth =
        tagSlotContainerRef.current?.getBoundingClientRect().width ?? 0;
      if (slotWidth > 0) {
        measureEl.style.width = `${slotWidth}px`;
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
    if (tagSlotContainerRef.current) ro.observe(tagSlotContainerRef.current);

    return () => ro.disconnect();
  }, [
    isOpen,
    isWideConsole,
    effectiveDialogTab,
    activeCharacter,
    activeCharacter?.id,
    activeCharacter?.name,
    activeCharacter?.tagline,
    characterTags,
    avatarUrl,
  ]);

  useDialogFocusTrap(isLightboxOpen, lightboxRef, {
    initialFocusRef: lightboxCloseBtnRef,
  });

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
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isLightboxOpen]);

  const startEditing = () => {
    if (!activeCharacter) return;
    setSaveError(null);
    setSaveSuccess(false);
    if (saveSuccessTimerRef.current !== null) {
      window.clearTimeout(saveSuccessTimerRef.current);
      saveSuccessTimerRef.current = null;
    }
    setDescriptionDraft(activeCharacter.description);
    setScenarioDraft(activeCharacter.scenario);
    setSystemPromptDraft(activeCharacter.systemPrompt);
    setIsEditing(true);
  };

  const handleSaveCharacter = async () => {
    if (!activeCharacter) return;
    setSaveError(null);
    setSaveSuccess(false);
    if (saveSuccessTimerRef.current !== null) {
      window.clearTimeout(saveSuccessTimerRef.current);
      saveSuccessTimerRef.current = null;
    }
    setIsSaving(true);
    try {
      await saveCharacter({
        ...activeCharacter,
        description: descriptionDraft,
        scenario: scenarioDraft,
        systemPrompt: systemPromptDraft,
      });
      setIsEditing(false);
      setSaveSuccess(true);
      saveSuccessTimerRef.current = window.setTimeout(() => {
        setSaveSuccess(false);
        saveSuccessTimerRef.current = null;
      }, 2500);
    } catch (err) {
      console.error("Failed to save character:", err);
      const message =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : typeof err === "string" && err.trim()
            ? err.trim()
            : "Не удалось сохранить изменения";
      setSaveError(message);
    } finally {
      setIsSaving(false);
    }
  };

  const inspectorInnerContent = isGmMode ? (
    <InspectorGmConsole
      activeTab={activeGmTab}
      onChangeTab={(tab) => onChangeGmTab?.(tab)}
      onOpenCodex={(entryId, createType) => onOpenCodex?.(entryId, createType)}
      onOpenArchivistReview={onOpenArchivistReview}
      onOpenArchivistSettings={onOpenArchivistSettings}
      hideArchivistErrorBanner={hideArchivistErrorBanner}
      onOpenGenerationSettings={onOpenGenerationSettings}
    />
  ) : isStoryMode ? (
    <InspectorStoryConsole
      activeTab={activeStoryTab}
      onChangeTab={(tab) => onChangeStoryTab?.(tab)}
      focusedSceneId={activeStorySceneId}
      onOpenCodex={(entryId, createType) => onOpenCodex?.(entryId, createType)}
      onOpenGenerationSettings={onOpenGenerationSettings}
    />
  ) : (
    <div className="w-full h-full flex flex-col bg-recessed overflow-hidden">
      <InspectorTabs
        tabs={DIALOG_TABS}
        activeTab={effectiveDialogTab}
        onChangeTab={handleChangeDialogTab}
        ariaLabel="Разделы инспектора персонажа"
        idPrefix="dialog-inspector"
        layoutId="dialog-inspector-tab-pill"
      />

      <div
        role="tabpanel"
        id={`dialog-inspector-panel-${effectiveDialogTab}`}
        aria-labelledby={`dialog-inspector-tab-${effectiveDialogTab}`}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col"
      >
        {effectiveDialogTab === "character" ? (
          <>
                  {/* Character summary */}
                  <section className="px-3.5 py-3 border-b border-hairline space-y-3 min-w-0">
                    <InspectorSectionHeader
                      icon={
                        <CharacterIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                      }
                      title="Персонаж"
                      action={
                        activeCharacter && !isEditing ? (
                          <>
                            {saveSuccess && (
                              <span
                                role="status"
                                aria-live="polite"
                                className="text-[11px] font-medium text-accent inline-flex items-center gap-1"
                              >
                                <CheckIcon className="w-3 h-3" strokeWidth={2} />
                                <span>Сохранено</span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={startEditing}
                              aria-label="Редактировать персонажа"
                              title="Быстрое редактирование"
                              className="w-6 h-6 rounded-[var(--radius-sm)] flex items-center justify-center text-secondary hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
                            >
                              <EditIcon className="w-3 h-3" strokeWidth={1.6} />
                            </button>
                          </>
                        ) : undefined
                      }
                    />

                    {activeCharacter ? (
                      <>
                        {/* Hidden DOM measurer for exact two-slot best-fit tag packing */}
                        {activeCharacter.tags.length > 0 && (
                          <div
                            ref={measureContainerRef}
                            aria-hidden="true"
                            className="fixed left-[-9999px] top-0 invisible pointer-events-none flex flex-wrap gap-1.5"
                          >
                            {activeCharacter.tags.map((tag, idx) => (
                              <span
                                key={`measure-${idx}`}
                                className="inline-flex items-center max-w-full px-2 py-0.5 rounded-[5px] text-[11px] font-medium border leading-tight whitespace-nowrap"
                              >
                                <span>{tag}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Two-column Hero Header: 3:4 Portrait + Name/Tagline/Side Tag Slot */}
                        <div ref={tagSlotContainerRef}>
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
                                  className="portrait-trigger group relative w-full h-full rounded-[var(--radius-md)] overflow-hidden border border-hairline bg-canvas active:scale-[0.97] transition-transform duration-150 cursor-pointer"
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
                                    <SplitMaximizeIcon className="text-white overflow-visible" />
                                  </span>
                                </button>
                              ) : (
                                <div className="w-full h-full rounded-[var(--radius-md)] overflow-hidden border border-hairline bg-canvas flex items-center justify-center text-[24px] font-medium text-secondary select-none">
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
                                  <p className="mt-1 text-[12.5px] text-secondary leading-relaxed line-clamp-4 [overflow-wrap:anywhere]">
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
                                        className="animate-tag-spring inline-flex items-center max-w-full min-w-0 [overflow-wrap:anywhere] px-2 py-0.5 rounded-[5px] text-[11px] font-medium bg-surface border border-hairline text-secondary leading-tight"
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
                                        className="animate-tag-spring inline-flex items-center max-w-full min-w-0 [overflow-wrap:anywhere] px-2 py-0.5 rounded-[5px] text-[11px] font-medium bg-surface border border-hairline text-secondary leading-tight"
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
                                      className="animate-tag-spring inline-flex items-center max-w-full min-w-0 px-2 py-0.5 rounded-[5px] text-[11px] font-medium bg-elevated hover:bg-surface text-secondary hover:text-primary border border-hairline leading-tight transition-colors duration-150 cursor-pointer"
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
                              <span className="block text-[11px] text-secondary">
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
                              <span className="block text-[11px] text-secondary">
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
                              <span className="block text-[11px] text-secondary">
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

                            {saveError && (
                              <div
                                role="alert"
                                className="rounded-[var(--radius-sm)] border border-danger/35 bg-danger-subtle px-2.5 py-2 text-[11.5px] leading-snug text-danger [overflow-wrap:anywhere]"
                              >
                                {saveError}
                              </div>
                            )}

                            <div className="flex items-center justify-end gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setSaveError(null);
                                  setIsEditing(false);
                                }}
                                className="h-7 px-2 rounded-[var(--radius-sm)] border border-hairline text-[11.5px] text-secondary hover:text-primary inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CloseIcon className="w-3 h-3" strokeWidth={1.6} />
                                <span>Отмена</span>
                              </button>
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => void handleSaveCharacter()}
                                className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[11.5px] font-semibold text-on-accent inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                              >
                                <CheckIcon className="w-3 h-3" strokeWidth={1.8} />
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
                                    <p className="text-[12.5px] leading-[1.55] text-primary/90 whitespace-pre-wrap [overflow-wrap:anywhere]">
                                      {applyMessageMacros(
                                        activeCharacter.description,
                                        activeCharacter.name,
                                        personaName
                                      )}
                                    </p>
                                    <div className="text-[11px] text-secondary tabular-nums mt-1.5">
                                      {totalCardTokens > descriptionTokens
                                        ? `Описание: ~${descriptionTokens} · Вся карточка: ~${totalCardTokens} токенов`
                                        : `~${descriptionTokens} токенов`}
                                    </div>
                                  </div>
                                )}

                                {!activeCharacter.description &&
                                  totalCardTokens > 0 && (
                                    <div className="text-[11px] text-secondary tabular-nums">
                                      Вся карточка: ~{totalCardTokens} токенов
                                    </div>
                                  )}

                                {activeCharacter.scenario && (
                                  <div className="space-y-1 min-w-0">
                                    <div className="text-[11px] font-medium text-secondary">
                                      Сценарий
                                    </div>
                                    <p className="text-[12px] leading-[1.5] text-primary/90 whitespace-pre-wrap [overflow-wrap:anywhere]">
                                      {applyMessageMacros(
                                        activeCharacter.scenario,
                                        activeCharacter.name,
                                        personaName
                                      )}
                                    </p>
                                  </div>
                                )}

                                {onEditCharacter && (
                                  <div className="pt-0.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onEditCharacter(activeCharacter.id)
                                      }
                                      className="w-full h-8 px-3 rounded-[var(--radius-sm)] bg-surface border border-hairline hover:border-accent/40 hover:bg-[var(--inspector-surface-hover)] text-[12px] font-medium text-primary inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                                    >
                                      <OpenCardIcon
                                        className="w-3.5 h-3.5 text-secondary"
                                        strokeWidth={1.6}
                                      />
                                      <span>Полная карточка</span>
                                    </button>
                                  </div>
                                )}
                              </>
                            );
                          })()
                        )}
                      </>
                    ) : (
                      <p className="text-[12.5px] text-secondary">Персонаж не выбран</p>
                    )}
                  </section>

                  {/* Active Persona in Chat */}
                  {!isEditing && activeChat && (
                    <section className="px-3.5 py-3 border-b border-hairline space-y-2.5 min-w-0">
                      <InspectorSectionHeader title="Ваша персона в чате" />

                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => setIsPersonaPickerOpen((v) => !v)}
                          aria-expanded={isPersonaPickerOpen}
                          className={[
                            "w-full px-2.5 py-2 rounded-[var(--radius-md)] bg-surface border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer",
                            isPersonaPickerOpen
                              ? "border-accent/45"
                              : "border-hairline hover:border-accent/35",
                          ].join(" ")}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {activePersona?.avatarPath ? (
                              <PersonaAvatarCircle
                                name={activePersonaName}
                                avatarPath={activePersona.avatarPath}
                                size="xs"
                              />
                            ) : (
                              <span className="w-6 h-6 rounded-full bg-accent-surface border border-accent/40 text-accent text-[11px] font-medium flex items-center justify-center shrink-0">
                                {getInitials(activePersonaName).slice(0, 1)}
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="text-[13px] font-medium text-primary truncate leading-tight">
                                {activePersonaName}
                              </div>
                              <div className="text-[11px] text-secondary truncate leading-tight mt-0.5">
                                {activePersona?.privateNote?.trim() ||
                                  (activePersona?.isDefault
                                    ? "По умолчанию"
                                    : "Персона чата")}
                              </div>
                            </div>
                          </div>
                          <ChevronDownIcon
                            className={[
                              "w-3.5 h-3.5 text-secondary shrink-0 transition-transform duration-150",
                              isPersonaPickerOpen ? "rotate-180 text-accent" : "",
                            ].join(" ")}
                            strokeWidth={1.7}
                          />
                        </button>

                        <AnimatePresence initial={false}>
                          {isPersonaPickerOpen && personas.length > 0 && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={SPRING_COLLAPSE}
                              className="overflow-hidden"
                            >
                              <div
                                role="listbox"
                                aria-label="Выбор персоны"
                                className="rounded-[var(--radius-md)] bg-surface border border-hairline p-1 space-y-0.5 max-h-44 overflow-y-auto"
                              >
                                {personas.map((persona) => {
                                  const isSelected =
                                    persona.id === activePersona?.id;
                                  return (
                                    <button
                                      key={persona.id}
                                      type="button"
                                      role="option"
                                      aria-selected={isSelected}
                                      onClick={() => {
                                        setIsPersonaPickerOpen(false);
                                        void setChatPersona(
                                          activeChat.id,
                                          persona.id
                                        );
                                      }}
                                      className={[
                                        "w-full px-2 py-1.5 rounded-[var(--radius-sm)] border flex items-center gap-2 text-left transition-colors cursor-pointer",
                                        isSelected
                                          ? "bg-accent-surface border-accent/35 text-primary"
                                          : "border-transparent hover:bg-[var(--inspector-surface-hover)] text-primary/85",
                                      ].join(" ")}
                                    >
                                      <PersonaAvatarCircle
                                        name={persona.name}
                                        avatarPath={persona.avatarPath}
                                        size="xs"
                                      />
                                      <div className="flex-1 min-w-0">
                                        <div className="text-[12px] font-medium truncate">
                                          {persona.name}
                                        </div>
                                        {persona.privateNote && (
                                          <div className="text-[10.5px] text-secondary truncate">
                                            {persona.privateNote}
                                          </div>
                                        )}
                                      </div>
                                      {isSelected && (
                                        <CheckIcon
                                          className="w-3.5 h-3.5 text-accent shrink-0"
                                          strokeWidth={2}
                                        />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </section>
                  )}

                  {/* Collapsible System prompt preview */}
                  {!isEditing &&
                    (() => {
                      const resolvedSystemPrompt = applyMessageMacros(
                        activeCharacter?.systemPrompt ||
                          settings.prompts.globalSystemPrompt ||
                          "",
                        activeCharacter?.name,
                        activePersonaName
                      ).trim();
                      const systemPromptTokens = resolvedSystemPrompt
                        ? estimateTokens(resolvedSystemPrompt)
                        : 0;

                      return (
                        <section className="border-b border-hairline min-w-0">
                          <button
                            type="button"
                            onClick={() => setIsSystemPromptOpen((v) => !v)}
                            aria-expanded={isSystemPromptOpen}
                            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--inspector-surface-hover)] transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--inspector-ink)] min-w-0">
                              <ChevronRightIcon
                                className={[
                                  "w-3.5 h-3.5 shrink-0 transition-transform duration-150",
                                  isSystemPromptOpen
                                    ? "rotate-90 text-accent"
                                    : "text-[var(--inspector-ink-muted)]",
                                ].join(" ")}
                                strokeWidth={1.7}
                              />
                              <AiImportIcon
                                className="w-3.5 h-3.5 shrink-0 text-[var(--inspector-ink-muted)]"
                                strokeWidth={1.6}
                              />
                              <span className="truncate">Системный промпт</span>
                            </span>
                            <span className="text-[11px] font-mono text-secondary tabular-nums shrink-0">
                              ~{systemPromptTokens} ток.
                            </span>
                          </button>

                          <AnimatePresence initial={false}>
                            {isSystemPromptOpen && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={SPRING_COLLAPSE}
                                className="overflow-hidden"
                              >
                                <div className="px-3.5 pb-3">
                                  <div className="rounded-[var(--radius-md)] bg-surface border border-hairline p-2.5 text-[12px] leading-[1.55] text-secondary max-h-44 overflow-y-auto overflow-x-hidden whitespace-pre-wrap [overflow-wrap:anywhere]">
                                    {resolvedSystemPrompt || "—"}
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </section>
                      );
                    })()}

                  {/* Context usage & generation parameters */}
                  {(() => {
                    const maxCtx =
                      contextPreview?.contextLimit ?? generation.contextLength;
                    const estimatedUsed =
                      contextPreview?.totalEstimatedTokens ??
                      (() => {
                        const sys = estimateTokens(
                          activeCharacter?.systemPrompt ||
                            settings.prompts.globalSystemPrompt ||
                            ""
                        );
                        const card = activeCharacter
                          ? estimateTokens(
                              [
                                activeCharacter.description,
                                activeCharacter.personality,
                                activeCharacter.scenario,
                              ]
                                .filter(Boolean)
                                .join("\n")
                            )
                          : 0;
                        const hist = messages.reduce((sum, m) => {
                          if (m.contextFlag === "muted") return sum;
                          const text = m.swipes[m.activeSwipe] ?? "";
                          return sum + (m.tokenCount ?? estimateTokens(text));
                        }, 0);
                        return sys + card + hist;
                      })();
                    const ratio = maxCtx > 0 ? estimatedUsed / maxCtx : 0;
                    const fillPct =
                      maxCtx > 0 && estimatedUsed > 0
                        ? Math.min(100, Math.max(2, ratio * 100))
                        : 0;
                    const isDanger = maxCtx > 0 && ratio >= 0.95;
                    const isWarning = maxCtx > 0 && !isDanger && ratio >= 0.85;
                    const displayPct = Math.min(100, Math.round(ratio * 100));

                    return (
                      <section className="px-3.5 py-3 space-y-2.5">
                        <InspectorSectionHeader
                          icon={
                            <ContextIcon
                              className="w-3.5 h-3.5"
                              strokeWidth={1.6}
                            />
                          }
                          title="Контекст"
                          action={
                            <button
                              type="button"
                              onClick={() => handleChangeDialogTab("xray")}
                              className="text-[11px] font-medium text-accent hover:text-accent-hover transition-colors cursor-pointer"
                            >
                              Подробнее
                            </button>
                          }
                        />

                        <div
                          className={[
                            "rounded-[var(--radius-md)] bg-surface border px-3 py-2.5 space-y-2",
                            isDanger
                              ? "border-danger/45"
                              : isWarning
                                ? "border-warning/45"
                                : "border-hairline",
                          ].join(" ")}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11.5px]">
                            <span className="text-secondary">
                              Заполнение контекста
                            </span>
                            <span
                              className={[
                                "font-mono tabular-nums",
                                isDanger
                                  ? "text-danger"
                                  : isWarning
                                    ? "text-warning"
                                    : "text-accent",
                              ].join(" ")}
                            >
                              {formatCompactTokens(estimatedUsed)} /{" "}
                              {formatCompactTokens(maxCtx)}
                            </span>
                          </div>
                          <div
                            role="img"
                            aria-label={`Заполнение контекста: ${formatCompactTokens(estimatedUsed)} из ${formatCompactTokens(maxCtx)} токенов (${displayPct}%)`}
                            className="w-full h-1.5 rounded-full bg-[var(--inspector-track-bg)] overflow-hidden"
                          >
                            <div
                              style={{ width: `${fillPct}%` }}
                              className={[
                                "h-full rounded-full transition-[width] duration-300",
                                isDanger
                                  ? "bg-danger"
                                  : isWarning
                                    ? "bg-warning"
                                    : "bg-accent",
                              ].join(" ")}
                            />
                          </div>
                        </div>
                      </section>
                    );
                  })()}
          </>
        ) : (
          <InspectorContextXRay
            contextPreview={contextPreview}
            fallbackContextLimit={generation.contextLength}
            isLoading={isLoadingPreview}
            onRefresh={() => void refreshContextPreview()}
          />
        )}
      </div>
      <InspectorGenerationFooter
        modelId={activeProfile?.modelId}
        temperature={generation.temperature}
        onOpenSettings={onOpenGenerationSettings}
      />
    </div>
  );

  return (
    <>
      {isCompact && isGmMode ? (
        <MobileGmInspectorSheet
          isOpen={isOpen}
          onClose={() => onClose?.()}
          activeTab={activeGmTab}
          onChangeTab={(tab) => onChangeGmTab?.(tab)}
          onOpenCodex={(entryId, createType) =>
            onOpenCodex?.(entryId, createType)
          }
          onOpenArchivistReview={onOpenArchivistReview}
          onOpenArchivistSettings={onOpenArchivistSettings}
          onOpenGenerationSettings={onOpenGenerationSettings}
        />
      ) : isCompact && isStoryMode ? (
        <MobileStoryInspectorSheet
          isOpen={isOpen}
          onClose={() => onClose?.()}
          activeTab={activeStoryTab}
          onChangeTab={(tab) => onChangeStoryTab?.(tab)}
          onOpenCodex={(entryId, createType) =>
            onOpenCodex?.(entryId, createType)
          }
          onOpenGenerationSettings={onOpenGenerationSettings}
        />
      ) : isCompact ? (
        <MobileCharacterInspectorSheet
          isOpen={isOpen}
          onClose={() => onClose?.()}
          onOpenLightbox={() => setIsLightboxOpen(true)}
          onEditCharacter={onEditCharacter}
          onOpenConnectionsSettings={onOpenConnectionsSettings}
          onOpenGenerationSettings={onOpenGenerationSettings}
        />
      ) : (
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.aside
              aria-label={
                isStoryMode
                  ? "Инспектор Истории"
                  : isGmMode
                    ? "Консоль Мастера"
                    : "Инспектор персонажа и параметров"
              }
              initial={{ width: "0px", opacity: 0 }}
              animate={{ width: "var(--inspector-width)", opacity: 1 }}
              exit={{ width: "0px", opacity: 0 }}
              transition={SPRING_PANEL}
              className={[
                "h-full shrink-0 border-l flex flex-col overflow-hidden",
                isStoryMode
                  ? "bg-story-rail border-story-border"
                  : "bg-recessed border-hairline",
              ].join(" ")}
            >
              <motion.div
                initial={{ x: 16, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 12, opacity: 0 }}
                transition={SPRING_PANEL}
                className="w-[calc(var(--inspector-width)-1px)] shrink-0 h-full flex flex-col"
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
              ref={lightboxRef}
              tabIndex={-1}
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
                ref={lightboxCloseBtnRef}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsLightboxOpen(false);
                }}
                aria-label="Закрыть изображение"
                className="fixed top-4 right-4 w-9 h-9 rounded-[var(--radius-sm)] bg-elevated/90 border border-hairline text-secondary hover:text-primary hover:border-accent/50 flex items-center justify-center transition-colors duration-150 cursor-pointer z-10"
              >
                <CloseIcon className="w-4 h-4" strokeWidth={1.6} />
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
                className="max-w-[90vw] max-h-[90vh] w-auto h-auto object-contain rounded-[var(--radius-md)] border border-hairline select-none"
              />
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
