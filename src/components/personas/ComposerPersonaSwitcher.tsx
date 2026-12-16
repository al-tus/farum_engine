import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, MoreHorizontal, Pencil, Plus } from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { useBackHandler } from "../../lib/backHandler";
import { SPRING_POP } from "../../lib/motion";
import type { Persona, PersonaInput } from "../../types";
import { PersonaAvatarCircle } from "./PersonaAvatar";
import { PersonaEditorModal } from "./PersonaEditorModal";
import { PersonaGalleryModal } from "./PersonaGalleryModal";

const MAX_QUICK_PERSONAS = 3;

export function ComposerPersonaSwitcher() {
  const {
    activeChatId,
    personas,
    activePersona,
    activePersonaName,
    savePersona,
    removePersona,
    setDefaultPersona,
    setChatPersona,
  } = useChat();

  const [isOpen, setIsOpen] = useState(false);
  useBackHandler(isOpen, () => setIsOpen(false), 95);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    persona: Persona | null;
    bindToChatAfterCreate: boolean;
  }>({ open: false, persona: null, bindToChatAfterCreate: false });

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isOpen]);

  const recentPersonas = useMemo(
    () => personas.slice(0, MAX_QUICK_PERSONAS),
    [personas]
  );

  const handleSelectPersona = async (persona: Persona) => {
    setIsOpen(false);
    if (!activeChatId) {
      await setDefaultPersona(persona.id);
      return;
    }
    await setChatPersona(activeChatId, persona.id);
  };

  const handleSaveEditor = async (input: PersonaInput): Promise<Persona> => {
    const saved = await savePersona(input);
    if (editorState.bindToChatAfterCreate && activeChatId) {
      await setChatPersona(activeChatId, saved.id);
    }
    return saved;
  };

  const tooltip = activePersona?.privateNote
    ? `Персона: ${activePersonaName} (${activePersona.privateNote})`
    : `Персона: ${activePersonaName}`;

  return (
    <div ref={containerRef} className="relative flex items-center shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={tooltip}
        title={tooltip}
        className={[
          "w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all duration-150 cursor-pointer active:scale-95",
          isOpen
            ? "ring-2 ring-accent/70"
            : "hover:ring-2 hover:ring-white/20",
        ].join(" ")}
      >
        <PersonaAvatarCircle
          name={activePersonaName}
          avatarPath={activePersona?.avatarPath ?? null}
          size="sm"
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="composer-persona-popover"
            role="menu"
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={SPRING_POP}
            style={{ transformOrigin: "bottom left" }}
            className="absolute bottom-full left-0 mb-2.5 w-[248px] rounded-xl border border-hairline bg-surface/95 backdrop-blur-md shadow-[0_14px_38px_rgba(0,0,0,0.62)] overflow-hidden z-40"
          >
            {/* Top block: All Personas + compact '+' */}
            <div className="flex items-center gap-1 p-1.5 border-b border-hairline/80 bg-recessed/50">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setIsGalleryOpen(true);
                }}
                className="flex-1 h-8 px-2.5 rounded-lg hover:bg-white/[0.06] flex items-center gap-2 text-[12px] text-secondary hover:text-primary transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-3.5 h-3.5 text-muted" strokeWidth={1.8} />
                <span className="truncate">Все персоны</span>
                {personas.length > 0 && (
                  <span className="ml-auto text-[10.5px] font-mono text-muted">
                    {personas.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setEditorState({
                    open: true,
                    persona: null,
                    bindToChatAfterCreate: true,
                  });
                }}
                title="Создать новую персону"
                aria-label="Создать новую персону"
                className="w-8 h-8 rounded-lg border border-hairline hover:border-accent/50 bg-surface/70 hover:bg-accent-subtle/30 flex items-center justify-center text-muted hover:text-accent transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
              </button>
            </div>

            {/* Up to 3 most recently used personas */}
            <div className="p-1.5 space-y-0.5">
              {recentPersonas.map((persona) => {
                const isActive = persona.id === activePersona?.id;
                return (
                  <div
                    key={persona.id}
                    className={[
                      "group flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors",
                      isActive
                        ? "bg-accent-subtle/40 text-primary"
                        : "hover:bg-white/[0.05] text-secondary hover:text-primary",
                    ].join(" ")}
                  >
                    <button
                      type="button"
                      onClick={() => void handleSelectPersona(persona)}
                      className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <PersonaAvatarCircle
                        name={persona.name}
                        avatarPath={persona.avatarPath}
                        size="xs"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[12.5px] font-medium leading-tight truncate">
                          {persona.name}
                        </div>
                        {persona.privateNote && (
                          <div className="text-[10.5px] text-muted leading-tight truncate mt-0.5">
                            {persona.privateNote}
                          </div>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsOpen(false);
                          setEditorState({
                            open: true,
                            persona,
                            bindToChatAfterCreate: false,
                          });
                        }}
                        title="Редактировать персону"
                        aria-label={`Редактировать ${persona.name}`}
                        className="w-6 h-6 rounded-md opacity-0 group-hover:opacity-100 focus:opacity-100 touch-ui:opacity-100 hover:bg-white/[0.08] flex items-center justify-center text-muted hover:text-primary transition-all cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" strokeWidth={1.6} />
                      </button>
                      {isActive && (
                        <span className="w-4 h-4 flex items-center justify-center text-accent">
                          <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <PersonaGalleryModal
        isOpen={isGalleryOpen}
        mode="chat"
        personas={personas}
        activePersonaId={activePersona?.id ?? null}
        onClose={() => setIsGalleryOpen(false)}
        onSelect={handleSelectPersona}
        onCreate={() => {
          setIsGalleryOpen(false);
          setEditorState({
            open: true,
            persona: null,
            bindToChatAfterCreate: true,
          });
        }}
        onEdit={(p) =>
          setEditorState({
            open: true,
            persona: p,
            bindToChatAfterCreate: false,
          })
        }
        onSetDefault={(p) => setDefaultPersona(p.id)}
        onDelete={(p) => removePersona(p.id)}
      />

      <PersonaEditorModal
        isOpen={editorState.open}
        persona={editorState.persona}
        isOnlyPersona={
          Boolean(editorState.persona) && personas.length <= 1
        }
        onClose={() =>
          setEditorState({
            open: false,
            persona: null,
            bindToChatAfterCreate: false,
          })
        }
        onSave={handleSaveEditor}
      />
    </div>
  );
}
