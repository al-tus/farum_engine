import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp, Plus, Square } from "lucide-react";
import { useSettings } from "../../context/SettingsContext";
import type { MessageContextFlag } from "../../types";

interface ComposerProps {
  value: string;
  placeholder?: string;
  isGenerating?: boolean;
  isGmMode?: boolean;
  defaultOocTtl?: number;
  onChange: (value: string) => void;
  onSend: (options?: {
    contextFlag?: MessageContextFlag;
    oocTtl?: number | null;
  }) => void;
  onStop?: () => void;
  onCreateScene?: (title: string) => Promise<void>;
}

export function Composer({
  value,
  placeholder = "Написать сообщение…",
  isGenerating = false,
  isGmMode = false,
  defaultOocTtl = 2,
  onChange,
  onSend,
  onStop,
  onCreateScene,
}: ComposerProps) {
  const { settings } = useSettings();
  const sendShortcut = settings.general.sendShortcut;
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [isOocActive, setIsOocActive] = useState(false);
  const [isNewSceneOpen, setIsNewSceneOpen] = useState(false);
  const [newSceneTitle, setNewSceneTitle] = useState("");

  useEffect(() => {
    if (!isGmMode) {
      setIsOocActive(false);
      setIsNewSceneOpen(false);
    }
  }, [isGmMode]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const triggerSend = () => {
    if (isGenerating || !value.trim()) return;
    if (isGmMode && isOocActive) {
      onSend({ contextFlag: "ooc", oocTtl: defaultOocTtl });
      setIsOocActive(false);
    } else {
      onSend();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter") return;

    const shouldSend =
      sendShortcut === "enter"
        ? !e.shiftKey && !e.ctrlKey && !e.metaKey
        : e.ctrlKey || e.metaKey;

    if (shouldSend) {
      e.preventDefault();
      triggerSend();
    }
  };

  const handleCreateScene = async () => {
    const trimmed = newSceneTitle.trim();
    if (!trimmed || !onCreateScene) return;
    await onCreateScene(trimmed);
    setNewSceneTitle("");
    setIsNewSceneOpen(false);
  };

  const canSend = value.trim().length > 0;
  const shortcutLabel = sendShortcut === "enter" ? "Enter" : "Ctrl+Enter";
  const hintText = isGenerating
    ? "Идёт генерация ответа…"
    : isOocActive
      ? `OOC-режим активен · сообщение учтётся на ${defaultOocTtl} ход.`
      : sendShortcut === "enter"
        ? "Enter — отправить · Shift+Enter — новая строка"
        : "Ctrl+Enter — отправить · Enter — новая строка";

  return (
    <div className="shrink-0 bg-canvas px-6 pb-4 pt-2">
      <div className="relative max-w-[var(--reading-max-width)] mx-auto">
        {/* Inline new scene popover */}
        {isGmMode && isNewSceneOpen && (
          <div className="mb-2 rounded-[var(--radius-md)] bg-recessed border border-hairline p-2.5 flex items-center gap-2">
            <input
              type="text"
              autoFocus
              value={newSceneTitle}
              onChange={(e) => setNewSceneTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleCreateScene();
                } else if (e.key === "Escape") {
                  setIsNewSceneOpen(false);
                }
              }}
              placeholder="Название новой сцены (текущая закроется)…"
              className="flex-1 h-7 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent text-[12.5px] text-primary placeholder:text-muted focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleCreateScene()}
              disabled={!newSceneTitle.trim()}
              className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-40 text-[12px] font-medium text-primary cursor-pointer"
            >
              Создать
            </button>
            <button
              type="button"
              onClick={() => setIsNewSceneOpen(false)}
              className="h-7 px-2 rounded-[var(--radius-sm)] border border-hairline text-[12px] text-muted hover:text-primary cursor-pointer"
            >
              Отмена
            </button>
          </div>
        )}

        <div
          className={[
            "rounded-lg bg-elevated border p-2 flex items-end gap-2 transition-colors duration-150",
            isOocActive
              ? "border-accent"
              : "border-hairline focus-within:border-accent",
          ].join(" ")}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isOocActive
                ? "Режиссёрская правка для Мастера (OOC)…"
                : placeholder
            }
            aria-label="Поле ввода сообщения"
            className="flex-1 bg-transparent px-1.5 py-1 text-[15px] leading-[1.55] text-primary placeholder:text-muted focus:outline-none resize-none max-h-[200px]"
          />

          {isGmMode && !isGenerating && (
            <button
              type="button"
              onClick={() => setIsOocActive((v) => !v)}
              aria-pressed={isOocActive}
              title="Отправить как временную OOC-инструкцию Мастеру"
              className={[
                "h-8 px-2.5 rounded-md border font-mono text-[11.5px] font-medium shrink-0 transition-colors duration-150 cursor-pointer",
                isOocActive
                  ? "bg-accent-subtle border-accent text-accent"
                  : "bg-recessed border-hairline text-muted hover:text-primary",
              ].join(" ")}
            >
              OOC
            </button>
          )}

          {isGenerating ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Остановить генерацию"
              title="Остановить генерацию"
              className="w-8 h-8 rounded-md bg-accent-subtle hover:bg-accent border border-accent text-accent hover:text-primary flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" strokeWidth={1.6} />
            </button>
          ) : (
            <button
              type="button"
              onClick={triggerSend}
              disabled={!canSend}
              aria-label="Отправить сообщение"
              title={`Отправить (${shortcutLabel})`}
              className="w-8 h-8 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-35 disabled:hover:bg-accent text-primary flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer disabled:cursor-default"
            >
              <ArrowUp className="w-4 h-4" strokeWidth={1.8} />
            </button>
          )}
        </div>

        <div className="mt-1.5 px-1 flex items-center justify-between text-[11px] text-muted">
          <span>{hintText}</span>

          {isGmMode && onCreateScene ? (
            <button
              type="button"
              onClick={() => setIsNewSceneOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
            >
              <Plus className="w-3 h-3" strokeWidth={1.6} />
              <span>Новая сцена</span>
            </button>
          ) : (
            <span>Локальный клиент</span>
          )}
        </div>
      </div>
    </div>
  );
}
