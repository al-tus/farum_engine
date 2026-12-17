import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ImagePlus,
  MessageSquarePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import {
  invalidateAvatarCache,
  setAvatarCacheEntry,
  useAvatarUrl,
} from "../../hooks/useAvatarUrl";
import { useBackHandler } from "../../lib/backHandler";
import {
  ACCEPT_AVATAR_IMAGE,
  ACCEPT_CHARACTER_CARD,
} from "../../lib/fileAccept";
import { applyMessageMacros } from "../../lib/macros";
import { FADE_CRISP, SPRING_POP } from "../../lib/motion";
import { isTauriRuntime, saveCharacterAvatar } from "../../lib/tauriApi";
import type { Character } from "../../types";
import { MobileCharacterLibrary } from "../mobile/MobileCharacterLibrary";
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
  const isCompact = useCompactLayout();
  const {
    characters,
    activePersonaName,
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
  const [pendingAvatar, setPendingAvatar] = useState<{
    fileName: string;
    bytes: number[];
    previewUrl: string;
  } | null>(null);
  const [originalAvatarPath, setOriginalAvatarPath] = useState<string | null>(
    null
  );
  const [isDraggingAvatar, setIsDraggingAvatar] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const charactersRef = useRef(characters);
  charactersRef.current = characters;
  const isDirectEdit = Boolean(initialEditCharacterId);

  const existingAvatarUrl = useAvatarUrl(editingDraft?.avatarPath);
  const displayedAvatarUrl = pendingAvatar?.previewUrl ?? existingAvatarUrl;

  useEffect(() => {
    if (!isOpen) {
      setEditingDraft(null);
      setConfirmDeleteId(null);
      setStatusError(null);
      setPendingAvatar(null);
      setOriginalAvatarPath(null);
      setIsDraggingAvatar(false);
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
        setPendingAvatar(null);
        setOriginalAvatarPath(target.avatarPath);
        setIsDraggingAvatar(false);
      } else {
        setEditingDraft(null);
        setPendingAvatar(null);
        setOriginalAvatarPath(null);
      }
    } else {
      setEditingDraft(null);
      setPendingAvatar(null);
      setOriginalAvatarPath(null);
      setIsDraggingAvatar(false);
    }
  }, [isOpen, initialEditCharacterId]);

  useEffect(() => {
    if (!isOpen || isCompact) return;

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (editingDraft && !isDirectEdit) {
          setEditingDraft(null);
          setPendingAvatar(null);
          setOriginalAvatarPath(null);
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
    setPendingAvatar(null);
    setOriginalAvatarPath(character.avatarPath);
    setIsDraggingAvatar(false);
  };

  const handleAvatarFile = async (file: File) => {
    const nameLower = file.name.toLowerCase();
    const isSupportedMime = [
      "image/png",
      "image/jpeg",
      "image/webp",
    ].includes(file.type);
    const isSupportedExt =
      nameLower.endsWith(".png") ||
      nameLower.endsWith(".jpg") ||
      nameLower.endsWith(".jpeg") ||
      nameLower.endsWith(".webp");

    if (!isSupportedMime && !isSupportedExt) {
      setStatusError("Поддерживаются только изображения PNG, JPG и WEBP");
      return;
    }

    try {
      const [buffer, previewUrl] = await Promise.all([
        file.arrayBuffer(),
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === "string"
              ? resolve(reader.result)
              : reject(new Error("Не удалось прочитать изображение"));
          reader.onerror = () =>
            reject(new Error("Не удалось прочитать изображение"));
          reader.readAsDataURL(file);
        }),
      ]);

      setStatusError(null);
      setPendingAvatar({
        fileName: file.name,
        bytes: Array.from(new Uint8Array(buffer)),
        previewUrl,
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleAvatarInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      void handleAvatarFile(file);
    }
  };

  const handleAvatarDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingAvatar(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleAvatarFile(file);
    }
  };

  const handleClearAvatar = () => {
    setPendingAvatar(null);
    setEditingDraft((prev) => (prev ? { ...prev, avatarPath: null } : prev));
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
      let nextAvatarPath = editingDraft.avatarPath;
      if (pendingAvatar) {
        if (isTauriRuntime()) {
          nextAvatarPath = await saveCharacterAvatar(
            pendingAvatar.fileName,
            pendingAvatar.bytes,
            editingDraft.id || null,
            originalAvatarPath
          );
          setAvatarCacheEntry(nextAvatarPath, pendingAvatar.previewUrl);
        } else {
          nextAvatarPath = pendingAvatar.previewUrl;
        }
      } else if (originalAvatarPath && !nextAvatarPath) {
        invalidateAvatarCache(originalAvatarPath);
      }

      const parsedTags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await saveCharacter({
        ...editingDraft,
        name: editingDraft.name.trim(),
        avatarPath: nextAvatarPath,
        tags: parsedTags,
      });
      setPendingAvatar(null);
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

  useBackHandler(
    isOpen && !isCompact,
    () => {
      if (editingDraft && !isDirectEdit) {
        setEditingDraft(null);
        setPendingAvatar(null);
        setOriginalAvatarPath(null);
        return true;
      }
      onClose();
      return true;
    },
    60
  );

  const handleStartChat = async (characterId: string) => {
    await createChat(characterId);
    onClose();
  };

  if (isCompact) {
    return (
      <MobileCharacterLibrary
        isOpen={isOpen}
        initialEditCharacterId={initialEditCharacterId}
        onClose={onClose}
      />
    );
  }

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
          className="fixed inset-0 z-50 bg-[rgba(0,0,0,0.72)] flex items-center justify-center p-0 md:p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.965, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 4 }}
            transition={SPRING_POP}
            className="w-full h-full max-w-none max-h-none rounded-none border-0 md:w-[880px] md:max-w-[92vw] md:h-[640px] md:max-h-[86vh] md:rounded-[var(--radius-lg)] md:border md:border-hairline bg-canvas overflow-hidden flex flex-col"
          >
        {/* Top bar */}
        <header className="px-4 sm:px-5 py-3 sm:py-3.5 border-b border-hairline bg-recessed flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 shrink-0">
          <div className="flex items-start justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <h2
                id="library-modal-title"
                className="text-[15px] font-medium text-primary truncate"
              >
                {editingDraft
                  ? editingDraft.id
                    ? `Редактирование: ${editingDraft.name}`
                    : "Новый персонаж"
                  : "Библиотека персонажей"}
              </h2>
              <p className="text-[12px] text-muted mt-0.5 truncate">
                {editingDraft
                  ? "Изменения сохраняются в локальной базе SQLite."
                  : `Карточек в библиотеке: ${characters.length}`}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть библиотеку"
              className="sm:hidden w-8 h-8 -mr-1 -mt-0.5 rounded-[var(--radius-sm)] flex items-center justify-center text-muted active:text-primary active:bg-elevated transition-colors duration-150 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" strokeWidth={1.6} />
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!editingDraft && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 sm:flex-none justify-center h-9 sm:h-8 px-3 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12.5px] font-medium text-primary inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer disabled:opacity-60 min-w-0"
                >
                  <Upload className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.6} />
                  <span className="truncate">
                    <span className="sm:hidden">Импорт</span>
                    <span className="hidden sm:inline">
                      Импортировать (.png / .json)
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditor(emptyCharacterDraft())}
                  className="flex-1 sm:flex-none justify-center h-9 sm:h-8 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12.5px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer min-w-0"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
                  <span className="truncate">Создать вручную</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPT_CHARACTER_CARD}
                  onChange={handleImportFile}
                  className="hidden"
                />
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть библиотеку"
              className="hidden sm:flex w-8 h-8 rounded-[var(--radius-sm)] items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer shrink-0"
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
            <div className="flex flex-col sm:flex-row gap-4 items-start">
              {/* Left: vertical 3/4 avatar uploader / preview */}
              <div className="w-[134px] shrink-0">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept={ACCEPT_AVATAR_IMAGE}
                  onChange={handleAvatarInputChange}
                  className="hidden"
                />

                {displayedAvatarUrl ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingAvatar(true);
                    }}
                    onDragLeave={() => setIsDraggingAvatar(false)}
                    onDrop={handleAvatarDrop}
                    className={[
                      "group relative aspect-[3/4] w-full rounded-lg overflow-hidden border bg-recessed transition-colors duration-150",
                      isDraggingAvatar
                        ? "border-accent"
                        : "border-hairline hover:border-accent/60",
                    ].join(" ")}
                  >
                    <button
                      type="button"
                      data-press="none"
                      onClick={() => avatarInputRef.current?.click()}
                      title="Изменить фото"
                      aria-label="Изменить фото персонажа"
                      className="relative w-full h-full block active:scale-[0.97] transition-transform duration-150 cursor-pointer focus:outline-none"
                    >
                      <img
                        src={displayedAvatarUrl}
                        alt={editingDraft.name || "Аватар персонажа"}
                        draggable={false}
                        className="w-full h-full object-cover select-none"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 bg-black/50 opacity-0 can-hover:group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 flex items-center justify-center"
                      >
                        <Pencil
                          className="w-5 h-5 text-primary"
                          strokeWidth={1.7}
                        />
                      </span>
                      <span
                        aria-hidden="true"
                        className="hidden touch-ui:flex absolute bottom-1.5 right-1.5 w-6 h-6 rounded-md bg-canvas/85 border border-hairline text-primary items-center justify-center pointer-events-none"
                      >
                        <Pencil className="w-3 h-3" strokeWidth={1.7} />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleClearAvatar();
                      }}
                      title="Убрать фото"
                      aria-label="Убрать фото"
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-canvas/85 border border-hairline text-muted hover:text-accent hover:border-accent/50 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 touch-ui:opacity-100 transition-all duration-150 flex items-center justify-center cursor-pointer z-10"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={1.7} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-press="none"
                    onClick={() => avatarInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingAvatar(true);
                    }}
                    onDragLeave={() => setIsDraggingAvatar(false)}
                    onDrop={handleAvatarDrop}
                    className={[
                      "group aspect-[3/4] w-full rounded-lg border border-dashed flex flex-col items-center justify-center p-3 text-center gap-2 active:scale-[0.97] transition-[colors,transform] duration-150 cursor-pointer focus:outline-none focus-visible:border-accent",
                      isDraggingAvatar
                        ? "border-accent bg-accent/10"
                        : "border-hairline hover:border-accent/60 bg-elevated/40",
                    ].join(" ")}
                  >
                    <ImagePlus
                      className="w-7 h-7 text-muted group-hover:text-accent transition-colors duration-150"
                      strokeWidth={1.5}
                    />
                    <div className="space-y-0.5 leading-tight">
                      <div className="text-[12px] font-medium text-primary">
                        Загрузить фото
                      </div>
                      <div className="text-[10.5px] text-muted">
                        PNG, JPG, WEBP
                      </div>
                    </div>
                  </button>
                )}
              </div>

              {/* Right: stacked Name, Tagline, Tags */}
              <div className="flex-1 min-w-0 w-full space-y-3">
                <label className="block space-y-1">
                  <span className="block text-[11.5px] text-muted">Имя *</span>
                  <TextInput
                    value={editingDraft.name}
                    placeholder="Имя персонажа"
                    onChange={(e) =>
                      setEditingDraft({ ...editingDraft, name: e.target.value })
                    }
                  />
                </label>

                <label className="block space-y-1">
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
              </div>
            </div>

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

            <div className="flex-1 overflow-y-auto overflow-x-hidden p-5">
              {filteredCharacters.length === 0 ? (
                <div className="py-16 text-center text-[13px] text-muted">
                  Персонажи не найдены
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredCharacters.map((ch) => (
                    <div
                      key={ch.id}
                      className="min-w-0 overflow-hidden rounded-[var(--radius-md)] bg-recessed border border-hairline p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2.5 min-w-0">
                        <div className="flex items-start gap-3 min-w-0">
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
                          <p className="text-[12.5px] leading-[1.5] text-muted line-clamp-2 [overflow-wrap:anywhere]">
                            {applyMessageMacros(
                              ch.description,
                              ch.name,
                              activePersonaName
                            )}
                          </p>
                        )}

                        {ch.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 min-w-0">
                            {ch.tags.slice(0, 5).map((tag) => (
                              <span
                                key={tag}
                                className="max-w-full truncate px-2 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[11px] font-medium"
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
                setPendingAvatar(null);
                setOriginalAvatarPath(null);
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
