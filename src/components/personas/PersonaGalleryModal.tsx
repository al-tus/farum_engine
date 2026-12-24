import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  CheckIcon,
  CloseIcon,
  DeleteIcon,
  EditIcon,
  PlusIcon,
  SearchIcon,
  StarFilledIcon,
  StarIcon,
} from "../ui/Icons";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import { useBackHandler } from "../../lib/backHandler";
import { FADE_CRISP, SPRING_PANEL } from "../../lib/motion";
import type { Persona } from "../../types";
import { PersonaPortraitCardVisual } from "./PersonaAvatar";

interface PersonaGalleryModalProps {
  isOpen: boolean;
  mode: "chat" | "settings";
  personas: Persona[];
  activePersonaId: string | null;
  onClose: () => void;
  onSelect: (persona: Persona) => void | Promise<void>;
  onCreate: () => void;
  onEdit: (persona: Persona) => void;
  onSetDefault: (persona: Persona) => void | Promise<void>;
  onDelete: (persona: Persona) => void | Promise<void>;
}

export function PersonaGalleryModal({
  isOpen,
  mode,
  personas,
  activePersonaId,
  onClose,
  onSelect,
  onCreate,
  onEdit,
  onSetDefault,
  onDelete,
}: PersonaGalleryModalProps) {
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const deleteResetTimerRef = useRef<number | null>(null);

  const clearDeleteResetTimer = () => {
    if (deleteResetTimerRef.current !== null) {
      window.clearTimeout(deleteResetTimerRef.current);
      deleteResetTimerRef.current = null;
    }
  };

  useDialogFocusTrap(isOpen, dialogRef, { initialFocusRef: searchRef });
  useBackHandler(isOpen, onClose, 70);

  useEffect(() => {
    if (!isOpen) {
      clearDeleteResetTimer();
      setConfirmDeleteId(null);
      return;
    }
    setQuery("");
    setError(null);
    setConfirmDeleteId(null);
  }, [isOpen]);

  useEffect(() => {
    return () => {
      clearDeleteResetTimer();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (confirmDeleteId) {
          clearDeleteResetTimer();
          setConfirmDeleteId(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOpen, confirmDeleteId, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return personas;
    return personas.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.privateNote.toLowerCase().includes(q)
    );
  }, [personas, query]);

  const canDelete = personas.length > 1;

  const handleCardSelect = async (persona: Persona) => {
    setError(null);
    setBusyId(persona.id);
    try {
      await onSelect(persona);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось выбрать персону."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteClick = async (
    e: React.MouseEvent,
    persona: Persona
  ) => {
    e.stopPropagation();
    if (!canDelete) return;
    if (confirmDeleteId !== persona.id) {
      clearDeleteResetTimer();
      setConfirmDeleteId(persona.id);
      deleteResetTimerRef.current = window.setTimeout(() => {
        setConfirmDeleteId((current) =>
          current === persona.id ? null : current
        );
        deleteResetTimerRef.current = null;
      }, 4500);
      return;
    }
    clearDeleteResetTimer();
    setConfirmDeleteId(null);
    setError(null);
    setBusyId(persona.id);
    try {
      await onDelete(persona);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось удалить персону."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSetDefaultClick = async (
    e: React.MouseEvent,
    persona: Persona
  ) => {
    e.stopPropagation();
    if (persona.isDefault) return;
    setError(null);
    setBusyId(persona.id);
    try {
      await onSetDefault(persona);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось назначить персону по умолчанию."
      );
    } finally {
      setBusyId(null);
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="persona-gallery-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-0 md:p-4"
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="persona-gallery-title"
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.965, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 8 }}
            transition={SPRING_PANEL}
            className="w-full h-full max-w-none max-h-none rounded-none border-0 md:h-auto md:max-w-[760px] md:max-h-[82vh] md:rounded-xl md:border md:border-hairline bg-canvas shadow-2xl flex flex-col overflow-hidden focus:outline-none"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-hairline shrink-0">
              <div className="min-w-0">
                <h3
                  id="persona-gallery-title"
                  className="text-[14.5px] font-medium text-primary"
                >
                  Все персоны
                </h3>
                <p className="text-[11.5px] text-muted">
                  {mode === "chat"
                    ? "Выберите персону для текущего чата"
                    : "Выберите персону для просмотра или редактирования"}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onCreate}
                  className="h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-[12px] font-semibold text-on-accent inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <PlusIcon className="w-3.5 h-3.5" strokeWidth={1.8} />
                  <span>Новая персона</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть галерею"
                  className="w-8 h-8 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-[var(--inspector-surface-hover)] transition-colors cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>
            </div>

            {/* Search bar */}
            <div className="px-5 py-3 border-b border-hairline/70 shrink-0">
              <div className="relative">
                <SearchIcon
                  className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.6}
                />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Поиск по имени или пометке сеттинга…"
                  className="w-full h-9 pl-9 pr-3 rounded-md bg-recessed border border-hairline focus:border-accent/60 focus:outline-none text-[12.5px] text-primary placeholder:text-muted/60 transition-colors"
                />
              </div>
              {error && (
                <div
                  role="alert"
                  className="mt-2 px-3 py-1.5 rounded-md border border-danger/35 bg-danger-subtle text-[12px] text-danger"
                >
                  {error}
                </div>
              )}
            </div>

            {/* Scrollable 3:4 card grid */}
            <div className="flex-1 overflow-y-auto p-5">
              {filtered.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-muted">
                  По запросу «{query}» персоны не найдены.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                  {filtered.map((persona) => {
                    const isActive = persona.id === activePersonaId;
                    const isBusy = busyId === persona.id;
                    return (
                      <div
                        key={persona.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => void handleCardSelect(persona)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            void handleCardSelect(persona);
                          }
                        }}
                        className={[
                          "group relative flex flex-col rounded-lg overflow-hidden border bg-recessed/50 transition-all duration-150 cursor-pointer focus:outline-none",
                          isActive
                            ? "border-accent ring-1 ring-accent/40"
                            : "border-hairline hover:border-[var(--control-border-off-hover)]",
                          isBusy ? "opacity-60 pointer-events-none" : "",
                        ].join(" ")}
                      >
                        <div className="relative aspect-[3/4] w-full overflow-hidden">
                          <PersonaPortraitCardVisual
                            name={persona.name}
                            avatarPath={persona.avatarPath}
                          />

                          {/* Top-left badges */}
                          <div className="absolute top-2 left-2 flex items-center gap-1 z-10">
                            {persona.isDefault && (
                              <span
                                title="Персона по умолчанию"
                                className="w-5 h-5 rounded-full bg-black/65 backdrop-blur-sm border border-white/10 flex items-center justify-center text-accent"
                              >
                                <StarFilledIcon
                                  className="w-2.5 h-2.5"
                                  strokeWidth={1.8}
                                />
                              </span>
                            )}
                            {isActive && (
                              <span
                                title={
                                  mode === "chat"
                                    ? "Активна в чате"
                                    : "Выбрана"
                                }
                                className="w-5 h-5 rounded-full bg-accent text-on-accent font-semibold flex items-center justify-center"
                              >
                                <CheckIcon className="w-3 h-3" strokeWidth={2.2} />
                              </span>
                            )}
                          </div>

                          {/* Top-right hover actions (always visible on touch devices or during delete confirm) */}
                          <div
                            className={[
                              "absolute top-2 right-2 z-10 flex items-center gap-1 transition-opacity duration-150",
                              confirmDeleteId === persona.id
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100 focus-within:opacity-100 touch-ui:opacity-100",
                            ].join(" ")}
                          >
                            {confirmDeleteId === persona.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    clearDeleteResetTimer();
                                    setConfirmDeleteId(null);
                                  }}
                                  aria-label={`Отменить удаление ${persona.name}`}
                                  className="h-6 px-1.5 rounded-md bg-black/80 hover:bg-black/95 border border-white/15 text-[10.5px] text-white/80 hover:text-white transition-colors cursor-pointer"
                                >
                                  Отмена
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    void handleDeleteClick(e, persona)
                                  }
                                  title="Нажмите ещё раз для удаления"
                                  aria-label={`Подтвердить удаление ${persona.name}`}
                                  className="h-6 px-2 rounded-md bg-danger-subtle hover:bg-danger/25 border border-danger/45 flex items-center justify-center gap-1 text-[10.5px] font-medium text-danger transition-colors cursor-pointer"
                                >
                                  <DeleteIcon className="w-3 h-3" strokeWidth={1.7} />
                                  <span>Удалить</span>
                                </button>
                              </>
                            ) : (
                              <>
                                {!persona.isDefault && (
                                  <button
                                    type="button"
                                    onClick={(e) =>
                                      void handleSetDefaultClick(e, persona)
                                    }
                                    title="Сделать по умолчанию"
                                    aria-label="Сделать по умолчанию"
                                    className="w-6 h-6 rounded-md bg-black/70 hover:bg-black/90 border border-white/15 flex items-center justify-center text-white/80 hover:text-accent transition-colors cursor-pointer"
                                  >
                                    <StarIcon className="w-3 h-3" strokeWidth={1.7} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onEdit(persona);
                                  }}
                                  title="Редактировать"
                                  aria-label="Редактировать"
                                  className="w-6 h-6 rounded-md bg-black/70 hover:bg-black/90 border border-white/15 flex items-center justify-center text-white/80 hover:text-white transition-colors cursor-pointer"
                                >
                                  <EditIcon className="w-3 h-3" strokeWidth={1.7} />
                                </button>
                                <button
                                  type="button"
                                  disabled={!canDelete}
                                  onClick={(e) =>
                                    void handleDeleteClick(e, persona)
                                  }
                                  title={
                                    canDelete
                                      ? "Удалить персону"
                                      : "Нельзя удалить единственную персону"
                                  }
                                  aria-label={`Удалить персону ${persona.name}`}
                                  className="w-6 h-6 rounded-md bg-black/70 hover:bg-danger-subtle border border-white/15 hover:border-danger/45 flex items-center justify-center text-white/80 hover:text-danger disabled:opacity-35 disabled:hover:bg-black/70 disabled:hover:border-white/15 disabled:hover:text-white/80 transition-colors cursor-pointer disabled:cursor-not-allowed"
                                >
                                  <DeleteIcon className="w-3 h-3" strokeWidth={1.7} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Subtle footer meta */}
                        {persona.privateNote && (
                          <div className="px-2.5 py-1.5 border-t border-hairline/70 bg-recessed/80">
                            <div className="text-[11px] text-muted truncate">
                              {persona.privateNote}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
