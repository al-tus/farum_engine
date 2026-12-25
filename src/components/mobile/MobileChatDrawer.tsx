import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import {
  AdventureIcon,
  CharacterSettingsIcon,
  ChevronRightIcon,
  CloseIcon,
  DeleteIcon,
  ExportIcon,
  HomeIcon,
  LibraryIcon,
  MoreVerticalIcon,
  NewChatIcon,
  RenameIcon,
  SearchIcon,
  SettingsIcon,
  StoryIcon,
} from "../ui/Icons";
import { FatumLogo } from "../ui";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { getInitials } from "../../lib/format";
import { applyMessageMacros } from "../../lib/macros";
import { FADE_CRISP, SPRING_PANEL } from "../../lib/motion";
import type { ChatMode, ChatSummary } from "../../types";
import type { SettingsSectionId } from "../settings/SettingsSections";
import { MobileBottomSheet } from "./MobileBottomSheet";

interface MobileChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLibrary: () => void;
  onOpenSettings: (initialSection?: SettingsSectionId) => void;
  onOpenPersonaSettings?: () => void;
  onOpenChatSettings?: (
    chatId: string,
    mode: ChatMode,
    characterId: string | null
  ) => void;
}

function formatChatListTime(isoString?: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfTarget = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / 86_400_000);
  if (diffDays === 0) {
    return date.toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  if (diffDays === 1) return "Вчера";
  return date.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}

interface MobileDrawerChatRowProps {
  chat: ChatSummary;
  isSelected: boolean;
  isStreaming: boolean;
  avatarPath?: string | null;
  characterName?: string | null;
  personaName: string;
  onSelect: () => void;
  onOpenMenu: () => void;
}

function MobileDrawerChatRow({
  chat,
  isSelected,
  isStreaming,
  avatarPath,
  characterName,
  personaName,
  onSelect,
  onOpenMenu,
}: MobileDrawerChatRowProps) {
  const avatarUrl = useAvatarUrl(avatarPath);
  const title = chat.title || characterName || "Без названия";
  const rawPreview = chat.lastMessagePreview?.trim() || "";
  const preview = rawPreview
    ? applyMessageMacros(rawPreview, characterName ?? title, personaName)
    : chat.mode === "gm"
      ? "Приключение"
      : chat.mode === "story"
        ? "История"
        : "Начните диалог…";
  const timeLabel = formatChatListTime(chat.updatedAt);

  return (
    <div
      className={[
        "w-full min-w-0 min-h-[68px] pl-3 pr-1 rounded-[18px] border flex items-center gap-2.5 transition-colors",
        isSelected
          ? "border-accent/40 bg-accent-surface"
          : "border-hairline bg-surface",
      ].join(" ")}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex-1 min-w-0 py-2.5 text-left text-primary flex items-center gap-2.5 cursor-pointer"
      >
        <span className="relative shrink-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={title}
              draggable={false}
              className="w-10 h-10 rounded-[12px] object-cover bg-accent-subtle select-none"
            />
          ) : (
            <span
              className={[
                "w-10 h-10 rounded-[12px] text-[13px] font-semibold flex items-center justify-center",
                isSelected
                  ? "bg-accent-subtle text-accent"
                  : "bg-elevated text-secondary",
              ].join(" ")}
            >
              {chat.mode === "gm" ? (
                <AdventureIcon className="w-[18px] h-[18px]" strokeWidth={1.8} />
              ) : chat.mode === "story" ? (
                <StoryIcon className="w-[18px] h-[18px]" strokeWidth={1.8} />
              ) : (
                getInitials(title)
              )}
            </span>
          )}
          {isStreaming && (
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -bottom-0.5 w-2.5 h-2.5 rounded-full bg-accent ring-2 ring-surface animate-pulse"
            />
          )}
        </span>

        <span className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span className="flex items-center justify-between gap-2">
            <span className="text-[15px] leading-[20px] font-semibold text-primary truncate">
              {title}
            </span>
            {timeLabel && (
              <span className="text-[11px] text-secondary shrink-0">
                {timeLabel}
              </span>
            )}
          </span>
          <span className="text-[13px] leading-[17px] text-secondary truncate">
            {preview}
          </span>
        </span>
      </button>

      <button
        type="button"
        aria-label={`Действия с чатом ${title}`}
        onClick={onOpenMenu}
        className="w-11 h-11 shrink-0 flex items-center justify-center text-secondary active:text-primary cursor-pointer"
      >
        <MoreVerticalIcon className="w-[18px] h-[18px]" strokeWidth={1.8} />
      </button>
    </div>
  );
}

