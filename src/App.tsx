import { useMemo, useState } from "react";
import {
  ChatFeed,
  ChatHeader,
  Composer,
  InspectorDrawer,
  SettingsModal,
  Sidebar,
} from "./components/layout";
import { MOCK_CHARACTERS, MOCK_SESSIONS } from "./data/mock";
import type { Character, ChatSession, GenerationParams } from "./types";

function formatNow(): string {
  const now = new Date();
  return now.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function App() {
  const [sessions, setSessions] = useState<ChatSession[]>(MOCK_SESSIONS);
  const [activeSessionId, setActiveSessionId] = useState<string>(
    MOCK_SESSIONS[0].id
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const charactersById = useMemo(() => {
    const map: Record<string, Character> = {};
    for (const character of MOCK_CHARACTERS) {
      map[character.id] = character;
    }
    return map;
  }, []);

  const filteredSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return sessions;
    return sessions.filter((session) => {
      const char = charactersById[session.characterId];
      if (!char) return false;
      const matchesName = char.name.toLowerCase().includes(query);
      const matchesMsg = session.messages.some((msg) =>
        msg.content.toLowerCase().includes(query)
      );
      return matchesName || matchesMsg;
    });
  }, [sessions, searchQuery, charactersById]);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  const activeCharacter = charactersById[activeSession.characterId];

  const handleNewChat = () => {
    const templateChar = activeCharacter ?? MOCK_CHARACTERS[0];
    const newId = `session-${Date.now()}`;
    const newSession: ChatSession = {
      id: newId,
      characterId: templateChar.id,
      model: templateChar.defaultModel,
      updatedAt: formatNow(),
      params: { ...activeSession.params },
      messages: [],
    };
    setSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(newId);
    setDraft("");
  };

  const handleSendMessage = () => {
    const text = draft.trim();
    if (!text) return;

    const timestamp = formatNow();
    const userMsgId = `msg-${Date.now()}`;

    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== activeSession.id) return session;
        return {
          ...session,
          updatedAt: timestamp,
          messages: [
            ...session.messages,
            {
              id: userMsgId,
              role: "user",
              authorName: "Вы",
              content: text,
              timestamp,
            },
          ],
        };
      })
    );
    setDraft("");
  };

  const handleEditMessage = (messageId: string, newContent: string) => {
    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== activeSession.id) return session;
        return {
          ...session,
          messages: session.messages.map((msg) =>
            msg.id === messageId ? { ...msg, content: newContent } : msg
          ),
        };
      })
    );
  };

  const handleRegenerateMessage = (messageId: string) => {
    const timestamp = formatNow();
    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== activeSession.id) return session;
        return {
          ...session,
          updatedAt: timestamp,
          messages: session.messages.map((msg) =>
            msg.id === messageId
              ? {
                  ...msg,
                  timestamp,
                  content: `${msg.content}\n\n*Повторная генерация в макетном режиме — подключение локального API будет добавлено на следующем этапе.*`,
                }
              : msg
          ),
        };
      })
    );
  };

  const handleUpdateParams = (nextParams: GenerationParams) => {
    setSessions((prev) =>
      prev.map((session) =>
        session.id === activeSession.id
          ? { ...session, params: nextParams }
          : session
      )
    );
  };

  return (
    <div className="h-screen w-screen flex bg-canvas text-primary overflow-hidden select-text">
      <Sidebar
        isOpen={isSidebarOpen}
        sessions={filteredSessions}
        charactersById={charactersById}
        activeSessionId={activeSession.id}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectSession={setActiveSessionId}
        onNewChat={handleNewChat}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className="flex-1 min-w-0 flex flex-col bg-canvas">
        <ChatHeader
          characterName={activeCharacter.name}
          modelName={activeSession.model}
          isSidebarOpen={isSidebarOpen}
          isInspectorOpen={isInspectorOpen}
          onToggleSidebar={() => setIsSidebarOpen((v) => !v)}
          onToggleInspector={() => setIsInspectorOpen((v) => !v)}
        />

        <ChatFeed
          character={activeCharacter}
          messages={activeSession.messages}
          onEditMessage={handleEditMessage}
          onRegenerateMessage={handleRegenerateMessage}
        />

        <Composer
          value={draft}
          placeholder={`Написать ${activeCharacter.name}…`}
          onChange={setDraft}
          onSend={handleSendMessage}
        />
      </main>

      <InspectorDrawer
        isOpen={isInspectorOpen}
        character={activeCharacter}
        params={activeSession.params}
        onUpdateParams={handleUpdateParams}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
