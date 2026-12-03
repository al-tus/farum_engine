import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CharacterLibraryModal } from "./components/characters";
import {
  ArchivistReviewModal,
  CodexModal,
  CreateCampaignModal,
  type GmInspectorTab,
} from "./components/gm";
import {
  ChatFeed,
  ChatHeader,
  Composer,
  HomeScreen,
  InspectorDrawer,
  ReplySuggestionsOverlay,
  Sidebar,
} from "./components/layout";
import { SettingsModal } from "./components/settings";
import type { SettingsSectionId } from "./components/settings/SettingsSections";
import { useChat } from "./context/ChatContext";
import { useReplySuggestions } from "./hooks/useReplySuggestions";
import type { CodexEntryType, MessageContextFlag } from "./types";

export function App() {
  const {
    activeChat,
    activeCharacter,
    isGenerating,
    selectChat,
    createChat,
    createScene,
    sendMessage,
    generateReply,
    requestReplySuggestions,
    stopGeneration,
  } = useChat();

  const [draft, setDraft] = useState("");
  const [composerFocusSignal, setComposerFocusSignal] = useState(0);
  const [composerHeight, setComposerHeight] = useState(96);
  const composerWrapperRef = useRef<HTMLDivElement>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [libraryModalState, setLibraryModalState] = useState<{
    isOpen: boolean;
    editCharacterId?: string | null;
  }>({ isOpen: false });
  const [isCampaignModalOpen, setIsCampaignModalOpen] = useState(false);
  const [gmInspectorTab, setGmInspectorTab] = useState<GmInspectorTab>("scene");
  const [codexModalState, setCodexModalState] = useState<{
    isOpen: boolean;
    entryId?: string | null;
    createType?: CodexEntryType | null;
  }>({ isOpen: false });
  const [isArchivistReviewOpen, setIsArchivistReviewOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] =
    useState<SettingsSectionId>("general");

  const openSettings = (section: SettingsSectionId = "general") => {
    setSettingsSection(section);
    setIsSettingsOpen(true);
  };

  const openCodex = (
    entryId?: string | null,
    createType?: CodexEntryType | null
  ) => {
    setCodexModalState({ isOpen: true, entryId, createType });
  };

  const openXRay = () => {
    setGmInspectorTab("xray");
    setIsInspectorOpen(true);
  };

  const handleOpenChatSettings = (
    chatId: string,
    mode: "standard" | "gm",
    characterId: string | null
  ) => {
    if (mode === "gm") {
      if (activeChat?.id !== chatId) {
        void selectChat(chatId);
      }
      setGmInspectorTab("screen");
      setIsInspectorOpen(true);
      return;
    }

    setLibraryModalState({
      isOpen: true,
      editCharacterId: characterId,
    });
  };

  useEffect(() => {
    if (!activeChat) {
      setIsInspectorOpen(false);
    }
  }, [activeChat]);

  // Global keyboard shortcuts (Ctrl/Cmd + , | N | B)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const key = e.key.toLowerCase();

      if (e.key === "," || e.code === "Comma") {
        e.preventDefault();
        setIsSettingsOpen((prev) => !prev);
      } else if (key === "n" || e.code === "KeyN") {
        e.preventDefault();
        void createChat();
      } else if (key === "b" || e.code === "KeyB") {
        e.preventDefault();
        setIsSidebarOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [createChat]);

  const handleSend = (options?: {
    contextFlag?: MessageContextFlag;
    oocTtl?: number | null;
  }) => {
    const text = draft.trim();
    if (!text || isGenerating) return;
    setDraft("");
    void sendMessage(text, options);
  };

  const isGmMode = activeChat?.mode === "gm";
  const replySuggestions = useReplySuggestions(
    activeChat?.id,
    requestReplySuggestions
  );

  useLayoutEffect(() => {
    const el = composerWrapperRef.current;
    if (!el) return;
    const updateHeight = () => {
      setComposerHeight(el.offsetHeight);
    };
    updateHeight();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeChat?.id]);

  const handleSelectSuggestion = (text: string) => {
    setDraft(text);
    replySuggestions.close();
    setComposerFocusSignal((n) => n + 1);
  };

  return (
    <div className="h-screen w-screen flex bg-canvas text-primary overflow-hidden select-text">
      <Sidebar
        isOpen={isSidebarOpen}
        onToggleCollapse={() => setIsSidebarOpen((v) => !v)}
        onOpenLibrary={() => setLibraryModalState({ isOpen: true })}
        onOpenCreateCampaign={() => setIsCampaignModalOpen(true)}
        onOpenSettings={openSettings}
        onOpenChatSettings={handleOpenChatSettings}
      />

      <main className="relative flex-1 min-w-0 flex flex-col bg-canvas overflow-hidden">
        {activeChat ? (
          <>
            <ChatHeader
              isInspectorOpen={isInspectorOpen}
              onToggleInspector={() => setIsInspectorOpen((v) => !v)}
              onOpenXRay={openXRay}
              onOpenCodex={() => openCodex()}
              onOpenArchivistReview={() => setIsArchivistReviewOpen(true)}
            />

            <ChatFeed />

            <ReplySuggestionsOverlay
              isOpen={replySuggestions.isOpen}
              isLoading={replySuggestions.isLoading}
              suggestions={replySuggestions.suggestions}
              error={replySuggestions.error}
              generationId={replySuggestions.generationId}
              bottomOffset={composerHeight}
              onRefresh={() => void replySuggestions.refresh(draft)}
              onSelect={handleSelectSuggestion}
              onClose={replySuggestions.close}
            />

            <Composer
              containerRef={composerWrapperRef}
              value={draft}
              isGenerating={isGenerating}
              isGmMode={isGmMode}
              defaultOocTtl={activeChat.gmConfig?.defaultOocTtl ?? 2}
              isSuggestionsOpen={replySuggestions.isOpen}
              isLoadingSuggestions={replySuggestions.isLoading}
              hasSuggestionsFeature
              focusSignal={composerFocusSignal}
              placeholder={
                isGmMode
                  ? "Опишите действие или реплику…"
                  : activeCharacter
                    ? `Написать ${activeCharacter.name}…`
                    : "Написать сообщение…"
              }
              onChange={setDraft}
              onSend={handleSend}
              onContinueScene={() =>
                void generateReply({ mode: "continueScene" })
              }
              onToggleSuggestions={() => replySuggestions.toggle(draft)}
              onCloseSuggestions={replySuggestions.close}
              onStop={() => void stopGeneration()}
              onCreateScene={
                isGmMode ? (title) => createScene(title, true) : undefined
              }
            />
          </>
        ) : (
          <HomeScreen
            onOpenLibrary={() => setLibraryModalState({ isOpen: true })}
            onOpenCreateCampaign={() => setIsCampaignModalOpen(true)}
          />
        )}
      </main>

      {activeChat && (
        <InspectorDrawer
          isOpen={isInspectorOpen}
          activeGmTab={gmInspectorTab}
          onChangeGmTab={setGmInspectorTab}
          onOpenCodex={openCodex}
          onOpenArchivistReview={() => setIsArchivistReviewOpen(true)}
          onOpenArchivistSettings={() => openSettings("assistants")}
          onOpenGenerationSettings={() => openSettings("generation")}
        />
      )}

      <CharacterLibraryModal
        isOpen={libraryModalState.isOpen}
        initialEditCharacterId={libraryModalState.editCharacterId}
        onClose={() => setLibraryModalState({ isOpen: false })}
      />

      <CreateCampaignModal
        isOpen={isCampaignModalOpen}
        onClose={() => setIsCampaignModalOpen(false)}
      />

      <CodexModal
        isOpen={codexModalState.isOpen}
        initialEntryId={codexModalState.entryId}
        initialCreateType={codexModalState.createType}
        onClose={() => setCodexModalState({ isOpen: false })}
      />

      <ArchivistReviewModal
        isOpen={isArchivistReviewOpen}
        onClose={() => setIsArchivistReviewOpen(false)}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        initialSection={settingsSection}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
