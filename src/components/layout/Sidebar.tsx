import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useBackHandler } from "../../lib/backHandler";
import { ACCEPT_CHAT_BUNDLE } from "../../lib/fileAccept";
import { getInitials } from "../../lib/format";
import { SPRING_PANEL, SPRING_POP, SPRING_TAB } from "../../lib/motion";
import type { ChatMode, ChatSummary } from "../../types";
import type { SettingsSectionId } from "../settings/SettingsSections";
import { MobileChatDrawer } from "../mobile/MobileChatDrawer";
import { PersonaAvatarCircle } from "../personas/PersonaAvatar";
import {
  AdventureIcon,
  CharacterAvatar,
  CharacterSettingsIcon,
  CloseIcon,
  DeleteIcon,
  ExportIcon,
  FatumLogo,
  ImportIcon,
  LibraryIcon,
  MoreVerticalIcon,
  NewChatIcon,
  PinIcon,
  RenameIcon,
  SearchIcon,
  SettingsIcon,
  SidebarIcon,
  StoryIcon,
  UnpinIcon,
} from "../ui";

interface SidebarProps {
  isOpen: boolean;
  isCompact?: boolean;
  onToggleCollapse: () => void;
  onOpenCommandPalette?: () => void;
  onOpenLibrary: () => void;
  onOpenCreateCampaign: () => void;
  onOpenCreateStory: () => void;
  onOpenSettings: (initialSection?: SettingsSectionId) => void;
  onOpenPersonaSettings?: () => void;
  onOpenChatSettings: (
    chatId: string,
    mode: ChatMode,
    characterId: string | null
  ) => void;
}

interface MenuAnchor {
  chatId: string;
  rect: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
}

function computeMenuPosition(
  rect: MenuAnchor["rect"],
  menuWidth: number,
  menuHeight: number
): { top: number; left: number; isFlippedUp: boolean } {
  const bottomMargin = 16;
  const edgePadding = 8;
  const gap = 4;

  const maxLeft = Math.max(
    edgePadding,
    window.innerWidth - menuWidth - edgePadding
  );
  const left = Math.min(
    maxLeft,
    Math.max(edgePadding, rect.right - menuWidth)
  );

  const spaceBelow = window.innerHeight - rect.bottom - bottomMargin;
  const spaceAbove = rect.top - bottomMargin;

  let top: number;
  let isFlippedUp = false;
  if (spaceBelow >= menuHeight || spaceBelow >= spaceAbove) {
    top = Math.min(
      rect.bottom + gap,
      window.innerHeight - menuHeight - edgePadding
    );
  } else {
    isFlippedUp = true;
    top = Math.max(edgePadding, rect.top - menuHeight - gap);
  }

  return {
    top: Math.max(edgePadding, top),
    left,
    isFlippedUp,
  };
}

