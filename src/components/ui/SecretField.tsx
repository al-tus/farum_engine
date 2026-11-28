import { useEffect, useRef, useState } from "react";
import { EyeOff, Lock } from "lucide-react";
import { TextArea } from "./Inputs";

interface SecretFieldProps {
  value: string;
  onChange?: (nextValue: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  rows?: number;
  readOnly?: boolean;
  resetKey?: string | number | boolean | null;
  className?: string;
}

export function SecretField({
  value,
  onChange,
  onBlur,
  placeholder,
  rows = 3,
  readOnly = false,
  resetKey,
  className = "",
}: SecretFieldProps) {
  const [isRevealed, setIsRevealed] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const keepSecretBtnRef = useRef<HTMLButtonElement>(null);

  // Always re-lock when target entity/chat/modal changes
  useEffect(() => {
    setIsRevealed(false);
    setIsConfirmOpen(false);
  }, [resetKey]);

  useEffect(() => {
    if (!isConfirmOpen) return;
    keepSecretBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setIsConfirmOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isConfirmOpen]);

  const hasContent = value.trim().length > 0;

  // Empty editable fields remain directly usable so GM can write a new secret manually
  if (!hasContent && !readOnly) {
    return (
      <TextArea
        rows={rows}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        className={["font-mono text-[12px]", className].join(" ")}
      />
    );
  }

  if (!isRevealed) {
    return (
      <>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsConfirmOpen(true);
          }}
          className={[
            "group relative w-full text-left rounded-[var(--radius-sm)] border border-hairline hover:border-accent/60 bg-canvas p-3 overflow-hidden transition-colors duration-150 cursor-pointer",
            className,
          ].join(" ")}
        >
          <div
            aria-hidden="true"
            className="text-[12px] leading-relaxed text-primary/80 whitespace-pre-wrap break-words blur-[6px] select-none pointer-events-none min-h-[44px]"
          >
            {value}
          </div>

          <div className="absolute inset-0 flex items-center justify-center bg-canvas/35 px-3">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--radius-sm)] border border-hairline group-hover:border-accent/50 bg-recessed text-[11.5px] font-medium text-muted group-hover:text-primary transition-colors duration-150">
              <Lock
                className="w-3.5 h-3.5 text-muted group-hover:text-accent transition-colors duration-150 shrink-0"
                strokeWidth={1.6}
              />
              <span>Скрытый секрет · Нажмите, чтобы открыть</span>
            </span>
          </div>
        </button>

        {isConfirmOpen && (
          <div
            className="fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-4"
            onMouseDown={(e) => {
              e.stopPropagation();
              if (e.target === e.currentTarget) setIsConfirmOpen(false);
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Подтверждение раскрытия секрета"
              className="w-[420px] max-w-[92vw] rounded-[10px] bg-canvas border border-hairline p-5 space-y-4"
            >
              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-[var(--radius-sm)] border border-accent/30 bg-accent-subtle text-accent flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" strokeWidth={1.6} />
                </span>
                <div className="space-y-1">
                  <h3 className="text-[14px] font-medium text-primary leading-snug">
                    Уверены, что хотите узнать чужой секрет?
                  </h3>
                  <p className="text-[12.5px] text-muted leading-relaxed">
                    Это скрытая информация Мастера. Если открыть её, можно
                    испортить интригу истории.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  ref={keepSecretBtnRef}
                  type="button"
                  onClick={() => setIsConfirmOpen(false)}
                  className="h-8 px-3 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:bg-elevated text-[12px] font-medium text-primary cursor-pointer"
                >
                  Оставить в тайне
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsConfirmOpen(false);
                    setIsRevealed(true);
                  }}
                  className="h-8 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-white text-[12px] font-medium cursor-pointer"
                >
                  Открыть секрет
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="space-y-1.5">
      {readOnly ? (
        <div className="rounded-[var(--radius-sm)] border border-hairline bg-canvas px-3 py-2 text-[12px] text-primary whitespace-pre-wrap break-words leading-relaxed">
          {value}
        </div>
      ) : (
        <TextArea
          rows={rows}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          className={["font-mono text-[12px]", className].join(" ")}
        />
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsRevealed(false);
          }}
          className="h-6 px-2 rounded-[4px] border border-hairline bg-recessed hover:bg-elevated text-[11px] text-muted hover:text-primary inline-flex items-center gap-1 cursor-pointer"
        >
          <EyeOff className="w-3 h-3" strokeWidth={1.6} />
          <span>Скрыть</span>
        </button>
      </div>
    </div>
  );
}
