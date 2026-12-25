import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeftIcon,
  CloseIcon,
  DeleteIcon,
  EditIcon,
  ExportIcon,
  ImagePlusIcon,
  ImportIcon,
  MoreVerticalIcon,
  NewChatIcon,
  SearchIcon,
} from "../ui/Icons";
import { useChat } from "../../context/ChatContext";
import {
  invalidateAvatarCache,
  setAvatarCacheEntry,
  useAvatarUrl,
} from "../../hooks/useAvatarUrl";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import { useBackHandler } from "../../lib/backHandler";
import {
  ACCEPT_AVATAR_IMAGE,
  ACCEPT_CHARACTER_CARD,
} from "../../lib/fileAccept";
import { exportTextFile } from "../../lib/fileExport";
import { getInitials } from "../../lib/format";
import { applyMessageMacros } from "../../lib/macros";
import { FADE_CRISP, SPRING_POP } from "../../lib/motion";
import { isTauriRuntime, saveCharacterAvatar } from "../../lib/tauriApi";
import type { Character } from "../../types";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { MobileHeader } from "./MobileHeader";

interface MobileCharacterLibraryProps {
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

function buildCharacterCardV2Json(ch: Character): string {
  const payload = {
    spec: "chara_card_v2",
    spec_version: "2.0",
    data: {
      name: ch.name,
      description: ch.description,
      personality: ch.personality,
      scenario: ch.scenario,
      first_mes: ch.firstMessage,
      mes_example: ch.exampleDialogue,
      system_prompt: ch.systemPrompt,
      post_history_instructions: ch.postHistoryInstructions,
      tags: ch.tags,
      creator_notes: ch.tagline,
    },
  };
  return JSON.stringify(payload, null, 2);
}

interface MobileCharacterRowCardProps {
  character: Character;
  personaName: string;
  onStartChat: () => void;
  onOpenMenu: () => void;
}

function MobileCharacterRowCard({
  character,
  personaName,
  onStartChat,
  onOpenMenu,
}: MobileCharacterRowCardProps) {
  const avatarUrl = useAvatarUrl(character.avatarPath);
  const rawDesc =
    character.description.trim() ||
    character.personality.trim() ||
    character.scenario.trim();
  const desc = rawDesc
    ? applyMessageMacros(rawDesc, character.name, personaName)
    : "";

  return (
    <div className="w-full min-w-0 rounded-[20px] bg-surface border border-hairline p-3.5 flex flex-col gap-2.5">
      <div className="flex items-start gap-3 min-w-0">
        <button
          type="button"
          onClick={onStartChat}
          className="flex-1 min-w-0 text-left flex items-center gap-3 cursor-pointer"
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={character.name}
              draggable={false}
              className="w-[52px] h-[52px] shrink-0 rounded-[16px] object-cover border border-hairline bg-accent-subtle select-none"
            />
          ) : (
            <span className="w-[52px] h-[52px] shrink-0 rounded-[16px] bg-accent-subtle border border-hairline text-accent text-[17px] font-semibold flex items-center justify-center">
              {getInitials(character.name)}
            </span>
          )}

          <span className="flex-1 min-w-0 flex flex-col gap-0.5">
            <span className="text-[16px] leading-[22px] font-semibold text-primary truncate">
              {character.name}
            </span>
            <span className="text-[13px] leading-[18px] text-secondary truncate">
              {character.tagline.trim() || "Персонаж"}
            </span>
          </span>
        </button>

        <button
          type="button"
          aria-label={`Действия с персонажем ${character.name}`}
          onClick={onOpenMenu}
          className="w-11 h-11 -mt-1 -mr-1.5 shrink-0 rounded-full flex items-center justify-center text-secondary active:bg-hover cursor-pointer"
        >
          <MoreVerticalIcon className="w-5 h-5" strokeWidth={1.8} />
        </button>
      </div>

      {desc && (
        <button
          type="button"
          onClick={onStartChat}
          className="text-left text-[14px] leading-[20px] text-secondary line-clamp-2 cursor-pointer"
        >
          {desc}
        </button>
      )}

