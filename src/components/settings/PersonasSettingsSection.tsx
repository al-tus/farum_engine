import { useEffect, useRef, useState } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DeleteIcon,
  EditIcon,
  LockIcon,
  PlusIcon,
  StarFilledIcon,
  StarIcon,
} from "../ui/Icons";
import { useChat } from "../../context/ChatContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { estimateTokens, getInitials } from "../../lib/format";
import type { Persona, PersonaInput } from "../../types";
import { PersonaEditorModal } from "../personas/PersonaEditorModal";

function PersonaChip({
  persona,
  isSelected,
  onSelect,
}: {
  persona: Persona;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const avatarUrl = useAvatarUrl(persona.avatarPath);

  return (
    <button
      type="button"
      data-press="card"
      onClick={onSelect}
      className={[
        "w-[184px] shrink-0 px-3 py-2.5 rounded-[10px] border flex items-center gap-2.5 text-left transition-colors duration-150 cursor-pointer",
        isSelected
          ? "bg-accent-surface border-accent/45 text-primary"
          : "bg-[var(--inspector-card-bg)] border-hairline hover:border-[var(--control-border-off-hover)] text-primary/85",
      ].join(" ")}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={persona.name}
          draggable={false}
          className={[
            "w-8 h-8 rounded-[8px] object-cover shrink-0 border select-none",
            isSelected ? "border-accent/45" : "border-hairline",
          ].join(" ")}
        />
      ) : (
        <span
          className={[
            "w-8 h-8 rounded-[8px] shrink-0 flex items-center justify-center text-[12px] font-semibold border select-none",
            isSelected
              ? "bg-accent/15 border-accent/40 text-accent"
              : "bg-[var(--inspector-chip-bg)] border-hairline text-muted",
          ].join(" ")}
        >
          {getInitials(persona.name).slice(0, 1)}
        </span>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 min-w-0">
          <span className="text-[13px] font-medium truncate">
            {persona.name}
          </span>
          {persona.isDefault && (
            <StarFilledIcon
              className="w-3 h-3 text-accent shrink-0"
              strokeWidth={1.6}
            />
          )}
        </div>
        <div className="text-[11px] text-muted truncate mt-0.5">
          {persona.isDefault
            ? "По умолчанию"
            : persona.privateNote.trim() || "Без заметки"}
        </div>
      </div>
    </button>
  );
}

function SelectedPersonaDetailCard({
  persona,
  canDelete,
  onEdit,
  onSetDefault,
  onDelete,
}: {
  persona: Persona;
  canDelete: boolean;
  onEdit: () => void;
  onSetDefault: () => void;
  onDelete: () => void;
}) {
  const avatarUrl = useAvatarUrl(persona.avatarPath);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [persona.id]);

  const descTokens = estimateTokens(persona.description.trim());

  return (
    <div className="rounded-[12px] bg-[var(--inspector-card-bg)] border border-hairline overflow-hidden">
      <div className="p-[18px] flex flex-col sm:flex-row gap-5 items-stretch">
        {/* Left 3:4 Portrait */}
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={persona.name}
            draggable={false}
            className="w-[144px] h-[196px] rounded-[10px] object-cover border border-hairline shrink-0 select-none"
          />
        ) : (
          <div className="w-[144px] h-[196px] rounded-[10px] bg-[var(--inspector-input-bg)] border border-hairline flex items-center justify-center text-[32px] font-semibold text-muted shrink-0 select-none">
            {getInitials(persona.name)}
          </div>
        )}

        {/* Right Info matching 196px portrait height */}
        <div className="flex-1 min-w-0 sm:h-[196px] flex flex-col gap-2.5 overflow-hidden">
          <div className="flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[16px] font-semibold text-primary truncate">
                  {persona.name}
                </h3>
                {persona.isDefault && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-accent-surface border border-accent/35 text-accent text-[11px] font-medium shrink-0">
                    <StarFilledIcon
                      className="w-2.5 h-2.5 text-accent"
                      strokeWidth={1.6}
                    />
                    <span>По умолчанию</span>
                  </span>
                )}
              </div>

              {persona.privateNote.trim() && (
                <div className="flex items-center gap-1.5 text-[12px] text-muted mt-1">
                  <LockIcon className="w-3 h-3 shrink-0" strokeWidth={1.7} />
                  <span className="truncate">{persona.privateNote}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onEdit}
              className="h-[30px] px-3 rounded-[7px] bg-[var(--inspector-chip-bg)] hover:bg-[var(--inspector-surface-hover)] border border-hairline text-[12px] font-medium text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <EditIcon className="w-3 h-3 text-muted" strokeWidth={1.7} />
              <span>Изменить</span>
            </button>
          </div>

          <div className="h-px bg-[var(--inspector-divider)] shrink-0" />

          <p
            className={[
              "text-[13px] leading-[1.6] text-primary/80 whitespace-pre-wrap [overflow-wrap:anywhere]",
              persona.privateNote.trim() ? "line-clamp-5" : "line-clamp-6",
            ].join(" ")}
          >
            {persona.description.trim() ||
              "Описание не заполнено. Добавьте внешность, характер или роль персонажа игрока — модель учтёт это в диалоге."}
          </p>
        </div>
      </div>

      {/* Quiet Card Footer */}
      <div className="px-[18px] py-2.5 border-t border-[var(--inspector-divider)] bg-recessed flex items-center justify-between gap-3">
        <span className="text-[11.5px] font-mono text-muted tabular-nums">
          Описание: ~{descTokens} токенов
        </span>

        <div className="flex items-center gap-3">
          {!persona.isDefault && (
            <button
              type="button"
              onClick={onSetDefault}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-accent hover:text-accent-hover transition-colors cursor-pointer"
            >
              <StarIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span>Сделать по умолчанию</span>
            </button>
          )}

          {canDelete && (
            <button
              type="button"
              onClick={() => {
                if (!confirmDelete) {
                  setConfirmDelete(true);
                  return;
                }
                onDelete();
              }}
              className={[
                "inline-flex items-center gap-1.5 text-[12px] transition-colors cursor-pointer",
                confirmDelete
                  ? "px-2.5 py-1 rounded-[6px] bg-danger text-white font-medium"
                  : "text-danger hover:text-danger/80",
              ].join(" ")}
            >
              <DeleteIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>
                {confirmDelete ? "Подтвердить удаление" : "Удалить персону"}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function PersonasSettingsSection() {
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
  const [editorState, setEditorState] = useState<{
    open: boolean;
    persona: Persona | null;
  }>({ open: false, persona: null });

  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (
      !selectedId ||
      !personas.some((p) => p.id === selectedId)
    ) {
      setSelectedId(defaultPersona?.id ?? personas[0]?.id ?? null);
    }
  }, [defaultPersona?.id, personas, selectedId]);

  const selectedPersona =
    personas.find((p) => p.id === selectedId) ??
    defaultPersona ??
    personas[0] ??
    null;

  const scrollStrip = (dir: -1 | 1) => {
    stripRef.current?.scrollBy({ left: dir * 240, behavior: "smooth" });
  };

  const handleSave = async (input: PersonaInput): Promise<Persona> => {
    const saved = await savePersona(input);
    setSelectedId(saved.id);
    return saved;
  };

  return (
    <div className="space-y-5">
      {/* Section Header + Top-Right Create CTA (1:1 screen 11) */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2
            id="settings-modal-title"
            className="text-[22px] font-semibold tracking-[-0.01em] text-primary"
          >
            Персоны игрока
          </h2>
          <p className="text-[13.5px] text-muted mt-1">
            Выберите персону по умолчанию или создайте новую. Каждый чат
            запоминает свою персону.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setEditorState({ open: true, persona: null })}
          className="h-[34px] px-3.5 rounded-[8px] bg-accent-surface hover:bg-accent/20 border border-accent/40 text-accent text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
        >
          <PlusIcon className="w-3.5 h-3.5" strokeWidth={2} />
          <span>Создать</span>
        </button>
      </div>

      {/* Horizontal Persona Strip Header + Scroll Arrows on Right */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] font-medium text-muted">
            Все персоны · {personas.length}
          </span>
          {personas.length > 3 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollStrip(-1)}
                aria-label="Прокрутить влево"
                className="w-6 h-6 rounded-[6px] bg-surface border border-hairline hover:border-[var(--control-border-off-hover)] flex items-center justify-center text-muted hover:text-primary transition-colors cursor-pointer"
              >
                <ChevronLeftIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
              <button
                type="button"
                onClick={() => scrollStrip(1)}
                aria-label="Прокрутить вправо"
                className="w-6 h-6 rounded-[6px] bg-surface border border-hairline hover:border-[var(--control-border-off-hover)] flex items-center justify-center text-muted hover:text-primary transition-colors cursor-pointer"
              >
                <ChevronRightIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <div
            ref={stripRef}
            className="flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {personas.map((persona) => (
              <PersonaChip
                key={persona.id}
                persona={persona}
                isSelected={persona.id === selectedPersona?.id}
                onSelect={() => setSelectedId(persona.id)}
              />
            ))}
          </div>
          {personas.length > 3 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-0 bottom-1 w-12 bg-gradient-to-r from-transparent to-canvas"
            />
          )}
        </div>
      </div>

      {/* Selected Persona Detail Card */}
      {selectedPersona ? (
        <SelectedPersonaDetailCard
          persona={selectedPersona}
          canDelete={personas.length > 1}
          onEdit={() =>
            setEditorState({ open: true, persona: selectedPersona })
          }
          onSetDefault={() => void setDefaultPersona(selectedPersona.id)}
          onDelete={() => void removePersona(selectedPersona.id)}
        />
      ) : (
        <div className="rounded-[12px] bg-[var(--inspector-card-bg)] border border-hairline p-8 text-center text-[13px] text-muted">
          Персоны ещё не созданы.
        </div>
      )}

      <PersonaEditorModal
        isOpen={editorState.open}
        persona={editorState.persona}
        isOnlyPersona={Boolean(editorState.persona) && personas.length <= 1}
        onClose={() => setEditorState({ open: false, persona: null })}
        onSave={handleSave}
      />
    </div>
  );
}
