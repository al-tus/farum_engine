import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CollapseIcon } from "./components/ui/Icons";
import { CharacterLibraryModal } from "./components/characters";
import {
  ArchivistReviewModal,
  CodexModal,
  CreateCampaignModal,
  type GmInspectorTab,
} from "./components/gm";
import {
  CreateStoryModal,
  StoryDocumentCanvas,
  type StoryInspectorTab,
} from "./components/story";
import {
  ChatFeed,
  ChatHeader,
  CommandPaletteModal,
  Composer,
  HomeScreen,
  InspectorDrawer,
  ReplySuggestionsOverlay,
  Sidebar,
  TtsMiniPlayer,
} from "./components/layout";
import type { DialogInspectorTab } from "./components/layout/InspectorDrawer";
import { SettingsModal } from "./components/settings";
import type { SettingsSectionId } from "./components/settings/SettingsSections";
import { useChat } from "./context/ChatContext";
import { useCompactLayout } from "./hooks/useCompactLayout";
import { useReplySuggestions } from "./hooks/useReplySuggestions";
import { useBackHandler } from "./lib/backHandler";
import type { ChatMode, CodexEntryType, MessageContextFlag } from "./types";

export function App() {
  const {
    activeChat,
    activeCharacter,
    scenes,
    isGenerating,
    selectChat,
    clearActiveChat,
    createChat,
    createScene,
    sendMessage,
    generateReply,
    requestReplySuggestions,
    stopGeneration,
  } = useChat();

  const isCompact = useCompactLayout();
  const prevCompactRef = useRef(isCompact);

  const [draft, setDraft] = useState("");
  const [composerFocusSignal, setComposerFocusSignal] = useState(0);
  const [composerHeight, setComposerHeight] = useState(96);
  const composerWrapperRef = useRef<HTMLDivElement>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => !isCompact);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [libraryModalState, setLibraryModalState] = useState<{
    isOpen: boolean;
    editCharacterId?: string | null;
  }>({ isOpen: false });
  const [isCampaignModalOpen, setIsCampaignModalOpen] = useState(false);
  const [isStoryModalOpen, setIsStoryModalOpen] = useState(false);
  const [dialogInspectorTab, setDialogInspectorTab] =
    useState<DialogInspectorTab>("character");
  const [gmInspectorTab, setGmInspectorTab] = useState<GmInspectorTab>("scene");
  const [storyInspectorTab, setStoryInspectorTab] =
    useState<StoryInspectorTab>("style");
  const [storyActiveSceneId, setStoryActiveSceneId] = useState<string | null>(
    null
  );
  const [codexModalState, setCodexModalState] = useState<{
    isOpen: boolean;
    entryId?: string | null;
    createType?: CodexEntryType | null;
  }>({ isOpen: false });
  const [isArchivistReviewOpen, setIsArchivistReviewOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] =
    useState<SettingsSectionId>("general");
  const [mobileSettingsRoute, setMobileSettingsRoute] = useState<
    "persona" | null
  >(null);
  const [storyShowAiHints, setStoryShowAiHints] = useState(false);
  const [storyDocIoSignal, setStoryDocIoSignal] = useState(0);
  const [storyNewChapterSignal, setStoryNewChapterSignal] = useState(0);
  const [storyFontFamily, setStoryFontFamily] = useState<"serif" | "sans">(
    () => {
      try {
        return window.localStorage.getItem("fatum:story-font-family") === "sans"
          ? "sans"
          : "serif";
      } catch {
        return "serif";
      }
    }
  );
  const [storyFontSize, setStoryFontSize] = useState<16 | 18 | 20>(() => {
    try {
      const raw = Number(window.localStorage.getItem("fatum:story-font-size"));
      return raw === 16 || raw === 20 ? raw : 18;
    } catch {
      return 18;
    }
  });
  const [storyPageWidth, setStoryPageWidth] = useState<
    "narrow" | "normal" | "wide"
  >(() => {
    try {
      const raw = window.localStorage.getItem("fatum:story-page-width");
      return raw === "narrow" || raw === "wide" ? raw : "normal";
    } catch {
      return "normal";
    }
  });
  const [isStoryOutlineOpen, setIsStoryOutlineOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth >= 1240;
  });
  const [isStoryZenMode, setIsStoryZenMode] = useState(false);
  const storyZenRestoreRef = useRef<{
    sidebar: boolean;
    outline: boolean;
    inspector: boolean;
  } | null>(null);

  const handleChangeStoryFontFamily = (next: "serif" | "sans") => {
    setStoryFontFamily(next);
    try {
      window.localStorage.setItem("fatum:story-font-family", next);
    } catch {
      // ignore storage errors
    }
  };

  const handleChangeStoryFontSize = (next: 16 | 18 | 20) => {
    setStoryFontSize(next);
    try {
      window.localStorage.setItem("fatum:story-font-size", String(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleChangeStoryPageWidth = (next: "narrow" | "normal" | "wide") => {
    setStoryPageWidth(next);
    try {
      window.localStorage.setItem("fatum:story-page-width", next);
    } catch {
      // ignore storage errors
    }
  };

  const exitStoryZenMode = (restorePanels = true) => {
    setIsStoryZenMode(false);
    const saved = storyZenRestoreRef.current;
    storyZenRestoreRef.current = null;
    if (restorePanels && saved) {
      setIsSidebarOpen(saved.sidebar);
      setIsStoryOutlineOpen(saved.outline);
      setIsInspectorOpen(saved.inspector);
    }
  };

  const applyOpenSidebarGuards = () => {
    if (isCompact) return;
    exitStoryZenMode(false);
    if (window.innerWidth < 1280) {
      setIsInspectorOpen(false);
    }
    if (activeChat?.mode === "story" && window.innerWidth < 1180) {
      setIsStoryOutlineOpen(false);
    }
  };

  const openSidebar = () => {
    applyOpenSidebarGuards();
    setIsSidebarOpen(true);
  };

  const toggleSidebar = () => {
    setIsSidebarOpen((prev) => {
      const next = !prev;
      if (next) {
        applyOpenSidebarGuards();
      }
      return next;
    });
  };

  const applyOpenInspectorGuards = (mode?: ChatMode | null) => {
    if (isCompact) return;
    const targetMode = mode ?? activeChat?.mode;
    if (targetMode === "story") {
      exitStoryZenMode(false);
      if (window.innerWidth < 1120) {
        setIsStoryOutlineOpen(false);
      }
    }
    if (window.innerWidth < 1280) {
      setIsSidebarOpen(false);
    }
  };

  const toggleInspector = () => {
    setIsInspectorOpen((prev) => {
      const next = !prev;
      if (next) {
        applyOpenInspectorGuards();
      }
      return next;
    });
  };

  const toggleStoryOutline = () => {
    setIsStoryOutlineOpen((prev) => {
      const next = !prev;
      if (next && !isCompact) {
        exitStoryZenMode(false);
        if (window.innerWidth < 1180) {
          setIsSidebarOpen(false);
        }
        if (window.innerWidth < 1120) {
          setIsInspectorOpen(false);
        }
      }
      return next;
    });
  };

  const toggleStoryZenMode = () => {
    if (isStoryZenMode) {
      exitStoryZenMode(true);
      return;
    }
    storyZenRestoreRef.current = {
      sidebar: isSidebarOpen,
      outline: isStoryOutlineOpen,
      inspector: isInspectorOpen,
    };
    setIsSidebarOpen(false);
    setIsStoryOutlineOpen(false);
    setIsInspectorOpen(false);
    setIsStoryZenMode(true);
  };

  const openSettings = (section: SettingsSectionId = "general") => {
    setMobileSettingsRoute(null);
    setSettingsSection(section);
    setIsSettingsOpen(true);
  };

  const openPersonaSettings = () => {
    setMobileSettingsRoute("persona");
    setSettingsSection("personas");
    setIsSettingsOpen(true);
  };

  const openCodex = (
    entryId?: string | null,
    createType?: CodexEntryType | null
  ) => {
    setCodexModalState({ isOpen: true, entryId, createType });
  };

  const openXRay = () => {
    if (activeChat?.mode === "story") {
      setStoryInspectorTab("xray");
    } else if (activeChat?.mode === "gm") {
      setGmInspectorTab("xray");
    } else {
      setDialogInspectorTab("xray");
    }
    applyOpenInspectorGuards();
    setIsInspectorOpen(true);
  };

  const openStylePassport = () => {
    setStoryInspectorTab("style");
    applyOpenInspectorGuards("story");
    setIsInspectorOpen(true);
  };

  const handleOpenChatSettings = (
    chatId: string,
    mode: ChatMode,
    characterId: string | null
  ) => {
    if (mode === "gm") {
      if (activeChat?.id !== chatId) {
        void selectChat(chatId);
      }
      setGmInspectorTab("screen");
      applyOpenInspectorGuards("gm");
      setIsInspectorOpen(true);
      return;
    }

    if (mode === "story") {
      if (activeChat?.id !== chatId) {
        void selectChat(chatId);
      }
      setStoryInspectorTab("style");
      applyOpenInspectorGuards("story");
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
    setStoryActiveSceneId(null);
  }, [activeChat?.id]);

  useEffect(() => {
    if (prevCompactRef.current !== isCompact) {
      prevCompactRef.current = isCompact;
      setIsSidebarOpen(!isCompact);
      if (isCompact) {
        setIsInspectorOpen(false);
      }
    }
  }, [isCompact]);

  // Keep main column uncrushed when window is resized narrower with Inspector open
  useEffect(() => {
    if (isCompact || !isInspectorOpen) return;
    const handleResize = () => {
      if (window.innerWidth < 1280) {
        setIsSidebarOpen(false);
      }
      if (activeChat?.mode === "story" && window.innerWidth < 1120) {
        setIsStoryOutlineOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isCompact, activeChat?.mode, isInspectorOpen]);

  // Global keyboard shortcuts (Ctrl/Cmd + , | N | B | K | .) & Esc for Zen mode
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isStoryZenMode) {
        exitStoryZenMode(true);
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      const target = e.target as HTMLElement | null;
      const isEditingText = Boolean(
        target &&
          (target.isContentEditable ||
            target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA")
      );

      if (e.key === "," || e.code === "Comma") {
        e.preventDefault();
        setIsSettingsOpen((prev) => !prev);
      } else if (key === "n" || e.code === "KeyN") {
        e.preventDefault();
        void createChat();
      } else if (key === "b" || e.code === "KeyB") {
        if (isEditingText && activeChat?.mode === "story") return;
        e.preventDefault();
        toggleSidebar();
      } else if (key === "k" || e.code === "KeyK") {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      } else if (
        (e.key === "." || e.code === "Period") &&
        Boolean(activeChat)
      ) {
        e.preventDefault();
        exitStoryZenMode(false);
        setIsInspectorOpen((prev) => {
          const next = !prev;
          if (next && !isCompact && window.innerWidth < 1280) {
            setIsSidebarOpen(false);
          }
          if (
            next &&
            !isCompact &&
            activeChat?.mode === "story" &&
            window.innerWidth < 1120
          ) {
            setIsStoryOutlineOpen(false);
          }
          return next;
        });
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [createChat, activeChat?.id, activeChat?.mode, isCompact, isStoryZenMode]);

  const isGmMode = activeChat?.mode === "gm";
  const isStoryMode = activeChat?.mode === "story";
  const isDesktopStoryZen = !isCompact && isStoryMode && isStoryZenMode;

  // Ensure Zen mode never leaks into other modes or chats
  useEffect(() => {
    if (!isStoryMode && isStoryZenMode) {
      storyZenRestoreRef.current = null;
      setIsStoryZenMode(false);
    }
  }, [isStoryMode, isStoryZenMode]);
  const replySuggestions = useReplySuggestions(
    activeChat?.id,
    requestReplySuggestions
  );

  // Clear stale reply suggestions whenever generation starts (send, continue, regenerate)
  useEffect(() => {
    if (isGenerating) {
      replySuggestions.clear();
    }
  }, [isGenerating, replySuggestions.clear]);

  const handleSend = (options?: {
    contextFlag?: MessageContextFlag;
    oocTtl?: number | null;
  }) => {
    const text = draft.trim();
    if (!text || isGenerating) return;
    replySuggestions.clear();
    setDraft("");
    void sendMessage(text, options);
  };

  // Android Back button / gesture navigation hierarchy
  useBackHandler(!isCompact && replySuggestions.isOpen, replySuggestions.close, 90);
  useBackHandler(
    isCompact && isInspectorOpen,
    () => setIsInspectorOpen(false),
    45
  );
  useBackHandler(
    isCompact && isSidebarOpen,
    () => setIsSidebarOpen(false),
    40
  );
  useBackHandler(
    isCompact && Boolean(activeChat),
    () => clearActiveChat(),
    20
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
    <div className="h-dvh w-full flex bg-canvas text-primary overflow-hidden select-text">
      {!isDesktopStoryZen && (
        <Sidebar
          isOpen={isSidebarOpen}
          isCompact={isCompact}
          onToggleCollapse={toggleSidebar}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onOpenLibrary={() => setLibraryModalState({ isOpen: true })}
          onOpenCreateCampaign={() => setIsCampaignModalOpen(true)}
          onOpenCreateStory={() => setIsStoryModalOpen(true)}
          onOpenSettings={openSettings}
          onOpenPersonaSettings={openPersonaSettings}
          onOpenChatSettings={handleOpenChatSettings}
        />
      )}

      <main className="relative flex-1 min-w-0 flex flex-col bg-canvas overflow-hidden">
        {activeChat ? (
          <>
            {isDesktopStoryZen ? (
              <div className="story-studio pointer-events-none fixed top-0 inset-x-0 z-30 flex justify-center pt-2.5">
                <div className="pointer-events-auto px-6 py-1 -mt-1">
                  <button
                    type="button"
                    onClick={() => exitStoryZenMode(true)}
                    title="Выйти из режима фокуса (Esc)"
                    className="h-7 px-3 rounded-full border border-story-border/80 bg-story-surface/90 hover:bg-story-surface-hover text-[11.5px] text-story-ink-muted hover:text-story-ink inline-flex items-center gap-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.45)] opacity-25 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent transition-all duration-200 cursor-pointer"
                  >
                    <CollapseIcon
                      className="w-3 h-3 text-accent"
                      strokeWidth={1.7}
                    />
                    <span>Выйти</span>
                    <span className="text-story-ink-muted/70">· Esc</span>
                  </button>
                </div>
              </div>
            ) : (
              <ChatHeader
                isCompact={isCompact}
                onOpenSidebar={openSidebar}
                isInspectorOpen={isInspectorOpen}
                onToggleInspector={toggleInspector}
                onOpenXRay={openXRay}
                onOpenCodex={() => openCodex()}
                onOpenStylePassport={openStylePassport}
                onEditCharacter={(characterId) =>
                  setLibraryModalState({
                    isOpen: true,
                    editCharacterId: characterId,
                  })
                }
                onOpenArchivistReview={() => setIsArchivistReviewOpen(true)}
                onOpenArchivistSettings={() => openSettings("assistants")}
                onOpenSettings={() => openSettings("general")}
                onOpenVoiceSettings={() => openSettings("voice")}
                onOpenGenerationSettings={() => openSettings("generation")}
                onOpenPersonaSettings={openPersonaSettings}
                storyShowAiHints={storyShowAiHints}
                onToggleStoryAiHints={setStoryShowAiHints}
                onOpenStoryNewChapter={() =>
                  setStoryNewChapterSignal((n) => n + 1)
                }
                onOpenStoryDocumentIo={() => setStoryDocIoSignal((n) => n + 1)}
                storyFontFamily={storyFontFamily}
                onChangeStoryFontFamily={handleChangeStoryFontFamily}
                storyFontSize={storyFontSize}
                onChangeStoryFontSize={handleChangeStoryFontSize}
                storyPageWidth={storyPageWidth}
                onChangeStoryPageWidth={handleChangeStoryPageWidth}
                isStoryOutlineOpen={isStoryOutlineOpen}
                onToggleStoryOutline={toggleStoryOutline}
                isStoryZenMode={isStoryZenMode}
                onToggleStoryZenMode={toggleStoryZenMode}
              />
            )}

            {isStoryMode ? (
              <StoryDocumentCanvas
                showAllHints={storyShowAiHints}
                onShowAllHintsChange={setStoryShowAiHints}
                openDocumentIoSignal={storyDocIoSignal}
                openNewChapterSignal={storyNewChapterSignal}
                fontFamily={storyFontFamily}
                fontSize={storyFontSize}
                pageWidth={storyPageWidth}
                isOutlineOpen={isStoryOutlineOpen && !isStoryZenMode}
                isZenMode={isStoryZenMode}
                onActiveSceneChange={setStoryActiveSceneId}
                onOpenChapterInspector={(sceneId) => {
                  setStoryActiveSceneId(sceneId);
                  setStoryInspectorTab("chapter");
                  exitStoryZenMode(false);
                  if (!isCompact && window.innerWidth < 1280) {
                    setIsStoryOutlineOpen(false);
                  }
                  setIsInspectorOpen(true);
                }}
              />
            ) : (
              <>
                <ChatFeed />

                {!isCompact && (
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
                )}
              </>
            )}

            {isCompact && (
              <TtsMiniPlayer
                isCompact={isCompact}
                bottomOffset={composerHeight}
                onOpenVoiceSettings={() => openSettings("voice")}
              />
            )}

            {!isStoryMode && (
              <Composer
                containerRef={composerWrapperRef}
                isCompact={isCompact}
                value={draft}
                isGenerating={isGenerating}
                isGmMode={isGmMode}
                isStoryMode={false}
                defaultOocTtl={activeChat.gmConfig?.defaultOocTtl ?? 2}
                isSuggestionsOpen={replySuggestions.isOpen}
                isLoadingSuggestions={replySuggestions.isLoading}
                suggestions={replySuggestions.suggestions}
                suggestionsError={replySuggestions.error}
                hasSuggestionsFeature={true}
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
                onContinueScene={() => {
                  replySuggestions.clear();
                  void generateReply({ mode: "continueScene" });
                }}
                onToggleSuggestions={() => replySuggestions.toggle(draft)}
                onRefreshSuggestions={() => void replySuggestions.refresh(draft)}
                onSelectSuggestion={handleSelectSuggestion}
                onCloseSuggestions={replySuggestions.clear}
                onStop={() => void stopGeneration()}
                onCreateScene={
                  isGmMode
                    ? (title, autoSummarize) =>
                        createScene(title, true, autoSummarize)
                    : undefined
                }
                nextSceneNumber={scenes.length + 1}
              />
            )}
          </>
        ) : (
          <HomeScreen
            isCompact={isCompact}
            onOpenSidebar={() => setIsSidebarOpen(true)}
            onOpenSettings={() => openSettings("general")}
            onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
            onOpenLibrary={() => setLibraryModalState({ isOpen: true })}
            onOpenCreateCampaign={() => setIsCampaignModalOpen(true)}
            onOpenCreateStory={() => setIsStoryModalOpen(true)}
          />
        )}
      </main>

      {activeChat && (
        <InspectorDrawer
          isOpen={isInspectorOpen}
          isCompact={isCompact}
          onClose={() => setIsInspectorOpen(false)}
          activeDialogTab={dialogInspectorTab}
          onChangeDialogTab={setDialogInspectorTab}
          activeGmTab={gmInspectorTab}
          onChangeGmTab={setGmInspectorTab}
          activeStoryTab={storyInspectorTab}
          onChangeStoryTab={setStoryInspectorTab}
          activeStorySceneId={storyActiveSceneId}
          onOpenCodex={openCodex}
          onOpenArchivistReview={() => setIsArchivistReviewOpen(true)}
          onOpenArchivistSettings={() => openSettings("assistants")}
          hideArchivistErrorBanner
          onEditCharacter={(characterId) =>
            setLibraryModalState({ isOpen: true, editCharacterId: characterId })
          }
          onOpenConnectionsSettings={() => openSettings("connections")}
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

      <CreateStoryModal
        isOpen={isStoryModalOpen}
        onClose={() => setIsStoryModalOpen(false)}
      />

      <CodexModal
        isOpen={codexModalState.isOpen}
        initialEntryId={codexModalState.entryId}
        initialCreateType={codexModalState.createType}
        onOpenArchivistReview={() => setIsArchivistReviewOpen(true)}
        onClose={() => setCodexModalState({ isOpen: false })}
      />

      <ArchivistReviewModal
        isOpen={isArchivistReviewOpen}
        onClose={() => setIsArchivistReviewOpen(false)}
      />

      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onOpenLibrary={() => setLibraryModalState({ isOpen: true })}
        onOpenCreateCampaign={() => setIsCampaignModalOpen(true)}
        onOpenCreateStory={() => setIsStoryModalOpen(true)}
        onOpenSettings={() => openSettings("general")}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        initialSection={settingsSection}
        mobileInitialRoute={mobileSettingsRoute}
        onClose={() => {
          setIsSettingsOpen(false);
          setMobileSettingsRoute(null);
        }}
      />
    </div>
  );
}

export default App;
