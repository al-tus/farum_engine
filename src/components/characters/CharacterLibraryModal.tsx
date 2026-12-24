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
  CloseIcon,
  DeleteIcon,
  EditIcon,
  ImagePlusIcon,
  ImportIcon,
  NewChatIcon,
  PlusIcon,
  SearchIcon,
} from "../ui/Icons";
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
import { SegmentedControl } from "../ui";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";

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

function CharacterPortraitThumb({
  name,
  avatarPath,
}: {
  name: string;
  avatarPath: string | null;
}) {
  const url = useAvatarUrl(avatarPath);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "?";

  if (url) {
    return (
      <img
        src={url}
        alt={name}
        draggable={false}
        className="w-[92px] h-[132px] rounded-[8px] object-cover border border-hairline shrink-0 select-none bg-[var(--inspector-chip-bg)]"
      />
    );
  }

  return (
    <div className="w-[92px] h-[132px] rounded-[8px] bg-[var(--inspector-chip-bg)] border border-hairline flex items-center justify-center text-[20px] font-semibold text-secondary shrink-0 select-none">
      {initials}
    </div>
  );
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
  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [editorTab, setEditorTab] = useState<"profile" | "prompt">("profile");
  const [editingDraft, setEditingDraft] = useState<Character | null>(null);
  const [originalDraft, setOriginalDraft] = useState<Character | null>(null);
  const [tagsText, setTagsText] = useState("");
  const [originalTagsText, setOriginalTagsText] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pendingDiscardAction, setPendingDiscardAction] = useState<
    "editor" | "modal" | null
  >(null);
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

  const dialogRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const deleteResetTimerRef = useRef<number | null>(null);
  const charactersRef = useRef(characters);
  charactersRef.current = characters;
  const isDirectEdit = Boolean(initialEditCharacterId);

  const isDirty = useMemo(() => {
    if (!editingDraft || !originalDraft) return false;
    if (pendingAvatar) return true;
    if (tagsText !== originalTagsText) return true;
    return (
      editingDraft.name !== originalDraft.name ||
      editingDraft.tagline !== originalDraft.tagline ||
      editingDraft.description !== originalDraft.description ||
      editingDraft.personality !== originalDraft.personality ||
      editingDraft.scenario !== originalDraft.scenario ||
      editingDraft.firstMessage !== originalDraft.firstMessage ||
      editingDraft.exampleDialogue !== originalDraft.exampleDialogue ||
      editingDraft.systemPrompt !== originalDraft.systemPrompt ||
      editingDraft.postHistoryInstructions !==
        originalDraft.postHistoryInstructions ||
      editingDraft.avatarPath !== originalDraft.avatarPath
    );
  }, [editingDraft, originalDraft, tagsText, originalTagsText, pendingAvatar]);

  const clearDeleteResetTimer = () => {
    if (deleteResetTimerRef.current !== null) {
      window.clearTimeout(deleteResetTimerRef.current);
      deleteResetTimerRef.current = null;
    }
  };

  useDialogFocusTrap(isOpen && !isCompact, dialogRef);

  const existingAvatarUrl = useAvatarUrl(editingDraft?.avatarPath);
  const displayedAvatarUrl = pendingAvatar?.previewUrl ?? existingAvatarUrl;

  useEffect(() => {
    if (!isOpen) {
      clearDeleteResetTimer();
      setEditingDraft(null);
      setOriginalDraft(null);
      setEditorTab("profile");
      setSelectedTag("all");
      setTagsText("");
      setOriginalTagsText("");
      setConfirmDeleteId(null);
      setPendingDiscardAction(null);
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
        const joinedTags = target.tags.join(", ");
        setStatusError(null);
        setPendingDiscardAction(null);
        setEditingDraft({ ...target });
        setOriginalDraft({ ...target });
        setEditorTab("profile");
        setTagsText(joinedTags);
        setOriginalTagsText(joinedTags);
        setPendingAvatar(null);
        setOriginalAvatarPath(target.avatarPath);
        setIsDraggingAvatar(false);
      } else {
        setEditingDraft(null);
        setOriginalDraft(null);
        setPendingAvatar(null);
        setOriginalAvatarPath(null);
      }
    } else {
      setEditingDraft(null);
      setOriginalDraft(null);
      setPendingDiscardAction(null);
      setPendingAvatar(null);
      setOriginalAvatarPath(null);
      setIsDraggingAvatar(false);
    }
  }, [isOpen, initialEditCharacterId]);

  useEffect(() => {
    return () => {
      clearDeleteResetTimer();
    };
  }, []);

  const exitEditorNow = () => {
    setPendingDiscardAction(null);
    setPendingAvatar(null);
    setOriginalAvatarPath(null);
    setEditingDraft(null);
    setOriginalDraft(null);
    setTagsText("");
    setOriginalTagsText("");
    setIsDraggingAvatar(false);
  };

  const requestLeaveEditor = (target: "editor" | "modal") => {
    if (isBusy) return;
    if (editingDraft && isDirty) {
      setPendingDiscardAction(target);
      return;
    }
    if (target === "modal" || isDirectEdit) {
      setPendingDiscardAction(null);
      onClose();
    } else {
      exitEditorNow();
    }
  };

  const confirmDiscard = () => {
    const action = pendingDiscardAction;
    setPendingDiscardAction(null);
    if (action === "modal" || isDirectEdit) {
      onClose();
    } else {
      exitEditorNow();
    }
  };

  useEffect(() => {
    if (!isOpen || isCompact) return;

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (pendingDiscardAction) {
          setPendingDiscardAction(null);
          return;
        }
        if (confirmDeleteId) {
          clearDeleteResetTimer();
          setConfirmDeleteId(null);
          return;
        }
        if (editingDraft && !isDirectEdit) {
          requestLeaveEditor("editor");
        } else {
          requestLeaveEditor("modal");
        }
      }
    };

    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [
    isOpen,
    isCompact,
    editingDraft,
    isDirectEdit,
    isDirty,
    isBusy,
    pendingDiscardAction,
    confirmDeleteId,
    onClose,
  ]);

  const topTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ch of characters) {
      for (const raw of ch.tags) {
        const tag = raw.trim();
        if (!tag) continue;
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"))
      .slice(0, 4)
      .map(([tag]) => tag);
  }, [characters]);

  const filteredCharacters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return characters.filter((ch) => {
      if (
        selectedTag !== "all" &&
        !ch.tags.some((t) => t.trim().toLowerCase() === selectedTag.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        ch.name.toLowerCase().includes(q) ||
        ch.tagline.toLowerCase().includes(q) ||
        ch.description.toLowerCase().includes(q) ||
        ch.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [characters, search, selectedTag]);

  const totalCardTokens = useMemo(() => {
    if (!editingDraft) return 0;
    const text = [
      editingDraft.name,
      editingDraft.tagline,
      editingDraft.description,
      editingDraft.personality,
      editingDraft.scenario,
      editingDraft.firstMessage,
      editingDraft.systemPrompt,
      editingDraft.exampleDialogue,
      editingDraft.postHistoryInstructions,
    ].join(" ");
    const trimmed = text.trim();
    return trimmed ? Math.ceil(trimmed.length / 4) : 0;
  }, [editingDraft]);

  const openEditor = (character: Character) => {
    const joinedTags = character.tags.join(", ");
    setStatusError(null);
    setPendingDiscardAction(null);
    setEditorTab("profile");
    setEditingDraft({ ...character });
    setOriginalDraft({ ...character });
    setTagsText(joinedTags);
    setOriginalTagsText(joinedTags);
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
      setPendingDiscardAction(null);
      if (isDirectEdit) {
        onClose();
      } else {
        exitEditorNow();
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

  const cancelDeleteConfirm = () => {
    clearDeleteResetTimer();
    setConfirmDeleteId(null);
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      clearDeleteResetTimer();
      setConfirmDeleteId(id);
      deleteResetTimerRef.current = window.setTimeout(() => {
        setConfirmDeleteId((current) => (current === id ? null : current));
        deleteResetTimerRef.current = null;
      }, 4500);
      return;
    }
    clearDeleteResetTimer();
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
      if (pendingDiscardAction) {
        setPendingDiscardAction(null);
        return true;
      }
      if (editingDraft && !isDirectEdit) {
        requestLeaveEditor("editor");
        return true;
      }
      requestLeaveEditor("modal");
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
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) requestLeaveEditor("modal");
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="library-modal-title"
            tabIndex={-1}
            onMouseDown={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.965, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 4 }}
            transition={SPRING_POP}
            className={[
              "rounded-[14px] bg-canvas border border-[var(--inspector-border)] shadow-[var(--shadow-modal)] overflow-hidden flex flex-col focus:outline-none",
              editingDraft
                ? "w-[720px] max-w-[92vw] max-h-[88vh]"
                : "w-[960px] max-w-[94vw] h-[740px] max-h-[88vh]",
            ].join(" ")}
          >
            {/* Header */}
            <header className="px-[22px] py-[18px] border-b border-[var(--inspector-divider)] flex items-center justify-between gap-3.5 shrink-0">
              <div className="min-w-0">
                <h2
                  id="library-modal-title"
                  className="text-[16px] font-semibold text-primary leading-tight truncate"
                >
                  {editingDraft
                    ? editingDraft.id
                      ? `Редактирование: ${editingDraft.name || "Персонаж"}`
                      : "Новый персонаж"
                    : "Библиотека персонажей"}
                </h2>
                <p className="text-[12px] text-secondary mt-0.5 truncate">
                  {editingDraft
                    ? "Изменения сохраняются в локальной базе SQLite"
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
                      className="h-8 px-3 rounded-[8px] bg-[var(--seg-track-bg)] border border-hairline hover:border-accent/40 text-[12px] text-[var(--inspector-ink-secondary)] hover:text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-55 whitespace-nowrap"
                    >
                      <ImportIcon className="w-[14px] h-[14px]" strokeWidth={1.6} />
                      <span>Импорт (.png / .json)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditor(emptyCharacterDraft())}
                      className="h-8 px-3.5 rounded-[8px] bg-accent hover:bg-accent-hover text-on-accent text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <PlusIcon className="w-[14px] h-[14px]" strokeWidth={2} />
                      <span>Создать</span>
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
                  onClick={() => requestLeaveEditor("modal")}
                  aria-label="Закрыть библиотеку"
                  className="w-7 h-7 rounded-[7px] flex items-center justify-center text-secondary hover:text-primary hover:bg-[var(--inspector-chip-bg)] transition-colors cursor-pointer shrink-0"
                >
                  <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
                </button>
              </div>
            </header>

            {pendingDiscardAction && (
              <div
                role="alert"
                className="px-[22px] py-2.5 bg-surface border-b border-warning/35 flex items-center justify-between gap-3 text-[12px] shrink-0"
              >
                <span className="text-primary min-w-0">
                  Есть несохранённые изменения. Закрыть без сохранения?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPendingDiscardAction(null)}
                    className="h-7 px-2.5 rounded-[6px] border border-hairline bg-[var(--inspector-chip-bg)] text-secondary hover:text-primary text-[11.5px] font-medium transition-colors cursor-pointer"
                  >
                    Продолжить
                  </button>
                  <button
                    type="button"
                    onClick={confirmDiscard}
                    className="h-7 px-2.5 rounded-[6px] border border-danger/35 bg-danger-subtle text-danger hover:bg-danger/25 text-[11.5px] font-medium transition-colors cursor-pointer"
                  >
                    Не сохранять
                  </button>
                </div>
              </div>
            )}

            {statusError && (
              <div
                role="alert"
                className="px-[22px] py-2.5 bg-danger-subtle border-b border-danger/35 flex items-center justify-between gap-3 text-[12px] text-danger shrink-0"
              >
                <span className="min-w-0 break-words">{statusError}</span>
                <button
                  type="button"
                  aria-label="Скрыть ошибку"
                  onClick={() => setStatusError(null)}
                  className="text-danger hover:text-primary cursor-pointer shrink-0"
                >
                  <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
              </div>
            )}

            {editingDraft ? (
              <div className="flex-1 min-h-0 overflow-y-auto px-[22px] pt-[18px] pb-5 flex flex-col gap-[15px]">
                {/* 2-Tab Pill Switcher */}
                <div className="flex items-center justify-between gap-3 shrink-0">
                  <SegmentedControl<"profile" | "prompt">
                    ariaLabel="Разделы редактора персонажа"
                    accentActive
                    value={editorTab}
                    options={[
                      { value: "profile", label: "Профиль и сценарий" },
                      { value: "prompt", label: "Промпт и примеры" },
                    ]}
                    onChange={setEditorTab}
                  />
                  <span className="px-2 py-0.5 rounded-[5px] bg-[var(--inspector-chip-bg)] border border-hairline font-mono text-[10.5px] text-secondary shrink-0">
                    Формат PNG / JSON
                  </span>
                </div>

                {editorTab === "profile" ? (
                  <>
                    {/* Portrait Upload + Identity Fields */}
                    <div className="flex gap-4 items-stretch shrink-0">
                      <div className="w-[124px] h-[166px] shrink-0">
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
                              "group relative w-full h-full rounded-[10px] overflow-hidden border bg-[var(--inspector-card-bg)] transition-colors",
                              isDraggingAvatar
                                ? "border-accent"
                                : "border-hairline hover:border-accent/55",
                            ].join(" ")}
                          >
                            <button
                              type="button"
                              data-press="none"
                              onClick={() => avatarInputRef.current?.click()}
                              title="Изменить фото"
                              aria-label="Изменить фото персонажа"
                              className="relative w-full h-full block cursor-pointer focus:outline-none"
                            >
                              <img
                                src={displayedAvatarUrl}
                                alt={editingDraft.name || "Аватар персонажа"}
                                draggable={false}
                                className="w-full h-full object-cover select-none"
                              />
                              <span
                                aria-hidden="true"
                                className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex items-center justify-center"
                              >
                                <EditIcon
                                  className="w-5 h-5 text-white"
                                  strokeWidth={1.7}
                                />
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
                              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-[6px] bg-canvas/90 border border-hairline text-secondary hover:text-danger hover:border-danger/45 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all flex items-center justify-center cursor-pointer z-10"
                            >
                              <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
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
                              "group w-full h-full rounded-[10px] border border-dashed flex flex-col items-center justify-center p-2.5 text-center gap-1.5 transition-colors cursor-pointer focus:outline-none",
                              isDraggingAvatar
                                ? "border-accent bg-accent-surface"
                                : "border-[var(--control-border-off-hover)] hover:border-accent/55 bg-[var(--inspector-card-bg)]",
                            ].join(" ")}
                          >
                            <ImagePlusIcon
                              className="w-5 h-5 text-secondary group-hover:text-accent transition-colors"
                              strokeWidth={1.5}
                            />
                            <span className="text-[12px] font-medium text-primary leading-tight">
                              Загрузить фото
                            </span>
                            <span className="text-[10px] text-secondary">
                              PNG, JPG, WEBP
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
                        <label className="flex flex-col gap-[5px]">
                          <span className="text-[11.5px] text-secondary">
                            Имя <span className="text-accent">*</span>
                          </span>
                          <input
                            type="text"
                            value={editingDraft.name}
                            placeholder="Имя персонажа"
                            onChange={(e) =>
                              setEditingDraft({
                                ...editingDraft,
                                name: e.target.value,
                              })
                            }
                            className="h-[34px] px-3 rounded-[8px] bg-[var(--inspector-input-bg)] border border-accent/35 focus:border-accent text-[13px] text-primary placeholder:text-secondary focus:outline-none transition-colors"
                          />
                        </label>

                        <label className="flex flex-col gap-[5px]">
                          <span className="text-[11.5px] text-secondary">
                            Подзаголовок / роль
                          </span>
                          <input
                            type="text"
                            value={editingDraft.tagline}
                            placeholder="Короткое описание в списке"
                            onChange={(e) =>
                              setEditingDraft({
                                ...editingDraft,
                                tagline: e.target.value,
                              })
                            }
                            className="h-[34px] px-3 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 text-[13px] text-primary placeholder:text-secondary focus:outline-none transition-colors"
                          />
                        </label>

                        <label className="flex flex-col gap-[5px]">
                          <span className="text-[11.5px] text-secondary">
                            Теги (через запятую)
                          </span>
                          <input
                            type="text"
                            value={tagsText}
                            placeholder="нуар, архив, sci-fi"
                            onChange={(e) => setTagsText(e.target.value)}
                            className="h-[34px] px-3 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 text-[13px] text-primary placeholder:text-secondary focus:outline-none transition-colors"
                          />
                        </label>
                      </div>
                    </div>

                    <label className="flex flex-col gap-[5px]">
                      <span className="text-[11.5px] text-secondary">Описание</span>
                      <textarea
                        rows={3}
                        value={editingDraft.description}
                        placeholder="Кто этот персонаж, внешность и контекст…"
                        onChange={(e) =>
                          setEditingDraft({
                            ...editingDraft,
                            description: e.target.value,
                          })
                        }
                        className="w-full min-h-[74px] px-3 py-2.5 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 text-[13px] leading-[1.5] text-primary placeholder:text-secondary focus:outline-none resize-y transition-colors"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-[5px]">
                        <span className="text-[11.5px] text-secondary">Характер</span>
                        <textarea
                          rows={3}
                          value={editingDraft.personality}
                          placeholder="Черты характера и манера речи…"
                          onChange={(e) =>
                            setEditingDraft({
                              ...editingDraft,
                              personality: e.target.value,
                            })
                          }
                          className="w-full min-h-[72px] px-3 py-2.5 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 text-[13px] leading-[1.5] text-primary placeholder:text-secondary focus:outline-none resize-y transition-colors"
                        />
                      </label>

                      <label className="flex flex-col gap-[5px]">
                        <span className="text-[11.5px] text-secondary">Сценарий</span>
                        <textarea
                          rows={3}
                          value={editingDraft.scenario}
                          placeholder="Исходная ситуация или место действия…"
                          onChange={(e) =>
                            setEditingDraft({
                              ...editingDraft,
                              scenario: e.target.value,
                            })
                          }
                          className="w-full min-h-[72px] px-3 py-2.5 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 text-[13px] leading-[1.5] text-primary placeholder:text-secondary focus:outline-none resize-y transition-colors"
                        />
                      </label>
                    </div>

                    <label className="flex flex-col gap-[5px]">
                      <span className="text-[11.5px] text-secondary">
                        Приветственное сообщение
                      </span>
                      <textarea
                        rows={3}
                        value={editingDraft.firstMessage}
                        placeholder="Первая реплика персонажа при создании нового чата…"
                        onChange={(e) =>
                          setEditingDraft({
                            ...editingDraft,
                            firstMessage: e.target.value,
                          })
                        }
                        className="w-full min-h-[76px] px-3 py-2.5 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 text-[13px] leading-[1.5] text-primary placeholder:text-secondary focus:outline-none resize-y transition-colors"
                      />
                      <span className="text-[11px] text-secondary">
                        {"{{char}}"} подставится как имя персонажа, {"{{user}}"} — как имя вашей персоны.
                      </span>
                    </label>
                  </>
                ) : (
                  <div className="flex flex-col gap-3.5">
                    <label className="flex flex-col gap-[5px]">
                      <span className="text-[11.5px] text-secondary">
                        Системный промпт персонажа
                      </span>
                      <textarea
                        rows={5}
                        value={editingDraft.systemPrompt}
                        placeholder="Инструкции поведения (поддерживаются {{char}} и {{user}})…"
                        onChange={(e) =>
                          setEditingDraft({
                            ...editingDraft,
                            systemPrompt: e.target.value,
                          })
                        }
                        className="w-full min-h-[120px] px-3 py-2.5 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 font-mono text-[12.5px] leading-[1.55] text-primary placeholder:text-secondary focus:outline-none resize-y transition-colors"
                      />
                      <span className="text-[11px] text-secondary">
                        Поддерживаются подстановки {"{{char}}"} (персонаж) и {"{{user}}"} (ваша персона).
                      </span>
                    </label>

                    <label className="flex flex-col gap-[5px]">
                      <span className="text-[11.5px] text-secondary">
                        Примеры диалога
                      </span>
                      <textarea
                        rows={5}
                        value={editingDraft.exampleDialogue}
                        placeholder={"<START>\n{{user}}: ...\n{{char}}: ..."}
                        onChange={(e) =>
                          setEditingDraft({
                            ...editingDraft,
                            exampleDialogue: e.target.value,
                          })
                        }
                        className="w-full min-h-[120px] px-3 py-2.5 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 font-mono text-[12.5px] leading-[1.55] text-primary placeholder:text-secondary focus:outline-none resize-y transition-colors"
                      />
                      <span className="text-[11px] text-secondary">
                        Показывают модели тон и стиль речи. Разделяйте примеры строкой <code className="font-mono text-primary">&lt;START&gt;</code>; доступны {"{{char}}"} и {"{{user}}"}.
                      </span>
                    </label>

                    <label className="flex flex-col gap-[5px]">
                      <span className="text-[11.5px] text-secondary">
                        Инструкции в конце истории (опционально)
                      </span>
                      <textarea
                        rows={3}
                        value={editingDraft.postHistoryInstructions}
                        placeholder="Финальные указания, которые добавляются в конец истории перед генерацией…"
                        onChange={(e) =>
                          setEditingDraft({
                            ...editingDraft,
                            postHistoryInstructions: e.target.value,
                          })
                        }
                        className="w-full min-h-[84px] px-3 py-2.5 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 font-mono text-[12.5px] leading-[1.55] text-primary placeholder:text-secondary focus:outline-none resize-y transition-colors"
                      />
                      <span className="text-[11px] text-secondary">
                        Добавляются прямо перед ответом модели; поддерживаются {"{{char}}"} и {"{{user}}"}.
                      </span>
                    </label>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {/* Search + Tag Filters Bar */}
                <div className="px-[22px] py-3.5 border-b border-[var(--inspector-divider)] flex items-center gap-3 shrink-0">
                  <label className="flex-1 min-w-0 h-9 px-3 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus-within:border-accent/55 flex items-center gap-[9px] transition-colors">
                    <SearchIcon
                      className="w-[15px] h-[15px] text-secondary shrink-0"
                      strokeWidth={1.6}
                    />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Поиск по имени, описанию или тегам…"
                      className="flex-1 min-w-0 bg-transparent text-[13px] text-primary placeholder:text-secondary focus:outline-none"
                    />
                    {search && (
                      <button
                        type="button"
                        aria-label="Очистить поиск"
                        onClick={() => setSearch("")}
                        className="text-secondary hover:text-primary cursor-pointer shrink-0"
                      >
                        <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                    )}
                  </label>

                  {topTags.length > 0 && (
                    <SegmentedControl<string>
                      ariaLabel="Фильтр по тегу"
                      value={selectedTag}
                      options={[
                        { value: "all", label: "Все" },
                        ...topTags.map((tag) => ({
                          value: tag,
                          label: tag,
                        })),
                      ]}
                      onChange={setSelectedTag}
                    />
                  )}
                </div>

                {/* 2-Column Portrait Cards Grid */}
                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-[22px] py-[18px]">
                  {filteredCharacters.length === 0 ? (
                    <div className="py-16 text-center text-[13px] text-secondary">
                      Персонажи не найдены
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3.5 content-start">
                      {filteredCharacters.map((ch) => {
                        const visibleTags = ch.tags.slice(0, 3);
                        const extraTagsCount = Math.max(0, ch.tags.length - 3);
                        return (
                          <div
                            key={ch.id}
                            className="p-3.5 rounded-[12px] bg-[var(--inspector-card-bg)] border border-hairline hover:border-[var(--control-border-off-hover)] transition-colors flex gap-3.5 min-w-0"
                          >
                            <CharacterPortraitThumb
                              name={ch.name}
                              avatarPath={ch.avatarPath}
                            />

                            <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[14.5px] font-semibold text-primary truncate leading-tight">
                                  {ch.name}
                                </div>
                                {ch.tagline && (
                                  <div className="text-[11.5px] text-secondary mt-0.5 truncate">
                                    {ch.tagline}
                                  </div>
                                )}
                                {ch.description && (
                                  <p className="text-[12px] leading-[1.45] text-[var(--inspector-ink-secondary)] mt-1.5 line-clamp-2 [overflow-wrap:anywhere]">
                                    {applyMessageMacros(
                                      ch.description,
                                      ch.name,
                                      activePersonaName
                                    )}
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-col gap-2 min-w-0">
                                {visibleTags.length > 0 && (
                                  <div className="flex gap-[5px] flex-wrap min-w-0">
                                    {visibleTags.map((tag) => (
                                      <span
                                        key={tag}
                                        className="max-w-full truncate px-2 py-0.5 rounded-[5px] text-[11px] font-medium bg-surface border border-hairline text-secondary"
                                      >
                                        {tag}
                                      </span>
                                    ))}
                                    {extraTagsCount > 0 && (
                                      <span className="px-2 py-0.5 rounded-[5px] text-[11px] font-medium bg-surface border border-hairline text-secondary tabular-nums">
                                        +{extraTagsCount}
                                      </span>
                                    )}
                                  </div>
                                )}

                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleStartChat(ch.id)}
                                    className="h-7 px-[11px] rounded-[7px] bg-accent-surface border border-accent/35 hover:bg-accent-subtle text-accent text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <NewChatIcon
                                      className="w-[13px] h-[13px]"
                                      strokeWidth={1.7}
                                    />
                                    <span>Начать чат</span>
                                  </button>

                                  <div className="flex items-center gap-1 shrink-0">
                                    {confirmDeleteId === ch.id ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={cancelDeleteConfirm}
                                          aria-label={`Отменить удаление ${ch.name}`}
                                          className="h-7 px-2 rounded-[7px] bg-[var(--inspector-chip-bg)] border border-hairline text-secondary hover:text-primary text-[11px] transition-colors cursor-pointer"
                                        >
                                          Отмена
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => void handleDelete(ch.id)}
                                          title="Нажмите ещё раз для удаления"
                                          aria-label={`Подтвердить удаление ${ch.name}`}
                                          className="h-7 px-2 rounded-[7px] border border-danger/45 bg-danger-subtle hover:bg-danger/25 text-danger font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer text-[11px]"
                                        >
                                          <DeleteIcon
                                            className="w-[13px] h-[13px]"
                                            strokeWidth={1.6}
                                          />
                                          <span>Удалить</span>
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => openEditor(ch)}
                                          title="Редактировать"
                                          aria-label={`Редактировать ${ch.name}`}
                                          className="w-7 h-7 rounded-[7px] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-divider)] hover:border-accent/40 text-secondary hover:text-primary flex items-center justify-center transition-colors cursor-pointer"
                                        >
                                          <EditIcon
                                            className="w-[13px] h-[13px]"
                                            strokeWidth={1.6}
                                          />
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => void handleDelete(ch.id)}
                                          title="Удалить"
                                          aria-label={`Удалить ${ch.name}`}
                                          className="w-7 h-7 rounded-[7px] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-divider)] hover:bg-danger-subtle hover:border-danger/35 text-danger flex items-center justify-center transition-colors cursor-pointer"
                                        >
                                          <DeleteIcon
                                            className="w-[13px] h-[13px]"
                                            strokeWidth={1.6}
                                          />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {editingDraft && (
              <footer className="px-[22px] py-3.5 border-t border-[var(--inspector-divider)] bg-recessed flex items-center justify-between gap-3 shrink-0">
                <span className="px-2 py-1 rounded-[6px] bg-[var(--inspector-chip-bg)] border border-hairline font-mono text-[11px] text-secondary tabular-nums">
                  Вся карточка: ~{totalCardTokens} токенов
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      requestLeaveEditor(isDirectEdit ? "modal" : "editor")
                    }
                    className="h-[34px] px-3.5 rounded-[8px] bg-[var(--inspector-chip-bg)] border border-hairline hover:bg-[var(--inspector-surface-hover)] text-[12.5px] text-[var(--inspector-ink-secondary)] hover:text-primary transition-colors cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSaveEditor()}
                    className="h-[34px] px-4 rounded-[8px] bg-accent hover:bg-accent-hover text-on-accent text-[12.5px] font-semibold transition-colors cursor-pointer disabled:opacity-55"
                  >
                    Сохранить персонажа
                  </button>
                </div>
              </footer>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
