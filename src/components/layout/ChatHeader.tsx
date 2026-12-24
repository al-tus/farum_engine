import { useEffect, useMemo, useRef, useState } from "react";
import {
  AdventureIcon,
  AlertCircleIcon,
  CharacterIcon,
  CharacterPanelIcon,
  CharacterSettingsIcon,
  CheckIcon,
  CodexIcon,
  CollapseIcon,
  ContextIcon,
  DeleteIcon,
  ExpandIcon,
  ExportIcon,
  HelpIcon,
  JournalCountIcon,
  JournalIcon,
  LoaderIcon,
  MenuIcon,
  MoreIcon,
  MoreVerticalIcon,
  OutlineIcon,
  ParametersIcon,
  PlusIcon,
  RenameIcon,
  SettingsIcon,
  ShowIcon,
  SidebarIcon,
  StoryIcon,
  SyncMemoryIcon,
  TypeIcon,
} from "../ui/Icons";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { getInitials } from "../../lib/format";
import { formatModelDisplayName } from "../../lib/modelBrand";
import { SPRING_POP } from "../../lib/motion";
import { MobileBottomSheet, MobileHeader, MobileSwitch } from "../mobile";
import { TtsMiniPlayer } from "./TtsMiniPlayer";

interface ChatHeaderProps {
  isCompact?: boolean;
  onOpenSidebar?: () => void;
  isInspectorOpen: boolean;
  onToggleInspector: () => void;
  onOpenXRay?: () => void;
  onOpenCodex?: () => void;
  onOpenStylePassport?: () => void;
  onEditCharacter?: (characterId: string) => void;
  onOpenArchivistReview?: () => void;
  onOpenArchivistSettings?: () => void;
  onOpenSettings?: () => void;
  onOpenVoiceSettings?: () => void;
  onOpenGenerationSettings?: () => void;
  onOpenPersonaSettings?: () => void;
  storyShowAiHints?: boolean;
  onToggleStoryAiHints?: (next: boolean) => void;
  onOpenStoryNewChapter?: () => void;
  onOpenStoryDocumentIo?: () => void;
  storyFontFamily?: "serif" | "sans";
  onChangeStoryFontFamily?: (next: "serif" | "sans") => void;
  storyFontSize?: 16 | 18 | 20;
  onChangeStoryFontSize?: (next: 16 | 18 | 20) => void;
  storyPageWidth?: "narrow" | "normal" | "wide";
  onChangeStoryPageWidth?: (next: "narrow" | "normal" | "wide") => void;
  isStoryOutlineOpen?: boolean;
  onToggleStoryOutline?: () => void;
  isStoryZenMode?: boolean;
  onToggleStoryZenMode?: () => void;
}

