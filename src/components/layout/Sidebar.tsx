import { useEffect, useRef, useState } from "react";
import {
  BookUser,
  Compass,
  Download,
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
import { applyMessageMacros } from "../../lib/macros";
import type { SettingsSectionId } from "../settings/SettingsSections";
import { CharacterAvatar } from "../ui";

interface SidebarProps {
  isOpen: boolean;
  onToggleCollapse: () => void;
  onOpenLibrary: () => void;
  onOpenCreateCampaign: () => void;
  onOpenSettings: (initialSection?: SettingsSectionId) => void;
  onOpenChatSettings: (chatId: string, mode: "standard" | "gm") => void;
}

export function Sidebar({
  isOpen,
  onToggleCollapse,
  onOpenLibrary,
  onOpenCreateCampaign,
  onOpenSettings,
  onOpenChatSettings,
}: SidebarProps) {
  const { settings } = useSettings();
  const {
    chats,
    activeChatId,
    recentlyCreatedChatId,
    searchQuery,
    setSearchQuery,
    selectChat,
    createChat,
    renameChat,
    deleteChat,
    exportChat,
    importChatFromFile,
  } = useChat();

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [menuChatId, setMenuChatId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && isSearchOpen) {
      searchInputRef.current?.focus();
    }
  }, [isOpen, isSearchOpen]);

  useEffect(() => {
    if (renamingChatId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [renamingChatId]);

  useEffect(() => {
    if (!menuChatId) return;
    const closeMenu = () => {
      setMenuChatId(null);
      setConfirmDeleteId(null);
    };
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, [menuChatId]);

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
    setMenuChatId(null);
    setConfirmDeleteId(null);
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
    setMenuChatId(null);
    setConfirmDeleteId(null);
    await deleteChat(chatId);
  };

  return (
    <aside
      aria-label="Боковая панель"
      className={[
        "relative shrink-0 bg-recessed border-r border-hairline overflow-hidden transition-[width] duration-150 ease-out",
        isOpen ? "w-[250px]" : "w-[56px]",
      ].join(" ")}
    >
      {/* Expanded sidebar */}
      <div
        aria-hidden={!isOpen}
        className={[
          "w-[250px] h-full flex flex-col transition-opacity duration-150",
          isOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none",
        ].join(" ")}
      >
        {/* Header */}
        <div className="h-12 px-3 flex items-center justify-between shrink-0">
          <img
            src={logoRegular}
            alt="farum"
            className="h-[15px] w-auto select-none"
            draggable={false}
          />
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Свернуть сайдбар"
            title="Свернуть сайдбар (Ctrl+B)"
            className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
          >
            <PanelLeft className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        {/* Tools (3 items + GM campaign quick button) */}
        <div className="px-2.5 pt-1 pb-2 space-y-1 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void createChat()}
              className="flex-1 h-8 px-2.5 rounded-[var(--radius-md)] bg-elevated hover:bg-elevated/80 border border-hairline text-[13px] font-medium text-primary flex items-center gap-2.5 transition-colors duration-150 cursor-pointer min-w-0"
            >
              <SquarePen
                className="w-4 h-4 text-muted shrink-0"
                strokeWidth={1.6}
              />
              <span className="truncate">Новый чат</span>
            </button>

            <button
              type="button"
              onClick={onOpenCreateCampaign}
              aria-label="Новая GM-кампания"
              title="Новая GM-кампания"
              className="w-8 h-8 rounded-[var(--radius-md)] bg-elevated hover:bg-elevated/80 border border-hairline flex items-center justify-center text-muted hover:text-accent transition-colors duration-150 cursor-pointer shrink-0"
            >
              <Compass className="w-4 h-4" strokeWidth={1.6} />
            </button>
          </div>

          {isSearchOpen ? (
            <div className="w-full h-8 px-2.5 rounded-[var(--radius-md)] bg-elevated border border-hairline focus-within:border-accent flex items-center gap-2 transition-colors duration-150">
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
                className="flex-1 min-w-0 bg-transparent text-[13px] text-primary placeholder:text-muted focus:outline-none"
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
              className="w-full h-8 px-2.5 rounded-[var(--radius-md)] border border-transparent hover:border-hairline hover:bg-elevated text-[13px] text-muted hover:text-primary flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" strokeWidth={1.6} />
              <span>Поиск</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenLibrary}
            className="w-full h-8 px-2.5 rounded-[var(--radius-md)] border border-transparent hover:border-hairline hover:bg-elevated text-[13px] text-muted hover:text-primary flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
          >
            <BookUser className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            <span className="truncate">Библиотека персонажей</span>
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="w-full h-8 px-2.5 rounded-[var(--radius-md)] border border-transparent hover:border-hairline hover:bg-elevated text-[13px] text-muted hover:text-primary flex items-center gap-2.5 transition-colors duration-150 cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            <span className="truncate">Импортировать чат</span>
          </button>

          <input
            ref={importInputRef}
            type="file"
            accept=".fatum.json,.json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) {
                void importChatFromFile(file);
              }
            }}
            className="hidden"
          />
        </div>

        {/* Chats list */}
        <div className="flex-1 overflow-y-auto px-2.5 pt-2 pb-2">
          <div className="px-2 pb-1.5 text-[11.5px] font-medium text-muted">
            Чаты
          </div>

          <nav className="space-y-0.5">
            {chats.length === 0 ? (
              <div className="px-2 py-6 text-center text-[12px] text-muted">
                {searchQuery.trim() ? "Ничего не найдено" : "Пока нет чатов"}
              </div>
            ) : (
              chats.map((chat) => {
                const isActive = chat.id === activeChatId;
                const isRenaming = renamingChatId === chat.id;
                const isMenuOpen = menuChatId === chat.id;
                const displayName = chat.characterName || chat.title;
                const isGm = chat.mode === "gm";
                const preview = chat.lastMessagePreview
                  ? applyMessageMacros(
                      chat.lastMessagePreview,
                      isGm ? chat.title : displayName,
                      settings.prompts.persona.name
                    )
                  : "Нет сообщений";

                return (
                  <div
                    key={chat.id}
                    className={[
                      "group relative w-full px-2 py-2 rounded-[var(--radius-md)] flex items-center gap-2 transition-colors duration-150",
                      isActive ? "bg-elevated" : "hover:bg-elevated/60",
                      chat.id === recentlyCreatedChatId
                        ? "animate-chat-slide-in"
                        : "",
                    ].join(" ")}
                  >
                    {isRenaming ? (
                      <div className="flex-1 min-w-0 flex items-center gap-2">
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
                          className="flex-1 min-w-0 h-7 px-2 rounded-[4px] bg-canvas border border-accent text-[12.5px] text-primary focus:outline-none"
                        />
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void selectChat(chat.id)}
                          className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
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
                          ) : (
                            <CharacterAvatar
                              name={displayName}
                              avatarPath={chat.characterAvatarPath}
                              size="sm"
                              active={isActive}
                            />
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-medium text-primary truncate leading-tight">
                              {chat.title}
                            </div>
                            <p className="text-[11.5px] text-muted truncate mt-0.5 leading-tight">
                              {preview}
                            </p>
                          </div>
                        </button>

                        <div className="shrink-0 self-start mt-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(null);
                              setMenuChatId((prev) =>
                                prev === chat.id ? null : chat.id
                              );
                            }}
                            aria-label="Меню чата"
                            title="Меню"
                            className={[
                              "w-5 h-5 flex items-center justify-center transition-colors duration-150 cursor-pointer",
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

                    {/* Context action menu (flat, hairline border, no shadow) */}
                    {isMenuOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-2 top-8 z-30 w-48 rounded-[var(--radius-sm)] bg-recessed border border-hairline p-1 space-y-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setMenuChatId(null);
                            setConfirmDeleteId(null);
                            onOpenChatSettings(chat.id, chat.mode);
                          }}
                          className="w-full h-7 px-2 rounded-[4px] text-left text-[12px] text-primary hover:bg-elevated flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                        >
                          <SlidersHorizontal
                            className="w-3.5 h-3.5 text-muted"
                            strokeWidth={1.6}
                          />
                          <span>
                            {isGm
                              ? "Настройки кампании"
                              : "Настройки персонажа"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => startRename(chat.id, chat.title)}
                          className="w-full h-7 px-2 rounded-[4px] text-left text-[12px] text-primary hover:bg-elevated flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                        >
                          <Pencil
                            className="w-3.5 h-3.5 text-muted"
                            strokeWidth={1.6}
                          />
                          <span>Переименовать</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMenuChatId(null);
                            setConfirmDeleteId(null);
                            void exportChat(chat.id);
                          }}
                          className="w-full h-7 px-2 rounded-[4px] text-left text-[12px] text-primary hover:bg-elevated flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                        >
                          <Download
                            className="w-3.5 h-3.5 text-muted"
                            strokeWidth={1.6}
                          />
                          <span>Экспортировать (.json)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleDeleteClick(chat.id)}
                          className={[
                            "w-full h-7 px-2 rounded-[4px] text-left text-[12px] flex items-center gap-2 transition-colors duration-150 cursor-pointer",
                            confirmDeleteId === chat.id
                              ? "bg-accent text-primary font-medium"
                              : "text-accent hover:bg-accent-subtle",
                          ].join(" ")}
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                          <span>
                            {confirmDeleteId === chat.id
                              ? "Подтвердить удаление"
                              : "Удалить чат"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </nav>
        </div>

        {/* Bottom footer */}
        <div className="p-3 border-t border-hairline flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenSettings("prompts")}
            title="Настройки персоны и промптов"
            className="group flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full border border-hairline group-hover:border-primary/25 flex items-center justify-center text-[12.5px] font-medium text-muted group-hover:text-primary transition-colors duration-150 shrink-0">
              P
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-[13px] font-medium text-primary truncate">
                {settings.prompts.persona.name.trim() || "Persona"}
              </div>
              <div className="text-[11px] text-accent truncate mt-0.5">
                Settings
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenSettings("general")}
            aria-label="Настройки"
            title="Настройки (Ctrl+,)"
            className="w-8 h-8 rounded-[var(--radius-md)] flex items-center justify-center text-muted hover:text-accent transition-colors duration-150 cursor-pointer shrink-0"
          >
            <Settings className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Collapsed icon rail */}
      <div
        aria-hidden={isOpen}
        className={[
          "absolute inset-y-0 left-0 w-[56px] h-full flex flex-col items-center transition-opacity duration-150",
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
              alt="farum"
              className="w-[18px] h-[18px] opacity-100 group-hover:opacity-0 transition-opacity duration-150 select-none"
              draggable={false}
            />
            <PanelLeft
              className="w-4 h-4 text-primary group-hover:text-accent absolute opacity-0 group-hover:opacity-100 transition-opacity duration-150"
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

        <div className="mt-auto pb-3 pt-2 flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenSettings("general")}
            aria-label="Настройки"
            title="Настройки (Ctrl+,)"
            className="w-8 h-8 rounded-[var(--radius-md)] flex items-center justify-center text-muted hover:text-accent transition-colors duration-150 cursor-pointer"
          >
            <Settings className="w-4 h-4" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={() => onOpenSettings("prompts")}
            aria-label="Prompts & Persona"
            title="Настройки персоны и промптов"
            className="w-8 h-8 rounded-full border border-hairline hover:border-primary/25 flex items-center justify-center text-[12px] font-medium text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
          >
            P
          </button>
        </div>
      </div>
    </aside>
  );
}
