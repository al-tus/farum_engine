import { Fragment, useState } from "react";
import { ArrowLeftIcon } from "../ui/Icons";
import { useChat } from "../../context/ChatContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { getInitials } from "../../lib/format";
import type { Persona, PersonaInput } from "../../types";
import { PersonaEditorModal } from "../personas/PersonaEditorModal";
import { MobileHeader } from "./MobileHeader";

interface MobilePersonaScreenProps {
  onBack: () => void;
}

function renderDescriptionWithMacroChips(text: string) {
  const parts = text.split(/(\{\{user\}\}|\{\{char\}\})/gi);
  return parts.map((part, idx) => {
    const lower = part.toLowerCase();
    if (lower === "{{user}}") {
      return (
        <span
          key={idx}
          className="inline-block px-2 py-0.5 rounded-[8px] bg-accent-subtle text-accent text-[14px] leading-[20px] align-baseline"
        >
          Ваше имя
        </span>
      );
    }
    if (lower === "{{char}}") {
      return (
        <span
          key={idx}
          className="inline-block px-2 py-0.5 rounded-[8px] bg-[var(--inspector-divider)] text-primary text-[14px] leading-[20px] align-baseline"
        >
          Имя персонажа
        </span>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function MobilePersonaCard({
  persona,
  isBusy,
  onEdit,
  onSetDefault,
}: {
  persona: Persona;
  isBusy: boolean;
  onEdit: () => void;
  onSetDefault: () => void;
}) {
  const avatarUrl = useAvatarUrl(persona.avatarPath);
  const desc = persona.description.trim();

  return (
    <section
      className={[
        "p-4 rounded-[20px] border flex flex-col gap-3 shrink-0",
        persona.isDefault
          ? "border-accent bg-accent-surface"
          : "border-hairline bg-surface",
      ].join(" ")}
    >
      <div className="flex items-center gap-3">
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={persona.name}
            draggable={false}
            className="w-12 h-12 rounded-full object-cover shrink-0 bg-accent-subtle select-none"
          />
        ) : (
          <span className="w-12 h-12 rounded-full bg-accent-subtle text-accent text-[18px] font-semibold flex items-center justify-center shrink-0">
            {getInitials(persona.name)}
          </span>
        )}

        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <h2 className="text-[18px] leading-[22px] font-semibold text-primary truncate">
            {persona.name}
          </h2>
          {persona.isDefault && (
            <span className="text-[13px] leading-[16px] text-accent">
              По умолчанию
            </span>
          )}
        </div>
      </div>

      {desc && (
        <p className="text-[16px] leading-[24px] text-primary whitespace-pre-wrap [overflow-wrap:anywhere]">
          {renderDescriptionWithMacroChips(desc)}
        </p>
      )}

      <div className="flex items-center gap-2">
        {!persona.isDefault && (
          <button
            type="button"
            disabled={isBusy}
            onClick={onSetDefault}
            className="flex-1 h-12 rounded-[24px] border border-hairline bg-transparent active:bg-[var(--inspector-surface-hover)] text-accent text-[15px] font-medium cursor-pointer disabled:opacity-45"
          >
            По умолчанию
          </button>
        )}
        <button
          type="button"
          onClick={onEdit}
          className={[
            "flex-1 h-12 rounded-[24px] border bg-transparent active:bg-[var(--inspector-surface-hover)] text-primary text-[15px] font-medium cursor-pointer",
            persona.isDefault ? "border-accent/30" : "border-hairline",
          ].join(" ")}
        >
          Изменить
        </button>
      </div>
    </section>
  );
}

/**
 * Screen 10: Моя персона
 */
export function MobilePersonaScreen({ onBack }: MobilePersonaScreenProps) {
  const { personas, savePersona, setDefaultPersona } = useChat();
  const [editorState, setEditorState] = useState<{
    open: boolean;
    persona: Persona | null;
  }>({ open: false, persona: null });
  const [isBusy, setIsBusy] = useState(false);

  const orderedPersonas = [...personas].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return 0;
  });

  const handleSave = async (input: PersonaInput): Promise<Persona> => {
    return savePersona(input);
  };

  const handleSetDefault = async (id: string) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await setDefaultPersona(id);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-x-hidden bg-canvas text-primary">
      <MobileHeader
        left={
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
          >
            <ArrowLeftIcon className="w-6 h-6" strokeWidth={1.8} />
          </button>
        }
        center={
          <h1 className="text-[20px] leading-[26px] font-semibold truncate">
            Моя персона
          </h1>
        }
      />

      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-6 flex flex-col gap-4">
        <p className="px-1 text-[15px] leading-[22px] text-secondary">
          Кем вы будете в разговоре. В каждом чате можно выбрать свою персону.
        </p>

        {orderedPersonas.map((persona) => (
          <MobilePersonaCard
            key={persona.id}
            persona={persona}
            isBusy={isBusy}
            onEdit={() => setEditorState({ open: true, persona })}
            onSetDefault={() => void handleSetDefault(persona.id)}
          />
        ))}
      </main>

      <footer className="shrink-0 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-hairline">
        <button
          type="button"
          onClick={() => setEditorState({ open: true, persona: null })}
          className="w-full h-[52px] rounded-[26px] bg-accent active:opacity-90 text-on-accent text-[16px] font-semibold cursor-pointer"
        >
          + Новая персона
        </button>
      </footer>

      <PersonaEditorModal
        isOpen={editorState.open}
        persona={editorState.persona}
        isOnlyPersona={personas.length <= 1}
        onClose={() => setEditorState({ open: false, persona: null })}
        onSave={handleSave}
      />
    </div>
  );
}