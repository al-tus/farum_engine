import { Plus, Search, Settings } from "lucide-react";
import type { Character, ChatSession } from "../../types";

interface SidebarProps {
  isOpen: boolean;
  sessions: ChatSession[];
  charactersById: Record<string, Character>;
  activeSessionId: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSelectSession: (sessionId: string) => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
}

function stripMarkdownPreview(text: string): string {
  return text.replace(/\*/g, "").replace(/\s+/g, " ").trim();
}

export function Sidebar({
  isOpen,
  sessions,
  charactersById,
  activeSessionId,
  searchQuery,
  onSearchChange,
  onSelectSession,
  onNewChat,
  onOpenSettings,
}: SidebarProps) {
  return (
    <aside
      aria-label="Список чатов"
      className={[
        "shrink-0 bg-recessed flex flex-col overflow-hidden transition-[width] duration-150",
        isOpen ? "w-[250px] border-r border-hairline" : "w-0 border-r-0",
      ].join(" ")}
    >
      <div className="w-[250px] h-full flex flex-col">
        {/* Top controls */}
        <div className="p-3 space-y-2 border-b border-hairline">
          <button
            type="button"
            onClick={onNewChat}
            className="w-full h-8 px-2.5 rounded-md bg-elevated hover:bg-elevated/80 border border-hairline text-[13px] font-medium text-primary flex items-center gap-2 transition-colors duration-150 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-muted shrink-0" strokeWidth={1.6} />
            <span>Новый чат</span>
          </button>

          <label className="relative flex items-center">
            <Search
              className="w-3.5 h-3.5 text-muted absolute left-2.5 pointer-events-none"
              strokeWidth={1.6}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Поиск…"
              aria-label="Поиск по чатам"
              className="w-full h-8 pl-8 pr-2.5 rounded-md bg-elevated border border-hairline focus:border-accent text-[13px] text-primary placeholder:text-muted focus:outline-none transition-colors duration-150"
            />
          </label>
        </div>

        {/* Session list */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {sessions.length === 0 ? (
            <div className="px-2.5 py-6 text-center text-[12.5px] text-muted">
              Ничего не найдено
            </div>
          ) : (
            sessions.map((session) => {
              const character = charactersById[session.characterId];
              if (!character) return null;

              const isActive = session.id === activeSessionId;
              const lastMessage = session.messages[session.messages.length - 1];
              const preview = lastMessage
                ? stripMarkdownPreview(lastMessage.content)
                : character.shortRole;

              return (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => onSelectSession(session.id)}
                  className={[
                    "relative w-full text-left px-2.5 py-2 rounded-md flex items-center gap-2.5 transition-colors duration-150 cursor-pointer",
                    isActive
                      ? "bg-elevated text-primary"
                      : "text-muted hover:bg-elevated/50 hover:text-primary",
                  ].join(" ")}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-[2px] bg-accent rounded-r-sm"
                    />
                  )}

                  <div
                    className={[
                      "w-8 h-8 rounded-md shrink-0 flex items-center justify-center text-[11px] font-medium border transition-colors duration-150",
                      isActive
                        ? "bg-accent-subtle text-accent border-accent/30"
                        : "bg-canvas text-muted border-hairline",
                    ].join(" ")}
                  >
                    {character.initials}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[13.5px] font-medium text-primary truncate">
                        {character.name}
                      </span>
                      <span className="text-[11px] text-muted shrink-0">
                        {session.updatedAt}
                      </span>
                    </div>
                    <p className="text-[12px] text-muted truncate mt-0.5">
                      {preview}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </nav>

        {/* Bottom footer */}
        <div className="p-2 border-t border-hairline">
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full h-8 px-2.5 rounded-md flex items-center gap-2 text-[13px] text-muted hover:text-primary hover:bg-elevated/60 transition-colors duration-150 cursor-pointer"
          >
            <Settings className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            <span>Настройки</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
