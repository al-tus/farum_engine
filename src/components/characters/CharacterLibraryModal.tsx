import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  MessageSquarePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { applyMessageMacros } from "../../lib/macros";
import { FADE_CRISP, SPRING_POP } from "../../lib/motion";
import type { Character } from "../../types";
import { CharacterAvatar, TextArea, TextInput } from "../ui";

interface CharacterLibraryModalProps {
  isOpen: boolean;
  initialEditCharacterId?: string | null;
  onClose: () => void;
}

function emptyCharacterDraft(): Character {
  const now = new Date().toISOString();
  return {
    id: "",
    name: "",
    tagline: "",
    description: "",
    personality: "",
    scenario: "",
    firstMessage: "",
    exampleDialogue: "",
    systemPrompt: "",
    postHistoryInstructions: "",
    avatarPath: null,
    tags: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function CharacterLibraryModal({
  isOpen,
  initialEditCharacterId = null,
  onClose,
}: CharacterLibraryModalProps) {
  const { settings } = useSettings();
  const {
    characters,
    createChat,
    saveCharacter,
    removeCharacter,
    importCard,
  } = useChat();

  const [search, setSearch] = useState("");
  const [editingDraft, setEditingDraft] = useState<Character | null>(null);
  const [tagsText, setTagsText] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const charactersRef = useRef(characters);
  charactersRef.current = characters;
  const isDirectEdit = Boolean(initialEditCharacterId);

  useEffect(() => {
    if (!isOpen) {
      setEditingDraft(null);
      setConfirmDeleteId(null);
      setStatusError(null);
      return;
    }

    if (initialEditCharacterId) {
      const target = charactersRef.current.find(
        (ch) => ch.id === initialEditCharacterId
      );
      if (target) {
        setStatusError(null);
        setEditingDraft({ ...target });
        setTagsText(target.tags.join(", "));
      } else {
        setEditingDraft(null);
      }
    } else {
      setEditingDraft(null);
    }
  }, [isOpen, initialEditCharacterId]);

  useEffect(() => {
    if (!isOpen) return;

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (editingDraft && !isDirectEdit) {
          setEditingDraft(null);
        } else {
          onClose();
        }
      }
    };

    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, editingDraft, isDirectEdit, onClose]);

  const filteredCharacters = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return characters;
    return characters.filter(
      (ch) =>
        ch.name.toLowerCase().includes(q) ||
        ch.tagline.toLowerCase().includes(q) ||
        ch.description.toLowerCase().includes(q) ||
        ch.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [characters, search]);

  const openEditor = (character: Character) => {
    setStatusError(null);
    setEditingDraft({ ...character });
    setTagsText(character.tags.join(", "));
  };

  const handleSaveEditor = async () => {
    if (!editingDraft) return;
    if (!editingDraft.name.trim()) {
      setStatusError("Укажите имя персонажа");
      return;
    }

    setIsBusy(true);
    setStatusError(null);
    try {
      const parsedTags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await saveCharacter({
        ...editingDraft,
        name: editingDraft.name.trim(),
        tags: parsedTags,
      });
      if (isDirectEdit) {
        onClose();
      } else {
        setEditingDraft(null);
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setIsBusy(true);
    setStatusError(null);
    try {
      await importCard(file);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    setStatusError(null);
    try {
      await removeCharacter(id);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleStartChat = async (characterId: string) => {
    await createChat(characterId);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="library-modal-title"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          className="fixed inset-0 z-50 bg-[rgba(0,0,0,0.72)] flex items-center justify-center p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.965, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 4 }}
            transition={SPRING_POP}
            className="w-[880px] max-w-[92vw] h-[640px] max-h-[86vh] rounded-[var(--radius-lg)] bg-canvas border border-hairline overflow-hidden flex flex-col"
          >
        {/* Top bar */}
        <header className="px-5 py-3.5 border-b border-hairline bg-recessed flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="library-modal-title"
              className="text-[15px] font-medium text-primary"
            >
              {editingDraft
                ? editingDraft.id
                  ? `Редактирование: ${editingDraft.name}`
                  : "Новый персонаж"
                : "Библиотека персонажей"}
            </h2>
            <p className="text-[12px] text-muted mt-0.5">
              {editingDraft
                ? "Изменения сохраняются в локальной базе SQLite."
                : `Карточек в библиотеке: ${characters.length}`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!editingDraft && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 px-3 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12.5px] font-medium text-primary inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5 text-muted" strokeWidth={1.6} />
                  <span>Импортировать (.png / .json)</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditor(emptyCharacterDraft())}
                  className="h-8 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12.5px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                  <span>Создать вручную</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".png,.json,image/png,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть библиотеку"
              className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.6} />
            </button>
          </div>
        </header>

        {statusError && (
          <div className="px-5 py-2.5 bg-accent-subtle border-b border-accent/30 flex items-center justify-between gap-3 text-[12.5px] text-accent">
            <span>{statusError}</span>
            <button
              type="button"
              onClick={() => setStatusError(null)}
              className="text-accent hover:text-primary cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>
          </div>
        )}

        {editingDraft ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <label className="space-y-1">
                <span className="block text-[11.5px] text-muted">Имя *</span>
                <TextInput
                  value={editingDraft.name}
                  placeholder="Имя персонажа"
                  onChange={(e) =>
                    setEditingDraft({ ...editingDraft, name: e.target.value })
                  }
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11.5px] text-muted">
                  Подзаголовок / роль
                </span>
                <TextInput
                  value={editingDraft.tagline}
                  placeholder="Короткое описание в списке"
                  onChange={(e) =>
                    setEditingDraft({
                      ...editingDraft,
                      tagline: e.target.value,
                    })
                  }
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="block text-[11.5px] text-muted">
                Теги (через запятую)
              </span>
              <TextInput
                value={tagsText}
                placeholder="нуар, архив, sci-fi"
                onChange={(e) => setTagsText(e.target.value)}
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-[11.5px] text-muted">Описание</span>
              <TextArea
                rows={3}
                autoGrow
                maxAutoHeight={180}
                value={editingDraft.description}
                placeholder="Кто этот персонаж, внешность и контекст..."
                onChange={(e) =>
                  setEditingDraft({
                    ...editingDraft,
                    description: e.target.value,
                  })
                }
              />
            </label>

            <div className="grid grid-cols-2 gap-4">
              <label className="space-y-1">
                <span className="block text-[11.5px] text-muted">Характер</span>
                <TextArea
                  rows={3}
                  autoGrow
                  maxAutoHeight={160}
                  value={editingDraft.personality}
                  placeholder="Черты характера и манера речи..."
                  onChange={(e) =>
                    setEditingDraft({
                      ...editingDraft,
                      personality: e.target.value,
                    })
                  }
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11.5px] text-muted">Сценарий</span>
                <TextArea
                  rows={3}
                  autoGrow
                  maxAutoHeight={160}
                  value={editingDraft.scenario}
                  placeholder="Исходная ситуация или место действия..."
                  onChange={(e) =>
                    setEditingDraft({
                      ...editingDraft,
                      scenario: e.target.value,
                    })
                  }
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="block text-[11.5px] text-muted">
                Приветственное сообщение (First Message)
              </span>
              <TextArea
                rows={4}
                autoGrow
                maxAutoHeight={200}
                showTokenHint
                value={editingDraft.firstMessage}
                placeholder="Первая реплика персонажа при создании нового чата..."
                onChange={(e) =>
                  setEditingDraft({
                    ...editingDraft,
                    firstMessage: e.target.value,
                  })
                }
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-[11.5px] text-muted">
                Системный промпт персонажа
              </span>
              <TextArea
                rows={3}
                autoGrow
                maxAutoHeight={200}
                showTokenHint
                className="font-mono text-[12.5px]"
                value={editingDraft.systemPrompt}
                placeholder="Инструкции поведения (поддерживаются {{char}} и {{user}})..."
                onChange={(e) =>
                  setEditingDraft({
                    ...editingDraft,
                    systemPrompt: e.target.value,
                  })
                }
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-[11.5px] text-muted">
                Примеры диалога (Example Dialogue)
              </span>
              <TextArea
                rows={3}
                autoGrow
                maxAutoHeight={200}
                showTokenHint
                className="font-mono text-[12.5px]"
                value={editingDraft.exampleDialogue}
                placeholder="<START>\n{{user}}: ...\n{{char}}: ..."
                onChange={(e) =>
                  setEditingDraft({
                    ...editingDraft,
                    exampleDialogue: e.target.value,
                  })
                }
              />
            </label>
          </div>
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="px-5 py-3 border-b border-hairline shrink-0">
              <label className="relative flex items-center h-8 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus-within:border-accent max-w-sm">
                <Search
                  className="w-3.5 h-3.5 text-muted shrink-0"
                  strokeWidth={1.6}
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Поиск по имени, описанию или тегам…"
                  className="flex-1 min-w-0 bg-transparent pl-2 text-[12.5px] text-primary placeholder:text-muted focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="text-muted hover:text-primary cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                )}
              </label>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {filteredCharacters.length === 0 ? (
                <div className="py-16 text-center text-[13px] text-muted">
                  Персонажи не найдены
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredCharacters.map((ch) => (
                    <div
                      key={ch.id}
                      className="rounded-[var(--radius-md)] bg-recessed border border-hairline p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start gap-3">
                          <CharacterAvatar
                            name={ch.name}
                            avatarPath={ch.avatarPath}
                            size="lg"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[14px] font-medium text-primary truncate">
                              {ch.name}
                            </div>
                            {ch.tagline && (
                              <div className="text-[12px] text-muted truncate mt-0.5">
                                {ch.tagline}
                              </div>
                            )}
                          </div>
                        </div>

                        {ch.description && (
                          <p className="text-[12.5px] leading-[1.5] text-muted line-clamp-2">
                            {applyMessageMacros(
                              ch.description,
                              ch.name,
                              settings.prompts.persona.name
                            )}
                          </p>
                        )}

                        {ch.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {ch.tags.slice(0, 5).map((tag) => (
                              <span
                                key={tag}
                                className="px-2 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[11px] font-medium"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-hairline flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void handleStartChat(ch.id)}
                          className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
                        >
                          <MessageSquarePlus
                            className="w-3.5 h-3.5"
                            strokeWidth={1.6}
                          />
                          <span>Начать чат</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditor(ch)}
                            className="h-7 px-2 rounded-[var(--radius-sm)] border border-hairline bg-elevated hover:bg-elevated/80 text-[12px] text-muted hover:text-primary inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" strokeWidth={1.6} />
                            <span>Редактировать</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDelete(ch.id)}
                            className={[
                              "h-7 px-2 rounded-[var(--radius-sm)] border text-[12px] inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer",
                              confirmDeleteId === ch.id
                                ? "bg-accent border-accent text-primary font-medium"
                                : "border-hairline bg-canvas text-muted hover:text-accent",
                            ].join(" ")}
                          >
                            <Trash2 className="w-3 h-3" strokeWidth={1.6} />
                            {confirmDeleteId === ch.id && (
                              <span>Подтвердить</span>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {editingDraft && (
          <footer className="px-5 py-3 border-t border-hairline bg-recessed flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isDirectEdit) {
                  onClose();
                } else {
                  setEditingDraft(null);
                }
              }}
              className="h-8 px-3 rounded-[var(--radius-sm)] border border-hairline bg-elevated hover:bg-elevated/80 text-[12.5px] text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleSaveEditor()}
              className="h-8 px-4 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12.5px] font-medium text-primary transition-colors duration-150 cursor-pointer disabled:opacity-60"
            >
              Сохранить персонажа
            </button>
          </footer>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
