import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { readAvatarFile } from "../../lib/avatarUpload";
import { useDialogLayer } from "../../hooks/useDialogLayer";
import {
  invalidateAvatarCache,
  setAvatarCacheEntry,
  useAvatarUrl,
} from "../../hooks/useAvatarUrl";
import { ACCEPT_AVATAR_IMAGE } from "../../lib/fileAccept";
import { getInitials } from "../../lib/format";
import { FADE_CRISP, SPRING_PANEL } from "../../lib/motion";
import { isAndroidPlatform } from "../../lib/platform";
import { isTauriRuntime, savePersonaAvatar } from "../../lib/tauriApi";
import type { Persona, PersonaInput } from "../../types";
import { MobileSwitch } from "../mobile/MobileSwitch";
import {
  TextArea,
  TextInput,
  DiscardChangesBar,
  ModalHeader,
  ModalShell,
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

  const handleDismiss = () => {
    if (showDiscardConfirm) {
      setShowDiscardConfirm(false);
    } else {
      requestClose();
    }
  };

  // Desktop dismissal lives in <ModalShell>.
  useDialogLayer({
    isOpen: isOpen && isCompact,
    layer: "nested",
    containerRef: dialogRef,
    onDismiss: handleDismiss,
    initialFocusRef: isAndroidPlatform() ? undefined : nameInputRef,
  });

  const handleAvatarFile = async (file: File) => {
    setError(null);
    if (file.size > MAX_AVATAR_BYTES) {
      setError("Файл слишком большой (максимум 12 МБ).");
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const { bytes, previewUrl: dataUrl } = await readAvatarFile(file);
      if (isTauriRuntime()) {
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
            className="fixed inset-0 z-layer-nested flex flex-col justify-end"
          >
            <motion.button
              type="button"
              aria-label="Закрыть"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE_CRISP}
              onClick={requestClose}
              className="absolute inset-0 bg-backdrop border-0 cursor-default"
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
              className="relative z-10 w-full max-h-[88dvh] bg-surface rounded-t-[var(--radius-sheet)] border-t border-hairline flex flex-col overflow-hidden text-primary overscroll-contain shadow-[var(--shadow-sheet)]"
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
                  className="w-[38px] h-1 rounded-[2px] bg-secondary/35 self-center"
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
                    className="w-9 h-9 shrink-0 rounded-full bg-elevated active:bg-hover text-secondary flex items-center justify-center cursor-pointer"
                  >
                    <CloseIcon className="w-5 h-5" strokeWidth={1.8} />
                  </button>
                </div>
              </div>

              {/* Scrollable body */}
              <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 py-4.5 flex flex-col gap-4">
                {showDiscardConfirm && (
                  <DiscardChangesBar
                    touch
                    onContinue={() => setShowDiscardConfirm(false)}
                    onDiscard={() => {
                      setShowDiscardConfirm(false);
                      onClose();
                    }}
                  />
                )}

                {error && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-[var(--radius-touch)] border border-danger/35 bg-danger-subtle text-[13px] text-danger"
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
                      className="relative w-[84px] h-[84px] rounded-[var(--radius-card)] border border-dashed border-hairline bg-recessed text-secondary flex items-center justify-center text-[22px] font-semibold overflow-hidden cursor-pointer"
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
                      <CameraIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </span>
                    {effectivePreview && (
                      <button
                        type="button"
                        aria-label="Удалить фото"
                        onClick={handleClearAvatar}
                        className="absolute -top-1.5 -right-1.5 w-7 h-7 rounded-full bg-elevated border border-hairline text-primary flex items-center justify-center cursor-pointer"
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
                      className="w-full h-12 px-3.5 rounded-[var(--radius-touch)] border border-hairline bg-recessed text-[16px] text-primary placeholder:text-secondary focus:border-accent"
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
                    className="w-full h-12 px-3.5 rounded-[var(--radius-touch)] border border-hairline bg-recessed text-[15px] text-primary placeholder:text-secondary focus:border-accent"
                  />
                  <div className="px-0.5 flex items-center gap-1.5 text-[12px] text-secondary">
                    <LockIcon className="w-[13px] h-[13px] shrink-0" strokeWidth={1.6} />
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
                    className="w-full px-3.5 py-3 rounded-[var(--radius-touch)] border border-hairline bg-recessed text-[15px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={insertUserMacro}
                    className="self-start h-8 px-3 rounded-full border border-hairline bg-recessed active:bg-elevated text-primary text-[12px] cursor-pointer"
                  >
                    + {"{{user}}"}
                  </button>
                </div>

                {/* Default persona switch card */}
                <div
                  className={[
                    "p-3.5 rounded-[var(--radius-card)] border flex items-center gap-3",
                    effectiveDefault
                      ? "border-accent/35 bg-accent-surface"
                      : "border-hairline bg-recessed",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "w-9 h-9 shrink-0 rounded-[var(--radius-touch)] flex items-center justify-center",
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
                    "w-full h-[52px] rounded-full text-[16px] font-semibold transition-colors cursor-pointer disabled:cursor-default",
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

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={requestClose}
      onDismiss={handleDismiss}
      layer="nested"
      initialFocusRef={isAndroidPlatform() ? undefined : nameInputRef}
      onSubmit={(e) => void handleSubmit(e)}
      className="w-full max-w-[540px] max-h-[88dvh]"
    >
      {isOpen && (
        <>
          <ModalHeader
            title={isEditing ? "Редактировать персону" : "Новая персона"}
            onClose={requestClose}
          />

          {showDiscardConfirm && (
            <DiscardChangesBar
              onContinue={() => setShowDiscardConfirm(false)}
              onDiscard={() => {
                setShowDiscardConfirm(false);
                onClose();
              }}
            />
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
                  aria-label={
                    effectivePreview
                      ? "Заменить портрет персоны"
                      : "Загрузить портрет персоны (3:4)"
                  }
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
                  <div className="hidden touch-ui:flex absolute inset-x-1.5 bottom-1.5 px-2 py-1 rounded-md bg-black/75 border border-white/10 items-center justify-center gap-1 text-[11px] font-medium text-white/95 pointer-events-none">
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
                    className="inline-flex items-center justify-center gap-1 py-1 text-[11px] text-secondary hover:text-accent transition-colors cursor-pointer"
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
                  <TextInput
                    id="persona-name-input"
                    ref={nameInputRef}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Например: Кай, Артём, Елена"
                    maxLength={80}
                  />
                  <p className="text-[11px] text-secondary leading-snug">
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
                    <span className="text-[11px] font-normal text-secondary">
                      (опционально)
                    </span>
                  </label>
                  <TextInput
                    id="persona-private-note-input"
                    value={privateNote}
                    onChange={(e) => setPrivateNote(e.target.value)}
                    placeholder="Например: Киберпанк · Наёмник"
                    maxLength={100}
                  />
                  <p className="flex items-center gap-1 text-[11px] text-secondary leading-snug">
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
              <TextArea
                id="persona-description-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={5}
                placeholder="Внешность, характер, роль в мире, привычки и контекст, который должна знать модель о вашем персонаже…"
                className="leading-relaxed min-h-[104px] max-h-[240px]"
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
                    strokeWidth={1.6}
                  />
                ) : (
                  <StarIcon
                    className="w-3.5 h-3.5 shrink-0 text-secondary"
                    strokeWidth={1.6}
                  />
                )}
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-primary">
                    Персона по умолчанию
                  </div>
                  <div className="text-[11px] text-secondary">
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
              className="h-8 px-3.5 rounded-md border border-hairline text-[12.5px] text-secondary hover:text-primary hover:bg-hover transition-colors cursor-pointer"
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
        </>
      )}
    </ModalShell>
  );
}
