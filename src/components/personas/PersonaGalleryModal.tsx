import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Check, Pencil, Plus, Search, Star, Trash2, X } from "lucide-react";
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
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setError(null);
    const timer = window.setTimeout(() => {
      searchRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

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

  useBackHandler(isOpen, onClose, 70);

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
            initial={{ opacity: 0, scale: 0.965, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 8 }}
            transition={SPRING_PANEL}
            className="w-full h-full max-w-none max-h-none rounded-none border-0 md:h-auto md:max-w-[760px] md:max-h-[82vh] md:rounded-xl md:border md:border-hairline bg-surface bg-canvas shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-hairline shrink-0">
              <div className="min-w-0">
                <h3 className="text-[14.5px] font-medium text-primary">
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
                  className="h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-[12px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                  <span>Новая персона</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть галерею"
                  className="w-8 h-8 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-white/[0.04] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>
            </div>

            {/* Search bar */}
            <div className="px-5 py-3 border-b border-hairline/70 shrink-0">
              <div className="relative">
                <Search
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
                <div className="mt-2 px-3 py-1.5 rounded-md border border-accent/40 bg-accent-subtle/40 text-[12px] text-accent">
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
                            : "border-hairline hover:border-white/25",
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
                                <Star
                                  className="w-2.5 h-2.5 fill-current"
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
                                className="w-5 h-5 rounded-full bg-accent text-primary flex items-center justify-center"
                              >
                                <Check className="w-3 h-3" strokeWidth={2.2} />
                              </span>
                            )}
                          </div>

                          {/* Top-right hover actions (always visible on touch devices) */}
                          <div className="absolute top-2 right-2 z-10 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 touch-ui:opacity-100 transition-opacity duration-150">
                            {!persona.isDefault && (
                              <button
                                type="button"
                                onClick={(e) =>
                                  void handleSetDefaultClick(e, persona)
                                }
                                title="Сделать по умолчанию"
                                aria-label="Сделать по умолчанию"
                                className="w-6 h-6 rounded-md bg-black/70 hover:bg-black/90 border border-white/15 flex items-center justify-center text-secondary hover:text-accent transition-colors cursor-pointer"
                              >
                                <Star className="w-3 h-3" strokeWidth={1.7} />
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
                              className="w-6 h-6 rounded-md bg-black/70 hover:bg-black/90 border border-white/15 flex items-center justify-center text-secondary hover:text-primary transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" strokeWidth={1.7} />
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
                              aria-label="Удалить персону"
                              className="w-6 h-6 rounded-md bg-black/70 hover:bg-accent/80 border border-white/15 flex items-center justify-center text-secondary hover:text-primary disabled:opacity-35 disabled:hover:bg-black/70 transition-colors cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-3 h-3" strokeWidth={1.7} />
                            </button>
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
