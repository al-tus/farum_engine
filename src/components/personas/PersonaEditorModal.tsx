import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { ImagePlus, Lock, Star, Trash2, X } from "lucide-react";
import {
  invalidateAvatarCache,
  setAvatarCacheEntry,
  useAvatarUrl,
} from "../../hooks/useAvatarUrl";
import { useBackHandler } from "../../lib/backHandler";
import { ACCEPT_AVATAR_IMAGE } from "../../lib/fileAccept";
import { FADE_CRISP, SPRING_PANEL } from "../../lib/motion";
import { isAndroidPlatform } from "../../lib/platform";
import { isTauriRuntime, savePersonaAvatar } from "../../lib/tauriApi";
import type { Persona, PersonaInput } from "../../types";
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

  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const savedAvatarUrl = useAvatarUrl(localPreviewUrl ? null : avatarPath);
  const effectivePreview = localPreviewUrl || savedAvatarUrl;

  useEffect(() => {
    if (!isOpen) return;
    setName(persona?.name ?? "");
    setPrivateNote(persona?.privateNote ?? "");
    setDescription(persona?.description ?? "");
    setIsDefault(persona?.isDefault ?? false);
    setAvatarPath(persona?.avatarPath ?? null);
    setLocalPreviewUrl(null);
    setIsDragOver(false);
    setIsSaving(false);
    setIsUploadingAvatar(false);
    setError(null);

    if (isAndroidPlatform()) return;
    const timer = window.setTimeout(() => {
      nameInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, persona]);

  useBackHandler(isOpen, onClose, 85);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOpen, onClose]);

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
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <motion.form
            onSubmit={(e) => void handleSubmit(e)}
            initial={{ opacity: 0, scale: 0.965, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 6 }}
            transition={SPRING_PANEL}
            className="w-full max-w-[540px] max-h-[92dvh] rounded-xl border border-hairline bg-surface bg-canvas overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
              <h3 className="text-[14px] font-medium text-primary">
                {isEditing ? "Редактировать персону" : "Новая персона"}
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть"
                className="w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-white/[0.04] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
              {error && (
                <div className="px-3 py-2 rounded-md border border-accent/40 bg-accent-subtle/40 text-[12px] text-accent">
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
                        : "border-hairline hover:border-white/25",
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
                    <div className="absolute inset-0 bg-[#080808]/80 opacity-0 can-hover:group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 flex flex-col items-center justify-center gap-1.5 text-primary">
                      <ImagePlus className="w-4 h-4 text-secondary group-hover:text-primary transition-colors" strokeWidth={1.6} />
                      <span className="text-[11px] font-medium text-primary/95">
                        {isUploadingAvatar
                          ? "Загрузка…"
                          : effectivePreview
                            ? "Заменить"
                            : "Аватар 3:4"}
                      </span>
                    </div>
                    <div className="hidden touch-ui:flex absolute inset-x-1.5 bottom-1.5 px-2 py-1 rounded-md bg-black/75 border border-white/10 items-center justify-center gap-1 text-[10.5px] font-medium text-primary/95 pointer-events-none">
                      <ImagePlus className="w-3 h-3 text-secondary shrink-0" strokeWidth={1.6} />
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
                      <Trash2 className="w-3 h-3" strokeWidth={1.6} />
                      <span>Убрать фото</span>
                    </button>
                  )}
                </div>

                {/* Right fields */}
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-medium text-secondary">
                      Имя <span className="text-accent">*</span>
                    </label>
                    <input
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
                    <label className="flex items-center gap-1.5 text-[12px] font-medium text-secondary">
                      <span>Приватная пометка / сеттинг</span>
                      <span className="text-[10.5px] font-normal text-muted">
                        (опционально)
                      </span>
                    </label>
                    <input
                      type="text"
                      value={privateNote}
                      onChange={(e) => setPrivateNote(e.target.value)}
                      placeholder="Например: Киберпанк · Наёмник"
                      maxLength={100}
                      className="w-full h-9 px-3 rounded-md bg-recessed border border-hairline focus:border-accent/60 focus:outline-none text-[12.5px] text-primary placeholder:text-muted/60 transition-colors"
                    />
                    <p className="flex items-center gap-1 text-[10.5px] text-muted/80 leading-snug">
                      <Lock className="w-3 h-3 shrink-0" strokeWidth={1.6} />
                      <span>Только для вас — никогда не отправляется в LLM.</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Full-width Description */}
              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium text-secondary">
                  Описание персоны
                </label>
                <textarea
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
                    : "cursor-pointer hover:border-white/15 transition-colors",
                ].join(" ")}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Star
                    className={[
                      "w-3.5 h-3.5 shrink-0",
                      isDefault || isOnlyPersona
                        ? "text-accent fill-accent/30"
                        : "text-muted",
                    ].join(" ")}
                    strokeWidth={1.7}
                  />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-primary">
                      Персона по умолчанию
                    </div>
                    <div className="text-[11px] text-muted">
                      Автоматически выбирается для новых чатов и кампаний.
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isOnlyPersona ? true : isDefault}
                  disabled={isOnlyPersona}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="accent-[#DB5A42] w-4 h-4 shrink-0 cursor-pointer disabled:cursor-default"
                />
              </label>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-hairline bg-recessed/40">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3.5 rounded-md border border-hairline text-[12.5px] text-secondary hover:text-primary hover:bg-white/[0.04] transition-colors cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={isSaving || isUploadingAvatar || !name.trim()}
                className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-45 text-[12.5px] font-medium text-primary transition-colors cursor-pointer disabled:cursor-default"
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
