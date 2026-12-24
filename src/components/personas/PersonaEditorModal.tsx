import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import {
  invalidateAvatarCache,
  setAvatarCacheEntry,
  useAvatarUrl,
} from "../../hooks/useAvatarUrl";
import { useBackHandler } from "../../lib/backHandler";
import { ACCEPT_AVATAR_IMAGE } from "../../lib/fileAccept";
import { getInitials } from "../../lib/format";
import { FADE_CRISP, SPRING_PANEL } from "../../lib/motion";
import { isAndroidPlatform } from "../../lib/platform";
import { isTauriRuntime, savePersonaAvatar } from "../../lib/tauriApi";
import type { Persona, PersonaInput } from "../../types";
import { MobileSwitch } from "../mobile/MobileSwitch";
import {
  CameraIcon,
  Checkbox,
  CloseIcon,
  DeleteIcon,
  ImagePlusIcon,
  LockIcon,
  StarFilledIcon,
  StarIcon,
} from "../ui";
import { PersonaPortraitCardVisual } from "./PersonaAvatar";

interface PersonaEditorModalProps {
  isOpen: boolean;
  persona: Persona | null;
  isOnlyPersona?: boolean;
  onClose: () => void;
  onSave: (input: PersonaInput) => Promise<Persona>;
}

const MAX_AVATAR_BYTES = 12 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Не удалось прочитать файл"));
    reader.readAsDataURL(file);
  });
}

