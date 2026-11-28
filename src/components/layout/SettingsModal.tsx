import { useEffect } from "react";
import { X } from "lucide-react";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] rounded-lg bg-recessed border border-hairline overflow-hidden"
      >
        <div className="h-12 px-4 border-b border-hairline flex items-center justify-between">
          <h2
            id="settings-title"
            className="text-[14px] font-medium text-primary"
          >
            Настройки
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[12px] text-muted">
              Локальный OpenAI-совместимый endpoint
            </label>
            <input
              type="text"
              readOnly
              value="http://127.0.0.1:11434/v1"
              className="w-full h-9 px-3 rounded-md bg-elevated border border-hairline text-[13px] font-mono text-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-md bg-canvas border border-hairline p-3">
              <div className="text-[11.5px] text-muted">Типографика</div>
              <div className="text-[13px] text-primary mt-1">
                15px · 1.65 интерлиньяж
              </div>
            </div>
            <div className="rounded-md bg-canvas border border-hairline p-3">
              <div className="text-[11.5px] text-muted">Хранилище</div>
              <div className="text-[13px] text-primary mt-1">
                Моковые данные (этап 1)
              </div>
            </div>
          </div>

          <p className="text-[12.5px] leading-[1.55] text-muted">
            Подключение локальных бэкендов (llama.cpp, Ollama, KoboldCpp),
            хранилище SQLite и импорт карточек персонажей будут добавлены на
            следующих этапах.
          </p>
        </div>

        <div className="px-4 py-3 border-t border-hairline flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-md bg-accent hover:bg-accent-hover text-[13px] font-medium text-primary transition-colors duration-150 cursor-pointer"
          >
            Готово
          </button>
        </div>
      </div>
    </div>
  );
}
