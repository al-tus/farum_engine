import { useEffect, useMemo, useRef, useState } from "react";
import {
  DeleteIcon,
  EditIcon,
  LockIcon,
  MoreIcon,
  PlusIcon,
  StarFilledIcon,
  StarIcon,
} from "../ui/Icons";
import { useChat } from "../../context/ChatContext";
import type { Persona, PersonaInput } from "../../types";
import { PersonaPortraitCardVisual } from "./PersonaAvatar";
import { PersonaEditorModal } from "./PersonaEditorModal";
import { PersonaGalleryModal } from "./PersonaGalleryModal";

const MAX_VISIBLE_CARDS = 5;
const STRIP_HEIGHT_PX = 140;
const REST_CARD_WIDTH_PX = 105;
const CARD_GAP_PX = 6;
const ACTION_CARD_WIDTH_PX = 36;

export function PersonaSettingsStrip() {
  const {
    personas,
    defaultPersona,
    savePersona,
    removePersona,
    setDefaultPersona,
  } = useChat();

  const [selectedId, setSelectedId] = useState<string | null>(
    () => defaultPersona?.id ?? personas[0]?.id ?? null
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    persona: Persona | null;
  }>({ open: false, persona: null });
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const deleteResetTimerRef = useRef<number | null>(null);

  const clearDeleteResetTimer = () => {
    if (deleteResetTimerRef.current !== null) {
      window.clearTimeout(deleteResetTimerRef.current);
      deleteResetTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearDeleteResetTimer();
    };
  }, []);

  useEffect(() => {
    clearDeleteResetTimer();
    setConfirmDeleteId(null);
  }, [selectedId]);

  // Keep selectedId valid if personas list changes (e.g. after delete or initial load)
  useEffect(() => {
    if (personas.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !personas.some((p) => p.id === selectedId)) {
      setSelectedId(defaultPersona?.id ?? personas[0].id);
    }
  }, [personas, selectedId, defaultPersona]);

  const visiblePersonas = useMemo(
    () => personas.slice(0, MAX_VISIBLE_CARDS),
    [personas]
  );
  const visibleCount = visiblePersonas.length;
  const hiddenCount = Math.max(0, personas.length - MAX_VISIBLE_CARDS);
  const sixthPersona = personas[MAX_VISIBLE_CARDS] ?? null;

  const trackWidthPx =
    visibleCount * REST_CARD_WIDTH_PX +
    Math.max(0, visibleCount - 1) * CARD_GAP_PX;
  const rightControlsWidthPx =
    (hiddenCount > 0 ? ACTION_CARD_WIDTH_PX + CARD_GAP_PX : 0) +
    ACTION_CARD_WIDTH_PX +
    (visibleCount > 0 ? CARD_GAP_PX : 0);

  // Delicate tactile breath (~14-18% wider on hover) while keeping sum === visibleCount
  // so sibling compression stays gentle and outer right-edge buttons never move.
  const activeExpandId =
    hoveredId && visiblePersonas.some((p) => p.id === hoveredId)
      ? hoveredId
      : focusedId && visiblePersonas.some((p) => p.id === focusedId)
        ? focusedId
        : null;
  const expandBoost =
    visibleCount <= 1
      ? 0
      : Math.min(0.18, 0.14 + (visibleCount - 2) * 0.0133);
  const siblingShrink =
    visibleCount > 1 ? expandBoost / (visibleCount - 1) : 0;

  const selectedPersona = useMemo(
    () =>
      personas.find((p) => p.id === selectedId) ??
      defaultPersona ??
      personas[0] ??
      null,
    [personas, selectedId, defaultPersona]
  );

  const canDelete = personas.length > 1;

  const handleSave = async (input: PersonaInput): Promise<Persona> => {
    const saved = await savePersona(input);
    setSelectedId(saved.id);
    setActionError(null);
    return saved;
  };

  const handleSetDefault = async (persona: Persona) => {
    if (persona.isDefault || isBusy) return;
    setActionError(null);
    setIsBusy(true);
    try {
      await setDefaultPersona(persona.id);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Не удалось назначить персону по умолчанию."
      );
    } finally {
      setIsBusy(false);
    }
  };

  const executeDelete = async (persona: Persona) => {
    if (!canDelete || isBusy) return;
    setActionError(null);
    setIsBusy(true);
    try {
      await removePersona(persona.id);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Не удалось удалить персону."
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteClick = async (persona: Persona) => {
    if (!canDelete || isBusy) return;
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
    await executeDelete(persona);
  };

  return (
    <div className="space-y-3">
      {/* Elastic horizontal 3:4 portrait strip */}
      <div
        className="flex items-stretch w-full select-none"
        style={{ height: `${STRIP_HEIGHT_PX}px`, gap: `${CARD_GAP_PX}px` }}
      >
        {visibleCount > 0 && (
          <div
            className="flex items-stretch h-full min-w-0 shrink"
            style={{
              width: `${trackWidthPx}px`,
              maxWidth: `calc(100% - ${rightControlsWidthPx}px)`,
              gap: `${CARD_GAP_PX}px`,
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setHoveredId(null);
            }}
          >
            {visiblePersonas.map((persona) => {
              const isSelected = persona.id === selectedPersona?.id;
              const isExpanded = activeExpandId === persona.id;
              const grow =
                visibleCount > 1 && activeExpandId
                  ? isExpanded
                    ? 1 + expandBoost
                    : 1 - siblingShrink
                  : 1;

              return (
                <button
                  key={persona.id}
                  type="button"
                  data-press="card"
                  onClick={() => {
                    setActionError(null);
                    setSelectedId(persona.id);
                  }}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") setHoveredId(persona.id);
                  }}
                  onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible")) {
                      setFocusedId(persona.id);
                    }
                  }}
                  onBlur={() =>
                    setFocusedId((prev) => (prev === persona.id ? null : prev))
                  }
                  style={{
                    flexGrow: grow,
                    flexShrink: 1,
                    flexBasis: 0,
                    transition:
                      "flex-grow 320ms cubic-bezier(0.22, 1, 0.36, 1), border-color 160ms ease, box-shadow 160ms ease",
                  }}
                  title={
                    persona.privateNote
                      ? `${persona.name} — ${persona.privateNote}`
                      : persona.name
                  }
                  className={[
                    "group relative h-full min-w-0 rounded-lg overflow-hidden border text-left cursor-pointer focus:outline-none",
                    isSelected
                      ? "border-accent ring-1 ring-accent/35"
                      : "border-hairline hover:border-[var(--control-border-off-hover)]",
                  ].join(" ")}
                >
                  <PersonaPortraitCardVisual
                    name={persona.name}
                    avatarPath={persona.avatarPath}
                    compactLabel
                  />

                  {persona.isDefault && (
                    <span
                      title="Персона по умолчанию"
                      className="pointer-events-none absolute top-1.5 right-1.5 z-10 w-5 h-5 rounded-full bg-black/65 backdrop-blur-sm border border-white/10 flex items-center justify-center text-accent"
                    >
                      <StarFilledIcon
                        className="w-2.5 h-2.5"
                        strokeWidth={1.8}
                      />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Ellipsis card -> opens Gallery when > 5 personas */}
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setIsGalleryOpen(true)}
            title={`Показать все персоны (${personas.length})`}
            aria-label={`Показать все персоны (${personas.length})`}
            style={{ width: `${ACTION_CARD_WIDTH_PX}px` }}
            className="group relative h-full shrink-0 rounded-lg overflow-hidden border border-hairline hover:border-[var(--control-border-off-hover)] bg-recessed flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors duration-150"
          >
            {sixthPersona && (
              <div className="pointer-events-none absolute inset-0 scale-110 blur-[6px] opacity-35">
                <PersonaPortraitCardVisual
                  name={sixthPersona.name}
                  avatarPath={sixthPersona.avatarPath}
                  showLabel={false}
                />
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-black/45 group-hover:bg-black/30 transition-colors duration-150" />
            <MoreIcon
              className="relative z-10 w-4 h-4 text-white/85 group-hover:text-white transition-colors duration-150"
              strokeWidth={1.8}
            />
            <span className="relative z-10 text-[10px] font-mono text-white/75 group-hover:text-white transition-colors duration-150">
              +{hiddenCount}
            </span>
          </button>
        )}

        {/* Right-edge persistent '+' card */}
        <button
          type="button"
          onClick={() => setEditorState({ open: true, persona: null })}
          title="Создать новую персону"
          aria-label="Создать новую персону"
          style={{ width: `${ACTION_CARD_WIDTH_PX}px` }}
          className="h-full shrink-0 rounded-lg border border-dashed border-hairline hover:border-accent/60 bg-recessed/50 hover:bg-accent-subtle/20 flex items-center justify-center text-secondary hover:text-accent transition-colors duration-150 cursor-pointer"
        >
          <PlusIcon className="w-4 h-4" strokeWidth={1.8} />
        </button>
      </div>

      {/* Compact preview panel for the selected persona */}
      {selectedPersona && (
        <div className="rounded-lg border border-hairline bg-recessed/55 px-3.5 py-3 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[13.5px] font-medium text-primary truncate">
                  {selectedPersona.name}
                </span>
                {selectedPersona.isDefault && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-accent-subtle/60 border border-accent/30 text-[10.5px] text-accent">
                    <StarFilledIcon
                      className="w-2.5 h-2.5"
                      strokeWidth={1.8}
                    />
                    <span>По умолчанию</span>
                  </span>
                )}
              </div>
              {selectedPersona.privateNote && (
                <div className="mt-0.5 flex items-center gap-1 text-[11.5px] text-secondary truncate">
                  <LockIcon className="w-3 h-3 shrink-0 opacity-75" strokeWidth={1.6} />
                  <span className="truncate">{selectedPersona.privateNote}</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!selectedPersona.isDefault && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleSetDefault(selectedPersona)}
                  className="h-7 px-2.5 rounded-md border border-hairline hover:border-accent/50 bg-surface/60 text-[11.5px] text-secondary hover:text-primary inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-45"
                >
                  <StarIcon className="w-3 h-3" strokeWidth={1.6} />
                  <span>По умолчанию</span>
                </button>
              )}
              {confirmDeleteId === selectedPersona.id ? (
                <>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      clearDeleteResetTimer();
                      setConfirmDeleteId(null);
                    }}
                    aria-label={`Отменить удаление ${selectedPersona.name}`}
                    className="h-7 px-2.5 rounded-md border border-hairline bg-surface/60 text-[11.5px] text-secondary hover:text-primary transition-colors cursor-pointer disabled:opacity-45"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    disabled={!canDelete || isBusy}
                    onClick={() => void handleDeleteClick(selectedPersona)}
                    title="Нажмите ещё раз для удаления"
                    aria-label={`Подтвердить удаление ${selectedPersona.name}`}
                    className="h-7 px-2.5 rounded-md border border-danger/45 bg-danger-subtle hover:bg-danger/25 text-danger text-[11.5px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <DeleteIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    <span>Удалить</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setEditorState({ open: true, persona: selectedPersona })
                    }
                    className="h-7 px-2.5 rounded-md border border-hairline hover:border-[var(--control-border-off-hover)] bg-surface/60 text-[11.5px] text-secondary hover:text-primary inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <EditIcon className="w-3 h-3" strokeWidth={1.6} />
                    <span>Редактировать</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canDelete || isBusy}
                    onClick={() => void handleDeleteClick(selectedPersona)}
                    title={
                      canDelete
                        ? "Удалить персону"
                        : "Нельзя удалить единственную персону"
                    }
                    aria-label={`Удалить персону ${selectedPersona.name}`}
                    className="h-7 w-7 rounded-md border border-hairline hover:border-danger/45 hover:bg-danger-subtle bg-surface/60 text-secondary hover:text-danger disabled:opacity-35 disabled:hover:border-hairline disabled:hover:bg-surface/60 disabled:hover:text-secondary flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <DeleteIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                </>
              )}
            </div>
          </div>

          {selectedPersona.description ? (
            <p className="text-[12px] text-secondary leading-relaxed line-clamp-3 whitespace-pre-wrap">
              {selectedPersona.description}
            </p>
          ) : (
            <p className="text-[11.5px] text-secondary italic">
              Описание не задано — модель получит только имя персоны.
            </p>
          )}

          {actionError && (
            <div
              role="alert"
              className="px-3 py-2 rounded-md border border-danger/35 bg-danger-subtle text-[12px] text-danger"
            >
              {actionError}
            </div>
          )}
        </div>
      )}

      <PersonaGalleryModal
        isOpen={isGalleryOpen}
        mode="settings"
        personas={personas}
        activePersonaId={selectedPersona?.id ?? null}
        onClose={() => setIsGalleryOpen(false)}
        onSelect={(p) => setSelectedId(p.id)}
        onCreate={() => {
          setIsGalleryOpen(false);
          setEditorState({ open: true, persona: null });
        }}
        onEdit={(p) => setEditorState({ open: true, persona: p })}
        onSetDefault={(p) => handleSetDefault(p)}
        onDelete={(p) => executeDelete(p)}
      />

      <PersonaEditorModal
        isOpen={editorState.open}
        persona={editorState.persona}
        isOnlyPersona={
          Boolean(editorState.persona) && personas.length <= 1
        }
        onClose={() => setEditorState({ open: false, persona: null })}
        onSave={handleSave}
      />
    </div>
  );
}