function formatCompactTokens(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return k >= 100 ? `${Math.round(k)}k` : `${k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(n);
}

export function ChatHeader({
  isCompact = false,
  onOpenSidebar,
  isInspectorOpen,
  onToggleInspector,
  onOpenXRay,
  onOpenCodex,
  onOpenStylePassport,
  onEditCharacter,
  onOpenArchivistReview,
  onOpenArchivistSettings,
  onOpenSettings,
  onOpenVoiceSettings,
  onOpenGenerationSettings,
  onOpenPersonaSettings,
  storyShowAiHints = false,
  onToggleStoryAiHints,
  onOpenStoryNewChapter,
  onOpenStoryDocumentIo,
  storyFontFamily = "serif",
  onChangeStoryFontFamily,
  storyFontSize = 18,
  onChangeStoryFontSize,
  storyPageWidth = "normal",
  onChangeStoryPageWidth,
  isStoryOutlineOpen = false,
  onToggleStoryOutline,
  isStoryZenMode = false,
  onToggleStoryZenMode,
}: ChatHeaderProps) {
  const {
    activeChat,
    activeCharacter,
    scenes,
    worldState,
    personas,
    activePersona,
    contextPreview,
    isArchivingActiveChat,
    pendingPatchesCount,
    archivistError,
    clearArchivistError,
    runArchivist,
    renameChat,
    deleteChat,
    exportChat,
    setChatPersona,
  } = useChat();
  const { settings } = useSettings();

  const activeScene = useMemo(() => {
    if (scenes.length === 0) return null;
    const sorted = [...scenes].sort((a, b) => a.orderIndex - b.orderIndex);
    const open = sorted.filter((s) => !s.isClosed);
    return open[open.length - 1] ?? sorted[sorted.length - 1] ?? null;
  }, [scenes]);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRenamingInSheet, setIsRenamingInSheet] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isPersonaPickerOpen, setIsPersonaPickerOpen] = useState(false);
  const [isViewMenuOpen, setIsViewMenuOpen] = useState(false);
  const [isStoryHelpOpen, setIsStoryHelpOpen] = useState(false);
  const [isStoryMoreOpen, setIsStoryMoreOpen] = useState(false);
  const [isGmHelpOpen, setIsGmHelpOpen] = useState(false);
  const [isGmMoreOpen, setIsGmMoreOpen] = useState(false);
  const [isDialogHelpOpen, setIsDialogHelpOpen] = useState(false);
  const [isDialogMoreOpen, setIsDialogMoreOpen] = useState(false);
  const viewMenuRef = useRef<HTMLDivElement>(null);
  const storyHelpRef = useRef<HTMLDivElement>(null);
  const storyMoreRef = useRef<HTMLDivElement>(null);
  const gmHelpRef = useRef<HTMLDivElement>(null);
  const gmMoreRef = useRef<HTMLDivElement>(null);
  const dialogHelpRef = useRef<HTMLDivElement>(null);
  const dialogMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (
      !isViewMenuOpen &&
      !isStoryHelpOpen &&
      !isStoryMoreOpen &&
      !isGmHelpOpen &&
      !isGmMoreOpen &&
      !isDialogHelpOpen &&
      !isDialogMoreOpen
    ) {
      return;
    }
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        isViewMenuOpen &&
        viewMenuRef.current &&
        !viewMenuRef.current.contains(target)
      ) {
        setIsViewMenuOpen(false);
      }
      if (
        isStoryHelpOpen &&
        storyHelpRef.current &&
        !storyHelpRef.current.contains(target)
      ) {
        setIsStoryHelpOpen(false);
      }
      if (
        isStoryMoreOpen &&
        storyMoreRef.current &&
        !storyMoreRef.current.contains(target)
      ) {
        setIsStoryMoreOpen(false);
        setIsRenamingInSheet(false);
        setConfirmDelete(false);
      }
      if (
        isGmHelpOpen &&
        gmHelpRef.current &&
        !gmHelpRef.current.contains(target)
      ) {
        setIsGmHelpOpen(false);
      }
      if (
        isGmMoreOpen &&
        gmMoreRef.current &&
        !gmMoreRef.current.contains(target)
      ) {
        setIsGmMoreOpen(false);
        setIsRenamingInSheet(false);
        setConfirmDelete(false);
      }
      if (
        isDialogHelpOpen &&
        dialogHelpRef.current &&
        !dialogHelpRef.current.contains(target)
      ) {
        setIsDialogHelpOpen(false);
      }
      if (
        isDialogMoreOpen &&
        dialogMoreRef.current &&
        !dialogMoreRef.current.contains(target)
      ) {
        setIsDialogMoreOpen(false);
        setIsRenamingInSheet(false);
        setConfirmDelete(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsViewMenuOpen(false);
        setIsStoryHelpOpen(false);
        setIsStoryMoreOpen(false);
        setIsGmHelpOpen(false);
        setIsGmMoreOpen(false);
        setIsDialogHelpOpen(false);
        setIsDialogMoreOpen(false);
        setIsRenamingInSheet(false);
        setConfirmDelete(false);
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    isViewMenuOpen,
    isStoryHelpOpen,
    isStoryMoreOpen,
    isGmHelpOpen,
    isGmMoreOpen,
    isDialogHelpOpen,
    isDialogMoreOpen,
  ]);

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const title = activeChat?.title || activeCharacter?.name || "fatum";
  const rawModelName =
    activeProfile?.modelId.trim() || activeProfile?.name || "Локальная модель";
  const modelName = formatModelDisplayName(
    activeProfile?.modelId,
    activeProfile?.name || "Локальная модель"
  );
  const isGmMode = activeChat?.mode === "gm";
  const isStoryMode = activeChat?.mode === "story";
  const hasContextPreview = contextPreview !== null;
  const usedTokens = contextPreview?.totalEstimatedTokens ?? 0;
  const maxTokens =
    contextPreview?.contextLimit ?? settings.generation.contextLength;

  const characterAvatarUrl = useAvatarUrl(activeCharacter?.avatarPath);

  const closeMenu = () => {
    setIsMenuOpen(false);
    setIsRenamingInSheet(false);
    setConfirmDelete(false);
    setIsPersonaPickerOpen(false);
  };

  // Native mobile 1-on-1 Chat Header (Screen 2 in fatum-mobile-design.html)
  if (isCompact && !isGmMode && !isStoryMode && activeChat) {
    const displayName = activeCharacter?.name || title;
    const subtitle = activeCharacter?.tagline?.trim() || modelName;
    const tempDisplay = settings.generation.temperature.enabled
      ? settings.generation.temperature.value.toFixed(2).replace(/\.?0+$/, "")
      : "—";

    return (
      <>
        <MobileHeader
          left={
            onOpenSidebar ? (
              <button
                type="button"
                onClick={onOpenSidebar}
                aria-label="Список чатов"
                className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 transition-opacity cursor-pointer"
              >
                <MenuIcon className="w-6 h-6" strokeWidth={1.8} />
              </button>
            ) : null
          }
          center={
            <button
              type="button"
              onClick={onToggleInspector}
              aria-label={`О персонаже: ${displayName}`}
              className="flex-1 min-w-0 h-12 flex items-center gap-3 text-left text-primary active:opacity-80 transition-opacity cursor-pointer"
            >
              {characterAvatarUrl ? (
                <img
                  src={characterAvatarUrl}
                  alt={displayName}
                  draggable={false}
                  className="w-10 h-10 rounded-[12px] object-cover shrink-0 bg-accent-surface select-none"
                />
              ) : (
                <span className="w-10 h-10 rounded-[12px] bg-accent-surface text-accent text-[14px] font-semibold flex items-center justify-center shrink-0">
                  {getInitials(displayName)}
                </span>
              )}
              <span className="min-w-0 flex flex-col gap-0.5">
                <span className="text-[17px] leading-[22px] font-semibold text-primary truncate">
                  {displayName}
                </span>
                <span className="text-[13px] leading-[16px] text-muted truncate">
                  {subtitle}
                </span>
              </span>
            </button>
          }
          right={
            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              aria-label="Меню чата"
              className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 transition-opacity cursor-pointer"
            >
              <MoreVerticalIcon className="w-6 h-6" strokeWidth={1.8} />
            </button>
          }
        />

        <MobileBottomSheet
          isOpen={isMenuOpen}
          onClose={closeMenu}
          ariaLabel="Меню чата"
          backPriority={85}
        >
          {isRenamingInSheet ? (
            <div className="px-5 pt-2 pb-4 space-y-3">
              <h2 className="text-[18px] font-semibold text-primary">
                Переименовать чат
              </h2>
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && renameDraft.trim()) {
                    e.preventDefault();
                    void renameChat(activeChat.id, renameDraft.trim());
                    closeMenu();
                  }
                }}
                className="w-full h-[52px] px-4 rounded-[16px] border border-hairline bg-[var(--inspector-input-bg)] text-[16px] text-primary focus:border-accent focus:outline-none"
              />
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsRenamingInSheet(false)}
                  className="flex-1 h-[50px] rounded-[25px] border border-hairline bg-transparent active:bg-[var(--inspector-surface-hover)] text-primary text-[15px] cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  disabled={!renameDraft.trim()}
                  onClick={() => {
                    if (renameDraft.trim()) {
                      void renameChat(activeChat.id, renameDraft.trim());
                    }
                    closeMenu();
                  }}
                  className="flex-1 h-[50px] rounded-[25px] bg-accent disabled:opacity-45 text-on-accent text-[16px] font-semibold cursor-pointer"
                >
                  Сохранить
                </button>
              </div>
            </div>
          ) : isPersonaPickerOpen ? (
            <div className="px-4 pt-1 pb-2 flex flex-col gap-2 overflow-y-auto">
              <div className="px-1 text-[18px] font-semibold text-primary">
                Персона в этом чате
              </div>
              {personas.map((p) => {
                const isSelected = activePersona?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      void setChatPersona(activeChat.id, p.id);
                      closeMenu();
                    }}
                    className={[
                      "min-h-[60px] px-3.5 py-2.5 rounded-[16px] border flex items-center gap-3 text-left cursor-pointer",
                      isSelected
                        ? "bg-accent-surface border-accent text-primary"
                        : "bg-surface border-hairline text-primary active:bg-[var(--inspector-surface-hover)]",
                    ].join(" ")}
                  >
                    <span className="w-10 h-10 rounded-full bg-accent-surface text-accent text-[15px] font-semibold flex items-center justify-center shrink-0">
                      {p.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                      <span className="text-[16px] font-semibold truncate">
                        {p.name}
                      </span>
                      <span className="text-[13px] text-muted truncate">
                        {p.description.trim() ||
                          (p.isDefault ? "Персона по умолчанию" : "Без описания")}
                      </span>
                    </span>
                    {isSelected && (
                      <span className="text-[13px] font-medium text-accent shrink-0">
                        Выбрано
                      </span>
                    )}
                  </button>
                );
              })}

              {onOpenPersonaSettings && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onOpenPersonaSettings();
                  }}
                  className="mt-1 h-12 rounded-[24px] border border-hairline bg-transparent active:bg-[var(--inspector-surface-hover)] text-accent text-[15px] font-medium cursor-pointer shrink-0"
                >
                  Управлять персонами
                </button>
              )}
            </div>
          ) : confirmDelete ? (
            <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
              <h2 className="text-[20px] leading-[26px] font-semibold text-primary">
                Удалить чат?
              </h2>
              <p className="text-[15px] leading-[22px] text-secondary">
                Диалог «{displayName}» и все его сообщения будут удалены без возможности восстановления.
              </p>
              <button
                type="button"
                onClick={() => {
                  const id = activeChat.id;
                  closeMenu();
                  void deleteChat(id);
                }}
                className="h-[52px] rounded-[26px] bg-danger text-on-accent text-[16px] font-semibold active:opacity-90 cursor-pointer"
              >
                Удалить чат
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-[52px] text-primary text-[16px] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          ) : (
            <div className="px-4 pt-1 pb-3 space-y-2.5 overflow-y-auto">
              <div className="px-1 pb-1">
                <div className="text-[18px] font-semibold text-primary truncate">
                  {displayName}
                </div>
                <div className="text-[13px] text-muted mt-0.5 truncate">
                  Диалог · {subtitle}
                </div>
              </div>

              <div className="rounded-[18px] bg-elevated border border-hairline overflow-hidden divide-y divide-[var(--inspector-divider)]">
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onToggleInspector();
                  }}
                  className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                >
                  <CharacterSettingsIcon
                    className="w-[21px] h-[21px] text-accent shrink-0"
                    strokeWidth={1.8}
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15.5px] font-medium text-primary">
                      О персонаже и модели
                    </span>
                    <span className="block text-[12.5px] text-muted truncate">
                      Карточка, описание и контекст
                    </span>
                  </span>
                </button>

                {personas.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsPersonaPickerOpen(true)}
                    className="w-full min-h-[58px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-3.5 min-w-0">
                      <CharacterIcon
                        className="w-[21px] h-[21px] text-accent shrink-0"
                        strokeWidth={1.8}
                      />
                      <span className="min-w-0">
                        <span className="block text-[15.5px] font-medium text-primary">
                          Персона в чате
                        </span>
                        <span className="block text-[12.5px] text-muted truncate">
                          Ваша роль в этом диалоге
                        </span>
                      </span>
                    </span>
                    <span className="text-[13.5px] text-muted truncate max-w-[116px] shrink-0">
                      {activePersona?.name ?? "Вы"}
                    </span>
                  </button>
                )}

                {onOpenXRay && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenXRay();
                    }}
                    className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <ContextIcon
                      className="w-[21px] h-[21px] text-accent shrink-0"
                      strokeWidth={1.8}
                    />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-primary">
                        Контекст и память
                      </span>
                      <span className="block text-[12.5px] text-muted font-mono tabular-nums">
                        {hasContextPreview
                          ? `${formatCompactTokens(usedTokens)} / ${formatCompactTokens(maxTokens)} токенов`
                          : "Состав собранного контекста"}
                      </span>
                    </span>
                  </button>
                )}
              </div>

              <div className="rounded-[18px] bg-elevated border border-hairline overflow-hidden divide-y divide-[var(--inspector-divider)]">
                {onOpenGenerationSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenGenerationSettings();
                    }}
                    className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <ParametersIcon
                      className="w-[21px] h-[21px] text-accent shrink-0"
                      strokeWidth={1.8}
                    />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-primary">
                        Модель и генерация
                      </span>
                      <span className="block text-[12.5px] text-muted truncate">
                        {modelName} · T = {tempDisplay}
                      </span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRenameDraft(activeChat.title);
                    setIsRenamingInSheet(true);
                  }}
                  className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-primary active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                >
                  <RenameIcon
                    className="w-[20px] h-[20px] text-muted shrink-0"
                    strokeWidth={1.8}
                  />
                  <span>Переименовать чат</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void exportChat(activeChat.id);
                    closeMenu();
                  }}
                  className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-primary active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                >
                  <ExportIcon
                    className="w-[20px] h-[20px] text-muted shrink-0"
                    strokeWidth={1.8}
                  />
                  <span>Экспорт чата</span>
                </button>

                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenSettings();
                    }}
                    className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-primary active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <SettingsIcon
                      className="w-[20px] h-[20px] text-muted shrink-0"
                      strokeWidth={1.8}
                    />
                    <span>Настройки приложения</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!settings.general.confirmDeleteChat) {
                    const id = activeChat.id;
                    closeMenu();
                    void deleteChat(id);
                  } else {
                    setConfirmDelete(true);
                  }
                }}
                className="w-full h-[54px] px-4 rounded-[18px] bg-elevated border border-hairline text-danger text-[15.5px] font-medium flex items-center gap-3.5 active:bg-[var(--inspector-surface-hover)] cursor-pointer"
              >
                <DeleteIcon className="w-[20px] h-[20px] shrink-0" strokeWidth={1.8} />
                <span>Удалить чат</span>
              </button>
            </div>
          )}
        </MobileBottomSheet>
      </>
    );
  }

  // Native mobile GM Campaign Header & Menu (Screens 11 & 14 in fatum-ui-new-14.html)
  if (isCompact && isGmMode && activeChat) {
    const gmSubtitle = activeScene
      ? `Сцена ${activeScene.orderIndex} · ${activeScene.title}`
      : worldState.currentLocationName?.trim() || "GM-кампания";
    const tempDisplay = settings.generation.temperature.enabled
      ? settings.generation.temperature.value.toFixed(2).replace(/\.?0+$/, "")
      : "—";

    return (
      <>
        <MobileHeader
          left={
            onOpenSidebar ? (
              <button
                type="button"
                onClick={onOpenSidebar}
                aria-label="Список чатов"
                className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 transition-opacity cursor-pointer"
              >
                <MenuIcon className="w-6 h-6" strokeWidth={1.8} />
              </button>
            ) : null
          }
          center={
            <button
              type="button"
              onClick={onToggleInspector}
              aria-label={`Консоль Мастера: ${title}`}
              className="flex-1 min-w-0 h-12 flex items-center gap-3 text-left text-primary active:opacity-80 transition-opacity cursor-pointer"
            >
              <span className="w-10 h-10 rounded-[12px] bg-accent-surface border border-accent/35/70 text-accent flex items-center justify-center shrink-0">
                <AdventureIcon className="w-5 h-5" strokeWidth={1.8} />
              </span>
              <span className="min-w-0 flex flex-col gap-0.5">
                <span className="text-[16.5px] leading-[21px] font-semibold text-primary truncate">
                  {title}
                </span>
                <span className="text-[12.5px] leading-[16px] text-muted truncate">
                  {gmSubtitle}
                </span>
              </span>
            </button>
          }
          right={
            <div className="flex items-center gap-1 shrink-0">
              {isArchivingActiveChat && (
                <span
                  aria-label="Архивариус обновляет память"
                  className="w-8 h-9 flex items-center justify-center text-accent"
                >
                  <LoaderIcon className="w-4 h-4 animate-spin" strokeWidth={2} />
                </span>
              )}

              {onOpenCodex && (
                <button
                  type="button"
                  onClick={onOpenCodex}
                  aria-label={
                    pendingPatchesCount > 0
                      ? `Живой Кодекс (патчей Архивариуса: ${pendingPatchesCount})`
                      : "Живой Кодекс"
                  }
                  className="relative w-10 h-10 rounded-[12px] bg-surface border border-hairline flex items-center justify-center text-primary active:bg-[var(--inspector-surface-hover)] transition-colors cursor-pointer shrink-0"
                >
                  <CodexIcon className="w-[18px] h-[18px]" strokeWidth={1.9} />
                  {pendingPatchesCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-accent border-2 border-[#0A0A0A] text-on-accent text-[10px] font-bold flex items-center justify-center leading-none tabular-nums">
                      {pendingPatchesCount}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsMenuOpen(true)}
                aria-label="Меню кампании"
                className="w-10 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 transition-opacity cursor-pointer"
              >
                <MoreVerticalIcon className="w-6 h-6" strokeWidth={1.8} />
              </button>
            </div>
          }
        />

        <MobileBottomSheet
          isOpen={isMenuOpen}
          onClose={closeMenu}
          ariaLabel="Меню кампании"
          backPriority={85}
        >
          {isRenamingInSheet ? (
            <div className="px-5 pt-2 pb-4 space-y-3">
              <h2 className="text-[18px] font-semibold text-primary">
                Переименовать кампанию
              </h2>
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && renameDraft.trim()) {
                    e.preventDefault();
                    void renameChat(activeChat.id, renameDraft.trim());
                    closeMenu();
                  }
                }}
                className="w-full h-[52px] px-4 rounded-[16px] border border-hairline bg-[var(--inspector-input-bg)] text-[16px] text-primary focus:border-accent focus:outline-none"
              />
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsRenamingInSheet(false)}
                  className="flex-1 h-[50px] rounded-[25px] border border-hairline bg-transparent active:bg-[var(--inspector-surface-hover)] text-primary text-[15px] cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  disabled={!renameDraft.trim()}
                  onClick={() => {
                    if (renameDraft.trim()) {
                      void renameChat(activeChat.id, renameDraft.trim());
                    }
                    closeMenu();
                  }}
                  className="flex-1 h-[50px] rounded-[25px] bg-accent disabled:opacity-45 text-on-accent text-[16px] font-semibold cursor-pointer"
                >
                  Сохранить
                </button>
              </div>
            </div>
          ) : confirmDelete ? (
            <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
              <h2 className="text-[20px] leading-[26px] font-semibold text-primary">
                Удалить кампанию?
              </h2>
              <p className="text-[15px] leading-[22px] text-secondary">
                Кампания «{title}», все её сцены и записи Живого Кодекса будут удалены без возможности восстановления.
              </p>
              <button
                type="button"
                onClick={() => {
                  const id = activeChat.id;
                  closeMenu();
                  void deleteChat(id);
                }}
                className="h-[52px] rounded-[26px] bg-accent text-on-accent text-[16px] font-semibold cursor-pointer"
              >
                Удалить кампанию
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-[52px] text-primary text-[16px] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          ) : (
            <div className="px-4 pt-1 pb-3 space-y-2.5 overflow-y-auto">
              <div className="px-1 pb-1">
                <div className="text-[18px] font-semibold text-primary truncate">
                  {title}
                </div>
                <div className="text-[13px] text-muted mt-0.5 truncate">
                  GM-кампания · {activeScene ? `Сцена ${activeScene.orderIndex}` : "Активна"}
                </div>
              </div>

              <div className="rounded-[18px] bg-elevated border border-hairline overflow-hidden divide-y divide-[var(--inspector-divider)]">
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onToggleInspector();
                  }}
                  className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                >
                  <AdventureIcon className="w-[21px] h-[21px] text-accent shrink-0" strokeWidth={1.8} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15.5px] font-medium text-primary">
                      Консоль Мастера
                    </span>
                    <span className="block text-[12.5px] text-muted truncate">
                      Сцена, ширма, скрытые правила
                    </span>
                  </span>
                </button>

                {onOpenCodex && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenCodex();
                    }}
                    className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <CodexIcon className="w-[21px] h-[21px] text-accent shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-primary">
                        Живой Кодекс
                      </span>
                      <span className="block text-[12.5px] text-muted truncate">
                        Персонажи, локации, лор и связи
                      </span>
                    </span>
                  </button>
                )}

                {pendingPatchesCount > 0 && onOpenArchivistReview && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenArchivistReview();
                    }}
                    className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left bg-accent-surface active:opacity-85 cursor-pointer"
                  >
                    <JournalIcon className="w-[21px] h-[21px] text-accent shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-accent">
                        Очередь Архивариуса
                      </span>
                      <span className="block text-[12.5px] text-secondary">
                        Новых обновлений памяти: +{pendingPatchesCount}
                      </span>
                    </span>
                  </button>
                )}

                {onOpenXRay && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenXRay();
                    }}
                    className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <ContextIcon className="w-[21px] h-[21px] text-accent shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-primary">
                        Контекст и память
                      </span>
                      <span className="block text-[12.5px] text-muted font-mono">
                        {hasContextPreview
                          ? `${formatCompactTokens(usedTokens)} / ${formatCompactTokens(maxTokens)} токенов`
                          : "Состав собранного контекста"}
                      </span>
                    </span>
                  </button>
                )}
              </div>

              <div className="rounded-[18px] bg-elevated border border-hairline overflow-hidden divide-y divide-[var(--inspector-divider)]">
                {onOpenGenerationSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenGenerationSettings();
                    }}
                    className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <ParametersIcon className="w-[21px] h-[21px] text-accent shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-primary">
                        Модель и генерация
                      </span>
                      <span className="block text-[12.5px] text-muted truncate">
                        {modelName} · T = {tempDisplay}
                      </span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRenameDraft(activeChat.title);
                    setIsRenamingInSheet(true);
                  }}
                  className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-primary active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                >
                  <RenameIcon className="w-[20px] h-[20px] text-muted shrink-0" strokeWidth={1.8} />
                  <span>Переименовать кампанию</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void exportChat(activeChat.id);
                    closeMenu();
                  }}
                  className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-primary active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                >
                  <ExportIcon className="w-[20px] h-[20px] text-muted shrink-0" strokeWidth={1.8} />
                  <span>Экспорт кампании</span>
                </button>

                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenSettings();
                    }}
                    className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-primary active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <SettingsIcon className="w-[20px] h-[20px] text-muted shrink-0" strokeWidth={1.8} />
                    <span>Настройки приложения</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!settings.general.confirmDeleteChat) {
                    const id = activeChat.id;
                    closeMenu();
                    void deleteChat(id);
                  } else {
                    setConfirmDelete(true);
                  }
                }}
                className="w-full h-[54px] px-4 rounded-[18px] bg-elevated border border-hairline text-accent text-[15.5px] font-medium flex items-center gap-3.5 active:bg-[var(--inspector-surface-hover)] cursor-pointer"
              >
                <DeleteIcon className="w-[20px] h-[20px] shrink-0" strokeWidth={1.8} />
                <span>Удалить кампанию</span>
              </button>
            </div>
          )}
        </MobileBottomSheet>
      </>
    );
  }

  // Native mobile Story Header & Menu (Screens 7 & 10 in fatum-ui-new-14.html)
  if (isCompact && isStoryMode && activeChat) {
    const locationPart = worldState.currentLocationName?.trim();
    const storySubtitle = activeScene
      ? `Глава ${activeScene.orderIndex} · ${locationPart || activeScene.title}`
      : locationPart || "История";
    const tempDisplay = settings.generation.temperature.enabled
      ? settings.generation.temperature.value.toFixed(2).replace(/\.?0+$/, "")
      : "—";

    return (
      <>
        <MobileHeader
          left={
            onOpenSidebar ? (
              <button
                type="button"
                onClick={onOpenSidebar}
                aria-label="Список чатов"
                className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 transition-opacity cursor-pointer"
              >
                <MenuIcon className="w-6 h-6" strokeWidth={1.8} />
              </button>
            ) : null
          }
          center={
            <button
              type="button"
              onClick={onOpenStylePassport ?? onToggleInspector}
              aria-label={`Паспорт и главы: ${title}`}
              className="flex-1 min-w-0 h-12 flex items-center gap-3 text-left text-primary active:opacity-80 transition-opacity cursor-pointer"
            >
              <span className="w-10 h-10 rounded-[12px] bg-accent-surface border border-accent/35/70 text-accent flex items-center justify-center shrink-0">
                <StoryIcon className="w-5 h-5" strokeWidth={1.8} />
              </span>
              <span className="min-w-0 flex flex-col gap-0.5">
                <span className="text-[16.5px] leading-[21px] font-semibold text-primary truncate">
                  {title}
                </span>
                <span className="text-[12.5px] leading-[16px] text-muted truncate">
                  {storySubtitle}
                </span>
              </span>
            </button>
          }
          right={
            <div className="flex items-center shrink-0">
              {onOpenCodex && (
                <button
                  type="button"
                  onClick={onOpenCodex}
                  aria-label="Живой Кодекс"
                  className="w-11 h-12 shrink-0 flex items-center justify-center text-accent active:opacity-70 transition-opacity cursor-pointer"
                >
                  <CodexIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsMenuOpen(true)}
                aria-label="Меню Истории"
                className="w-11 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 transition-opacity cursor-pointer"
              >
                <MoreVerticalIcon className="w-6 h-6" strokeWidth={1.8} />
              </button>
            </div>
          }
        />

        <MobileBottomSheet
          isOpen={isMenuOpen}
          onClose={closeMenu}
          ariaLabel="Меню Истории"
          backPriority={85}
        >
          {isRenamingInSheet ? (
            <div className="px-5 pt-2 pb-4 space-y-3">
              <h2 className="text-[18px] font-semibold text-primary">
                Переименовать Историю
              </h2>
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && renameDraft.trim()) {
                    e.preventDefault();
                    void renameChat(activeChat.id, renameDraft.trim());
                    closeMenu();
                  }
                }}
                className="w-full h-[52px] px-4 rounded-[16px] border border-hairline bg-[var(--inspector-input-bg)] text-[16px] text-primary focus:border-accent focus:outline-none"
              />
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsRenamingInSheet(false)}
                  className="flex-1 h-[50px] rounded-[25px] border border-hairline bg-transparent active:bg-[var(--inspector-surface-hover)] text-primary text-[15px] cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  disabled={!renameDraft.trim()}
                  onClick={() => {
                    if (renameDraft.trim()) {
                      void renameChat(activeChat.id, renameDraft.trim());
                    }
                    closeMenu();
                  }}
                  className="flex-1 h-[50px] rounded-[25px] bg-accent disabled:opacity-45 text-on-accent text-[16px] font-semibold cursor-pointer"
                >
                  Сохранить
                </button>
              </div>
            </div>
          ) : confirmDelete ? (
            <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
              <h2 className="text-[20px] leading-[26px] font-semibold text-primary">
                Удалить Историю?
              </h2>
              <p className="text-[15px] leading-[22px] text-secondary">
                История «{title}», все её главы, биты и записи Кодекса будут удалены без возможности восстановления.
              </p>
              <button
                type="button"
                onClick={() => {
                  const id = activeChat.id;
                  closeMenu();
                  void deleteChat(id);
                }}
                className="h-[52px] rounded-[26px] bg-accent text-on-accent text-[16px] font-semibold cursor-pointer"
              >
                Удалить Историю
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-[52px] text-primary text-[16px] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          ) : (
            <div className="px-4 pt-1 pb-3 space-y-2.5 overflow-y-auto">
              <div className="px-1 pb-1">
                <div className="text-[18px] font-semibold text-primary truncate">
                  {title}
                </div>
                <div className="text-[13px] text-muted mt-0.5 truncate">
                  История · {activeScene ? `Глава ${activeScene.orderIndex}` : "Документ"}
                </div>
              </div>

              <div className="rounded-[18px] bg-elevated border border-hairline overflow-hidden divide-y divide-[var(--inspector-divider)]">
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    (onOpenStylePassport ?? onToggleInspector)();
                  }}
                  className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                >
                  <StoryIcon className="w-[21px] h-[21px] text-accent shrink-0" strokeWidth={1.8} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15.5px] font-medium text-primary">
                      Паспорт и главы
                    </span>
                    <span className="block text-[12.5px] text-muted truncate">
                      Стиль, POV, место и участники
                    </span>
                  </span>
                </button>

                {onOpenStoryNewChapter && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenStoryNewChapter();
                    }}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <PlusIcon className="w-[21px] h-[21px] text-accent shrink-0" strokeWidth={1.9} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-primary">
                        Новая глава
                      </span>
                      <span className="block text-[12.5px] text-muted truncate">
                        Закрыть текущую и начать следующую
                      </span>
                    </span>
                  </button>
                )}

                {onOpenStoryDocumentIo && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenStoryDocumentIo();
                    }}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <ExportIcon className="w-[21px] h-[21px] text-accent shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-primary">
                        Документ Истории
                      </span>
                      <span className="block text-[12.5px] text-muted truncate">
                        Экспорт и импорт DOCX, PDF, MD, TXT
                      </span>
                    </span>
                  </button>
                )}

                {onToggleStoryAiHints && (
                  <div className="w-full min-h-[58px] px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <ShowIcon className="w-[21px] h-[21px] text-accent shrink-0" strokeWidth={1.8} />
                      <div className="min-w-0">
                        <div className="text-[15.5px] font-medium text-primary">
                          Показывать ИИ-границы
                        </div>
                        <div className="text-[12.5px] text-muted truncate">
                          Подсветка сгенерированных фрагментов
                        </div>
                      </div>
                    </div>
                    <MobileSwitch
                      checked={storyShowAiHints}
                      onChange={onToggleStoryAiHints}
                      ariaLabel="Показывать ИИ-границы"
                    />
                  </div>
                )}
              </div>

              <div className="rounded-[18px] bg-elevated border border-hairline overflow-hidden divide-y divide-[var(--inspector-divider)]">
                {onOpenXRay && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenXRay();
                    }}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <ContextIcon className="w-[21px] h-[21px] text-accent shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-primary">
                        Контекст и память
                      </span>
                      <span className="block text-[12.5px] text-muted font-mono">
                        {hasContextPreview
                          ? `${formatCompactTokens(usedTokens)} / ${formatCompactTokens(maxTokens)} токенов`
                          : "Состав контекста модели"}
                      </span>
                    </span>
                  </button>
                )}

                {onOpenGenerationSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenGenerationSettings();
                    }}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                  >
                    <ParametersIcon className="w-[21px] h-[21px] text-accent shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-primary">
                        Модель и генерация
                      </span>
                      <span className="block text-[12.5px] text-muted truncate">
                        {modelName} · T = {tempDisplay}
                      </span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRenameDraft(activeChat.title);
                    setIsRenamingInSheet(true);
                  }}
                  className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-primary active:bg-[var(--inspector-surface-hover)] cursor-pointer"
                >
                  <RenameIcon className="w-[20px] h-[20px] text-muted shrink-0" strokeWidth={1.8} />
                  <span>Переименовать Историю</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!settings.general.confirmDeleteChat) {
                    const id = activeChat.id;
                    closeMenu();
                    void deleteChat(id);
                  } else {
                    setConfirmDelete(true);
                  }
                }}
                className="w-full h-[54px] px-4 rounded-[18px] bg-elevated border border-hairline text-accent text-[15.5px] font-medium flex items-center gap-3.5 active:bg-[var(--inspector-surface-hover)] cursor-pointer"
              >
                <DeleteIcon className="w-[20px] h-[20px] shrink-0" strokeWidth={1.8} />
                <span>Удалить Историю</span>
              </button>
            </div>
          )}
        </MobileBottomSheet>
      </>
    );
  }

  // Dedicated Desktop Manuscript Studio Header (Story Mode)
  if (!isCompact && isStoryMode) {
    return (
      <header className="story-studio relative z-20 h-12 shrink-0 border-b border-story-border bg-story-desk px-3 sm:px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {isStoryZenMode && onToggleStoryZenMode ? (
            <button
              type="button"
              onClick={onToggleStoryZenMode}
              title="Выйти из режима фокуса (Esc)"
              className="h-8 px-2.5 rounded-[7px] border border-story-border bg-story-surface hover:bg-story-surface-hover text-[12px] text-story-ink-muted hover:text-story-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <CollapseIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.7} />
              <span>Выйти из фокуса</span>
            </button>
          ) : (
            onToggleStoryOutline && (
              <button
                type="button"
                onClick={onToggleStoryOutline}
                aria-pressed={isStoryOutlineOpen}
                aria-label={
                  isStoryOutlineOpen ? "Скрыть оглавление" : "Открыть оглавление"
                }
                title={
                  isStoryOutlineOpen ? "Скрыть оглавление" : "Открыть оглавление"
                }
                className={[
                  "h-8 px-2.5 rounded-[7px] border inline-flex items-center gap-1.5 text-[12px] transition-colors cursor-pointer shrink-0",
                  isStoryOutlineOpen
                    ? "bg-accent-surface border-accent/40 text-accent"
                    : "border-transparent text-story-ink-muted hover:text-story-ink hover:bg-story-surface",
                ].join(" ")}
              >
                <OutlineIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
                <span className="hidden lg:inline">Оглавление</span>
              </button>
            )
          )}

          <h1
            title={title}
            className="font-serif text-[15.5px] font-semibold tracking-[-0.01em] text-story-ink truncate min-w-[72px]"
          >
            {title}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenVoiceSettings && (
            <TtsMiniPlayer
              variant="story-header"
              onOpenVoiceSettings={onOpenVoiceSettings}
            />
          )}

          {/* How Story works (?) popover */}
          <div ref={storyHelpRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setIsStoryHelpOpen((v) => !v);
                setIsViewMenuOpen(false);
                setIsStoryMoreOpen(false);
              }}
              aria-expanded={isStoryHelpOpen}
              aria-label="Как работает История"
              title="Как работает История"
              className={[
                "w-8 h-8 rounded-[7px] border flex items-center justify-center transition-colors cursor-pointer shrink-0",
                isStoryHelpOpen
                  ? "bg-accent-surface border-accent/40 text-accent"
                  : "border-transparent hover:border-story-border text-story-ink-muted hover:text-story-ink hover:bg-story-surface",
              ].join(" ")}
            >
              <HelpIcon className="w-4 h-4" strokeWidth={1.7} />
            </button>

            <AnimatePresence>
              {isStoryHelpOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={SPRING_POP}
                  className="absolute right-0 top-[calc(100%+6px)] w-[308px] rounded-[12px] bg-story-surface border border-story-border shadow-[var(--shadow-popover)] p-3.5 space-y-3 z-50"
                >
                  <div className="text-[12.5px] font-semibold text-story-ink">
                    Как работает «История»
                  </div>
                  <ol className="space-y-2.5 text-[12px] leading-[1.5] text-story-ink-muted">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-accent-subtle text-accent text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        1
                      </span>
                      <span>
                        <strong className="text-story-ink font-medium">
                          Напишите бит или черновик
                        </strong>{" "}
                        прямо на листе — коротко опишите, что должно произойти в сцене.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-accent-subtle text-accent text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        2
                      </span>
                      <span>
                        <strong className="text-story-ink font-medium">
                          Нажмите{" "}
                          <kbd className="px-1 py-0.5 rounded bg-story-desk border border-story-border text-[10.5px] font-mono text-story-ink">
                            Ctrl+↵
                          </kbd>
                        </strong>{" "}
                        — соавтор развернёт абзац или выделение в прозу, либо отшлифует слог.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-accent-subtle text-accent text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        3
                      </span>
                      <span>
                        <strong className="text-story-ink font-medium">
                          Кликните по фрагменту соавтора
                        </strong>{" "}
                        — откроется панель бита: листайте варианты (
                        <kbd className="px-1 py-0.5 rounded bg-story-desk border border-story-border text-[10.5px] font-mono text-story-ink">
                          Alt+←/→
                        </kbd>
                        ), правьте бит или переписывайте.
                      </span>
                    </li>
                  </ol>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* View / Typography popover */}
          <div ref={viewMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setIsViewMenuOpen((v) => !v);
                setIsStoryHelpOpen(false);
                setIsStoryMoreOpen(false);
              }}
              aria-expanded={isViewMenuOpen}
              title="Типографика, ширина листа и режим фокуса"
              className={[
                "h-8 px-2.5 rounded-[7px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                isViewMenuOpen
                  ? "bg-accent-surface border-accent/40 text-accent"
                  : "border-transparent hover:border-story-border text-story-ink-muted hover:text-story-ink hover:bg-story-surface",
              ].join(" ")}
            >
              <TypeIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span className="hidden sm:inline">Вид</span>
            </button>

            <AnimatePresence>
              {isViewMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={SPRING_POP}
                  className="absolute right-0 top-[calc(100%+6px)] w-[256px] rounded-[12px] bg-story-surface border border-story-border shadow-[var(--shadow-popover)] p-3 space-y-3 z-50"
                >
                  {onChangeStoryFontFamily && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-story-ink-muted block">
                        Шрифт листа
                      </span>
                      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-[8px] bg-story-desk border border-story-border">
                        <button
                          type="button"
                          onClick={() => onChangeStoryFontFamily("serif")}
                          className={[
                            "h-7 rounded-[6px] text-[12px] font-serif transition-colors cursor-pointer",
                            storyFontFamily === "serif"
                              ? "bg-accent text-on-accent font-semibold"
                              : "text-story-ink-muted hover:text-story-ink",
                          ].join(" ")}
                        >
                          Антиква
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeStoryFontFamily("sans")}
                          className={[
                            "h-7 rounded-[6px] text-[12px] font-sans transition-colors cursor-pointer",
                            storyFontFamily === "sans"
                              ? "bg-accent text-on-accent font-semibold"
                              : "text-story-ink-muted hover:text-story-ink",
                          ].join(" ")}
                        >
                          Гротеск
                        </button>
                      </div>
                    </div>
                  )}

                  {onChangeStoryFontSize && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-story-ink-muted block">
                        Размер текста
                      </span>
                      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-[8px] bg-story-desk border border-story-border">
                        {([16, 18, 20] as const).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => onChangeStoryFontSize(sz)}
                            className={[
                              "h-7 rounded-[6px] text-[12px] tabular-nums transition-colors cursor-pointer",
                              storyFontSize === sz
                                ? "bg-story-surface-hover text-story-ink font-medium border border-story-border"
                                : "text-story-ink-muted hover:text-story-ink",
                            ].join(" ")}
                          >
                            {sz}px
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {onChangeStoryPageWidth && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-story-ink-muted block">
                        Ширина листа
                      </span>
                      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-[8px] bg-story-desk border border-story-border">
                        {(
                          [
                            { id: "narrow", label: "Узкая" },
                            { id: "normal", label: "Обычная" },
                            { id: "wide", label: "Широкая" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeStoryPageWidth(opt.id)}
                            className={[
                              "h-7 rounded-[6px] text-[11.5px] transition-colors cursor-pointer",
                              storyPageWidth === opt.id
                                ? "bg-story-surface-hover text-story-ink font-medium border border-story-border"
                                : "text-story-ink-muted hover:text-story-ink",
                            ].join(" ")}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-1 border-t border-story-border space-y-1">
                    {onToggleStoryAiHints && (
                      <button
                        type="button"
                        onClick={() => onToggleStoryAiHints(!storyShowAiHints)}
                        className="w-full h-8 px-2 rounded-[7px] hover:bg-story-surface-hover text-[12px] text-story-ink flex items-center justify-between cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <ShowIcon
                            className="w-3.5 h-3.5 text-story-ink-muted"
                            strokeWidth={1.6}
                          />
                          <span>Подсветка текста ИИ</span>
                        </span>
                        <span
                          className={[
                            "w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center",
                            storyShowAiHints
                              ? "bg-accent border-accent text-on-accent"
                              : "border-story-border",
                          ].join(" ")}
                        >
                          {storyShowAiHints && (
                            <CheckIcon className="w-2.5 h-2.5" strokeWidth={2.5} />
                          )}
                        </span>
                      </button>
                    )}

                    {onToggleStoryZenMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsViewMenuOpen(false);
                          onToggleStoryZenMode();
                        }}
                        className="w-full h-8 px-2 rounded-[7px] hover:bg-story-surface-hover text-[12px] text-story-ink flex items-center justify-between cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          {isStoryZenMode ? (
                            <CollapseIcon
                              className="w-3.5 h-3.5 text-accent"
                              strokeWidth={1.6}
                            />
                          ) : (
                            <ExpandIcon
                              className="w-3.5 h-3.5 text-story-ink-muted"
                              strokeWidth={1.6}
                            />
                          )}
                          <span>
                            {isStoryZenMode ? "Выйти из фокуса" : "Режим фокуса"}
                          </span>
                        </span>
                        <span className="text-[11px] text-story-ink-muted/75">
                          Esc
                        </span>
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Document I/O */}
          {onOpenStoryDocumentIo && (
            <button
              type="button"
              onClick={onOpenStoryDocumentIo}
              title="Экспорт и импорт документа (TXT, Markdown, Word, PDF)"
              className="h-8 px-2.5 rounded-[7px] border border-transparent hover:border-story-border hover:bg-story-surface text-[12px] text-story-ink-muted hover:text-story-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ExportIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span className="hidden sm:inline">Файл</span>
            </button>
          )}

          {/* Story Inspector toggle */}
          <button
            type="button"
            onClick={onToggleInspector}
            aria-pressed={isInspectorOpen}
            aria-label={
              isInspectorOpen ? "Скрыть инспектор Истории" : "Открыть инспектор Истории"
            }
            title={
              isInspectorOpen
                ? "Скрыть инспектор Истории (Ctrl+.)"
                : "Открыть инспектор Истории (Ctrl+.)"
            }
            className={[
              "h-8 px-2.5 rounded-[7px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0",
              isInspectorOpen
                ? "bg-accent-surface border-accent/45 text-accent"
                : "border-story-border bg-story-surface hover:bg-story-surface-hover text-story-ink",
            ].join(" ")}
          >
            <CharacterPanelIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
            <span className="hidden md:inline">Инспектор</span>
          </button>

          {/* Story overflow menu (Rename, Style, Codex, Context, Delete) */}
          <div ref={storyMoreRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setIsStoryMoreOpen((v) => !v);
                setIsViewMenuOpen(false);
                setIsStoryHelpOpen(false);
                setIsRenamingInSheet(false);
                setConfirmDelete(false);
              }}
              aria-expanded={isStoryMoreOpen}
              aria-label="Меню Истории"
              title="Меню Истории"
              className={[
                "w-8 h-8 rounded-[7px] border flex items-center justify-center transition-colors cursor-pointer shrink-0",
                isStoryMoreOpen
                  ? "bg-accent-surface border-accent/40 text-accent"
                  : "border-transparent text-story-ink-muted hover:text-story-ink hover:bg-story-surface",
              ].join(" ")}
            >
              <MoreIcon className="w-4 h-4" strokeWidth={1.7} />
            </button>

            <AnimatePresence>
              {isStoryMoreOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={SPRING_POP}
                  className="absolute right-0 top-[calc(100%+6px)] w-[256px] rounded-[12px] bg-story-surface border border-story-border shadow-[var(--shadow-popover)] p-1.5 space-y-0.5 z-50"
                >
                  {isRenamingInSheet && activeChat ? (
                    <div className="p-2 space-y-2">
                      <span className="text-[11px] font-medium text-story-ink-muted block">
                        Новое название Истории
                      </span>
                      <input
                        type="text"
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && renameDraft.trim()) {
                            e.preventDefault();
                            void renameChat(activeChat.id, renameDraft.trim());
                            setIsRenamingInSheet(false);
                            setIsStoryMoreOpen(false);
                          } else if (e.key === "Escape") {
                            setIsRenamingInSheet(false);
                          }
                        }}
                        className="w-full h-8 px-2.5 rounded-[7px] bg-story-desk border border-story-border focus:border-accent text-[12.5px] text-story-ink focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsRenamingInSheet(false)}
                          className="h-7 px-2.5 rounded-[6px] text-[11.5px] text-story-ink-muted hover:text-story-ink cursor-pointer"
                        >
                          Отмена
                        </button>
                        <button
                          type="button"
                          disabled={!renameDraft.trim()}
                          onClick={() => {
                            if (!renameDraft.trim()) return;
                            void renameChat(activeChat.id, renameDraft.trim());
                            setIsRenamingInSheet(false);
                            setIsStoryMoreOpen(false);
                          }}
                          className="h-7 px-2.5 rounded-[6px] bg-accent hover:bg-accent-hover text-[11.5px] font-semibold text-on-accent disabled:opacity-40 cursor-pointer"
                        >
                          Сохранить
                        </button>
                      </div>
                    </div>
                  ) : confirmDelete && activeChat ? (
                    <div className="p-2 space-y-2">
                      <p className="text-[12px] leading-[1.45] text-story-ink">
                        Удалить «{title}» со всеми главами и вариантами?
                      </p>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="h-7 px-2.5 rounded-[6px] text-[11.5px] text-story-ink-muted hover:text-story-ink cursor-pointer"
                        >
                          Отмена
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDelete(false);
                            setIsStoryMoreOpen(false);
                            void deleteChat(activeChat.id);
                          }}
                          className="h-7 px-2.5 rounded-[6px] bg-danger text-[11.5px] font-semibold text-white hover:opacity-90 cursor-pointer"
                        >
                          Удалить
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="px-2.5 py-1.5 text-[11px] font-mono text-story-ink-muted truncate border-b border-story-border mb-1">
                        Модель: {modelName}
                      </div>

                      {onOpenStylePassport && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsStoryMoreOpen(false);
                            onOpenStylePassport();
                          }}
                          className="w-full h-8 px-2.5 rounded-[7px] hover:bg-story-surface-hover text-[12.5px] text-story-ink flex items-center gap-2.5 cursor-pointer text-left"
                        >
                          <StoryIcon
                            className="w-3.5 h-3.5 text-accent"
                            strokeWidth={1.6}
                          />
                          <span>Стилевой паспорт</span>
                        </button>
                      )}

                      {onOpenCodex && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsStoryMoreOpen(false);
                            onOpenCodex();
                          }}
                          className="w-full h-8 px-2.5 rounded-[7px] hover:bg-story-surface-hover text-[12.5px] text-story-ink flex items-center gap-2.5 cursor-pointer text-left"
                        >
                          <CodexIcon
                            className="w-3.5 h-3.5 text-story-ink-muted"
                            strokeWidth={1.6}
                          />
                          <span>Живой Кодекс</span>
                        </button>
                      )}

                      {onOpenXRay && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsStoryMoreOpen(false);
                            onOpenXRay();
                          }}
                          className="w-full h-8 px-2.5 rounded-[7px] hover:bg-story-surface-hover text-[12.5px] text-story-ink flex items-center justify-between gap-2 cursor-pointer text-left"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <ContextIcon
                              className="w-3.5 h-3.5 text-story-ink-muted"
                              strokeWidth={1.6}
                            />
                            <span>Контекст модели</span>
                          </span>
                          <span className="text-[11px] font-mono text-story-ink-muted tabular-nums">
                            {hasContextPreview ? formatCompactTokens(usedTokens) : "—"} /{" "}
                            {formatCompactTokens(maxTokens)}
                          </span>
                        </button>
                      )}

                      <div className="my-1 border-t border-story-border" />

                      {activeChat && (
                        <button
                          type="button"
                          onClick={() => {
                            setRenameDraft(title);
                            setIsRenamingInSheet(true);
                          }}
                          className="w-full h-8 px-2.5 rounded-[7px] hover:bg-story-surface-hover text-[12.5px] text-story-ink flex items-center gap-2.5 cursor-pointer text-left"
                        >
                          <RenameIcon
                            className="w-3.5 h-3.5 text-story-ink-muted"
                            strokeWidth={1.6}
                          />
                          <span>Переименовать Историю</span>
                        </button>
                      )}

                      {activeChat && (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="w-full h-8 px-2.5 rounded-[7px] hover:bg-danger-subtle text-[12.5px] text-danger flex items-center gap-2.5 cursor-pointer text-left"
                        >
                          <DeleteIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                          <span>Удалить Историю</span>
                        </button>
                      )}
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>
    );
  }

  // Dedicated Desktop GM Campaign Header
  if (!isCompact && isGmMode) {
    return (
      <>
        <header className="relative z-20 h-12 shrink-0 border-b border-hairline bg-canvas px-3 sm:px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <h1
              title={title}
              className="text-[14.5px] font-semibold tracking-[-0.01em] text-primary truncate min-w-[72px]"
            >
              {title}
            </h1>

            <span className="text-[10px] font-mono text-accent bg-accent-surface border border-accent/35 rounded-[5px] px-1.5 py-0.5 shrink-0 leading-none">
              GM
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenVoiceSettings && (
              <TtsMiniPlayer
                variant="story-header"
                onOpenVoiceSettings={onOpenVoiceSettings}
              />
            )}

            {/* How GM mode works (?) popover */}
            <div ref={gmHelpRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsGmHelpOpen((v) => !v);
                  setIsGmMoreOpen(false);
                }}
                aria-expanded={isGmHelpOpen}
                aria-label="Как работает режим Ведущего"
                title="Как работает режим Ведущего"
                className={[
                  "w-8 h-8 rounded-[7px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent",
                  isGmHelpOpen
                    ? "bg-accent-surface border-accent/40 text-accent"
                    : "border-transparent hover:border-hairline text-secondary hover:text-primary hover:bg-surface",
                ].join(" ")}
              >
                <HelpIcon className="w-4 h-4" strokeWidth={1.7} />
              </button>

              <AnimatePresence>
                {isGmHelpOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={SPRING_POP}
                    className="absolute right-0 top-[calc(100%+6px)] w-[312px] rounded-[12px] bg-surface border border-hairline shadow-[var(--shadow-popover)] p-3.5 space-y-3 z-50"
                  >
                    <div className="text-[12.5px] font-semibold text-primary">
                      Как работает режим Ведущего
                    </div>
                    <ol className="space-y-2.5 text-[12px] leading-[1.5] text-secondary">
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-accent-subtle text-accent text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          1
                        </span>
                        <span>
                          <strong className="text-primary font-medium">
                            Консоль Ведущего{" "}
                            <kbd className="px-1 py-0.5 rounded bg-canvas border border-hairline text-[10.5px] font-mono text-primary">
                              Ctrl+.
                            </kbd>
                          </strong>{" "}
                          — открывает сцену, Ширму и рентген контекста модели.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-accent-subtle text-accent text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          2
                        </span>
                        <span>
                          <strong className="text-primary font-medium">
                            Живой Кодекс
                          </strong>{" "}
                          — карточки персонажей, локаций и фактов мира, которые подаются в контекст сцены.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-accent-subtle text-accent text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          3
                        </span>
                        <span>
                          <strong className="text-primary font-medium">
                            Архивариус и{" "}
                            <kbd className="px-1 py-0.5 rounded bg-canvas border border-hairline text-[10.5px] font-mono text-primary">
                              OOC
                            </kbd>
                          </strong>{" "}
                          — Архивариус собирает правки хроники для проверки вслепую, а переключатель OOC в поле ввода передаёт указания вне роли.
                        </span>
                      </li>
                    </ol>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Unified Archivist control */}
            {pendingPatchesCount > 0 && onOpenArchivistReview ? (
              <motion.button
                key="gm-archivist-badge"
                type="button"
                data-press="none"
                onClick={onOpenArchivistReview}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_POP}
                title={`Память: +${pendingPatchesCount} — проверить предложения Архивариуса`}
                aria-label={`Память Архивариуса: ${pendingPatchesCount} предложений`}
                className="w-8 h-8 rounded-[7px] border border-transparent hover:border-hairline hover:bg-surface text-primary inline-flex items-center justify-center cursor-pointer transition-colors shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
              >
                <JournalCountIcon
                  count={pendingPatchesCount}
                  className="w-[18px] h-[18px]"
                  strokeWidth={1.7}
                />
              </motion.button>
            ) : (
              <button
                type="button"
                disabled={isArchivingActiveChat}
                onClick={() => void runArchivist({ type: "sinceLastSync" })}
                title={
                  isArchivingActiveChat
                    ? "Синхронизация памяти Архивариуса…"
                    : "Синхронизировать память Архивариуса"
                }
                aria-label="Синхронизировать память Архивариуса"
                className="w-8 h-8 rounded-[7px] border border-transparent hover:border-hairline hover:bg-surface text-secondary hover:text-primary inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-55 shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
              >
                {isArchivingActiveChat ? (
                  <LoaderIcon
                    className="w-4 h-4 animate-spin text-accent"
                    strokeWidth={1.7}
                  />
                ) : (
                  <JournalIcon className="w-4 h-4" strokeWidth={1.6} />
                )}
              </button>
            )}

            {/* Codex ghost button */}
            {onOpenCodex && (
              <button
                type="button"
                onClick={onOpenCodex}
                title="Открыть Живой Кодекс"
                aria-label="Живой Кодекс"
                className="h-8 px-2.5 rounded-[7px] border border-transparent hover:border-hairline hover:bg-surface text-[12px] text-secondary hover:text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
              >
                <CodexIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span className="hidden sm:inline">Кодекс</span>
              </button>
            )}

            {/* GM Console toggle */}
            <button
              type="button"
              onClick={onToggleInspector}
              aria-pressed={isInspectorOpen}
              aria-label={
                isInspectorOpen
                  ? "Скрыть консоль Ведущего"
                  : "Открыть консоль Ведущего"
              }
              title={
                isInspectorOpen
                  ? "Скрыть консоль Ведущего (Ctrl+.)"
                  : "Открыть консоль Ведущего (Ctrl+.)"
              }
              className={[
                "h-8 px-2.5 rounded-[7px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent",
                isInspectorOpen
                  ? "bg-accent-surface border-accent/45 text-accent"
                  : "border-hairline bg-surface hover:bg-elevated text-primary",
              ].join(" ")}
            >
              <CharacterPanelIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span className="hidden md:inline">Консоль</span>
            </button>

            {/* GM overflow menu */}
            <div ref={gmMoreRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsGmMoreOpen((v) => !v);
                  setIsGmHelpOpen(false);
                  setIsRenamingInSheet(false);
                  setConfirmDelete(false);
                }}
                aria-expanded={isGmMoreOpen}
                aria-label="Меню кампании"
                title="Меню кампании"
                className={[
                  "w-8 h-8 rounded-[7px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent",
                  isGmMoreOpen
                    ? "bg-accent-surface border-accent/40 text-accent"
                    : "border-transparent text-secondary hover:text-primary hover:bg-surface",
                ].join(" ")}
              >
                <MoreIcon className="w-4 h-4" strokeWidth={1.7} />
              </button>

              <AnimatePresence>
                {isGmMoreOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={SPRING_POP}
                    className="absolute right-0 top-[calc(100%+6px)] w-[264px] rounded-[12px] bg-surface border border-hairline shadow-[var(--shadow-popover)] p-1.5 space-y-0.5 z-50"
                  >
                    {isRenamingInSheet && activeChat ? (
                      <div className="p-2 space-y-2">
                        <span className="text-[11px] font-medium text-muted block">
                          Новое название кампании
                        </span>
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && renameDraft.trim()) {
                              e.preventDefault();
                              void renameChat(activeChat.id, renameDraft.trim());
                              setIsRenamingInSheet(false);
                              setIsGmMoreOpen(false);
                            } else if (e.key === "Escape") {
                              setIsRenamingInSheet(false);
                            }
                          }}
                          className="w-full h-8 px-2.5 rounded-[7px] bg-canvas border border-hairline focus:border-accent text-[12.5px] text-primary focus:outline-none"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setIsRenamingInSheet(false)}
                            className="h-7 px-2.5 rounded-[6px] text-[11.5px] text-muted hover:text-primary cursor-pointer"
                          >
                            Отмена
                          </button>
                          <button
                            type="button"
                            disabled={!renameDraft.trim()}
                            onClick={() => {
                              if (!renameDraft.trim()) return;
                              void renameChat(activeChat.id, renameDraft.trim());
                              setIsRenamingInSheet(false);
                              setIsGmMoreOpen(false);
                            }}
                            className="h-7 px-2.5 rounded-[6px] bg-accent hover:bg-accent-hover text-[11.5px] font-semibold text-on-accent disabled:opacity-40 cursor-pointer"
                          >
                            Сохранить
                          </button>
                        </div>
                      </div>
                    ) : confirmDelete && activeChat ? (
                      <div className="p-2 space-y-2">
                        <p className="text-[12px] leading-[1.45] text-primary">
                          Удалить «{title}» со всеми сообщениями и Кодексом?
                        </p>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="h-7 px-2.5 rounded-[6px] text-[11.5px] text-muted hover:text-primary cursor-pointer"
                          >
                            Отмена
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDelete(false);
                              setIsGmMoreOpen(false);
                              void deleteChat(activeChat.id);
                            }}
                            className="h-7 px-2.5 rounded-[6px] bg-danger text-[11.5px] font-semibold text-white hover:opacity-90 cursor-pointer"
                          >
                            Удалить
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div
                          title={rawModelName}
                          className="px-2.5 py-1.5 text-[11px] font-mono text-muted truncate border-b border-hairline mb-1"
                        >
                          Модель: {modelName}
                        </div>

                        {onOpenXRay && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsGmMoreOpen(false);
                              onOpenXRay();
                            }}
                            className="w-full h-8 px-2.5 rounded-[7px] hover:bg-elevated text-[12.5px] text-primary flex items-center justify-between gap-2 cursor-pointer text-left"
                          >
                            <span className="inline-flex items-center gap-2.5">
                              <ContextIcon
                                className="w-3.5 h-3.5 text-muted"
                                strokeWidth={1.6}
                              />
                              <span>Контекст модели</span>
                            </span>
                            <span className="text-[11px] font-mono text-muted tabular-nums">
                              {hasContextPreview
                                ? formatCompactTokens(usedTokens)
                                : "—"}{" "}
                              / {formatCompactTokens(maxTokens)}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isArchivingActiveChat}
                          onClick={() => {
                            setIsGmMoreOpen(false);
                            void runArchivist({ type: "sinceLastSync" });
                          }}
                          className="w-full h-8 px-2.5 rounded-[7px] hover:bg-elevated text-[12.5px] text-primary flex items-center gap-2.5 cursor-pointer text-left disabled:opacity-55"
                        >
                          {isArchivingActiveChat ? (
                            <LoaderIcon
                              className="w-3.5 h-3.5 animate-spin text-accent shrink-0"
                              strokeWidth={1.6}
                            />
                          ) : (
                            <SyncMemoryIcon
                              className="w-3.5 h-3.5 text-muted shrink-0"
                              strokeWidth={1.6}
                            />
                          )}
                          <span>
                            {isArchivingActiveChat
                              ? "Синхронизация…"
                              : "Синхронизировать память"}
                          </span>
                        </button>

                        <div className="my-1 border-t border-hairline" />

                        {activeChat && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenameDraft(title);
                              setIsRenamingInSheet(true);
                            }}
                            className="w-full h-8 px-2.5 rounded-[7px] hover:bg-elevated text-[12.5px] text-primary flex items-center gap-2.5 cursor-pointer text-left"
                          >
                            <RenameIcon
                              className="w-3.5 h-3.5 text-muted"
                              strokeWidth={1.6}
                            />
                            <span>Переименовать кампанию</span>
                          </button>
                        )}

                        {activeChat && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsGmMoreOpen(false);
                              void exportChat(activeChat.id);
                            }}
                            className="w-full h-8 px-2.5 rounded-[7px] hover:bg-elevated text-[12.5px] text-primary flex items-center gap-2.5 cursor-pointer text-left"
                          >
                            <ExportIcon
                              className="w-3.5 h-3.5 text-muted"
                              strokeWidth={1.6}
                            />
                            <span>Экспорт кампании</span>
                          </button>
                        )}

                        {activeChat && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(true)}
                            className="w-full h-8 px-2.5 rounded-[7px] hover:bg-danger-subtle text-[12.5px] text-danger flex items-center gap-2.5 cursor-pointer text-left"
                          >
                            <DeleteIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                            <span>Удалить кампанию</span>
                          </button>
                        )}
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {archivistError && (
          <div
            role="alert"
            className="shrink-0 border-b border-danger/35 bg-danger-subtle px-3 sm:px-4 py-2 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0 text-[12px] text-primary">
              <AlertCircleIcon
                className="w-3.5 h-3.5 text-danger shrink-0"
                strokeWidth={1.7}
              />
              <span className="truncate">{archivistError}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenArchivistSettings && (
                <button
                  type="button"
                  onClick={onOpenArchivistSettings}
                  className="h-6 px-2 rounded-[var(--radius-sm)] bg-surface border border-danger/35 text-[11px] text-primary hover:border-danger/60 cursor-pointer"
                >
                  Настроить Архивариуса
                </button>
              )}
              <button
                type="button"
                onClick={clearArchivistError}
                className="h-6 px-2 rounded-[var(--radius-sm)] text-[11px] text-secondary hover:text-primary cursor-pointer"
              >
                Скрыть
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <header className="relative z-20 h-12 shrink-0 border-b border-hairline bg-canvas px-3 sm:px-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        {isCompact && onOpenSidebar && (
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Открыть меню чатов"
            className="w-10 h-10 -ml-1 rounded-md flex items-center justify-center text-muted active:text-primary active:bg-elevated transition-colors duration-150 cursor-pointer shrink-0"
          >
            <SidebarIcon className="w-4 h-4" strokeWidth={1.6} />
          </button>
        )}

        <h1
          title={title}
          className="text-[14.5px] font-semibold tracking-[-0.01em] text-primary truncate min-w-[72px]"
        >
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {!isCompact && onOpenVoiceSettings && (
          <TtsMiniPlayer
            variant="story-header"
            onOpenVoiceSettings={onOpenVoiceSettings}
          />
        )}

        {/* How 1-on-1 dialog works (?) popover */}
        <div ref={dialogHelpRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setIsDialogHelpOpen((v) => !v);
              setIsDialogMoreOpen(false);
            }}
            aria-expanded={isDialogHelpOpen}
            aria-label="Как устроен диалог"
            title="Как устроен диалог"
            className={[
              "w-8 h-8 rounded-[7px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent",
              isDialogHelpOpen
                ? "bg-accent-surface border-accent/40 text-accent"
                : "border-transparent hover:border-hairline text-secondary hover:text-primary hover:bg-surface",
            ].join(" ")}
          >
            <HelpIcon className="w-4 h-4" strokeWidth={1.7} />
          </button>

          <AnimatePresence>
            {isDialogHelpOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={SPRING_POP}
                className="absolute right-0 top-[calc(100%+6px)] w-[312px] rounded-[12px] bg-surface border border-hairline shadow-[var(--shadow-popover)] p-3.5 space-y-3 z-50"
              >
                <div className="text-[12.5px] font-semibold text-primary">
                  Как устроен диалог
                </div>
                <ol className="space-y-2.5 text-[12px] leading-[1.5] text-secondary">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-accent-subtle text-accent text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      1
                    </span>
                    <span>
                      <strong className="text-primary font-medium">
                        Панель персонажа{" "}
                        <kbd className="px-1 py-0.5 rounded bg-canvas border border-hairline text-[10.5px] font-mono text-primary">
                          Ctrl+.
                        </kbd>
                      </strong>{" "}
                      — открывает карточку, быстрое редактирование, смену персоны и рентген контекста модели.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-accent-subtle text-accent text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      2
                    </span>
                    <span>
                      <strong className="text-primary font-medium">
                        Свайпы и подсказки
                      </strong>{" "}
                      — перелистывайте альтернативные ответы персонажа и открывайте подсказки реплик в поле ввода.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-accent-subtle text-accent text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      3
                    </span>
                    <span>
                      <strong className="text-primary font-medium">
                        Макросы{" "}
                        <kbd className="px-1 py-0.5 rounded bg-canvas border border-hairline text-[10.5px] font-mono text-primary">
                          {"{{char}}"}
                        </kbd>{" "}
                        и{" "}
                        <kbd className="px-1 py-0.5 rounded bg-canvas border border-hairline text-[10.5px] font-mono text-primary">
                          {"{{user}}"}
                        </kbd>
                      </strong>{" "}
                      — автоматически подставляют имя персонажа и вашей активной персоны в промпте и сценарии.
                    </span>
                  </li>
                </ol>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Character Inspector toggle */}
        <button
          type="button"
          onClick={onToggleInspector}
          aria-pressed={isInspectorOpen}
          aria-label={
            isInspectorOpen
              ? "Скрыть панель персонажа"
              : "Открыть панель персонажа"
          }
          title={
            isInspectorOpen
              ? "Скрыть панель персонажа (Ctrl+.)"
              : "Открыть панель персонажа (Ctrl+.)"
          }
          className={[
            "h-8 px-2.5 rounded-[7px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent",
            isInspectorOpen
              ? "bg-accent-surface border-accent/45 text-accent"
              : "border-hairline bg-surface hover:bg-elevated text-primary",
          ].join(" ")}
        >
          <CharacterPanelIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
          <span className="hidden md:inline">Персонаж</span>
        </button>

        {/* Dialog overflow menu */}
        <div ref={dialogMoreRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setIsDialogMoreOpen((v) => !v);
              setIsDialogHelpOpen(false);
              setIsRenamingInSheet(false);
              setConfirmDelete(false);
            }}
            aria-expanded={isDialogMoreOpen}
            aria-label="Меню диалога"
            title="Меню диалога"
            className={[
              "w-8 h-8 rounded-[7px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent",
              isDialogMoreOpen
                ? "bg-accent-surface border-accent/40 text-accent"
                : "border-transparent text-secondary hover:text-primary hover:bg-surface",
            ].join(" ")}
          >
            <MoreIcon className="w-4 h-4" strokeWidth={1.7} />
          </button>

          <AnimatePresence>
            {isDialogMoreOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={SPRING_POP}
                className="absolute right-0 top-[calc(100%+6px)] w-[264px] rounded-[12px] bg-surface border border-hairline shadow-[var(--shadow-popover)] p-1.5 space-y-0.5 z-50"
              >
                {isRenamingInSheet && activeChat ? (
                  <div className="p-2 space-y-2">
                    <span className="text-[11px] font-medium text-muted block">
                      Новое название чата
                    </span>
                    <input
                      type="text"
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && renameDraft.trim()) {
                          e.preventDefault();
                          void renameChat(activeChat.id, renameDraft.trim());
                          setIsRenamingInSheet(false);
                          setIsDialogMoreOpen(false);
                        } else if (e.key === "Escape") {
                          setIsRenamingInSheet(false);
                        }
                      }}
                      className="w-full h-8 px-2.5 rounded-[7px] bg-canvas border border-hairline focus:border-accent text-[12.5px] text-primary focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsRenamingInSheet(false)}
                        className="h-7 px-2.5 rounded-[6px] text-[11.5px] text-muted hover:text-primary cursor-pointer"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        disabled={!renameDraft.trim()}
                        onClick={() => {
                          if (!renameDraft.trim()) return;
                          void renameChat(activeChat.id, renameDraft.trim());
                          setIsRenamingInSheet(false);
                          setIsDialogMoreOpen(false);
                        }}
                        className="h-7 px-2.5 rounded-[6px] bg-accent hover:bg-accent-hover text-[11.5px] font-semibold text-on-accent disabled:opacity-40 cursor-pointer"
                      >
                        Сохранить
                      </button>
                    </div>
                  </div>
                ) : confirmDelete && activeChat ? (
                  <div className="p-2 space-y-2">
                    <p className="text-[12px] leading-[1.45] text-primary">
                      Удалить «{title}» и все сообщения этого диалога?
                    </p>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="h-7 px-2.5 rounded-[6px] text-[11.5px] text-muted hover:text-primary cursor-pointer"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDelete(false);
                          setIsDialogMoreOpen(false);
                          void deleteChat(activeChat.id);
                        }}
                        className="h-7 px-2.5 rounded-[6px] bg-danger text-[11.5px] font-semibold text-on-accent hover:opacity-90 cursor-pointer"
                      >
                        Удалить
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div
                      title={rawModelName}
                      className="px-2.5 py-1.5 text-[11px] font-mono text-muted truncate border-b border-hairline mb-1"
                    >
                      Модель: {modelName}
                    </div>

                    {onOpenXRay && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsDialogMoreOpen(false);
                          onOpenXRay();
                        }}
                        className="w-full h-8 px-2.5 rounded-[7px] hover:bg-elevated text-[12.5px] text-primary flex items-center justify-between gap-2 cursor-pointer text-left"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <ContextIcon
                            className="w-3.5 h-3.5 text-muted"
                            strokeWidth={1.6}
                          />
                          <span>Контекст модели</span>
                        </span>
                        <span className="text-[11px] font-mono text-muted tabular-nums">
                          {hasContextPreview
                            ? formatCompactTokens(usedTokens)
                            : "—"}{" "}
                          / {formatCompactTokens(maxTokens)}
                        </span>
                      </button>
                    )}

                    {onEditCharacter && activeCharacter && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsDialogMoreOpen(false);
                          onEditCharacter(activeCharacter.id);
                        }}
                        className="w-full h-8 px-2.5 rounded-[7px] hover:bg-elevated text-[12.5px] text-primary flex items-center gap-2.5 cursor-pointer text-left"
                      >
                        <CharacterIcon
                          className="w-3.5 h-3.5 text-muted"
                          strokeWidth={1.6}
                        />
                        <span>Полная карточка персонажа</span>
                      </button>
                    )}

                    <div className="my-1 border-t border-hairline" />

                    {activeChat && (
                      <button
                        type="button"
                        onClick={() => {
                          setRenameDraft(title);
                          setIsRenamingInSheet(true);
                        }}
                        className="w-full h-8 px-2.5 rounded-[7px] hover:bg-elevated text-[12.5px] text-primary flex items-center gap-2.5 cursor-pointer text-left"
                      >
                        <RenameIcon
                          className="w-3.5 h-3.5 text-muted"
                          strokeWidth={1.6}
                        />
                        <span>Переименовать чат</span>
                      </button>
                    )}

                    {activeChat && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsDialogMoreOpen(false);
                          void exportChat(activeChat.id);
                        }}
                        className="w-full h-8 px-2.5 rounded-[7px] hover:bg-elevated text-[12.5px] text-primary flex items-center gap-2.5 cursor-pointer text-left"
                      >
                        <ExportIcon
                          className="w-3.5 h-3.5 text-muted"
                          strokeWidth={1.6}
                        />
                        <span>Экспорт чата</span>
                      </button>
                    )}

                    {activeChat && (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="w-full h-8 px-2.5 rounded-[7px] hover:bg-danger-subtle text-[12.5px] text-danger flex items-center gap-2.5 cursor-pointer text-left"
                      >
                        <DeleteIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>Удалить чат</span>
                      </button>
                    )}
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