export function PersonaEditorModal({
  isOpen,
  persona,
  isOnlyPersona = false,
  onClose,
  onSave,
}: PersonaEditorModalProps) {
  const isCompact = useCompactLayout();
  const isEditing = Boolean(persona);
  const [name, setName] = useState("");
  const [privateNote, setPrivateNote] = useState("");
  const [description, setDescription] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<{
    name: string;
    privateNote: string;
    description: string;
    isDefault: boolean;
    avatarPath: string | null;
  } | null>(null);

  const dialogRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const mobileDescRef = useRef<HTMLTextAreaElement>(null);
  const mobileDragControls = useDragControls();
  const savedAvatarUrl = useAvatarUrl(localPreviewUrl ? null : avatarPath);
  const effectivePreview = localPreviewUrl || savedAvatarUrl;

  const isDirty = Boolean(
    initialSnapshot &&
      (name !== initialSnapshot.name ||
        privateNote !== initialSnapshot.privateNote ||
        description !== initialSnapshot.description ||
        isDefault !== initialSnapshot.isDefault ||
        avatarPath !== initialSnapshot.avatarPath)
  );

  useDialogFocusTrap(isOpen, dialogRef, {
    initialFocusRef: isAndroidPlatform() ? undefined : nameInputRef,
  });

  useEffect(() => {
    if (!isOpen) {
      setShowDiscardConfirm(false);
      setInitialSnapshot(null);
      return;
    }
    const snap = {
      name: persona?.name ?? "",
      privateNote: persona?.privateNote ?? "",
      description: persona?.description ?? "",
      isDefault: persona?.isDefault ?? false,
      avatarPath: persona?.avatarPath ?? null,
    };
    setInitialSnapshot(snap);
    setName(snap.name);
    setPrivateNote(snap.privateNote);
    setDescription(snap.description);
    setIsDefault(snap.isDefault);
    setAvatarPath(snap.avatarPath);
    setLocalPreviewUrl(null);
    setIsDragOver(false);
    setIsSaving(false);
    setIsUploadingAvatar(false);
    setError(null);
    setShowDiscardConfirm(false);
  }, [isOpen, persona]);

  const requestClose = () => {
    if (isSaving) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  useBackHandler(
    isOpen,
    () => {
      if (showDiscardConfirm) {
        setShowDiscardConfirm(false);
        return true;
      }
      requestClose();
      return true;
    },
    85
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
          return;
        }
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOpen, isDirty, isSaving, showDiscardConfirm, onClose]);

  const handleAvatarFile = async (file: File) => {
    setError(null);
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp)$/i.test(file.name)) {
      setError("Поддерживаются изображения PNG, JPG и WEBP.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError("Файл слишком большой (максимум 12 МБ).");
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (isTauriRuntime()) {
        const bytes = Array.from(new Uint8Array(await file.arrayBuffer()));
        const prevPath = avatarPath;
        const savedRelPath = await savePersonaAvatar(
          file.name,
          bytes,
          persona?.id ?? null,
          prevPath
        );
        if (prevPath && prevPath !== savedRelPath) {
          invalidateAvatarCache(prevPath);
        }
        setAvatarCacheEntry(savedRelPath, dataUrl);
        setAvatarPath(savedRelPath);
        setLocalPreviewUrl(dataUrl);
      } else {
        setAvatarPath(dataUrl);
        setLocalPreviewUrl(dataUrl);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось загрузить аватар."
      );
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleClearAvatar = () => {
    if (avatarPath) {
      invalidateAvatarCache(avatarPath);
    }
    setAvatarPath(null);
    setLocalPreviewUrl(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Введите имя персоны.");
      nameInputRef.current?.focus();
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await onSave({
        id: persona?.id ?? null,
        name: trimmedName,
        description: description.trim(),
        privateNote: privateNote.trim(),
        avatarPath,
        isDefault: isOnlyPersona ? true : isDefault,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось сохранить персону."
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (typeof document === "undefined") return null;

  const insertUserMacro = () => {
    const el = mobileDescRef.current;
    const token = "{{user}}";
    if (!el) {
      setDescription((prev) => (prev ? `${prev} ${token}` : token));
      return;
    }
    const start = el.selectionStart ?? description.length;
    const end = el.selectionEnd ?? description.length;
    const before = description.slice(0, start);
    const after = description.slice(end);
    const prefix = before.length > 0 && !/\s$/.test(before) ? " " : "";
    setDescription(`${before}${prefix}${token}${after}`);
    const nextCaret = before.length + prefix.length + token.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
    });
  };

  if (isCompact) {
    const canSave = Boolean(name.trim()) && !isSaving && !isUploadingAvatar;
    const effectiveDefault = isOnlyPersona ? true : isDefault;
    return createPortal(
      <AnimatePresence>
        {isOpen && (
          <div
            key="mobile-persona-editor-root"
            className="fixed inset-0 z-[80] flex flex-col justify-end"
          >
            <motion.button
              type="button"
              aria-label="Закрыть"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE_CRISP}
              onClick={requestClose}
              className="absolute inset-0 bg-black/70 border-0 cursor-default"
            />
            <motion.form
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="mobile-persona-editor-title"
              tabIndex={-1}
              onSubmit={(e) => void handleSubmit(e)}
              onClick={(e) => e.stopPropagation()}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={SPRING_PANEL}
              drag="y"
              dragControls={mobileDragControls}
              dragListener={false}
              dragConstraints={{ top: 0 }}
              dragElastic={{ top: 0.04, bottom: 0.65 }}
              dragSnapToOrigin
              onDragEnd={(_, info) => {
                if (info.offset.y > 90 || info.velocity.y > 420) {
                  requestClose();
                }
              }}
              className="relative z-10 w-full max-h-[88dvh] bg-surface rounded-t-[28px] border-t border-hairline flex flex-col overflow-hidden text-primary overscroll-contain focus:outline-none"
              style={{
                boxShadow: "0 -20px 60px rgba(0,0,0,0.75)",
              }}
            >
              {/* Handle + Header (touch-none drag zone) */}
              <div
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest("button")) return;
                  mobileDragControls.start(e);
                }}
                className="shrink-0 pt-2.5 pb-3 pl-5 pr-3 border-b border-hairline flex flex-col gap-2 touch-none cursor-grab active:cursor-grabbing"
              >
                <div
                  aria-hidden="true"
                  className="w-[38px] h-1 rounded-[2px] bg-muted/35 self-center"
                />
                <div className="flex items-center justify-between gap-3">
                  <h2
                    id="mobile-persona-editor-title"
                    className="text-[19px] leading-[24px] font-semibold text-primary truncate"
                  >
                    {isEditing ? "Редактировать персону" : "Новая персона"}
                  </h2>
                  <button
                    type="button"
                    onClick={requestClose}
                    aria-label="Закрыть"
                    className="w-9 h-9 shrink-0 rounded-full bg-elevated active:bg-[var(--inspector-surface-hover)] text-secondary flex items-center justify-center cursor-pointer"
                  >
                    <CloseIcon className="w-5 h-5" strokeWidth={1.8} />
                  </button>
                </div>
              </div>

              {/* Scrollable body */}
              <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 py-4.5 flex flex-col gap-4">
                {showDiscardConfirm && (
                  <div
                    role="alert"
                    className="px-3.5 py-3 rounded-[14px] border border-warning/35 bg-canvas flex flex-col gap-2.5 text-[13px]"
                  >
                    <span className="text-primary">
                      Есть несохранённые изменения. Закрыть без сохранения?
                    </span>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDiscardConfirm(false)}
                        className="h-9 px-3.5 rounded-[10px] border border-hairline bg-elevated text-secondary active:text-primary text-[13px] font-medium cursor-pointer"
                      >
                        Продолжить
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowDiscardConfirm(false);
                          onClose();
                        }}
                        className="h-9 px-3.5 rounded-[10px] border border-danger/35 bg-danger-subtle text-danger text-[13px] font-medium cursor-pointer"
                      >
                        Не сохранять
                      </button>
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-[14px] border border-danger/35 bg-danger-subtle text-[13px] text-danger"
                  >
                    {error}
                  </div>
                )}

                {/* Avatar + Name */}
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      aria-label="Загрузить фото персоны"
                      onClick={() => fileInputRef.current?.click()}
                      className="relative w-[84px] h-[84px] rounded-[22px] border border-dashed border-hairline bg-recessed text-secondary flex items-center justify-center text-[22px] font-semibold overflow-hidden cursor-pointer"
                    >
                      {effectivePreview ? (
                        <img
                          src={effectivePreview}
                          alt={name || "Персона"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{getInitials(name || "П")}</span>
                      )}
                    </button>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-1 -bottom-1 w-7 h-7 rounded-full bg-elevated border-2 border-surface text-accent flex items-center justify-center"
                    >
                      <CameraIcon className="w-3.5 h-3.5" strokeWidth={2} />
                    </span>
                    {effectivePreview && (
                      <button
                        type="button"
                        aria-label="Удалить фото"
                        onClick={handleClearAvatar}
                        className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-elevated border border-hairline text-primary flex items-center justify-center cursor-pointer"
                      >
                        <CloseIcon className="w-3 h-3" strokeWidth={2} />
                      </button>
                    )}
                    <input
                      ref={fileInputRef}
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

                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <label
                      htmlFor="mobile-persona-name"
                      className="text-[13px] font-medium text-secondary"
                    >
                      Имя <span className="text-accent">*</span>
                    </label>
                    <input
                      id="mobile-persona-name"
                      ref={nameInputRef}
                      type="text"
                      placeholder="Например, Кай"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full h-12 px-3.5 rounded-[14px] border border-hairline bg-recessed text-[16px] text-primary placeholder:text-secondary/70 focus:border-accent focus:outline-none"
                    />
                    <span className="text-[12px] leading-[16px] text-secondary">
                      Подставляется в контекст и макрос {"{{user}}"}
                    </span>
                  </div>
                </div>

                {/* Private note */}
                <div className="flex flex-col gap-1.5">
                  <div className="px-0.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="mobile-persona-note"
                      className="text-[13px] font-medium text-secondary"
                    >
                      Приватная пометка
                    </label>
                    <span className="text-[12px] text-secondary">
                      Опционально
                    </span>
                  </div>
                  <input
                    id="mobile-persona-note"
                    type="text"
                    placeholder="Например: Киберпанк · Наёмник"
                    value={privateNote}
                    maxLength={100}
                    onChange={(e) => setPrivateNote(e.target.value)}
                    className="w-full h-12 px-3.5 rounded-[14px] border border-hairline bg-recessed text-[15px] text-primary placeholder:text-secondary/70 focus:border-accent focus:outline-none"
                  />
                  <div className="px-0.5 flex items-center gap-1.5 text-[12px] text-secondary">
                    <LockIcon className="w-[13px] h-[13px] shrink-0" strokeWidth={2} />
                    <span>Только для вас — никогда не отправляется в ИИ</span>
                  </div>
                </div>

                {/* Description */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="mobile-persona-desc"
                    className="px-0.5 text-[13px] font-medium text-secondary"
                  >
                    Описание персоны
                  </label>
                  <textarea
                    id="mobile-persona-desc"
                    ref={mobileDescRef}
                    rows={4}
                    placeholder="Внешность, характер, роль и предыстория вашего героя…"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3.5 py-3 rounded-[14px] border border-hairline bg-recessed text-[15px] leading-[1.5] text-primary placeholder:text-secondary/70 resize-none focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={insertUserMacro}
                    className="self-start h-8 px-3 rounded-[16px] border border-hairline bg-recessed active:bg-elevated text-primary text-[12px] cursor-pointer"
                  >
                    + {"{{user}}"}
                  </button>
                </div>

                {/* Default persona switch card */}
                <div
                  className={[
                    "p-3.5 rounded-[18px] border flex items-center gap-3",
                    effectiveDefault
                      ? "border-accent/35 bg-accent-surface"
                      : "border-hairline bg-recessed",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "w-9 h-9 shrink-0 rounded-[12px] flex items-center justify-center",
                      effectiveDefault
                        ? "bg-accent-subtle text-accent"
                        : "bg-elevated text-secondary",
                    ].join(" ")}
                  >
                    {effectiveDefault ? (
                      <StarFilledIcon className="w-[18px] h-[18px]" strokeWidth={1.8} />
                    ) : (
                      <StarIcon className="w-[18px] h-[18px]" strokeWidth={1.8} />
                    )}
                  </span>
                  <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="text-[15px] font-medium text-primary">
                      Персона по умолчанию
                    </span>
                    <span className="text-[12px] leading-[16px] text-secondary">
                      Автоматически для новых чатов и кампаний
                    </span>
                  </div>
                  <MobileSwitch
                    ariaLabel="Персона по умолчанию"
                    checked={effectiveDefault}
                    disabled={isOnlyPersona}
                    onChange={setIsDefault}
                  />
                </div>
              </div>

              {/* Sticky footer */}
              <div className="shrink-0 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-hairline bg-surface">
                <button
                  type="submit"
                  disabled={!canSave}
                  className={[
                    "w-full h-[52px] rounded-[26px] text-[16px] font-semibold transition-colors cursor-pointer disabled:cursor-default",
                    canSave
                      ? "bg-accent active:bg-accent-hover text-on-accent"
                      : "bg-elevated text-secondary",
                  ].join(" ")}
                >
                  {isSaving
                    ? "Сохранение…"
                    : isUploadingAvatar
                      ? "Загрузка фото…"
                      : "Сохранить персону"}
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>,
      document.body
    );
  }

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="persona-editor-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) requestClose();
          }}
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <motion.form
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="persona-editor-title"
            tabIndex={-1}
            onSubmit={(e) => void handleSubmit(e)}
            initial={{ opacity: 0, scale: 0.965, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 6 }}
            transition={SPRING_PANEL}
            className="w-full max-w-[540px] max-h-[92dvh] rounded-xl border border-hairline bg-canvas overflow-hidden flex flex-col focus:outline-none"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
              <h3
                id="persona-editor-title"
                className="text-[14px] font-medium text-primary"
              >
                {isEditing ? "Редактировать персону" : "Новая персона"}
              </h3>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Закрыть"
                className="w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-[var(--inspector-surface-hover)] transition-colors cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>

            {showDiscardConfirm && (
              <div
                role="alert"
                className="px-5 py-2.5 border-b border-warning/35 bg-surface flex items-center justify-between gap-3 text-[12px] shrink-0"
              >
                <span className="text-primary min-w-0">
                  Есть несохранённые изменения. Закрыть без сохранения?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowDiscardConfirm(false)}
                    className="h-7 px-2.5 rounded-md border border-hairline bg-elevated text-secondary hover:text-primary text-[11.5px] font-medium transition-colors cursor-pointer"
                  >
                    Продолжить
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDiscardConfirm(false);
                      onClose();
                    }}
                    className="h-7 px-2.5 rounded-md border border-danger/35 bg-danger-subtle text-danger hover:bg-danger/25 text-[11.5px] font-medium transition-colors cursor-pointer"
                  >
                    Не сохранять
                  </button>
                </div>
              </div>
            )}

            {/* Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
              {error && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-md border border-danger/35 bg-danger-subtle text-[12px] text-danger"
                >
                  {error}
                </div>
              )}

              {/* Top row: 3:4 Portrait left + Name & Private Note right */}
              <div className="flex items-start gap-4">
                {/* 3:4 Portrait dropzone */}
                <div className="w-[114px] shrink-0 flex flex-col gap-1.5">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragOver(true);
                    }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragOver(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handleAvatarFile(file);
                    }}
                    title="Нажмите или перетащите портрет 3:4"
                    className={[
                      "group relative aspect-[3/4] w-full rounded-lg overflow-hidden border transition-colors cursor-pointer",
                      isDragOver
                        ? "border-accent bg-accent-subtle/20"
                        : "border-hairline hover:border-[var(--control-border-off-hover)]",
                    ].join(" ")}
                  >
                    <PersonaPortraitCardVisual
                      name={name || "Персона"}
                      avatarPath={avatarPath}
                      previewUrl={effectivePreview}
                      compactLabel
                      showLabel={!effectivePreview}
                      hideLabelOnGroupHover
                    />
                    <div className="absolute inset-0 bg-black/80 opacity-0 can-hover:group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 flex flex-col items-center justify-center gap-1.5 text-white">
                      <ImagePlusIcon className="w-4 h-4 text-white/75 group-hover:text-white transition-colors" strokeWidth={1.6} />
                      <span className="text-[11px] font-medium text-white/95">
                        {isUploadingAvatar
                          ? "Загрузка…"
                          : effectivePreview
                            ? "Заменить"
                            : "Аватар 3:4"}
                      </span>
                    </div>
                    <div className="hidden touch-ui:flex absolute inset-x-1.5 bottom-1.5 px-2 py-1 rounded-md bg-black/75 border border-white/10 items-center justify-center gap-1 text-[10.5px] font-medium text-white/95 pointer-events-none">
                      <ImagePlusIcon className="w-3 h-3 text-white/75 shrink-0" strokeWidth={1.6} />
                      <span className="truncate">
                        {isUploadingAvatar
                          ? "Загрузка…"
                          : effectivePreview
                            ? "Заменить"
                            : "Фото"}
                      </span>
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPT_AVATAR_IMAGE}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void handleAvatarFile(file);
                    }}
                  />
                  {effectivePreview && (
                    <button
                      type="button"
                      onClick={handleClearAvatar}
                      className="inline-flex items-center justify-center gap-1 py-1 text-[11px] text-muted hover:text-accent transition-colors cursor-pointer"
                    >
                      <DeleteIcon className="w-3 h-3" strokeWidth={1.6} />
                      <span>Убрать фото</span>
                    </button>
                  )}
                </div>

                {/* Right fields */}
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="persona-name-input"
                      className="block text-[12px] font-medium text-secondary"
                    >
                      Имя <span className="text-accent">*</span>
                    </label>
                    <input
                      id="persona-name-input"
                      ref={nameInputRef}
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Например: Кай, Артём, Елена"
                      maxLength={80}
                      className="w-full h-9 px-3 rounded-md bg-recessed border border-hairline focus:border-accent/60 focus:outline-none text-[13px] text-primary placeholder:text-muted/60 transition-colors"
                    />
                    <p className="text-[11px] text-muted leading-snug">
                      Подставляется в контекст модели и макрос{" "}
                      <span className="font-mono text-secondary">
                        {"{{user}}"}
                      </span>
                      .
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="persona-private-note-input"
                      className="flex items-center gap-1.5 text-[12px] font-medium text-secondary"
                    >
                      <span>Приватная пометка / сеттинг</span>
                      <span className="text-[10.5px] font-normal text-muted">
                        (опционально)
                      </span>
                    </label>
                    <input
                      id="persona-private-note-input"
                      type="text"
                      value={privateNote}
                      onChange={(e) => setPrivateNote(e.target.value)}
                      placeholder="Например: Киберпанк · Наёмник"
                      maxLength={100}
                      className="w-full h-9 px-3 rounded-md bg-recessed border border-hairline focus:border-accent/60 focus:outline-none text-[12.5px] text-primary placeholder:text-muted/60 transition-colors"
                    />
                    <p className="flex items-center gap-1 text-[10.5px] text-muted/80 leading-snug">
                      <LockIcon className="w-3 h-3 shrink-0" strokeWidth={1.6} />
                      <span>Только для вас — никогда не отправляется в ИИ.</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Full-width Description */}
              <div className="space-y-1.5">
                <label
                  htmlFor="persona-description-input"
                  className="block text-[12px] font-medium text-secondary"
                >
                  Описание персоны
                </label>
                <textarea
                  id="persona-description-input"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={5}
                  placeholder="Внешность, характер, роль в мире, привычки и контекст, который должна знать модель о вашем персонаже…"
                  className="w-full px-3 py-2.5 rounded-md bg-recessed border border-hairline focus:border-accent/60 focus:outline-none text-[12.5px] text-primary placeholder:text-muted/60 leading-relaxed resize-y min-h-[104px] max-h-[240px] transition-colors"
                />
              </div>

              {/* Default toggle */}
              <label
                className={[
                  "flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-hairline bg-recessed/60",
                  isOnlyPersona
                    ? "opacity-65 cursor-default"
                    : "cursor-pointer hover:border-[var(--control-border-off-hover)] transition-colors",
                ].join(" ")}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isDefault || isOnlyPersona ? (
                    <StarFilledIcon
                      className="w-3.5 h-3.5 shrink-0 text-accent"
                      strokeWidth={1.7}
                    />
                  ) : (
                    <StarIcon
                      className="w-3.5 h-3.5 shrink-0 text-muted"
                      strokeWidth={1.7}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-primary">
                      Персона по умолчанию
                    </div>
                    <div className="text-[11px] text-muted">
                      Автоматически выбирается для новых чатов и кампаний.
                    </div>
                  </div>
                </div>
                <Checkbox
                  checked={isOnlyPersona ? true : isDefault}
                  disabled={isOnlyPersona}
                  ariaLabel="Персона по умолчанию"
                  onChange={setIsDefault}
                />
              </label>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-hairline bg-recessed/40">
              <button
                type="button"
                onClick={requestClose}
                className="h-8 px-3.5 rounded-md border border-hairline text-[12.5px] text-secondary hover:text-primary hover:bg-[var(--inspector-surface-hover)] transition-colors cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={isSaving || isUploadingAvatar || !name.trim()}
                className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-45 text-[12.5px] font-semibold text-on-accent transition-colors cursor-pointer disabled:cursor-default"
              >
                {isSaving ? "Сохранение…" : isEditing ? "Сохранить" : "Создать"}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
