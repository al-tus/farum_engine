import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import { useBackHandler } from "../../lib/backHandler";
import { FADE_CRISP, SPRING_POP } from "../../lib/motion";
import type { Character, ChatSummary } from "../../types";
import {
  AdventureIcon,
  CharacterAvatar,
  CloseIcon,
  LibraryIcon,
  NewChatIcon,
  PinIcon,
  SearchIcon,
  SettingsIcon,
  StoryIcon,
} from "../ui";

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLibrary: () => void;
  onOpenCreateCampaign: () => void;
  onOpenCreateStory: () => void;
  onOpenSettings: () => void;
}

type PaletteItem =
  | { kind: "chat"; id: string; chat: ChatSummary }
  | { kind: "character"; id: string; character: Character }
  | {
      kind: "action";
      id: string;
      label: string;
      description: string;
      keywords: string;
      icon: "new-chat" | "gm" | "story" | "library" | "settings";
      run: () => void;
    };

export function CommandPaletteModal({
  isOpen,
  onClose,
  onOpenLibrary,
  onOpenCreateCampaign,
  onOpenCreateStory,
  onOpenSettings,
}: CommandPaletteModalProps) {
  const { chats, characters, selectChat, createChat } = useChat();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useDialogFocusTrap(isOpen, dialogRef, { initialFocusRef: inputRef });
  useBackHandler(isOpen, onClose, 110);

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setSelectedIndex(0);
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

  const actions = useMemo<PaletteItem[]>(
    () => [
      {
        kind: "action",
        id: "action-new-chat",
        label: "Новый чат",
        description: "Начать пустой диалог",
        keywords: "новый чат создать диалог new chat",
        icon: "new-chat",
        run: () => {
          onClose();
          void createChat();
        },
      },
      {
        kind: "action",
        id: "action-new-gm",
        label: "Новое приключение (GM)",
        description: "Создать GM-кампанию с Кодексом и Архивариусом",
        keywords: "приключение кампания gm мастер кодекс",
        icon: "gm",
        run: () => {
          onClose();
          onOpenCreateCampaign();
        },
      },
      {
        kind: "action",
        id: "action-new-story",
        label: "Новая история",
        description: "Соавторство прозы со Стилевым паспортом",
        keywords: "история проза книга story соавторство",
        icon: "story",
        run: () => {
          onClose();
          onOpenCreateStory();
        },
      },
      {
        kind: "action",
        id: "action-library",
        label: "Библиотека персонажей",
        description: "Открыть каталог и импорт карточек",
        keywords: "библиотека персонажи карточки library",
        icon: "library",
        run: () => {
          onClose();
          onOpenLibrary();
        },
      },
      {
        kind: "action",
        id: "action-settings",
        label: "Настройки",
        description: "Подключения, генерация, озвучка, персоны",
        keywords: "настройки параметры модель api settings",
        icon: "settings",
        run: () => {
          onClose();
          onOpenSettings();
        },
      },
    ],
    [
      createChat,
      onClose,
      onOpenCreateCampaign,
      onOpenCreateStory,
      onOpenLibrary,
      onOpenSettings,
    ]
  );

  const { chatItems, characterItems, actionItems, allItems } = useMemo(() => {
    const q = query.trim().toLowerCase();

    const sortedChats = [...chats].sort((a, b) => {
      const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
      if (pinDiff !== 0) return pinDiff;
      return b.updatedAt.localeCompare(a.updatedAt);
    });

    const filteredChats = sortedChats
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          (c.characterName ?? "").toLowerCase().includes(q) ||
          (c.lastMessagePreview ?? "").toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 8 : 5)
      .map<PaletteItem>((chat) => ({
        kind: "chat",
        id: `chat-${chat.id}`,
        chat,
      }));

    const filteredCharacters = characters
      .filter((ch) => {
        if (!q) return true;
        return (
          ch.name.toLowerCase().includes(q) ||
          ch.tagline.toLowerCase().includes(q) ||
          ch.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .slice(0, q ? 6 : 3)
      .map<PaletteItem>((character) => ({
        kind: "character",
        id: `char-${character.id}`,
        character,
      }));

    const filteredActions = actions.filter((act) => {
      if (!q) return true;
      if (act.kind !== "action") return false;
      return (
        act.label.toLowerCase().includes(q) ||
        act.description.toLowerCase().includes(q) ||
        act.keywords.includes(q)
      );
    });

    return {
      chatItems: filteredChats,
      characterItems: filteredCharacters,
      actionItems: filteredActions,
      allItems: [...filteredChats, ...filteredCharacters, ...filteredActions],
    };
  }, [actions, characters, chats, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, allItems.length]);

  const executeItem = (item: PaletteItem) => {
    if (item.kind === "chat") {
      onClose();
      void selectChat(item.chat.id);
      return;
    }
    if (item.kind === "character") {
      onClose();
      void createChat(item.character.id);
      return;
    }
    item.run();
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (allItems.length === 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % allItems.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex(
          (prev) => (prev - 1 + allItems.length) % allItems.length
        );
      } else if (e.key === "Enter") {
        e.preventDefault();
        const target = allItems[selectedIndex];
        if (target) executeItem(target);
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, allItems, selectedIndex, onClose]);

  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-palette-index="${selectedIndex}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [isOpen, selectedIndex]);

  const indexMap = useMemo(() => {
    const map = new Map<string, number>();
    allItems.forEach((item, idx) => map.set(item.id, idx));
    return map;
  }, [allItems]);

  const renderActionIcon = (
    icon: Extract<PaletteItem, { kind: "action" }>["icon"]
  ) => {
    switch (icon) {
      case "new-chat":
        return <NewChatIcon className="w-4 h-4" strokeWidth={1.7} />;
      case "gm":
        return <AdventureIcon className="w-4 h-4" strokeWidth={1.7} />;
      case "story":
        return <StoryIcon className="w-4 h-4" strokeWidth={1.7} />;
      case "library":
        return <LibraryIcon className="w-4 h-4" strokeWidth={1.7} />;
      case "settings":
        return <SettingsIcon className="w-4 h-4" strokeWidth={1.7} />;
    }
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="command-palette-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Быстрый поиск и команды"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          onClick={onClose}
          className="fixed inset-0 z-[90] bg-black/75 flex items-start justify-center pt-[12vh] px-4"
        >
          <motion.div
            key="command-palette-card"
            ref={dialogRef}
            tabIndex={-1}
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={SPRING_POP}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[580px] rounded-[14px] bg-surface border border-hairline shadow-[var(--shadow-modal)] overflow-hidden flex flex-col max-h-[70vh]"
          >
            {/* Search input */}
            <div className="h-[52px] px-4 border-b border-hairline flex items-center gap-3 shrink-0 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-[var(--accent)]">
              <SearchIcon
                className="w-4 h-4 text-secondary shrink-0"
                strokeWidth={1.7}
              />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded={isOpen}
                aria-controls="command-palette-listbox"
                aria-activedescendant={
                  allItems[selectedIndex]
                    ? `command-palette-opt-${allItems[selectedIndex].id}`
                    : undefined
                }
                aria-label="Поиск по командам, сессиям и персонажам"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Найти персонажа, кампанию, чат или начать сессию…"
                className="flex-1 min-w-0 bg-transparent text-[14px] text-primary placeholder:text-secondary focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Очистить"
                  className="w-6 h-6 rounded-md flex items-center justify-center text-secondary hover:text-primary hover:bg-hover transition-colors cursor-pointer"
                >
                  <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
                </button>
              )}
              <span className="px-1.5 py-0.5 rounded-[5px] bg-chip border border-hairline text-[11px] font-mono text-secondary shrink-0">
                Esc
              </span>
            </div>

            {/* Results */}
            <div
              ref={listRef}
              id="command-palette-listbox"
              role="listbox"
              aria-label="Результаты поиска"
              className="flex-1 min-h-0 overflow-y-auto p-2 space-y-3"
            >
              {allItems.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-secondary">
                  Ничего не найдено по запросу «{query}»
                </div>
              ) : (
                <>
                  {chatItems.length > 0 && (
                    <section className="space-y-0.5">
                      <div className="px-2.5 py-1 text-[11px] font-medium text-secondary">
                        Сессии
                      </div>
                      {chatItems.map((item) => {
                        if (item.kind !== "chat") return null;
                        const idx = indexMap.get(item.id) ?? -1;
                        const isSelected = idx === selectedIndex;
                        const { chat } = item;
                        const isGm = chat.mode === "gm";
                        const isStory = chat.mode === "story";
                        const displayName =
                          isGm || isStory
                            ? chat.title
                            : chat.characterName || chat.title;
                        const badge = isGm
                          ? "GM"
                          : isStory
                            ? "История"
                            : "Персонаж";

                        return (
                          <button
                            key={item.id}
                            id={`command-palette-opt-${item.id}`}
                            role="option"
                            aria-selected={isSelected}
                            type="button"
                            data-press="none"
                            data-palette-index={idx}
                            onMouseEnter={() => setSelectedIndex(idx)}
                            onClick={() => executeItem(item)}
                            className={[
                              "w-full px-2.5 py-2 rounded-[9px] border flex items-center gap-2.5 text-left transition-colors cursor-pointer",
                              isSelected
                                ? "bg-accent-surface border-accent/35 text-primary"
                                : "border-transparent hover:bg-hover text-primary/90",
                            ].join(" ")}
                          >
                            {isGm ? (
                              <span className="w-7 h-7 rounded-[7px] bg-chip border border-hairline flex items-center justify-center text-accent shrink-0">
                                <AdventureIcon
                                  className="w-3.5 h-3.5"
                                  strokeWidth={1.7}
                                />
                              </span>
                            ) : isStory ? (
                              <span className="w-7 h-7 rounded-[7px] bg-chip border border-hairline flex items-center justify-center text-accent shrink-0">
                                <StoryIcon
                                  className="w-3.5 h-3.5"
                                  strokeWidth={1.7}
                                />
                              </span>
                            ) : (
                              <CharacterAvatar
                                name={displayName}
                                avatarPath={chat.characterAvatarPath}
                                size="sm"
                                active={isSelected}
                              />
                            )}

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[13px] font-medium truncate">
                                  {displayName}
                                </span>
                                {chat.isPinned && (
                                  <PinIcon
                                    className="w-3 h-3 text-accent/80 shrink-0"
                                    strokeWidth={1.8}
                                  />
                                )}
                              </div>
                              {chat.lastMessagePreview && (
                                <div className="text-[11.5px] text-secondary truncate mt-0.5">
                                  {chat.lastMessagePreview}
                                </div>
                              )}
                            </div>

                            <span
                              className={[
                                "px-2 py-0.5 rounded-[5px] text-[10.5px] font-medium shrink-0",
                                isSelected
                                  ? "bg-accent/20 text-accent"
                                  : "bg-chip text-secondary",
                              ].join(" ")}
                            >
                              {badge}
                            </span>
                          </button>
                        );
                      })}
                    </section>
                  )}

                  {characterItems.length > 0 && (
                    <section className="space-y-0.5">
                      <div className="px-2.5 py-1 text-[11px] font-medium text-secondary">
                        Персонажи — начать новый диалог
                      </div>
                      {characterItems.map((item) => {
                        if (item.kind !== "character") return null;
                        const idx = indexMap.get(item.id) ?? -1;
                        const isSelected = idx === selectedIndex;
                        const { character } = item;

                        return (
                          <button
                            key={item.id}
                            id={`command-palette-opt-${item.id}`}
                            role="option"
                            aria-selected={isSelected}
                            type="button"
                            data-press="none"
                            data-palette-index={idx}
                            onMouseEnter={() => setSelectedIndex(idx)}
                            onClick={() => executeItem(item)}
                            className={[
                              "w-full px-2.5 py-2 rounded-[9px] border flex items-center gap-2.5 text-left transition-colors cursor-pointer",
                              isSelected
                                ? "bg-accent-surface border-accent/35 text-primary"
                                : "border-transparent hover:bg-hover text-primary/90",
                            ].join(" ")}
                          >
                            <CharacterAvatar
                              name={character.name}
                              avatarPath={character.avatarPath}
                              size="sm"
                              active={isSelected}
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-[13px] font-medium truncate">
                                {character.name}
                              </div>
                              {character.tagline && (
                                <div className="text-[11.5px] text-secondary truncate mt-0.5">
                                  {character.tagline}
                                </div>
                              )}
                            </div>
                            <span className="text-[11px] text-secondary shrink-0">
                              Новый чат
                            </span>
                          </button>
                        );
                      })}
                    </section>
                  )}

                  {actionItems.length > 0 && (
                    <section className="space-y-0.5">
                      <div className="px-2.5 py-1 text-[11px] font-medium text-secondary">
                        Действия
                      </div>
                      {actionItems.map((item) => {
                        if (item.kind !== "action") return null;
                        const idx = indexMap.get(item.id) ?? -1;
                        const isSelected = idx === selectedIndex;

                        return (
                          <button
                            key={item.id}
                            id={`command-palette-opt-${item.id}`}
                            role="option"
                            aria-selected={isSelected}
                            type="button"
                            data-press="none"
                            data-palette-index={idx}
                            onMouseEnter={() => setSelectedIndex(idx)}
                            onClick={() => executeItem(item)}
                            className={[
                              "w-full px-2.5 py-2 rounded-[9px] border flex items-center gap-2.5 text-left transition-colors cursor-pointer",
                              isSelected
                                ? "bg-accent-surface border-accent/35 text-primary"
                                : "border-transparent hover:bg-hover text-primary/90",
                            ].join(" ")}
                          >
                            <span
                              className={[
                                "w-7 h-7 rounded-[7px] flex items-center justify-center shrink-0",
                                isSelected
                                  ? "bg-accent/15 text-accent"
                                  : "bg-chip text-secondary",
                              ].join(" ")}
                            >
                              {renderActionIcon(item.icon)}
                            </span>
                            <div className="flex-1 min-w-0">
                              <div className="text-[13px] font-medium truncate">
                                {item.label}
                              </div>
                              <div className="text-[11.5px] text-secondary truncate">
                                {item.description}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </section>
                  )}
                </>
              )}
            </div>

            {/* Footer hints */}
            <div className="h-9 px-4 border-t border-hairline bg-recessed/60 flex items-center justify-between text-[11px] text-secondary shrink-0">
              <div className="flex items-center gap-3">
                <span>↑↓ навигация</span>
                <span>Enter — открыть</span>
              </div>
              <span className="font-mono">Ctrl+K</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
