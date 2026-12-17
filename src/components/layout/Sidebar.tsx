import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  BookUser,
  Compass,
  Download,
  Feather,
  MoreVertical,
  PanelLeft,
  Pencil,
  Search,
  Settings,
  SlidersHorizontal,
  SquarePen,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import logoMinimal from "../../assets/fatum-logo-minimal.svg";
import logoRegular from "../../assets/fatum-logo-regular.svg";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useBackHandler } from "../../lib/backHandler";
import { ACCEPT_CHAT_BUNDLE } from "../../lib/fileAccept";
import { applyMessageMacros } from "../../lib/macros";
import { SPRING_PANEL, SPRING_POP, SPRING_TAB } from "../../lib/motion";
import type { ChatMode } from "../../types";
import type { SettingsSectionId } from "../settings/SettingsSections";
import { MobileChatDrawer } from "../mobile/MobileChatDrawer";
import { CharacterAvatar } from "../ui";

interface SidebarProps {
  isOpen: boolean;
  isCompact?: boolean;
  onToggleCollapse: () => void;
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
  onOpenLibrary,
  onOpenCreateCampaign,
  onOpenCreateStory,
  onOpenSettings,
  onOpenPersonaSettings,
  onOpenChatSettings,
}: SidebarProps) {
  const { settings } = useSettings();
  const {
    chats,
    activeChatId,
    recentlyCreatedChatId,
    streamsByChat,
    searchQuery,
    setSearchQuery,
    selectChat,
    createChat,
    renameChat,
    deleteChat,
    exportChat,
    importChatFromFile,
    resolveChatPersonaName,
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

  const expandedSidebarContent = (
    <div
      aria-hidden={!isOpen}
      className={[
        isCompact
          ? "w-full h-full flex flex-col"
          : [
              "w-[250px] shrink-0 h-full flex flex-col transition-opacity duration-[120ms]",
              isOpen
                ? "opacity-100 pointer-events-auto"
                : "opacity-0 pointer-events-none",
            ].join(" "),
      ].join(" ")}
    >
      {/* Header */}
      <div className="h-12 px-3 flex items-center justify-between shrink-0">
        <img
          src={logoRegular}
          alt="fatum"
          className="h-[15px] w-auto select-none"
          draggable={false}
        />
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isCompact ? "Закрыть меню" : "Свернуть сайдбар"}
          title={isCompact ? "Закрыть меню" : "Свернуть сайдбар (Ctrl+B)"}
          className="w-8 h-8 sm:w-7 sm:h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
        >
          {isCompact ? (
            <X className="w-4 h-4" strokeWidth={1.6} />
          ) : (
            <PanelLeft className="w-4 h-4" strokeWidth={1.6} />
          )}
        </button>
      </div>

      {/* Tools (3 items + GM campaign quick button) */}
      <div className="px-2.5 pt-1 pb-2 space-y-1 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              closeIfCompact();
              void createChat();
            }}
            className="flex-1 h-9 sm:h-8 px-2.5 rounded-[var(--radius-md)] bg-elevated hover:bg-elevated/80 border border-hairline text-[13px] font-medium text-primary flex items-center gap-2.5 transition-colors duration-150 cursor-pointer min-w-0"
          >
            <SquarePen
              className="w-4 h-4 text-muted shrink-0"
              strokeWidth={1.6}
            />
            <span className="truncate">Новый чат</span>
          </button>

          <button
            type="button"
            onClick={() => {
              closeIfCompact();
              onOpenCreateCampaign();
            }}
            aria-label="Новая GM-кампания"
            title="Новая GM-кампания"
            className="w-9 h-9 sm:w-8 sm:h-8 rounded-[var(--radius-md)] bg-elevated hover:bg-elevated/80 border border-hairline flex items-center justify-center text-muted hover:text-accent transition-colors duration-150 cursor-pointer shrink-0"
          >
            <Compass className="w-4 h-4" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={() => {
              closeIfCompact();
              onOpenCreateStory();
            }}
            aria-label="Новая История (соавторство)"
            title="Новая История (соавторство)"
            className="w-9 h-9 sm:w-8 sm:h-8 rounded-[var(--radius-md)] bg-elevated hover:bg-elevated/80 border border-hairline flex items-center justify-center text-muted hover:text-accent transition-colors duration-150 cursor-pointer shrink-0"
          >
            <Feather className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        {isSearchOpen ? (
          <div className="w-full h-9 sm:h-8 px-2.5 rounded-[var(--radius-md)] bg-elevated border border-hairline focus-within:border-accent flex items-center gap-2 transition-colors duration-150">
            <Search
              className="w-4 h-4 text-muted shrink-0"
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
              className="flex-1 min-w-0 bg-transparent text-[14px] sm:text-[13px] text-primary placeholder:text-muted focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCloseSearch}
              aria-label="Очистить поиск"
              className="text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            className="w-full h-9 sm:h-8 px-2.5 rounded-[var(--radius-md)] border border-transparent hover:border-hairline hover:bg-elevated text-[13px] text-muted hover:text-primary flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
          >
            <Search className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            <span>Поиск</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            closeIfCompact();
            onOpenLibrary();
          }}
          className="w-full h-9 sm:h-8 px-2.5 rounded-[var(--radius-md)] border border-transparent hover:border-hairline hover:bg-elevated text-[13px] text-muted hover:text-primary flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
        >
          <BookUser className="w-4 h-4 shrink-0" strokeWidth={1.6} />
          <span className="truncate">Библиотека персонажей</span>
        </button>

        <button
          type="button"
          onClick={() => importInputRef.current?.click()}
          className="w-full h-9 sm:h-8 px-2.5 rounded-[var(--radius-md)] border border-transparent hover:border-hairline hover:bg-elevated text-[13px] text-muted hover:text-primary flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
        >
          <Upload className="w-4 h-4 shrink-0" strokeWidth={1.6} />
          <span className="truncate">Импортировать чат</span>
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

      {/* Chats list */}
      <div
        ref={chatListRef}
        className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 pt-2 pb-2"
      >
        <div className="px-2 pb-1.5 text-[11.5px] font-medium text-muted">
          Чаты
        </div>

        <nav className="space-y-0.5 min-w-0">
          {chats.length === 0 ? (
            <div className="px-2 py-6 text-center text-[12px] text-muted">
              {searchQuery.trim() ? "Ничего не найдено" : "Пока нет чатов"}
            </div>
          ) : (
            chats.map((chat) => {
              const isActive = chat.id === activeChatId;
              const isRenaming = renamingChatId === chat.id;
              const isMenuOpen = menuAnchor?.chatId === chat.id;
              const displayName = chat.characterName || chat.title;
              const isGm = chat.mode === "gm";
              const isStory = chat.mode === "story";
              const isChatGenerating = Boolean(
                streamsByChat[chat.id]?.isGenerating
              );
              const preview = chat.lastMessagePreview
                ? isStory
                  ? chat.lastMessagePreview
                  : applyMessageMacros(
                      chat.lastMessagePreview,
                      isGm ? chat.title : displayName,
                      resolveChatPersonaName(chat)
                    )
                : isStory
                  ? "Чистая глава"
                  : "Нет сообщений";

              return (
                <div
                  key={chat.id}
                  className={[
                    "group relative w-full px-2 py-2 rounded-[var(--radius-md)] flex items-center gap-2 transition-colors duration-150",
                    isActive
                      ? searchQuery.trim()
                        ? "bg-elevated"
                        : ""
                      : "hover:bg-elevated/60",
                    chat.id === recentlyCreatedChatId
                      ? "animate-chat-slide-in"
                      : "",
                  ].join(" ")}
                >
                  {isActive && !searchQuery.trim() && (
                    <motion.span
                      layoutId="active-chat-pill"
                      transition={SPRING_TAB}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[var(--radius-md)] bg-elevated pointer-events-none"
                    />
                  )}
                  {isRenaming ? (
                    <div className="relative z-10 flex-1 min-w-0 flex items-center gap-2">
                      <CharacterAvatar
                        name={displayName}
                        avatarPath={chat.characterAvatarPath}
                        size="sm"
                        active
                      />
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
                        className="flex-1 min-w-0 h-8 sm:h-7 px-2 rounded-[4px] bg-canvas border border-accent text-[13px] sm:text-[12.5px] text-primary focus:outline-none"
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
                              "w-8 h-8 rounded-[var(--radius-sm)] shrink-0 flex items-center justify-center border transition-colors duration-150",
                              isActive
                                ? "bg-accent-subtle text-accent border-accent/30"
                                : "bg-canvas text-muted border-hairline",
                            ].join(" ")}
                          >
                            <Compass className="w-4 h-4" strokeWidth={1.6} />
                          </div>
                        ) : isStory ? (
                          <div
                            title="История (соавторство)"
                            className={[
                              "w-8 h-8 rounded-[var(--radius-sm)] shrink-0 flex items-center justify-center border transition-colors duration-150",
                              isActive
                                ? "bg-accent-subtle text-accent border-accent/30"
                                : "bg-canvas text-muted border-hairline",
                            ].join(" ")}
                          >
                            <Feather className="w-4 h-4" strokeWidth={1.6} />
                          </div>
                        ) : (
                          <CharacterAvatar
                            name={displayName}
                            avatarPath={chat.characterAvatarPath}
                            size="sm"
                            active={isActive}
                          />
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="text-[13px] font-medium text-primary truncate leading-tight">
                              {chat.title}
                            </div>
                            {isStory && (
                              <span className="text-[9.5px] font-mono uppercase tracking-wide text-muted bg-canvas border border-hairline rounded-[3px] px-1 py-0 shrink-0 leading-[1.45]">
                                История
                              </span>
                            )}
                            {isChatGenerating && (
                              <span
                                title="Идёт генерация ответа…"
                                aria-label="Идёт генерация ответа"
                                className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse shrink-0"
                              />
                            )}
                          </div>
                          <p className="text-[11.5px] text-muted truncate mt-0.5 leading-tight">
                            {preview}
                          </p>
                        </div>
                      </button>

                      <div className="relative z-10 shrink-0 self-start mt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (menuAnchor?.chatId === chat.id) {
                              closeMenu();
                              return;
                            }
                            const domRect =
                              e.currentTarget.getBoundingClientRect();
                            const rect = {
                              top: domRect.top,
                              bottom: domRect.bottom,
                              left: domRect.left,
                              right: domRect.right,
                            };
                            setConfirmDeleteId(null);
                            setMenuAnchor({ chatId: chat.id, rect });
                            setMenuPos(computeMenuPosition(rect, 192, 136));
                          }}
                          aria-label="Меню чата"
                          title="Меню"
                          className={[
                            isCompact ? "w-8 h-8 -mr-1 -mt-1" : "w-5 h-5",
                            "flex items-center justify-center rounded-md transition-colors duration-150 cursor-pointer",
                            isMenuOpen
                              ? "text-accent"
                              : "text-muted hover:text-accent",
                          ].join(" ")}
                        >
                          <MoreVertical
                            className="w-3.5 h-3.5"
                            strokeWidth={1.6}
                          />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </nav>
      </div>

      {/* Bottom footer — slim minimal settings trigger */}
      <div className="px-2.5 py-1.5 border-t border-hairline flex items-center justify-end shrink-0">
        <button
          type="button"
          onClick={() => {
            closeIfCompact();
            onOpenSettings("general");
          }}
          aria-label="Настройки"
          title="Настройки (Ctrl+,)"
          className="w-9 h-9 sm:w-8 sm:h-8 rounded-[var(--radius-md)] flex items-center justify-center text-muted hover:text-accent hover:bg-white/[0.04] transition-colors duration-150 cursor-pointer shrink-0"
        >
          <Settings className="w-4 h-4" strokeWidth={1.6} />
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
          className="w-48 rounded-[var(--radius-sm)] bg-recessed border border-hairline p-1 space-y-0.5 shadow-xl"
        >
          <button
            type="button"
            onClick={() => {
              const target = activeMenuChat;
              closeMenu();
              closeIfCompact();
              onOpenChatSettings(target.id, target.mode, target.characterId);
            }}
            className="w-full h-8 sm:h-7 px-2 rounded-[4px] text-left text-[12.5px] sm:text-[12px] text-primary hover:bg-elevated flex items-center gap-2 transition-colors duration-150 cursor-pointer"
          >
            <SlidersHorizontal
              className="w-3.5 h-3.5 text-muted"
              strokeWidth={1.6}
            />
            <span>
              {activeMenuChat.mode === "gm"
                ? "Настройки кампании"
                : activeMenuChat.mode === "story"
                  ? "Стилевой паспорт"
                  : "Настройки персонажа"}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              startRename(activeMenuChat.id, activeMenuChat.title)
            }
            className="w-full h-8 sm:h-7 px-2 rounded-[4px] text-left text-[12.5px] sm:text-[12px] text-primary hover:bg-elevated flex items-center gap-2 transition-colors duration-150 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-muted" strokeWidth={1.6} />
            <span>Переименовать</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const targetId = activeMenuChat.id;
              closeMenu();
              void exportChat(targetId);
            }}
            className="w-full h-8 sm:h-7 px-2 rounded-[4px] text-left text-[12.5px] sm:text-[12px] text-primary hover:bg-elevated flex items-center gap-2 transition-colors duration-150 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-muted" strokeWidth={1.6} />
            <span>Экспортировать (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDeleteClick(activeMenuChat.id)}
            className={[
              "w-full h-8 sm:h-7 px-2 rounded-[4px] text-left text-[12.5px] sm:text-[12px] flex items-center gap-2 transition-colors duration-150 cursor-pointer",
              confirmDeleteId === activeMenuChat.id
                ? "bg-accent text-primary font-medium"
                : "text-accent hover:bg-accent-subtle",
            ].join(" ")}
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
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
      animate={{ width: isOpen ? 250 : 56 }}
      transition={SPRING_PANEL}
      className="relative shrink-0 bg-recessed border-r border-hairline overflow-hidden"
    >
      {/* Expanded sidebar */}
      {expandedSidebarContent}

      {/* Collapsed icon rail */}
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
            <img
              src={logoMinimal}
              alt="fatum"
              className="w-[18px] h-[18px] opacity-100 can-hover:group-hover:opacity-0 transition-opacity duration-150 select-none"
              draggable={false}
            />
            <PanelLeft
              className="w-4 h-4 text-primary group-hover:text-accent absolute opacity-0 can-hover:group-hover:opacity-100 transition-opacity duration-150"
              strokeWidth={1.6}
            />
          </button>
        </div>

        <div className="pt-1 flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => void createChat()}
            aria-label="Новый чат"
            title="Новый чат (Ctrl+N)"
            className="w-9 h-9 rounded-[var(--radius-md)] bg-elevated hover:bg-elevated/80 border border-hairline flex items-center justify-center text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
          >
            <SquarePen className="w-4 h-4" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={onOpenCreateCampaign}
            aria-label="Новая GM-кампания"
            title="Новая GM-кампания"
            className="w-9 h-9 rounded-[var(--radius-md)] border border-transparent hover:border-hairline hover:bg-elevated flex items-center justify-center text-muted hover:text-accent transition-colors duration-150 cursor-pointer"
          >
            <Compass className="w-4 h-4" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={onOpenCreateStory}
            aria-label="Новая История"
            title="Новая История (соавторство)"
            className="w-9 h-9 rounded-[var(--radius-md)] border border-transparent hover:border-hairline hover:bg-elevated flex items-center justify-center text-muted hover:text-accent transition-colors duration-150 cursor-pointer"
          >
            <Feather className="w-4 h-4" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={handleOpenSearchFromRail}
            aria-label="Поиск"
            title="Поиск"
            className="w-9 h-9 rounded-[var(--radius-md)] border border-transparent hover:border-hairline hover:bg-elevated flex items-center justify-center text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
          >
            <Search className="w-4 h-4" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={onOpenLibrary}
            aria-label="Библиотека персонажей"
            title="Библиотека персонажей"
            className="w-9 h-9 rounded-[var(--radius-md)] border border-transparent hover:border-hairline hover:bg-elevated flex items-center justify-center text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
          >
            <BookUser className="w-4 h-4" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            aria-label="Импортировать чат или кампанию"
            title="Импортировать чат / кампанию"
            className="w-9 h-9 rounded-[var(--radius-md)] border border-transparent hover:border-hairline hover:bg-elevated flex items-center justify-center text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
          >
            <Upload className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        <div className="mt-auto pb-2.5 pt-2 flex flex-col items-center">
          <button
            type="button"
            onClick={() => onOpenSettings("general")}
            aria-label="Настройки"
            title="Настройки (Ctrl+,)"
            className="w-8 h-8 rounded-[var(--radius-md)] flex items-center justify-center text-muted hover:text-accent hover:bg-white/[0.04] transition-colors duration-150 cursor-pointer"
          >
            <Settings className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {contextMenuPortal}
    </motion.aside>
  );
}
