import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckIcon, EditIcon, MoreIcon, PlusIcon } from "../ui/Icons";
import { useChat } from "../../context/ChatContext";
import { useBackHandler } from "../../lib/backHandler";
import { LAYERS } from "../../lib/layers";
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
  useBackHandler(isOpen, () => setIsOpen(false), LAYERS.sheet.backPriority);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    persona: Persona | null;
    bindToChatAfterCreate: boolean;
  }>({ open: false, persona: null, bindToChatAfterCreate: false });

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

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
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    const raf = window.requestAnimationFrame(() => {
      const items = menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)'
      );
      if (!items || items.length === 0) return;
      const activeItem = Array.from(items).find(
        (el) => el.dataset.activePersona === "true"
      );
      (activeItem ?? items[0]).focus();
    });
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isOpen]);

  const recentPersonas = useMemo(() => {
    const top = personas.slice(0, MAX_QUICK_PERSONAS);
    if (activePersona && !top.some((p) => p.id === activePersona.id)) {
      return [activePersona, ...top.slice(0, MAX_QUICK_PERSONAS - 1)];
    }
    return top;
  }, [personas, activePersona]);

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      e.key !== "ArrowDown" &&
      e.key !== "ArrowUp" &&
      e.key !== "Home" &&
      e.key !== "End"
    ) {
      return;
    }
    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>(
      '[role="menuitem"]:not(:disabled)'
    );
    if (!items || items.length === 0) return;
    e.preventDefault();
    const list = Array.from(items);
    const currentIdx = list.indexOf(document.activeElement as HTMLButtonElement);
    let nextIdx = 0;
    if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = list.length - 1;
    } else if (e.key === "ArrowDown") {
      nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % list.length;
    } else {
      nextIdx =
        currentIdx === -1
          ? list.length - 1
          : (currentIdx - 1 + list.length) % list.length;
    }
    list[nextIdx]?.focus();
  };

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
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setIsOpen(true);
          }
        }}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={tooltip}
        title={tooltip}
        className={[
          "w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer",
          isOpen
            ? "ring-2 ring-accent/70"
            : "hover:ring-2 hover:ring-[var(--control-border-off-hover)]",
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
            ref={menuRef}
            key="composer-persona-popover"
            role="menu"
            aria-label="Выбор персоны"
            onKeyDown={handleMenuKeyDown}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={SPRING_POP}
            className="absolute bottom-full left-0 origin-bottom-left mb-2.5 w-[288px] rounded-[var(--radius-lg)] border border-hairline bg-surface shadow-[var(--shadow-popover)] overflow-hidden z-40"
          >
            {/* Top block: All Personas + compact '+' */}
            <div role="none" className="flex items-center gap-1.5 p-2 border-b border-hairline">
              <button
                type="button"
                data-press="none"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  setIsGalleryOpen(true);
                }}
                className="flex-1 h-8 px-2 rounded-lg hover:bg-track flex items-center gap-2 text-[12.5px] text-primary/90 hover:text-primary transition-colors cursor-pointer"
              >
                <MoreIcon className="w-3.5 h-3.5 text-secondary" strokeWidth={1.6} />
                <span className="truncate font-medium">Все персоны</span>
                {personas.length > 0 && (
                  <span className="text-[11px] font-mono text-secondary">
                    {personas.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                data-press="none"
                role="menuitem"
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
                className="w-7 h-7 rounded-lg border border-hairline hover:border-accent/45 bg-track hover:bg-accent-surface flex items-center justify-center text-secondary hover:text-accent transition-colors cursor-pointer shrink-0"
              >
                <PlusIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            </div>

            {/* Up to 3 quick personas (active persona is always included) */}
            <div role="none" className="p-1.5 space-y-1">
              {recentPersonas.map((persona) => {
                const isActive = persona.id === activePersona?.id;
                return (
                  <div
                    key={persona.id}
                    role="none"
                    className={[
                      "group flex items-center gap-2 rounded-[var(--radius-md)] px-2.5 py-2 border transition-colors",
                      isActive
                        ? "bg-accent-surface border-accent/35 text-primary"
                        : "border-transparent hover:bg-track text-primary/85 hover:text-primary",
                    ].join(" ")}
                  >
                    <button
                      type="button"
                      data-press="none"
                      role="menuitem"
                      data-active-persona={isActive ? "true" : undefined}
                      onClick={() => void handleSelectPersona(persona)}
                      className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <span
                        className={[
                          "rounded-full shrink-0",
                          isActive ? "ring-1 ring-accent/50" : "",
                        ].join(" ")}
                      >
                        <PersonaAvatarCircle
                          name={persona.name}
                          avatarPath={persona.avatarPath}
                          size="xs"
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium leading-tight truncate">
                          {persona.name}
                        </div>
                        {persona.privateNote && (
                          <div className="text-[11px] text-secondary leading-tight truncate mt-0.5">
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
                        className="w-7 h-7 rounded-md opacity-0 group-hover:opacity-100 focus-visible:opacity-100 touch-ui:opacity-100 hover:bg-hover flex items-center justify-center text-secondary hover:text-primary transition-[color,background-color,border-color,opacity] duration-150 cursor-pointer"
                      >
                        <EditIcon className="w-3 h-3" strokeWidth={1.6} />
                      </button>
                      {isActive && (
                        <span className="w-4 h-4 flex items-center justify-center text-accent">
                          <CheckIcon className="w-3.5 h-3.5" strokeWidth={2} />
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
