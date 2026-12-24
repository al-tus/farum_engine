import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import App from "./App";
import { ChatProvider } from "./context/ChatContext";
import { SettingsProvider } from "./context/SettingsContext";
import { TtsProvider } from "./context/TtsContext";
import { BackgroundMusicProvider } from "./hooks/useBackgroundMusic";
import { ArchivistReviewStatePage } from "./states/archivist-review/ArchivistReviewStatePage";
import { InspectorGmStatePage } from "./states/inspector-gm/InspectorGmStatePage";
import { CodexStatePage } from "./states/codex/CodexStatePage";
import { AiImportStatePage } from "./states/ai-import/AiImportStatePage";
import { ComposerStatePage } from "./states/composer/ComposerStatePage";
import { ReplySuggestionsStatePage } from "./states/reply-suggestions/ReplySuggestionsStatePage";
import { StoryBeatDockStatePage } from "./states/story-beat-dock/StoryBeatDockStatePage";
import { StorySelectionBarStatePage } from "./states/story-selection-bar/StorySelectionBarStatePage";
import { StoryOutlineRailStatePage } from "./states/story-outline-rail/StoryOutlineRailStatePage";
import { ThinkingIndicatorStatePage } from "./states/thinking-indicator/ThinkingIndicatorStatePage";
import { StoryInspectorStatePage } from "./states/story-inspector/StoryInspectorStatePage";
import { DialogInspectorStatePage } from "./states/dialog-inspector/DialogInspectorStatePage";
import { ModalsStatePage } from "./states/modals/ModalsStatePage";
import "./index.css";

const statePath = window.location.pathname.replace(/\/+$/, "");

function renderRoot() {
  if (statePath === "/states/archivist-review") {
    return <ArchivistReviewStatePage />;
  }
  if (statePath === "/states/inspector-gm") {
    return <InspectorGmStatePage />;
  }
  if (statePath === "/states/story-inspector") {
    return <StoryInspectorStatePage />;
  }
  if (statePath === "/states/dialog-inspector") {
    return <DialogInspectorStatePage />;
  }
  if (statePath === "/states/modals") {
    return <ModalsStatePage />;
  }
  if (statePath === "/states/codex") {
    return <CodexStatePage />;
  }
  if (statePath === "/states/ai-import") {
    return <AiImportStatePage />;
  }
  if (statePath === "/states/composer") {
    return <ComposerStatePage />;
  }
  if (statePath === "/states/reply-suggestions") {
    return <ReplySuggestionsStatePage />;
  }
  if (statePath === "/states/story-beat-dock") {
    return <StoryBeatDockStatePage />;
  }
  if (statePath === "/states/story-selection-bar") {
    return <StorySelectionBarStatePage />;
  }
  if (statePath === "/states/story-outline-rail") {
    return <StoryOutlineRailStatePage />;
  }
  if (statePath === "/states/thinking-indicator") {
    return <ThinkingIndicatorStatePage />;
  }
  return (
    <SettingsProvider>
      <TtsProvider>
        <BackgroundMusicProvider>
          <ChatProvider>
            <App />
          </ChatProvider>
        </BackgroundMusicProvider>
      </TtsProvider>
    </SettingsProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">{renderRoot()}</MotionConfig>
  </StrictMode>
);
