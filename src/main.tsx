import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ChatProvider } from "./context/ChatContext";
import { SettingsProvider } from "./context/SettingsContext";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SettingsProvider>
      <ChatProvider>
        <App />
      </ChatProvider>
    </SettingsProvider>
  </StrictMode>
);