export function Sidebar({
  isOpen,
  isCompact = false,
  onToggleCollapse,
  onOpenCommandPalette,
  onOpenLibrary,
  onOpenSettings,
  onOpenPersonaSettings,
  onOpenChatSettings,
}: SidebarProps) {
  const { settings } = useSettings();
  const {
    chats,
    activeChatId,
    activePersona,
    activePersonaName,
    recentlyCreatedChatId,
    streamsByChat,
    searchQuery,
    setSearchQuery,
    selectChat,
    clearActiveChat,
    renameChat,
    togglePinChat,
    deleteChat,
    exportChat,
    importChatFromFile,
  } = useChat();

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    isFlippedUp: boolean;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const chatListRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = () => {
    setMenuAnchor(null);
    setMenuPos(null);
    setConfirmDeleteId(null);
  };

  const closeIfCompact = () => {
    if (isCompact && isOpen) {
      onToggleCollapse();
    }
  };

  useBackHandler(Boolean(menuAnchor), closeMenu, 100);

  useEffect(() => {
    if (isOpen && isSearchOpen) {
      searchInputRef.current?.focus();
    }
  }, [isOpen, isSearchOpen]);

  useEffect(() => {
    if (!isOpen) {
      closeMenu();
    }
  }, [isOpen]);

  useEffect(() => {
    if (renamingChatId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [renamingChatId]);

  useLayoutEffect(() => {
    if (!menuAnchor || !menuRef.current) return;
    const width = menuRef.current.offsetWidth || 192;
    const height = menuRef.current.offsetHeight || 136;
    const next = computeMenuPosition(menuAnchor.rect, width, height);
    setMenuPos((prev) =>
      prev &&
      prev.top === next.top &&
      prev.left === next.left &&
      prev.isFlippedUp === next.isFlippedUp
        ? prev
        : next
    );
  }, [menuAnchor, confirmDeleteId]);

  useEffect(() => {
    if (!menuAnchor) return;
    const handleOutside = () => closeMenu();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu();
      }
    };
    const listEl = chatListRef.current;

    window.addEventListener("click", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleOutside);
    listEl?.addEventListener("scroll", handleOutside, { passive: true });

    return () => {
      window.removeEventListener("click", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleOutside);
      listEl?.removeEventListener("scroll", handleOutside);
    };
  }, [menuAnchor]);

  const handleOpenSearchFromRail = () => {
    if (onOpenCommandPalette) {
      onOpenCommandPalette();
      return;
    }
    setIsSearchOpen(true);
    if (!isOpen) {
      onToggleCollapse();
    }
  };

  const handleCloseSearch = () => {
    setSearchQuery("");
    setIsSearchOpen(false);
  };

  const startRename = (chatId: string, currentTitle: string) => {
    closeMenu();
    setRenamingChatId(chatId);
    setRenameDraft(currentTitle);
  };

  const commitRename = async (chatId: string) => {
    const trimmed = renameDraft.trim();
    setRenamingChatId(null);
    if (trimmed) {
      await renameChat(chatId, trimmed);
    }
  };

  const handleDeleteClick = async (chatId: string) => {
    if (settings.general.confirmDeleteChat && confirmDeleteId !== chatId) {
      setConfirmDeleteId(chatId);
      return;
    }
    closeMenu();
    await deleteChat(chatId);
  };

  const activeMenuChat = menuAnchor
    ? (chats.find((c) => c.id === menuAnchor.chatId) ?? null)
    : null;

  if (isCompact) {
    return (
      <MobileChatDrawer
        isOpen={isOpen}
        onClose={() => {
          if (isOpen) onToggleCollapse();
        }}
        onOpenLibrary={onOpenLibrary}
        onOpenSettings={onOpenSettings}
        onOpenPersonaSettings={onOpenPersonaSettings}
        onOpenChatSettings={onOpenChatSettings}
      />
    );
  }

  const pinnedChats = chats.filter((c) => Boolean(c.isPinned));
  const recentChats = chats.filter((c) => !c.isPinned);

  const renderChatRow = (chat: ChatSummary) => {
    const isActive = chat.id === activeChatId;
    const isRenaming = renamingChatId === chat.id;
    const isMenuOpen = menuAnchor?.chatId === chat.id;
    const isGm = chat.mode === "gm";
    const isStory = chat.mode === "story";
    const displayName =
      isGm || isStory ? chat.title : chat.characterName || chat.title;
    const isChatGenerating = Boolean(streamsByChat[chat.id]?.isGenerating);

    return (
      <div
        key={chat.id}
        className={[
          "group relative w-full h-[38px] px-2 rounded-[8px] flex items-center gap-2 transition-colors duration-150",
          isActive
            ? searchQuery.trim()
              ? "bg-elevated"
              : ""
            : "hover:bg-[var(--inspector-surface-hover)]",
          chat.id === recentlyCreatedChatId ? "animate-chat-slide-in" : "",
        ].join(" ")}
      >
        {isActive && !searchQuery.trim() && (
          <motion.span
            layoutId="active-chat-pill"
            transition={SPRING_TAB}
            aria-hidden="true"
            className="absolute inset-0 rounded-[8px] bg-elevated border border-hairline pointer-events-none"
          />
        )}
        {isRenaming ? (
          <div className="relative z-10 flex-1 min-w-0 flex items-center gap-2">
            <input
              ref={renameInputRef}
              type="text"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => void commitRename(chat.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void commitRename(chat.id);
                } else if (e.key === "Escape") {
                  setRenamingChatId(null);
                }
              }}
              aria-label="Новое название чата"
              className="flex-1 min-w-0 h-7 px-2 rounded-[5px] bg-canvas border border-accent text-[12.5px] text-primary focus:outline-none"
            />
          </div>
        ) : (
          <>
            <button
              type="button"
              data-press="card"
              onClick={() => {
                closeIfCompact();
                void selectChat(chat.id);
              }}
              className="relative z-10 flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
            >
              {isGm ? (
                <div
                  className={[
                    "w-[26px] h-[26px] rounded-[6px] shrink-0 flex items-center justify-center border transition-colors duration-150",
                    isActive
                      ? "bg-accent-surface text-accent border-accent/35"
                      : "bg-[var(--inspector-chip-bg)] text-muted border-hairline",
                  ].join(" ")}
                >
                  <AdventureIcon className="w-[13px] h-[13px]" strokeWidth={1.7} />
                </div>
              ) : isStory ? (
                <div
                  title="История (соавторство)"
                  className={[
                    "w-[26px] h-[26px] rounded-[6px] shrink-0 flex items-center justify-center border transition-colors duration-150",
                    isActive
                      ? "bg-accent-surface text-accent border-accent/35"
                      : "bg-[var(--inspector-chip-bg)] text-muted border-hairline",
                  ].join(" ")}
                >
                  <StoryIcon className="w-[13px] h-[13px]" strokeWidth={1.7} />
                </div>
              ) : chat.characterAvatarPath ? (
                <CharacterAvatar
                  name={displayName}
                  avatarPath={chat.characterAvatarPath}
                  size="compact"
                  active={isActive}
                />
              ) : (
                <span
                  className={[
                    "w-[26px] h-[26px] rounded-[6px] shrink-0 flex items-center justify-center text-[10.5px] font-medium border transition-colors duration-150",
                    isActive
                      ? "bg-accent-surface text-accent border-accent/35"
                      : "bg-[var(--inspector-chip-bg)] text-muted border-hairline",
                  ].join(" ")}
                >
                  {getInitials(displayName)}
                </span>
              )}

              <div className="min-w-0 flex-1 flex items-center gap-1.5">
                <span
                  className={[
                    "text-[13px] truncate leading-tight",
                    isActive
                      ? "font-medium text-primary"
                      : "text-primary/85 group-hover:text-primary",
                  ].join(" ")}
                >
                  {chat.title}
                </span>
                {isChatGenerating && (
                  <span
                    title="Идёт генерация ответа…"
                    aria-label="Идёт генерация ответа"
                    className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse shrink-0"
                  />
                )}
              </div>
            </button>

            <div className="relative z-10 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (menuAnchor?.chatId === chat.id) {
                    closeMenu();
                    return;
                  }
                  const domRect = e.currentTarget.getBoundingClientRect();
                  const rect = {
                    top: domRect.top,
                    bottom: domRect.bottom,
                    left: domRect.left,
                    right: domRect.right,
                  };
                  setConfirmDeleteId(null);
                  setMenuAnchor({ chatId: chat.id, rect });
                  setMenuPos(computeMenuPosition(rect, 220, 180));
                }}
                aria-label="Меню чата"
                title="Меню"
                className={[
                  "w-6 h-6 flex items-center justify-center rounded-md transition-all duration-150 cursor-pointer",
                  isMenuOpen
                    ? "opacity-100 text-accent bg-primary/[0.08]"
                    : "opacity-0 group-hover:opacity-100 focus:opacity-100 text-muted hover:text-primary hover:bg-primary/[0.08]",
                ].join(" ")}
              >
                <MoreVerticalIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  const expandedSidebarContent = (
    <div
      aria-hidden={!isOpen}
      className={[
        isCompact
          ? "w-full h-full flex flex-col"
          : [
              "w-[248px] shrink-0 h-full flex flex-col transition-opacity duration-[120ms]",
              isOpen
                ? "opacity-100 pointer-events-auto"
                : "opacity-0 pointer-events-none",
            ].join(" "),
      ].join(" ")}
    >
      {/* Header */}
      <div className="h-12 px-3.5 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => {
            closeIfCompact();
            clearActiveChat();
          }}
          title="На главную"
          className="flex items-center cursor-pointer hover:opacity-85 transition-opacity"
        >
          <FatumLogo
            variant="regular"
            className="h-[15px] w-auto text-primary select-none"
          />
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isCompact ? "Закрыть меню" : "Свернуть сайдбар"}
          title={isCompact ? "Закрыть меню" : "Свернуть сайдбар (Ctrl+B)"}
          className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
        >
          {isCompact ? (
            <CloseIcon className="w-4 h-4" strokeWidth={1.6} />
          ) : (
            <SidebarIcon className="w-4 h-4" strokeWidth={1.6} />
          )}
        </button>
      </div>

      {/* Primary Actions */}
      <div className="px-2.5 pt-1 pb-2 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            closeIfCompact();
            clearActiveChat();
          }}
          className="w-full h-[34px] px-2.5 rounded-[8px] bg-surface hover:bg-[var(--inspector-surface-hover)] border border-hairline text-[13px] font-medium text-primary flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
        >
          <NewChatIcon className="w-[15px] h-[15px] text-primary/80 shrink-0" strokeWidth={1.8} />
          <span className="truncate">Новый чат</span>
        </button>

        {isSearchOpen ? (
          <div className="w-full h-8 px-2.5 rounded-[8px] bg-[var(--inspector-input-bg)] border border-accent/60 flex items-center gap-2 transition-colors duration-150">
            <SearchIcon
              className="w-[15px] h-[15px] text-muted shrink-0"
              strokeWidth={1.6}
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  handleCloseSearch();
                }
              }}
              placeholder="Поиск по чатам…"
              aria-label="Поиск по чатам"
              className="flex-1 min-w-0 bg-transparent text-[13px] text-primary placeholder:text-muted focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCloseSearch}
              aria-label="Очистить поиск"
              className="text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
            >
              <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (onOpenCommandPalette) {
                onOpenCommandPalette();
              } else {
                setIsSearchOpen(true);
              }
            }}
            className="w-full h-8 px-2.5 rounded-[8px] border border-transparent hover:bg-[var(--inspector-surface-hover)] text-[13px] text-muted hover:text-primary flex items-center justify-between gap-2 transition-colors duration-150 cursor-pointer"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <SearchIcon className="w-[15px] h-[15px] shrink-0" strokeWidth={1.6} />
              <span className="truncate">Поиск</span>
            </span>
            <span className="text-[11px] font-mono text-muted/70 shrink-0">
              Ctrl+K
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            closeIfCompact();
            onOpenLibrary();
          }}
          className="w-full h-8 px-2.5 rounded-[8px] border border-transparent hover:bg-[var(--inspector-surface-hover)] text-[13px] text-muted hover:text-primary flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
        >
          <LibraryIcon className="w-[15px] h-[15px] shrink-0" strokeWidth={1.6} />
          <span className="truncate">Библиотека</span>
        </button>

        <button
          type="button"
          onClick={() => importInputRef.current?.click()}
          className="w-full h-8 px-2.5 rounded-[8px] border border-transparent hover:bg-[var(--inspector-surface-hover)] text-[13px] text-muted hover:text-primary flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
        >
          <ImportIcon className="w-[15px] h-[15px] shrink-0" strokeWidth={1.6} />
          <span className="truncate">Импорт</span>
        </button>

        <input
          ref={importInputRef}
          type="file"
          accept={ACCEPT_CHAT_BUNDLE}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) {
              closeIfCompact();
              void importChatFromFile(file);
            }
          }}
          className="hidden"
        />
      </div>

      {/* Sessions list: Pinned + Recent */}
      <div
        ref={chatListRef}
        className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 pt-2 pb-2 space-y-4"
      >
        {chats.length === 0 ? (
          <div className="px-2 py-6 text-center text-[12px] text-muted">
            {searchQuery.trim() ? "Ничего не найдено" : "Пока нет чатов"}
          </div>
        ) : (
          <>
            {pinnedChats.length > 0 && (
              <div>
                <div className="px-2.5 pb-1.5 text-[11px] font-medium text-muted">
                  Закреплённые
                </div>
                <nav className="space-y-0.5 min-w-0">
                  {pinnedChats.map(renderChatRow)}
                </nav>
              </div>
            )}

            {recentChats.length > 0 && (
              <div>
                <div className="px-2.5 pb-1.5 text-[11px] font-medium text-muted">
                  Недавние
                </div>
                <nav className="space-y-0.5 min-w-0">
                  {recentChats.map(renderChatRow)}
                </nav>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom footer — Persona chip + settings trigger */}
      <div className="h-[45px] px-3 border-t border-hairline flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            closeIfCompact();
            if (onOpenPersonaSettings) {
              onOpenPersonaSettings();
            } else {
              onOpenSettings("prompts");
            }
          }}
          title={`Персона: ${activePersonaName}`}
          className="flex-1 min-w-0 flex items-center gap-2 py-1 px-1 -ml-1 rounded-[7px] hover:bg-[var(--inspector-surface-hover)] transition-colors cursor-pointer text-left"
        >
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
          <span className="text-[12px] text-muted hover:text-primary truncate">
            Персона: <span className="text-primary/85">{activePersonaName}</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            closeIfCompact();
            onOpenSettings("general");
          }}
          aria-label="Настройки"
          title="Настройки (Ctrl+,)"
          className="w-7 h-7 rounded-[7px] flex items-center justify-center text-muted hover:text-accent hover:bg-[var(--inspector-surface-hover)] transition-colors duration-150 cursor-pointer shrink-0"
        >
          <SettingsIcon className="w-[15px] h-[15px]" strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );

  const contextMenuPortal = createPortal(
    <AnimatePresence>
      {activeMenuChat && menuPos && (
        <motion.div
          key={activeMenuChat.id}
          ref={menuRef}
          onClick={(e) => e.stopPropagation()}
          initial={{
            opacity: 0,
            scale: 0.94,
            y: menuPos.isFlippedUp ? 6 : -6,
          }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{
            opacity: 0,
            scale: 0.96,
            y: menuPos.isFlippedUp ? 4 : -4,
          }}
          transition={SPRING_POP}
          style={{
            position: "fixed",
            top: menuPos.top,
            left: menuPos.left,
            zIndex: 70,
            transformOrigin: menuPos.isFlippedUp
              ? "bottom right"
              : "top right",
          }}
          className="w-[220px] rounded-[10px] bg-surface border border-hairline p-1.5 space-y-0.5 shadow-[var(--shadow-popover)]"
        >
          <button
            type="button"
            onClick={() => {
              const target = activeMenuChat;
              closeMenu();
              closeIfCompact();
              onOpenChatSettings(target.id, target.mode, target.characterId);
            }}
            className="w-full h-[30px] px-2.5 rounded-[6px] text-left text-[12.5px] text-primary hover:bg-elevated flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
          >
            <CharacterSettingsIcon
              className="w-3.5 h-3.5 text-muted shrink-0"
              strokeWidth={1.6}
            />
            <span className="truncate">
              {activeMenuChat.mode === "gm"
                ? "Настройки кампании"
                : activeMenuChat.mode === "story"
                  ? "Стилевой паспорт"
                  : "Настройки персонажа"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const target = activeMenuChat;
              closeMenu();
              void togglePinChat(target.id, !target.isPinned);
            }}
            className="w-full h-[30px] px-2.5 rounded-[6px] text-left text-[12.5px] text-primary hover:bg-elevated flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
          >
            {activeMenuChat.isPinned ? (
              <UnpinIcon
                className="w-3.5 h-3.5 text-accent shrink-0"
                strokeWidth={1.6}
              />
            ) : (
              <PinIcon
                className="w-3.5 h-3.5 text-muted shrink-0"
                strokeWidth={1.6}
              />
            )}
            <span>
              {activeMenuChat.isPinned ? "Открепить" : "Закрепить"}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              startRename(activeMenuChat.id, activeMenuChat.title)
            }
            className="w-full h-[30px] px-2.5 rounded-[6px] text-left text-[12.5px] text-primary hover:bg-elevated flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
          >
            <RenameIcon
              className="w-3.5 h-3.5 text-muted shrink-0"
              strokeWidth={1.6}
            />
            <span>Переименовать</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const targetId = activeMenuChat.id;
              closeMenu();
              void exportChat(targetId);
            }}
            className="w-full h-[30px] px-2.5 rounded-[6px] text-left text-[12.5px] text-primary hover:bg-elevated flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
          >
            <ExportIcon
              className="w-3.5 h-3.5 text-muted shrink-0"
              strokeWidth={1.6}
            />
            <span>Экспортировать (.json)</span>
          </button>

          <div className="my-1 mx-1 h-px bg-hairline" />

          <button
            type="button"
            onClick={() => void handleDeleteClick(activeMenuChat.id)}
            className={[
              "w-full h-[30px] px-2.5 rounded-[6px] text-left text-[12.5px] flex items-center gap-2.5 transition-colors duration-150 cursor-pointer",
              confirmDeleteId === activeMenuChat.id
                ? "bg-danger text-white font-medium"
                : "text-danger hover:bg-danger-subtle",
            ].join(" ")}
          >
            <DeleteIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
            <span>
              {confirmDeleteId === activeMenuChat.id
                ? "Подтвердить удаление"
                : "Удалить чат"}
            </span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );

  if (isCompact) {
    return (
      <>
        <AnimatePresence>
          {isOpen && (
            <motion.aside
              key="mobile-sidebar-fullscreen"
              role="dialog"
              aria-modal="true"
              aria-label="Боковая панель"
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.985 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-0 z-40 w-full h-full bg-recessed overflow-hidden flex flex-col"
            >
              {expandedSidebarContent}
            </motion.aside>
          )}
        </AnimatePresence>
        {contextMenuPortal}
      </>
    );
  }

  return (
    <motion.aside
      aria-label="Боковая панель"
      initial={false}
      animate={{ width: isOpen ? 248 : 56 }}
      transition={SPRING_PANEL}
      className="relative shrink-0 bg-recessed border-r border-hairline overflow-hidden"
    >
      {/* Expanded sidebar */}
      {expandedSidebarContent}

      {/* Collapsed icon rail (v2 Refined Rail, 56px) */}
      <div
        aria-hidden={isOpen}
        className={[
          "absolute inset-y-0 left-0 w-[56px] shrink-0 h-full flex flex-col items-center transition-opacity duration-[120ms]",
          isOpen
            ? "opacity-0 pointer-events-none"
            : "opacity-100 pointer-events-auto",
        ].join(" ")}
      >
        <div className="h-12 w-full flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Развернуть сайдбар"
            title="Развернуть сайдбар (Ctrl+B)"
            className="group relative w-9 h-9 flex items-center justify-center cursor-pointer"
          >
            <FatumLogo
              variant="minimal"
              className="w-[18px] h-[18px] text-primary opacity-100 can-hover:group-hover:opacity-0 transition-opacity duration-150 select-none"
            />
            <SidebarIcon
              className="w-4 h-4 text-primary group-hover:text-accent absolute opacity-0 can-hover:group-hover:opacity-100 transition-opacity duration-150"
              strokeWidth={1.6}
            />
          </button>
        </div>

        <div className="pt-1 flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => clearActiveChat()}
            aria-label="Новый чат"
            title="Новый чат (на главную)"
            className="w-9 h-9 rounded-[9px] bg-surface hover:bg-[var(--inspector-surface-hover)] border border-hairline flex items-center justify-center text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
          >
            <NewChatIcon className="w-4 h-4" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={handleOpenSearchFromRail}
            aria-label="Поиск"
            title="Поиск (Ctrl+K)"
            className="w-9 h-9 rounded-[9px] border border-transparent hover:border-hairline hover:bg-[var(--inspector-surface-hover)] flex items-center justify-center text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
          >
            <SearchIcon className="w-4 h-4" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={onOpenLibrary}
            aria-label="Библиотека персонажей"
            title="Библиотека персонажей"
            className="w-9 h-9 rounded-[9px] border border-transparent hover:border-hairline hover:bg-[var(--inspector-surface-hover)] flex items-center justify-center text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
          >
            <LibraryIcon className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        <div className="mt-auto pb-2.5 pt-2 flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (onOpenPersonaSettings) {
                onOpenPersonaSettings();
              } else {
                onOpenSettings("prompts");
              }
            }}
            aria-label={`Персона: ${activePersonaName}`}
            title={`Персона: ${activePersonaName}`}
            className="w-[26px] h-[26px] rounded-full bg-accent-surface border border-accent/40 hover:border-accent/70 text-accent text-[11px] font-medium flex items-center justify-center transition-colors cursor-pointer overflow-hidden"
          >
            {activePersona?.avatarPath ? (
              <PersonaAvatarCircle
                name={activePersonaName}
                avatarPath={activePersona.avatarPath}
                size="xs"
              />
            ) : (
              getInitials(activePersonaName).slice(0, 1)
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenSettings("general")}
            aria-label="Настройки"
            title="Настройки (Ctrl+,)"
            className="w-8 h-8 rounded-[8px] flex items-center justify-center text-muted hover:text-accent hover:bg-[var(--inspector-surface-hover)] transition-colors duration-150 cursor-pointer"
          >
            <SettingsIcon className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {contextMenuPortal}
    </motion.aside>
  );
}