/**
 * Mobile touch-first Chat Drawer + Chat List Actions Bottom Sheets
 * (chatDrawer & chatListActions in fatum_new_design.tsx)
 */
export function MobileChatDrawer({
  isOpen,
  onClose,
  onOpenLibrary,
  onOpenSettings,
  onOpenPersonaSettings,
  onOpenChatSettings,
}: MobileChatDrawerProps) {
  const { settings } = useSettings();
  const {
    chats,
    characters,
    activeChatId,
    activePersona,
    defaultPersona,
    streamsByChat,
    resolveChatPersonaName,
    selectChat,
    clearActiveChat,
    renameChat,
    deleteChat,
    exportChat,
  } = useChat();

  const [query, setQuery] = useState("");
  const [contextChat, setContextChat] = useState<ChatSummary | null>(null);
  const [renamingChat, setRenamingChat] = useState<ChatSummary | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDeleteChat, setConfirmDeleteChat] =
    useState<ChatSummary | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!isOpen) {
      setContextChat(null);
      setRenamingChat(null);
      setConfirmDeleteChat(null);
    }
  }, [isOpen]);

  const charactersById = useMemo(
    () => new Map(characters.map((c) => [c.id, c])),
    [characters]
  );

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((c) => {
      const charName = c.characterId
        ? (charactersById.get(c.characterId)?.name ?? "")
        : "";
      return (
        c.title.toLowerCase().includes(q) ||
        charName.toLowerCase().includes(q) ||
        (c.lastMessagePreview ?? "").toLowerCase().includes(q)
      );
    });
  }, [chats, query, charactersById]);

  const footerPersona = activePersona ?? defaultPersona;
  const footerPersonaName = footerPersona?.name?.trim() || "Вы";
  const footerPersonaAvatarUrl = useAvatarUrl(footerPersona?.avatarPath);

  const openRename = (chat: ChatSummary) => {
    setContextChat(null);
    setRenamingChat(chat);
    setRenameDraft(chat.title);
  };

  const commitRename = () => {
    if (renamingChat && renameDraft.trim()) {
      void renameChat(renamingChat.id, renameDraft.trim());
      setToast("Чат переименован");
    }
    setRenamingChat(null);
  };

  const handleRequestDelete = (chat: ChatSummary) => {
    setContextChat(null);
    if (!settings.general.confirmDeleteChat) {
      void deleteChat(chat.id);
      setToast("Чат удалён");
      return;
    }
    setConfirmDeleteChat(chat);
  };

  const handleConfirmDelete = (chatId: string) => {
    setConfirmDeleteChat(null);
    void deleteChat(chatId);
    setToast("Чат удалён");
  };

  const handleGoHome = () => {
    clearActiveChat();
    onClose();
  };

  const drawerRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(
    isOpen && !contextChat && !renamingChat && !confirmDeleteChat,
    drawerRef
  );

  useEffect(() => {
    if (!isOpen || contextChat || renamingChat || confirmDeleteChat) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, contextChat, renamingChat, confirmDeleteChat, onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      <AnimatePresence>
        {isOpen && (
          <div
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Навигация и чаты"
            className="fixed inset-0 z-40 flex"
          >
            {/* Backdrop */}
            <motion.button
              type="button"
              tabIndex={-1}
              aria-label="Закрыть список чатов"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE_CRISP}
              onClick={onClose}
              className="absolute inset-0 bg-backdrop border-0 cursor-default"
            />

            {/* Drawer panel (~85% width, max 340px) */}
            <motion.aside
              aria-label="Список чатов"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={SPRING_PANEL}
              className="relative z-10 w-[min(86vw,340px)] h-full bg-recessed border-r border-hairline flex flex-col overflow-hidden text-primary"
            >
              {/* Drawer top bar */}
              <div className="shrink-0 px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-3 flex items-center justify-between gap-2">
                <FatumLogo
                  variant="regular"
                  className="h-[22px] w-auto text-primary select-none"
                />
                <button
                  type="button"
                  onClick={handleGoHome}
                  aria-label="На главный экран"
                  className="h-11 px-3 rounded-[22px] border border-hairline bg-elevated active:bg-hover text-secondary text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <HomeIcon className="w-[15px] h-[15px]" strokeWidth={1.8} />
                  <span>Главная</span>
                </button>
              </div>

              {/* Search + New Chat + Character Library */}
              <div className="shrink-0 px-3.5 pb-3 flex flex-col gap-2.5">
                <div className="relative flex items-center">
                  <SearchIcon
                    className="w-[17px] h-[17px] text-secondary absolute left-3.5 pointer-events-none"
                    strokeWidth={1.8}
                  />
                  <input
                    type="text"
                    inputMode="search"
                    enterKeyHint="search"
                    aria-label="Поиск чатов"
                    placeholder="Поиск чатов…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="w-full h-11 pl-10 pr-9 rounded-[22px] border border-hairline bg-elevated text-[15px] text-primary placeholder:text-secondary focus:border-accent"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Очистить поиск"
                      onClick={() => setQuery("")}
                      className="touch-hit absolute right-1.5 w-8 h-8 flex items-center justify-center text-secondary active:text-primary cursor-pointer"
                    >
                      <CloseIcon className="w-4 h-4" strokeWidth={1.8} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleGoHome}
                  className="h-12 rounded-[24px] bg-accent active:opacity-90 text-on-accent text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <NewChatIcon className="w-[18px] h-[18px]" strokeWidth={2} />
                  <span>Новый чат</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLibrary();
                  }}
                  className="h-12 px-3.5 rounded-[16px] border border-hairline bg-surface active:bg-hover text-primary text-[15px] font-medium flex items-center gap-3 text-left cursor-pointer"
                >
                  <LibraryIcon
                    className="w-5 h-5 text-accent shrink-0"
                    strokeWidth={1.8}
                  />
                  <span className="flex-1 min-w-0 truncate">
                    Библиотека персонажей
                  </span>
                  <ChevronRightIcon
                    className="w-4 h-4 text-secondary shrink-0"
                    strokeWidth={1.8}
                  />
                </button>
              </div>

              {/* Chat list */}
              <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-3.5 pt-1 pb-4 flex flex-col gap-2">
                <div className="px-1 pt-1 pb-0.5 flex items-center justify-between">
                  <span className="text-[13px] font-medium text-secondary">
                    Чаты
                  </span>
                  <span className="text-[12px] text-secondary tabular-nums">
                    {filteredChats.length}
                  </span>
                </div>

                {toast && (
                  <div
                    role="status"
                    className="px-3 py-2 rounded-[12px] border border-success/35 bg-success-subtle text-success text-[13px] text-center"
                  >
                    {toast}
                  </div>
                )}

                {filteredChats.length === 0 ? (
                  <p className="my-6 text-center text-[14px] text-secondary">
                    {query.trim() ? "Ничего не найдено" : "Пока нет чатов"}
                  </p>
                ) : (
                  filteredChats.map((chat) => {
                    const char = chat.characterId
                      ? charactersById.get(chat.characterId)
                      : undefined;
                    return (
                      <MobileDrawerChatRow
                        key={chat.id}
                        chat={chat}
                        isSelected={chat.id === activeChatId}
                        isStreaming={Boolean(streamsByChat[chat.id])}
                        avatarPath={char?.avatarPath}
                        characterName={char?.name}
                        personaName={resolveChatPersonaName(chat)}
                        onSelect={() => {
                          void selectChat(chat.id);
                          onClose();
                        }}
                        onOpenMenu={() => setContextChat(chat)}
                      />
                    );
                  })
                )}
              </div>

              {/* Bottom footer: Persona + Settings */}
              <div className="shrink-0 px-3.5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] border-t border-hairline flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onOpenPersonaSettings) {
                      onOpenPersonaSettings();
                    } else {
                      onOpenSettings("prompts");
                    }
                  }}
                  className="flex-1 min-w-0 h-12 px-2.5 rounded-[24px] border border-hairline bg-elevated active:bg-hover text-primary flex items-center gap-2.5 text-left cursor-pointer"
                >
                  {footerPersonaAvatarUrl ? (
                    <img
                      src={footerPersonaAvatarUrl}
                      alt={footerPersonaName}
                      draggable={false}
                      className="w-[30px] h-[30px] rounded-full object-cover shrink-0 bg-accent-subtle"
                    />
                  ) : (
                    <span className="w-[30px] h-[30px] rounded-full bg-accent-subtle text-accent text-[13px] font-semibold flex items-center justify-center shrink-0">
                      {footerPersonaName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="text-[14px] leading-[18px] font-medium truncate">
                      {footerPersonaName}
                    </span>
                    <span className="text-[11px] leading-[14px] text-secondary">
                      Персона
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings("general");
                  }}
                  aria-label="Настройки"
                  className="w-12 h-12 shrink-0 rounded-full border border-hairline bg-elevated active:bg-hover text-accent flex items-center justify-center cursor-pointer"
                >
                  <SettingsIcon className="w-[21px] h-[21px]" strokeWidth={1.8} />
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Bottom Sheet: Context actions for a chat in the list */}
      <MobileBottomSheet
        isOpen={Boolean(contextChat)}
        onClose={() => setContextChat(null)}
        ariaLabel="Действия с чатом"
        backPriority={85}
        zIndexClass="z-50"
      >
        {contextChat && (
          <div className="px-2 flex flex-col">
            <div className="px-4 pt-1 pb-2.5 text-[14px] font-medium text-secondary truncate">
              {contextChat.title}
            </div>

            <button
              type="button"
              onClick={() => openRename(contextChat)}
              className="h-[56px] px-4 rounded-[14px] text-primary text-[16px] flex items-center gap-4 active:bg-hover cursor-pointer"
            >
              <RenameIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
              <span>Переименовать</span>
            </button>

            {onOpenChatSettings && (
              <button
                type="button"
                onClick={() => {
                  const target = contextChat;
                  setContextChat(null);
                  onClose();
                  onOpenChatSettings(target.id, target.mode, target.characterId);
                }}
                className="h-[56px] px-4 rounded-[14px] text-primary text-[16px] flex items-center gap-4 active:bg-hover cursor-pointer"
              >
                <CharacterSettingsIcon
                  className="w-[22px] h-[22px]"
                  strokeWidth={1.8}
                />
                <span>
                  {contextChat.mode === "gm"
                    ? "Настройки кампании"
                    : contextChat.mode === "story"
                      ? "Паспорт истории"
                      : "О персонаже и модели"}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const id = contextChat.id;
                setContextChat(null);
                void exportChat(id);
                setToast("Чат экспортирован в .fatum.json");
              }}
              className="h-[56px] px-4 rounded-[14px] text-primary text-[16px] flex items-center gap-4 active:bg-hover cursor-pointer"
            >
              <ExportIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
              <span>Экспорт чата (.fatum.json)</span>
            </button>

            <div className="h-[1px] mx-4 my-2 bg-divider" />

            <button
              type="button"
              onClick={() => handleRequestDelete(contextChat)}
              className="h-[56px] px-4 rounded-[14px] text-danger text-[16px] flex items-center gap-4 active:bg-hover cursor-pointer"
            >
              <DeleteIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
              <span>Удалить чат</span>
            </button>
          </div>
        )}
      </MobileBottomSheet>

      {/* Bottom Sheet: Rename chat */}
      <MobileBottomSheet
        isOpen={Boolean(renamingChat)}
        onClose={() => setRenamingChat(null)}
        ariaLabel="Переименовать чат"
        backPriority={88}
        zIndexClass="z-50"
      >
        <div className="px-5 pt-2 pb-3 flex flex-col gap-3.5">
          <h2 className="text-[18px] font-semibold text-primary">
            Переименовать чат
          </h2>
          <input
            type="text"
            autoFocus
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitRename();
              }
            }}
            className="w-full h-[52px] px-4 rounded-[16px] border border-hairline bg-input text-[16px] text-primary focus:border-accent"
          />
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setRenamingChat(null)}
              className="flex-1 h-[50px] rounded-[25px] border border-hairline bg-transparent active:bg-hover text-primary text-[15px] cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={!renameDraft.trim()}
              onClick={commitRename}
              className="flex-1 h-[50px] rounded-[25px] bg-accent disabled:opacity-45 text-on-accent text-[16px] font-semibold cursor-pointer"
            >
              Сохранить
            </button>
          </div>
        </div>
      </MobileBottomSheet>

      {/* Bottom Sheet: Confirm delete chat */}
      <MobileBottomSheet
        isOpen={Boolean(confirmDeleteChat)}
        onClose={() => setConfirmDeleteChat(null)}
        ariaLabel="Удалить чат"
        backPriority={88}
        zIndexClass="z-50"
      >
        {confirmDeleteChat && (
          <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
            <h2 className="text-[20px] leading-[26px] font-semibold text-primary">
              Удалить чат?
            </h2>
            <p className="text-[15px] leading-[22px] text-secondary">
              Диалог «{confirmDeleteChat.title}» и вся история переписки будут
              удалены без возможности восстановления.
            </p>
            <button
              type="button"
              onClick={() => handleConfirmDelete(confirmDeleteChat.id)}
              className="h-[52px] rounded-[26px] bg-danger active:opacity-90 text-on-accent text-[16px] font-semibold cursor-pointer"
            >
              Удалить чат
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteChat(null)}
              className="h-[52px] text-primary text-[16px] cursor-pointer"
            >
              Отмена
            </button>
          </div>
        )}
      </MobileBottomSheet>
    </>,
    document.body
  );
}