      {character.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {character.tags.map((tag) => (
            <span
              key={tag}
              className="px-2.5 py-0.5 rounded-[8px] bg-accent-subtle text-accent text-[12px] leading-[16px]"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

interface MenuCharacterPreviewProps {
  character: Character;
}

function MenuCharacterPreview({ character }: MenuCharacterPreviewProps) {
  const avatarUrl = useAvatarUrl(character.avatarPath);
  return (
    <div className="px-2 pt-1 pb-3 border-b border-hairline flex items-center gap-3 min-w-0">
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={character.name}
          draggable={false}
          className="w-10 h-10 rounded-[12px] object-cover shrink-0 bg-accent-subtle"
        />
      ) : (
        <span className="w-10 h-10 rounded-[12px] bg-accent-subtle text-accent text-[14px] font-semibold flex items-center justify-center shrink-0">
          {getInitials(character.name)}
        </span>
      )}
      <div className="flex-1 min-w-0">
        <div className="text-[16px] font-semibold text-primary truncate">
          {character.name}
        </div>
        <div className="text-[13px] text-secondary truncate">
          {character.tagline.trim() || "Персонаж"}
        </div>
      </div>
    </div>
  );
}

/**
 * Screens 18, 19, 20:
 * - Библиотека персонажей
 * - Меню карточки персонажа (Bottom Sheet)
 * - Новый / Редактировать персонажа (Full-screen mobile editor)
 */
export function MobileCharacterLibrary({
  isOpen,
  initialEditCharacterId = null,
  onClose,
}: MobileCharacterLibraryProps) {
  const {
    characters,
    activePersonaName,
    createChat,
    saveCharacter,
    removeCharacter,
    importCard,
  } = useChat();

  const [search, setSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [menuCharacter, setMenuCharacter] = useState<Character | null>(null);
  const [confirmDeleteChar, setConfirmDeleteChar] = useState<Character | null>(
    null
  );
  const [editingDraft, setEditingDraft] = useState<Character | null>(null);
  const [tagDraft, setTagDraft] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [pendingAvatar, setPendingAvatar] = useState<{
    fileName: string;
    bytes: number[];
    previewUrl: string;
  } | null>(null);
  const [originalAvatarPath, setOriginalAvatarPath] = useState<string | null>(
    null
  );

  const importInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const charactersRef = useRef(characters);
  charactersRef.current = characters;
  const isDirectEdit = Boolean(initialEditCharacterId);

  const existingAvatarUrl = useAvatarUrl(editingDraft?.avatarPath);
  const displayedAvatarUrl = pendingAvatar?.previewUrl ?? existingAvatarUrl;

  useEffect(() => {
    if (!statusMsg) return;
    const t = window.setTimeout(() => setStatusMsg(null), 3000);
    return () => window.clearTimeout(t);
  }, [statusMsg]);

  useEffect(() => {
    if (!isOpen) {
      setEditingDraft(null);
      setMenuCharacter(null);
      setConfirmDeleteChar(null);
      setStatusMsg(null);
      setPendingAvatar(null);
      setOriginalAvatarPath(null);
      setTagDraft("");
      setShowAdvanced(false);
      setSearch("");
      setSelectedTag(null);
      return;
    }

    if (initialEditCharacterId) {
      const target = charactersRef.current.find(
        (ch) => ch.id === initialEditCharacterId
      );
      if (target) {
        setEditingDraft({ ...target, tags: [...target.tags] });
        setOriginalAvatarPath(target.avatarPath);
        setPendingAvatar(null);
        setTagDraft("");
        setShowAdvanced(false);
      } else {
        setEditingDraft(null);
      }
    } else {
      setEditingDraft(null);
    }
  }, [isOpen, initialEditCharacterId]);

  useBackHandler(
    isOpen,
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
    65
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const ch of characters) {
      for (const t of ch.tags) {
        const clean = t.trim();
        if (clean) set.add(clean);
      }
    }
    return Array.from(set);
  }, [characters]);

  const filteredCharacters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return characters.filter((ch) => {
      if (selectedTag && !ch.tags.includes(selectedTag)) return false;
      if (!q) return true;
      return (
        ch.name.toLowerCase().includes(q) ||
        ch.tagline.toLowerCase().includes(q) ||
        ch.description.toLowerCase().includes(q) ||
        ch.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [characters, search, selectedTag]);

  const openEditor = (ch: Character) => {
    setMenuCharacter(null);
    setStatusMsg(null);
    setEditingDraft({ ...ch, tags: [...ch.tags] });
    setOriginalAvatarPath(ch.avatarPath);
    setPendingAvatar(null);
    setTagDraft("");
    setShowAdvanced(false);
  };

  const handleStartChat = async (characterId: string) => {
    setMenuCharacter(null);
    await createChat(characterId);
    onClose();
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsBusy(true);
    setStatusMsg(null);
    try {
      await importCard(file);
      setStatusMsg({
        type: "success",
        text: `Персонаж из «${file.name}» импортирован`,
      });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleExportCard = (ch: Character) => {
    setMenuCharacter(null);
    try {
      const safeName =
        ch.name
          .trim()
          .replace(/[^\p{L}\p{N}_-]+/gu, "_")
          .slice(0, 48) || "character";
      const outcome = exportTextFile(
        `${safeName}.json`,
        buildCharacterCardV2Json(ch),
        "application/json"
      );
      setStatusMsg({
        type: "success",
        text:
          outcome === "shared"
            ? `Открыто меню «Поделиться» для ${safeName}.json`
            : `Карточка сохранена в ${safeName}.json`,
      });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text:
          err instanceof Error ? err.message : "Не удалось экспортировать карточку",
      });
    }
  };

  const handleDeleteConfirm = async (ch: Character) => {
    setConfirmDeleteChar(null);
    try {
      await removeCharacter(ch.id);
      setStatusMsg({ type: "success", text: `Персонаж «${ch.name}» удалён` });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleAvatarFile = async (file: File) => {
    const nameLower = file.name.toLowerCase();
    const isSupported =
      ["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      /\.(png|jpe?g|webp)$/i.test(nameLower);
    if (!isSupported) {
      setStatusMsg({
        type: "error",
        text: "Поддерживаются только PNG, JPG и WEBP",
      });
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
      setPendingAvatar({
        fileName: file.name,
        bytes: Array.from(new Uint8Array(buffer)),
        previewUrl,
      });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleAddTag = () => {
    const clean = tagDraft.trim();
    if (!clean || !editingDraft) return;
    if (!editingDraft.tags.includes(clean)) {
      setEditingDraft({
        ...editingDraft,
        tags: [...editingDraft.tags, clean],
      });
    }
    setTagDraft("");
  };

  const handleRemoveTag = (tag: string) => {
    if (!editingDraft) return;
    setEditingDraft({
      ...editingDraft,
      tags: editingDraft.tags.filter((t) => t !== tag),
    });
  };

  const handleSaveEditor = async () => {
    if (!editingDraft || !editingDraft.name.trim() || isBusy) return;
    setIsBusy(true);
    setStatusMsg(null);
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

      const pendingTag = tagDraft.trim();
      const finalTags =
        pendingTag && !editingDraft.tags.includes(pendingTag)
          ? [...editingDraft.tags, pendingTag]
          : editingDraft.tags;

      await saveCharacter({
        ...editingDraft,
        name: editingDraft.name.trim(),
        avatarPath: nextAvatarPath,
        tags: finalTags,
      });
      setPendingAvatar(null);
      if (isDirectEdit) {
        onClose();
      } else {
        setEditingDraft(null);
        setStatusMsg({ type: "success", text: "Персонаж сохранён" });
      }
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsBusy(false);
    }
  };

  const libDialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(isOpen, libDialogRef);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        if (editingDraft) {
          setEditingDraft(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, editingDraft, onClose]);

  if (typeof document === "undefined") return null;

  const canSaveEditor = Boolean(editingDraft?.name.trim()) && !isBusy;

  return createPortal(
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={libDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={editingDraft ? "Редактор персонажа" : "Библиотека персонажей"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={FADE_CRISP}
            className="fixed inset-0 z-50 bg-canvas flex flex-col overflow-hidden"
          >
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={SPRING_POP}
              className="w-full h-full min-w-0 flex flex-col overflow-x-hidden bg-canvas text-primary"
            >
              {editingDraft ? (
                /* Screen 20: Новый / Редактировать персонажа */
                <>
                  <MobileHeader
                    left={
                      <button
                        type="button"
                        onClick={() => {
                          if (isDirectEdit) {
                            onClose();
                          } else {
                            setEditingDraft(null);
                            setPendingAvatar(null);
                          }
                        }}
                        aria-label="Назад"
                        className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
                      >
                        <ArrowLeftIcon className="w-6 h-6" strokeWidth={1.8} />
                      </button>
                    }
                    center={
                      <h1 className="text-[20px] leading-[26px] font-semibold truncate">
                        {editingDraft.id
                          ? "Редактировать персонажа"
                          : "Новый персонаж"}
                      </h1>
                    }
                  />

                  <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-6 flex flex-col gap-4">
                    {statusMsg && (
                      <div
                        role={statusMsg.type === "error" ? "alert" : "status"}
                        className={[
                          "px-4 py-2.5 rounded-[14px] border text-[13.5px] text-center shrink-0",
                          statusMsg.type === "error"
                            ? "border-danger/35 bg-danger-subtle text-danger"
                            : "border-success/35 bg-success-subtle text-success",
                        ].join(" ")}
                      >
                        {statusMsg.text}
                      </div>
                    )}

                    {/* Photo + Name & Tagline */}
                    <div className="flex gap-3 items-stretch shrink-0">
                      <div className="relative w-[96px] shrink-0">
                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          className="w-full h-full min-h-[110px] rounded-[20px] border border-dashed border-hairline bg-surface active:bg-hover text-secondary overflow-hidden flex flex-col items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {displayedAvatarUrl ? (
                            <img
                              src={displayedAvatarUrl}
                              alt="Аватар персонажа"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <>
                              <ImagePlusIcon
                                className="w-6 h-6 text-accent"
                                strokeWidth={1.7}
                              />
                              <span className="text-[12px] font-medium text-secondary">
                                Фото
                              </span>
                            </>
                          )}
                        </button>
                        {displayedAvatarUrl && (
                          <button
                            type="button"
                            aria-label="Удалить фото"
                            onClick={() => {
                              setPendingAvatar(null);
                              setEditingDraft((prev) =>
                                prev ? { ...prev, avatarPath: null } : prev
                              );
                            }}
                            className="touch-hit absolute -top-1.5 -right-1.5 w-7 h-7 rounded-full bg-divider border border-hairline text-primary flex items-center justify-center cursor-pointer"
                          >
                            <CloseIcon className="w-3.5 h-3.5" strokeWidth={2} />
                          </button>
                        )}
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept={ACCEPT_AVATAR_IMAGE}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) void handleAvatarFile(file);
                          }}
                          className="hidden"
                        />
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col gap-2.5">
                        <input
                          type="text"
                          placeholder="Имя персонажа *"
                          value={editingDraft.name}
                          onChange={(e) =>
                            setEditingDraft({
                              ...editingDraft,
                              name: e.target.value,
                            })
                          }
                          className="w-full h-[50px] px-3.5 rounded-[16px] border border-hairline bg-elevated text-[16px] text-primary placeholder:text-secondary focus:border-accent"
                        />
                        <input
                          type="text"
                          placeholder="Роль / подзаголовок"
                          value={editingDraft.tagline}
                          onChange={(e) =>
                            setEditingDraft({
                              ...editingDraft,
                              tagline: e.target.value,
                            })
                          }
                          className="w-full h-[50px] px-3.5 rounded-[16px] border border-hairline bg-elevated text-[15px] text-primary placeholder:text-secondary focus:border-accent"
                        />
                      </div>
                    </div>

                    {/* Tags */}
                    <div className="flex flex-col gap-2 shrink-0">
                      <span className="px-1 text-[14px] font-medium text-secondary">
                        Теги
                      </span>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Добавить тег…"
                          value={tagDraft}
                          onChange={(e) => setTagDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddTag();
                            }
                          }}
                          className="flex-1 min-w-0 h-11 px-3.5 rounded-[14px] border border-hairline bg-elevated text-[14px] text-primary placeholder:text-secondary focus:border-accent"
                        />
                        <button
                          type="button"
                          aria-label="Добавить тег"
                          onClick={handleAddTag}
                          className="w-11 h-11 shrink-0 rounded-[14px] border border-hairline bg-surface active:bg-hover text-accent text-[20px] flex items-center justify-center cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                      {editingDraft.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {editingDraft.tags.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => handleRemoveTag(tag)}
                              className="touch-hit h-[30px] px-2.5 rounded-[15px] border border-accent/40 bg-accent-surface text-accent text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <span>{tag}</span>
                              <span className="opacity-70">×</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Description */}
                    <label className="flex flex-col gap-1.5 shrink-0">
                      <span className="px-1 text-[14px] font-medium text-secondary">
                        Описание
                      </span>
                      <textarea
                        rows={3}
                        placeholder="Кто этот персонаж, внешность, прошлое и контекст…"
                        value={editingDraft.description}
                        onChange={(e) =>
                          setEditingDraft({
                            ...editingDraft,
                            description: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-3 rounded-[16px] border border-hairline bg-elevated text-[15px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent"
                      />
                    </label>

                    {/* Personality */}
                    <label className="flex flex-col gap-1.5 shrink-0">
                      <span className="px-1 text-[14px] font-medium text-secondary">
                        Характер и манера речи
                      </span>
                      <textarea
                        rows={3}
                        placeholder="Черты характера, привычки, интонации…"
                        value={editingDraft.personality}
                        onChange={(e) =>
                          setEditingDraft({
                            ...editingDraft,
                            personality: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-3 rounded-[16px] border border-hairline bg-elevated text-[15px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent"
                      />
                    </label>

                    {/* First Message */}
                    <label className="flex flex-col gap-1.5 shrink-0">
                      <span className="px-1 text-[14px] font-medium text-secondary">
                        Приветственное сообщение
                      </span>
                      <textarea
                        rows={3}
                        placeholder="Первая реплика персонажа при создании нового чата…"
                        value={editingDraft.firstMessage}
                        onChange={(e) =>
                          setEditingDraft({
                            ...editingDraft,
                            firstMessage: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-3 rounded-[16px] border border-hairline bg-elevated text-[15px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent"
                      />
                    </label>

                    {/* Advanced accordion */}
                    <section className="rounded-[20px] bg-surface flex flex-col overflow-hidden shrink-0">
                      <button
                        type="button"
                        aria-expanded={showAdvanced}
                        onClick={() => setShowAdvanced((v) => !v)}
                        className="min-h-[64px] px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <span className="flex flex-col gap-0.5 min-w-0">
                          <span className="text-[16px] font-semibold text-primary">
                            Дополнительно
                          </span>
                          <span className="text-[13px] text-secondary truncate">
                            Сценарий, системный промпт, примеры
                          </span>
                        </span>
                        <span className="text-[13px] font-medium text-accent shrink-0">
                          {showAdvanced ? "Скрыть" : "Открыть"}
                        </span>
                      </button>

                      {showAdvanced && (
                        <div className="px-4 pb-4 pt-2 border-t border-hairline flex flex-col gap-3.5">
                          <label className="flex flex-col gap-1.5">
                            <span className="text-[13px] text-secondary">
                              Сценарий
                            </span>
                            <textarea
                              rows={3}
                              placeholder="Обстоятельства встречи, место и контекст…"
                              value={editingDraft.scenario}
                              onChange={(e) =>
                                setEditingDraft({
                                  ...editingDraft,
                                  scenario: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2.5 rounded-[14px] border border-hairline bg-input text-[14px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent"
                            />
                          </label>

                          <label className="flex flex-col gap-1.5">
                            <span className="text-[13px] text-secondary">
                              Системный промпт карточки
                            </span>
                            <textarea
                              rows={3}
                              placeholder="Индивидуальные директивы для этого персонажа…"
                              value={editingDraft.systemPrompt}
                              onChange={(e) =>
                                setEditingDraft({
                                  ...editingDraft,
                                  systemPrompt: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2.5 rounded-[14px] border border-hairline bg-input text-[14px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent"
                            />
                          </label>

                          <label className="flex flex-col gap-1.5">
                            <span className="text-[13px] text-secondary">
                              Примеры диалогов
                            </span>
                            <textarea
                              rows={3}
                              placeholder="{{char}}: ...\n{{user}}: ..."
                              value={editingDraft.exampleDialogue}
                              onChange={(e) =>
                                setEditingDraft({
                                  ...editingDraft,
                                  exampleDialogue: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2.5 rounded-[14px] border border-hairline bg-input text-[14px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent"
                            />
                          </label>

                          <label className="flex flex-col gap-1.5">
                            <span className="text-[13px] text-secondary">
                              Post-history инструкции
                            </span>
                            <textarea
                              rows={2}
                              placeholder="Напоминание в конце контекста…"
                              value={editingDraft.postHistoryInstructions}
                              onChange={(e) =>
                                setEditingDraft({
                                  ...editingDraft,
                                  postHistoryInstructions: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2.5 rounded-[14px] border border-hairline bg-input text-[14px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent"
                            />
                          </label>
                        </div>
                      )}
                    </section>
                  </main>

                  <footer className="shrink-0 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-hairline bg-canvas">
                    <button
                      type="button"
                      disabled={!canSaveEditor}
                      onClick={() => void handleSaveEditor()}
                      className={[
                        "w-full h-[52px] rounded-[26px] text-[16px] font-semibold transition-colors cursor-pointer disabled:cursor-default",
                        canSaveEditor
                          ? "bg-accent active:opacity-90 text-on-accent"
                          : "bg-elevated text-secondary",
                      ].join(" ")}
                    >
                      {isBusy ? "Сохранение…" : "Сохранить персонажа"}
                    </button>
                  </footer>
                </>
              ) : (
                /* Screen 18: Библиотека персонажей */
                <>
                  <MobileHeader
                    left={
                      <button
                        type="button"
                        onClick={onClose}
                        aria-label="Назад"
                        className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
                      >
                        <ArrowLeftIcon className="w-6 h-6" strokeWidth={1.8} />
                      </button>
                    }
                    center={
                      <div className="flex items-baseline gap-2 min-w-0">
                        <h1 className="text-[20px] leading-[26px] font-semibold truncate">
                          Персонажи
                        </h1>
                        <span className="text-[13px] text-secondary tabular-nums shrink-0">
                          {characters.length}
                        </span>
                      </div>
                    }
                    right={
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => importInputRef.current?.click()}
                          className="h-12 px-3 text-accent text-[15px] font-medium inline-flex items-center gap-1.5 active:opacity-75 cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          <ImportIcon className="w-[17px] h-[17px]" strokeWidth={1.9} />
                          <span>Импорт</span>
                        </button>
                        <input
                          ref={importInputRef}
                          type="file"
                          accept={ACCEPT_CHARACTER_CARD}
                          onChange={(e) => void handleImportFile(e)}
                          className="hidden"
                        />
                      </>
                    }
                  />

                  <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-3.5 pb-6 flex flex-col gap-3.5">
                    {statusMsg && (
                      <div
                        role={statusMsg.type === "error" ? "alert" : "status"}
                        className={[
                          "px-4 py-2.5 rounded-[14px] border text-[13.5px] text-center shrink-0",
                          statusMsg.type === "error"
                            ? "border-danger/35 bg-danger-subtle text-danger"
                            : "border-success/35 bg-success-subtle text-success",
                        ].join(" ")}
                      >
                        {statusMsg.text}
                      </div>
                    )}

                    {/* Search pill */}
                    <div className="shrink-0 h-12 px-3.5 rounded-[24px] border border-hairline bg-elevated focus-within:border-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent)] flex items-center gap-2.5">
                      <SearchIcon
                        className="w-[18px] h-[18px] text-secondary shrink-0"
                        strokeWidth={1.9}
                      />
                      <input
                        type="text"
                        aria-label="Поиск персонажей"
                        placeholder="Поиск по имени, роли или тегам…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="flex-1 min-w-0 bg-transparent text-[15px] text-primary placeholder:text-secondary focus:outline-none"
                      />
                      {search && (
                        <button
                          type="button"
                          aria-label="Очистить поиск"
                          onClick={() => setSearch("")}
                          className="touch-hit w-8 h-8 flex items-center justify-center text-secondary cursor-pointer"
                        >
                          <CloseIcon className="w-4 h-4" strokeWidth={1.8} />
                        </button>
                      )}
                    </div>

                    {/* Tag chips */}
                    {allTags.length > 0 && (
                      <div className="shrink-0 flex gap-2 overflow-x-auto -mx-4 px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        <button
                          type="button"
                          onClick={() => setSelectedTag(null)}
                          className={[
                            "shrink-0 h-11 px-3.5 rounded-[22px] border text-[13px] cursor-pointer",
                            selectedTag === null
                              ? "border-accent/40 bg-accent-surface text-accent font-medium"
                              : "border-hairline bg-surface text-secondary",
                          ].join(" ")}
                        >
                          Все
                        </button>
                        {allTags.map((tag) => {
                          const active = selectedTag === tag;
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setSelectedTag(active ? null : tag)
                              }
                              className={[
                                "shrink-0 h-11 px-3.5 rounded-[22px] border text-[13px] cursor-pointer",
                                active
                                  ? "border-accent/40 bg-accent-surface text-accent font-medium"
                                  : "border-hairline bg-surface text-secondary",
                              ].join(" ")}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Character cards list */}
                    {filteredCharacters.length === 0 ? (
                      <div className="py-12 text-center space-y-1">
                        <p className="text-[15px] text-primary">
                          Персонажи не найдены
                        </p>
                        <p className="text-[13px] text-secondary">
                          Попробуйте другой запрос или создайте нового персонажа.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {filteredCharacters.map((ch) => (
                          <MobileCharacterRowCard
                            key={ch.id}
                            character={ch}
                            personaName={activePersonaName}
                            onStartChat={() => void handleStartChat(ch.id)}
                            onOpenMenu={() => setMenuCharacter(ch)}
                          />
                        ))}
                      </div>
                    )}
                  </main>

                  <footer className="shrink-0 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-hairline bg-canvas">
                    <button
                      type="button"
                      onClick={() => openEditor(emptyCharacterDraft())}
                      className="w-full h-[52px] rounded-[26px] bg-accent active:opacity-90 text-on-accent text-[16px] font-semibold cursor-pointer"
                    >
                      + Создать персонажа
                    </button>
                  </footer>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Screen 19: Меню карточки персонажа */}
      <MobileBottomSheet
        isOpen={Boolean(menuCharacter)}
        onClose={() => setMenuCharacter(null)}
        ariaLabel="Действия с персонажем"
        backPriority={86}
        zIndexClass="z-[60]"
      >
        {menuCharacter && (
          <div className="px-4 flex flex-col gap-1.5">
            <MenuCharacterPreview character={menuCharacter} />

            <button
              type="button"
              onClick={() => void handleStartChat(menuCharacter.id)}
              className="h-[52px] px-2.5 rounded-[12px] text-primary text-[16px] flex items-center gap-3.5 active:bg-hover cursor-pointer"
            >
              <NewChatIcon
                className="w-5 h-5 text-accent"
                strokeWidth={1.8}
              />
              <span>Начать новый чат</span>
            </button>

            <button
              type="button"
              onClick={() => openEditor(menuCharacter)}
              className="h-[52px] px-2.5 rounded-[12px] text-primary text-[16px] flex items-center gap-3.5 active:bg-hover cursor-pointer"
            >
              <EditIcon className="w-5 h-5" strokeWidth={1.8} />
              <span>Редактировать</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportCard(menuCharacter)}
              className="h-[52px] px-2.5 rounded-[12px] text-primary text-[16px] flex items-center gap-3.5 active:bg-hover cursor-pointer"
            >
              <ExportIcon className="w-5 h-5" strokeWidth={1.8} />
              <span>Экспорт карточки (.json)</span>
            </button>

            <div className="h-[1px] my-1 bg-divider" />

            <button
              type="button"
              onClick={() => {
                const target = menuCharacter;
                setMenuCharacter(null);
                setConfirmDeleteChar(target);
              }}
              className="h-[52px] px-2.5 rounded-[12px] text-danger text-[16px] flex items-center gap-3.5 active:bg-hover cursor-pointer"
            >
              <DeleteIcon className="w-5 h-5" strokeWidth={1.8} />
              <span>Удалить персонажа</span>
            </button>
          </div>
        )}
      </MobileBottomSheet>

      {/* Confirm delete character Bottom Sheet */}
      <MobileBottomSheet
        isOpen={Boolean(confirmDeleteChar)}
        onClose={() => setConfirmDeleteChar(null)}
        ariaLabel="Удалить персонажа"
        backPriority={90}
        zIndexClass="z-[60]"
      >
        {confirmDeleteChar && (
          <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
            <h2 className="text-[20px] leading-[26px] font-semibold text-primary">
              Удалить персонажа?
            </h2>
            <p className="text-[15px] leading-[22px] text-secondary">
              Карточка «{confirmDeleteChar.name}» будет удалена из библиотеки.
              Существующие чаты останутся.
            </p>
            <button
              type="button"
              onClick={() => void handleDeleteConfirm(confirmDeleteChar)}
              className="h-[52px] rounded-[26px] bg-danger active:opacity-90 text-on-accent text-[16px] font-semibold cursor-pointer"
            >
              Удалить персонажа
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteChar(null)}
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