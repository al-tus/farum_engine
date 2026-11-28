import { useEffect, useRef, type KeyboardEvent } from "react";
import { ArrowUp } from "lucide-react";

interface ComposerProps {
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  onSend: () => void;
}

export function Composer({
  value,
  placeholder = "Написать сообщение…",
  onChange,
  onSend,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (value.trim()) {
        onSend();
      }
    }
  };

  const canSend = value.trim().length > 0;

  return (
    <div className="shrink-0 bg-canvas px-6 pb-4 pt-2">
      <div className="max-w-[720px] mx-auto">
        <div className="rounded-lg bg-elevated border border-hairline focus-within:border-accent p-2 flex items-end gap-2 transition-colors duration-150">
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-label="Поле ввода сообщения"
            className="flex-1 bg-transparent px-1.5 py-1 text-[15px] leading-[1.55] text-primary placeholder:text-muted focus:outline-none resize-none max-h-[200px]"
          />

          <button
            type="button"
            onClick={onSend}
            disabled={!canSend}
            aria-label="Отправить сообщение"
            title="Отправить (Enter)"
            className="w-8 h-8 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-35 disabled:hover:bg-accent text-primary flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer disabled:cursor-default"
          >
            <ArrowUp className="w-4 h-4" strokeWidth={1.8} />
          </button>
        </div>

        <div className="mt-1.5 px-1 flex items-center justify-between text-[11px] text-muted">
          <span>Enter — отправить · Shift+Enter — новая строка</span>
          <span>Локальный макет</span>
        </div>
      </div>
    </div>
  );
}
