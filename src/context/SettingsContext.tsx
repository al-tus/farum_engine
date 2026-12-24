import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  clearStoredSettings,
  DEFAULT_SETTINGS,
  loadSettingsAsync,
  loadSettingsLocal,
  parseImportedSettings,
  saveSettingsDebounced,
  saveSettingsImmediate,
  serializeSettings,
} from "../lib/settingsStorage";
import { isTauriRuntime } from "../lib/tauriApi";
import { applyThemeToDocument } from "../lib/themes";
import type { AppSettings } from "../types";

type SettingsUpdater =
  | Partial<AppSettings>
  | ((prev: AppSettings) => AppSettings);

export interface SettingsContextValue {
  settings: AppSettings;
  isLoaded: boolean;
  updateSettings: (updater: SettingsUpdater) => void;
  updateSettingsImmediate: (updater: SettingsUpdater) => Promise<void>;
  resetSettings: () => void;
  exportSettings: () => string;
  importSettings: (json: string) => void;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() =>
    isTauriRuntime() ? DEFAULT_SETTINGS : loadSettingsLocal()
  );
  const [isLoaded, setIsLoaded] = useState<boolean>(() => !isTauriRuntime());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const isHydratedRef = useRef(!isTauriRuntime());
  const skipNextSaveRef = useRef(false);

  // Load settings from Tauri disk storage on startup
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;

    void loadSettingsAsync().then((loaded) => {
      if (!active) return;
      skipNextSaveRef.current = true;
      isHydratedRef.current = true;
      setSettings(loaded);
      setIsLoaded(true);
    });

    return () => {
      active = false;
    };
  }, []);

  // Persist changes via isolated storage adapter (300ms debounce in Tauri)
  useEffect(() => {
    if (!isHydratedRef.current) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    saveSettingsDebounced(settings, 300);
  }, [settings]);

  // Apply live typography & reading column tokens to document root
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty(
      "--text-body-size",
      `${settings.appearance.readingFontSize}px`
    );
    root.setProperty(
      "--text-body-leading",
      String(settings.appearance.readingLineHeight)
    );
    root.setProperty(
      "--reading-max-width",
      `${settings.appearance.readingMaxWidth}px`
    );
  }, [
    settings.appearance.readingFontSize,
    settings.appearance.readingLineHeight,
    settings.appearance.readingMaxWidth,
  ]);

  // Apply active theme preset or custom color tokens to document root
  useEffect(() => {
    applyThemeToDocument(
      settings.appearance.themePreset,
      settings.appearance.customTheme
    );
  }, [settings.appearance.themePreset, settings.appearance.customTheme]);

  const updateSettings = useCallback((updater: SettingsUpdater) => {
    setSettings((prev) =>
      typeof updater === "function" ? updater(prev) : { ...prev, ...updater }
    );
  }, []);

  const updateSettingsImmediate = useCallback(
    async (updater: SettingsUpdater) => {
      const prev = settingsRef.current;
      const next =
        typeof updater === "function" ? updater(prev) : { ...prev, ...updater };
      skipNextSaveRef.current = true;
      settingsRef.current = next;
      setSettings(next);
      await saveSettingsImmediate(next);
    },
    []
  );

  const resetSettings = useCallback(() => {
    clearStoredSettings();
    skipNextSaveRef.current = true;
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const exportSettings = useCallback(() => {
    return serializeSettings(settings);
  }, [settings]);

  const importSettings = useCallback((json: string) => {
    const next = parseImportedSettings(json);
    skipNextSaveRef.current = true;
    setSettings(next);
    void saveSettingsImmediate(next);
  }, []);

  return (
    <SettingsContext.Provider
      value={{
        settings,
        isLoaded,
        updateSettings,
        updateSettingsImmediate,
        resetSettings,
        exportSettings,
        importSettings,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useSettings must be used inside SettingsProvider");
  }
  return ctx;
}
