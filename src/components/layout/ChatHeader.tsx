import { useMemo, useState } from "react";
import {
  Activity,
  BookMarked,
  BookOpen,
  Compass,
  Download,
  Eye,
  Feather,
  FileDown,
  Loader2,
  Menu,
  MoreVertical,
  PanelLeft,
  Pencil,
  Plus,
  Settings,
  SlidersHorizontal,
  Trash2,
  UserRound,
  UserStar,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { getInitials } from "../../lib/format";
import { SPRING_POP } from "../../lib/motion";
import { MobileBottomSheet, MobileHeader, MobileSwitch } from "../mobile";

interface ChatHeaderProps {
  isCompact?: boolean;
  onOpenSidebar?: () => void;
  isInspectorOpen: boolean;
  onToggleInspector: () => void;
  onOpenXRay?: () => void;
  onOpenCodex?: () => void;
  onOpenStylePassport?: () => void;
  onOpenArchivistReview?: () => void;
  onOpenSettings?: () => void;
  onOpenGenerationSettings?: () => void;
  onOpenPersonaSettings?: () => void;
  storyShowAiHints?: boolean;
  onToggleStoryAiHints?: (next: boolean) => void;
  onOpenStoryNewChapter?: () => void;
  onOpenStoryDocumentIo?: () => void;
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
  onOpenArchivistReview,
  onOpenSettings,
  onOpenGenerationSettings,
  onOpenPersonaSettings,
  storyShowAiHints = false,
  onToggleStoryAiHints,
  onOpenStoryNewChapter,
  onOpenStoryDocumentIo,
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

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const title = activeChat?.title || activeCharacter?.name || "fatum";
  const modelName =
    activeProfile?.modelId.trim() || activeProfile?.name || "Локальная модель";
  const isGmMode = activeChat?.mode === "gm";
  const isStoryMode = activeChat?.mode === "story";
  const hasCodexAndXRay = isGmMode || isStoryMode;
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

    return (
      <>
        <MobileHeader
          left={
            onOpenSidebar ? (
              <button
                type="button"
                onClick={onOpenSidebar}
                aria-label="Список чатов"
                className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 transition-opacity cursor-pointer"
              >
                <Menu className="w-6 h-6" strokeWidth={1.8} />
              </button>
            ) : null
          }
          center={
            <button
              type="button"
              onClick={onToggleInspector}
              aria-label={`О персонаже: ${displayName}`}
              className="flex-1 min-w-0 h-12 flex items-center gap-3 text-left text-[#F2F2F2] active:opacity-80 transition-opacity cursor-pointer"
            >
              {characterAvatarUrl ? (
                <img
                  src={characterAvatarUrl}
                  alt={displayName}
                  draggable={false}
                  className="w-10 h-10 rounded-[12px] object-cover shrink-0 bg-[#2A1512] select-none"
                />
              ) : (
                <span className="w-10 h-10 rounded-[12px] bg-[#2A1512] text-[#F07A62] text-[14px] font-semibold flex items-center justify-center shrink-0">
                  {getInitials(displayName)}
                </span>
              )}
              <span className="min-w-0 flex flex-col gap-0.5">
                <span className="text-[17px] leading-[22px] font-semibold text-[#F2F2F2] truncate">
                  {displayName}
                </span>
                <span className="text-[13px] leading-[16px] text-[#8E8E93] truncate">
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
              className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 transition-opacity cursor-pointer"
            >
              <MoreVertical className="w-6 h-6" strokeWidth={1.8} />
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
              <h2 className="text-[18px] font-semibold text-[#F2F2F2]">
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
                className="w-full h-[52px] px-4 rounded-[16px] border border-[#2A2A2A] bg-[#0E0E0E] text-[16px] text-[#F2F2F2] focus:border-[#DB5A42] focus:outline-none"
              />
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsRenamingInSheet(false)}
                  className="flex-1 h-[50px] rounded-[25px] border border-[#2A2A2A] bg-transparent active:bg-white/5 text-[#F2F2F2] text-[15px] cursor-pointer"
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
                  className="flex-1 h-[50px] rounded-[25px] bg-[#DB5A42] disabled:opacity-45 text-white text-[16px] font-semibold cursor-pointer"
                >
                  Сохранить
                </button>
              </div>
            </div>
          ) : isPersonaPickerOpen ? (
            <div className="px-4 pt-1 pb-2 flex flex-col gap-2 overflow-y-auto">
              <div className="px-1 text-[18px] font-semibold text-[#F2F2F2]">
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
                        ? "bg-[#1A100E] border-[#DB5A42] text-[#F2F2F2]"
                        : "bg-[#101010] border-[#242424] text-[#F2F2F2] active:bg-[#1E1E1E]",
                    ].join(" ")}
                  >
                    <span className="w-10 h-10 rounded-full bg-[#2A1512] text-[#F07A62] text-[15px] font-semibold flex items-center justify-center shrink-0">
                      {p.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                      <span className="text-[16px] font-semibold truncate">
                        {p.name}
                      </span>
                      <span className="text-[13px] text-[#9A9AA0] truncate">
                        {p.description.trim() ||
                          (p.isDefault ? "Персона по умолчанию" : "Без описания")}
                      </span>
                    </span>
                    {isSelected && (
                      <span className="text-[13px] font-medium text-[#F07A62] shrink-0">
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
                  className="mt-1 h-12 rounded-[24px] border border-[#2A2A2A] bg-transparent active:bg-white/5 text-[#F07A62] text-[15px] font-medium cursor-pointer shrink-0"
                >
                  Управлять персонами
                </button>
              )}
            </div>
          ) : confirmDelete ? (
            <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
              <h2 className="text-[20px] leading-[26px] font-semibold text-[#F2F2F2]">
                Удалить чат?
              </h2>
              <p className="text-[15px] leading-[22px] text-[#B8B8BE]">
                Диалог «{displayName}» и все его сообщения будут удалены без возможности восстановления.
              </p>
              <button
                type="button"
                onClick={() => {
                  const id = activeChat.id;
                  closeMenu();
                  void deleteChat(id);
                }}
                className="h-[52px] rounded-[26px] bg-[#DB5A42] text-white text-[16px] font-semibold cursor-pointer"
              >
                Удалить чат
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-[52px] text-[#F2F2F2] text-[16px] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          ) : (
            <div className="px-2 flex flex-col">
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  onToggleInspector();
                }}
                className="h-[56px] px-4 text-[#F2F2F2] text-[16px] flex items-center gap-4 active:bg-white/5 rounded-[14px] cursor-pointer"
              >
                <UserStar className="w-[22px] h-[22px]" strokeWidth={1.8} />
                <span>О персонаже и модели</span>
              </button>

              {personas.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsPersonaPickerOpen(true)}
                  className="h-[56px] px-4 text-[#F2F2F2] text-[16px] flex items-center justify-between gap-3 active:bg-white/5 rounded-[14px] cursor-pointer"
                >
                  <span className="flex items-center gap-4">
                    <UserRound className="w-[22px] h-[22px]" strokeWidth={1.8} />
                    <span>Персона в чате</span>
                  </span>
                  <span className="text-[14px] text-[#9A9AA0] truncate max-w-[120px]">
                    {activePersona?.name ?? "Вы"}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setRenameDraft(activeChat.title);
                  setIsRenamingInSheet(true);
                }}
                className="h-[56px] px-4 text-[#F2F2F2] text-[16px] flex items-center gap-4 active:bg-white/5 rounded-[14px] cursor-pointer"
              >
                <Pencil className="w-[22px] h-[22px]" strokeWidth={1.8} />
                <span>Переименовать чат</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void exportChat(activeChat.id);
                  closeMenu();
                }}
                className="h-[56px] px-4 text-[#F2F2F2] text-[16px] flex items-center gap-4 active:bg-white/5 rounded-[14px] cursor-pointer"
              >
                <Download className="w-[22px] h-[22px]" strokeWidth={1.8} />
                <span>Экспорт чата</span>
              </button>

              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onOpenSettings();
                  }}
                  className="h-[56px] px-4 text-[#F2F2F2] text-[16px] flex items-center gap-4 active:bg-white/5 rounded-[14px] cursor-pointer"
                >
                  <Settings className="w-[22px] h-[22px]" strokeWidth={1.8} />
                  <span>Настройки</span>
                </button>
              )}

              <div className="h-px mx-4 my-2 bg-[#2A2A2A]" />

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
                className="h-[56px] px-4 text-[#F07A62] text-[16px] flex items-center gap-4 active:bg-white/5 rounded-[14px] cursor-pointer"
              >
                <Trash2 className="w-[22px] h-[22px]" strokeWidth={1.8} />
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
                className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 transition-opacity cursor-pointer"
              >
                <Menu className="w-6 h-6" strokeWidth={1.8} />
              </button>
            ) : null
          }
          center={
            <button
              type="button"
              onClick={onToggleInspector}
              aria-label={`Консоль Мастера: ${title}`}
              className="flex-1 min-w-0 h-12 flex items-center gap-3 text-left text-[#F2F2F2] active:opacity-80 transition-opacity cursor-pointer"
            >
              <span className="w-10 h-10 rounded-[12px] bg-[#2A1512] border border-[#5A2A22]/70 text-[#F07A62] flex items-center justify-center shrink-0">
                <Compass className="w-5 h-5" strokeWidth={1.8} />
              </span>
              <span className="min-w-0 flex flex-col gap-0.5">
                <span className="text-[16.5px] leading-[21px] font-semibold text-[#F2F2F2] truncate">
                  {title}
                </span>
                <span className="text-[12.5px] leading-[16px] text-[#8E8E93] truncate">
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
                  className="w-8 h-9 flex items-center justify-center text-[#F07A62]"
                >
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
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
                  className="relative w-10 h-10 rounded-[12px] bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-[#F5F5F5] active:bg-[#1E1E1E] transition-colors cursor-pointer shrink-0"
                >
                  <BookOpen className="w-[18px] h-[18px]" strokeWidth={1.9} />
                  {pendingPatchesCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DB5A42] border-2 border-[#0A0A0A] text-white text-[10px] font-bold flex items-center justify-center leading-none tabular-nums">
                      {pendingPatchesCount}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsMenuOpen(true)}
                aria-label="Меню кампании"
                className="w-10 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 transition-opacity cursor-pointer"
              >
                <MoreVertical className="w-6 h-6" strokeWidth={1.8} />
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
              <h2 className="text-[18px] font-semibold text-[#F2F2F2]">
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
                className="w-full h-[52px] px-4 rounded-[16px] border border-[#2A2A2A] bg-[#0E0E0E] text-[16px] text-[#F2F2F2] focus:border-[#DB5A42] focus:outline-none"
              />
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsRenamingInSheet(false)}
                  className="flex-1 h-[50px] rounded-[25px] border border-[#2A2A2A] bg-transparent active:bg-white/5 text-[#F2F2F2] text-[15px] cursor-pointer"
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
                  className="flex-1 h-[50px] rounded-[25px] bg-[#DB5A42] disabled:opacity-45 text-white text-[16px] font-semibold cursor-pointer"
                >
                  Сохранить
                </button>
              </div>
            </div>
          ) : confirmDelete ? (
            <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
              <h2 className="text-[20px] leading-[26px] font-semibold text-[#F2F2F2]">
                Удалить кампанию?
              </h2>
              <p className="text-[15px] leading-[22px] text-[#B8B8BE]">
                Кампания «{title}», все её сцены и записи Живого Кодекса будут удалены без возможности восстановления.
              </p>
              <button
                type="button"
                onClick={() => {
                  const id = activeChat.id;
                  closeMenu();
                  void deleteChat(id);
                }}
                className="h-[52px] rounded-[26px] bg-[#DB5A42] text-white text-[16px] font-semibold cursor-pointer"
              >
                Удалить кампанию
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-[52px] text-[#F2F2F2] text-[16px] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          ) : (
            <div className="px-4 pt-1 pb-3 space-y-2.5 overflow-y-auto">
              <div className="px-1 pb-1">
                <div className="text-[18px] font-semibold text-[#F2F2F2] truncate">
                  {title}
                </div>
                <div className="text-[13px] text-[#8E8E93] mt-0.5 truncate">
                  GM-кампания · {activeScene ? `Сцена ${activeScene.orderIndex}` : "Активна"}
                </div>
              </div>

              <div className="rounded-[18px] bg-[#161616] border border-[#242424] overflow-hidden divide-y divide-[#222222]">
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onToggleInspector();
                  }}
                  className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-white/5 cursor-pointer"
                >
                  <Compass className="w-[21px] h-[21px] text-[#F07A62] shrink-0" strokeWidth={1.8} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15.5px] font-medium text-[#F2F2F2]">
                      Консоль Мастера
                    </span>
                    <span className="block text-[12.5px] text-[#8E8E93] truncate">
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
                    className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-white/5 cursor-pointer"
                  >
                    <BookOpen className="w-[21px] h-[21px] text-[#F07A62] shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-[#F2F2F2]">
                        Живой Кодекс
                      </span>
                      <span className="block text-[12.5px] text-[#8E8E93] truncate">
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
                    className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left bg-[#1A100E] active:opacity-85 cursor-pointer"
                  >
                    <BookMarked className="w-[21px] h-[21px] text-[#F07A62] shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-[#F07A62]">
                        Очередь Архивариуса
                      </span>
                      <span className="block text-[12.5px] text-[#B8B8BE]">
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
                    className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-white/5 cursor-pointer"
                  >
                    <Activity className="w-[21px] h-[21px] text-[#F07A62] shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-[#F2F2F2]">
                        Контекст и память
                      </span>
                      <span className="block text-[12.5px] text-[#8E8E93] font-mono">
                        {hasContextPreview
                          ? `${formatCompactTokens(usedTokens)} / ${formatCompactTokens(maxTokens)} токенов`
                          : "X-Ray собранного контекста"}
                      </span>
                    </span>
                  </button>
                )}
              </div>

              <div className="rounded-[18px] bg-[#161616] border border-[#242424] overflow-hidden divide-y divide-[#222222]">
                {onOpenGenerationSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenGenerationSettings();
                    }}
                    className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-white/5 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-[21px] h-[21px] text-[#F07A62] shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-[#F2F2F2]">
                        Модель и генерация
                      </span>
                      <span className="block text-[12.5px] text-[#8E8E93] truncate">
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
                  className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-[#F2F2F2] active:bg-white/5 cursor-pointer"
                >
                  <Pencil className="w-[20px] h-[20px] text-[#9A9AA0] shrink-0" strokeWidth={1.8} />
                  <span>Переименовать кампанию</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void exportChat(activeChat.id);
                    closeMenu();
                  }}
                  className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-[#F2F2F2] active:bg-white/5 cursor-pointer"
                >
                  <Download className="w-[20px] h-[20px] text-[#9A9AA0] shrink-0" strokeWidth={1.8} />
                  <span>Экспорт кампании</span>
                </button>

                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenSettings();
                    }}
                    className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-[#F2F2F2] active:bg-white/5 cursor-pointer"
                  >
                    <Settings className="w-[20px] h-[20px] text-[#9A9AA0] shrink-0" strokeWidth={1.8} />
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
                className="w-full h-[54px] px-4 rounded-[18px] bg-[#161616] border border-[#242424] text-[#F07A62] text-[15.5px] font-medium flex items-center gap-3.5 active:bg-white/5 cursor-pointer"
              >
                <Trash2 className="w-[20px] h-[20px] shrink-0" strokeWidth={1.8} />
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
                className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 transition-opacity cursor-pointer"
              >
                <Menu className="w-6 h-6" strokeWidth={1.8} />
              </button>
            ) : null
          }
          center={
            <button
              type="button"
              onClick={onOpenStylePassport ?? onToggleInspector}
              aria-label={`Паспорт и главы: ${title}`}
              className="flex-1 min-w-0 h-12 flex items-center gap-3 text-left text-[#F2F2F2] active:opacity-80 transition-opacity cursor-pointer"
            >
              <span className="w-10 h-10 rounded-[12px] bg-[#2A1512] border border-[#5A2A22]/70 text-[#F07A62] flex items-center justify-center shrink-0">
                <Feather className="w-5 h-5" strokeWidth={1.8} />
              </span>
              <span className="min-w-0 flex flex-col gap-0.5">
                <span className="text-[16.5px] leading-[21px] font-semibold text-[#F2F2F2] truncate">
                  {title}
                </span>
                <span className="text-[12.5px] leading-[16px] text-[#8E8E93] truncate">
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
                  className="w-11 h-12 shrink-0 flex items-center justify-center text-[#F07A62] active:opacity-70 transition-opacity cursor-pointer"
                >
                  <BookOpen className="w-[22px] h-[22px]" strokeWidth={1.8} />
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsMenuOpen(true)}
                aria-label="Меню Истории"
                className="w-11 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 transition-opacity cursor-pointer"
              >
                <MoreVertical className="w-6 h-6" strokeWidth={1.8} />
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
              <h2 className="text-[18px] font-semibold text-[#F2F2F2]">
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
                className="w-full h-[52px] px-4 rounded-[16px] border border-[#2A2A2A] bg-[#0E0E0E] text-[16px] text-[#F2F2F2] focus:border-[#DB5A42] focus:outline-none"
              />
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsRenamingInSheet(false)}
                  className="flex-1 h-[50px] rounded-[25px] border border-[#2A2A2A] bg-transparent active:bg-white/5 text-[#F2F2F2] text-[15px] cursor-pointer"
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
                  className="flex-1 h-[50px] rounded-[25px] bg-[#DB5A42] disabled:opacity-45 text-white text-[16px] font-semibold cursor-pointer"
                >
                  Сохранить
                </button>
              </div>
            </div>
          ) : confirmDelete ? (
            <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
              <h2 className="text-[20px] leading-[26px] font-semibold text-[#F2F2F2]">
                Удалить Историю?
              </h2>
              <p className="text-[15px] leading-[22px] text-[#B8B8BE]">
                История «{title}», все её главы, биты и записи Кодекса будут удалены без возможности восстановления.
              </p>
              <button
                type="button"
                onClick={() => {
                  const id = activeChat.id;
                  closeMenu();
                  void deleteChat(id);
                }}
                className="h-[52px] rounded-[26px] bg-[#DB5A42] text-white text-[16px] font-semibold cursor-pointer"
              >
                Удалить Историю
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-[52px] text-[#F2F2F2] text-[16px] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          ) : (
            <div className="px-4 pt-1 pb-3 space-y-2.5 overflow-y-auto">
              <div className="px-1 pb-1">
                <div className="text-[18px] font-semibold text-[#F2F2F2] truncate">
                  {title}
                </div>
                <div className="text-[13px] text-[#8E8E93] mt-0.5 truncate">
                  История · {activeScene ? `Глава ${activeScene.orderIndex}` : "Документ"}
                </div>
              </div>

              <div className="rounded-[18px] bg-[#161616] border border-[#242424] overflow-hidden divide-y divide-[#222222]">
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    (onOpenStylePassport ?? onToggleInspector)();
                  }}
                  className="w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-white/5 cursor-pointer"
                >
                  <Feather className="w-[21px] h-[21px] text-[#F07A62] shrink-0" strokeWidth={1.8} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15.5px] font-medium text-[#F2F2F2]">
                      Паспорт и главы
                    </span>
                    <span className="block text-[12.5px] text-[#8E8E93] truncate">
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
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-white/5 cursor-pointer"
                  >
                    <Plus className="w-[21px] h-[21px] text-[#F07A62] shrink-0" strokeWidth={1.9} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-[#F2F2F2]">
                        Новая глава
                      </span>
                      <span className="block text-[12.5px] text-[#8E8E93] truncate">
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
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-white/5 cursor-pointer"
                  >
                    <FileDown className="w-[21px] h-[21px] text-[#F07A62] shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-[#F2F2F2]">
                        Документ Истории
                      </span>
                      <span className="block text-[12.5px] text-[#8E8E93] truncate">
                        Экспорт и импорт DOCX, PDF, MD, TXT
                      </span>
                    </span>
                  </button>
                )}

                {onToggleStoryAiHints && (
                  <div className="w-full min-h-[58px] px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Eye className="w-[21px] h-[21px] text-[#F07A62] shrink-0" strokeWidth={1.8} />
                      <div className="min-w-0">
                        <div className="text-[15.5px] font-medium text-[#F2F2F2]">
                          Показывать ИИ-границы
                        </div>
                        <div className="text-[12.5px] text-[#8E8E93] truncate">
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

              <div className="rounded-[18px] bg-[#161616] border border-[#242424] overflow-hidden divide-y divide-[#222222]">
                {onOpenXRay && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenXRay();
                    }}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-white/5 cursor-pointer"
                  >
                    <Activity className="w-[21px] h-[21px] text-[#F07A62] shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-[#F2F2F2]">
                        Контекст и память
                      </span>
                      <span className="block text-[12.5px] text-[#8E8E93] font-mono">
                        {hasContextPreview
                          ? `${formatCompactTokens(usedTokens)} / ${formatCompactTokens(maxTokens)} токенов`
                          : "X-Ray контекста модели"}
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
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center gap-3.5 text-left active:bg-white/5 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-[21px] h-[21px] text-[#F07A62] shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-medium text-[#F2F2F2]">
                        Модель и генерация
                      </span>
                      <span className="block text-[12.5px] text-[#8E8E93] truncate">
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
                  className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15.5px] text-[#F2F2F2] active:bg-white/5 cursor-pointer"
                >
                  <Pencil className="w-[20px] h-[20px] text-[#9A9AA0] shrink-0" strokeWidth={1.8} />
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
                className="w-full h-[54px] px-4 rounded-[18px] bg-[#161616] border border-[#242424] text-[#F07A62] text-[15.5px] font-medium flex items-center gap-3.5 active:bg-white/5 cursor-pointer"
              >
                <Trash2 className="w-[20px] h-[20px] shrink-0" strokeWidth={1.8} />
                <span>Удалить Историю</span>
              </button>
            </div>
          )}
        </MobileBottomSheet>
      </>
    );
  }

  return (
    <header className="relative z-20 h-12 shrink-0 border-b border-hairline bg-canvas px-2.5 sm:px-4 flex items-center justify-between gap-2 sm:gap-3">
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        {isCompact && onOpenSidebar && (
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Открыть меню чатов"
            className="w-10 h-10 -ml-1 rounded-md flex items-center justify-center text-muted active:text-primary active:bg-elevated transition-colors duration-150 cursor-pointer shrink-0"
          >
            <PanelLeft className="w-4 h-4" strokeWidth={1.6} />
          </button>
        )}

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

        <span className="hidden sm:inline-block text-[11.5px] font-mono text-muted bg-recessed border border-hairline rounded-md px-2 py-0.5 truncate max-w-[180px] md:max-w-[240px]">
          {modelName}
        </span>
      </div>

      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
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
              <span className="hidden sm:inline">Архив…</span>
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
              className="h-8 sm:h-7 px-2 sm:px-2.5 rounded-md border border-accent/40 bg-accent-subtle text-accent text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BookMarked className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span className="hidden sm:inline">Память:</span>
              <span>+{pendingPatchesCount}</span>
            </motion.button>
          )}
        </AnimatePresence>

        {isStoryMode && onOpenStylePassport && (
          <button
            type="button"
            onClick={onOpenStylePassport}
            title="Открыть Стилевой паспорт и настройки POV"
            aria-label="Стилевой паспорт"
            className="h-8 sm:h-7 px-2 sm:px-2.5 rounded-md border border-hairline bg-recessed hover:bg-elevated text-[11.5px] text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <Feather className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
            <span className="hidden sm:inline">Стиль</span>
          </button>
        )}

        {hasCodexAndXRay && onOpenCodex && (
          <button
            type="button"
            onClick={onOpenCodex}
            title="Открыть Живой Кодекс"
            aria-label="Живой Кодекс"
            className="h-8 sm:h-7 px-2 sm:px-2.5 rounded-md border border-hairline bg-recessed hover:bg-elevated text-[11.5px] text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
            <span className="hidden sm:inline">Кодекс</span>
          </button>
        )}

        {hasCodexAndXRay && onOpenXRay && (
          <button
            type="button"
            onClick={onOpenXRay}
            title="Открыть Context X-Ray"
            aria-label="Context X-Ray"
            className="h-8 sm:h-7 px-2 sm:px-2.5 rounded-md border border-hairline bg-recessed hover:bg-elevated text-[11.5px] font-mono text-muted hover:text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
            <span className="hidden sm:inline">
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
            "w-9 h-9 sm:w-8 sm:h-8 rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0",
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
