import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import App from "./App";
import { ChatProvider } from "./context/ChatContext";
import { SettingsProvider } from "./context/SettingsContext";
import { TtsProvider } from "./context/TtsContext";
import { BackgroundMusicProvider } from "./hooks/useBackgroundMusic";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <SettingsProvider>
        <TtsProvider>
          <BackgroundMusicProvider>
            <ChatProvider>
              <App />
            </ChatProvider>
          </BackgroundMusicProvider>
        </TtsProvider>
      </SettingsProvider>
    </MotionConfig>
  </StrictMode>
);
