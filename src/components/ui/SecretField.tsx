import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { HideIcon, LockIcon } from "./Icons";
import { EASE_CRISP } from "../../lib/motion";
import { ConfirmDialog } from "./ConfirmDialog";
import { TextArea } from "./Inputs";

interface SecretFieldProps {
  value: string;
  onChange?: (nextValue: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  rows?: number;
  autoGrow?: boolean;
  maxAutoHeight?: number;
  readOnly?: boolean;
  resetKey?: string | number | boolean | null;
  focusStatusText?: string | null;
  showTokenHint?: boolean;
  className?: string;
}

export function SecretField({
  value,
  onChange,
  onBlur,
  placeholder,
  rows = 3,
  autoGrow = false,
  maxAutoHeight,
  readOnly = false,
  resetKey,
  focusStatusText,
  showTokenHint = false,
  className = "",
}: SecretFieldProps) {
  const [isRevealed, setIsRevealed] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  // Always re-lock when target entity/chat/modal changes
  useEffect(() => {
    setIsRevealed(false);
    setIsConfirmOpen(false);
  }, [resetKey]);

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
        focusStatusText={focusStatusText}
        showTokenHint={showTokenHint}
        className={["font-mono text-[12px]", className].join(" ")}
      />
    );
  }

  return (
    <div className="space-y-1.5">
      {!isRevealed || readOnly ? (
        <div
          className={[
            "group relative w-full rounded-[var(--radius-sm)] border bg-canvas overflow-hidden transition-colors duration-150",
            !isRevealed
              ? "border-hairline hover:border-accent/60 cursor-pointer"
              : "border-hairline",
            className,
          ].join(" ")}
          onClick={
            !isRevealed
              ? (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsConfirmOpen(true);
                }
              : undefined
          }
          role={!isRevealed ? "button" : undefined}
          tabIndex={!isRevealed ? 0 : undefined}
          aria-label={!isRevealed ? "Раскрыть скрытое поле" : undefined}
          onKeyDown={
            !isRevealed
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setIsConfirmOpen(true);
                  }
                }
              : undefined
          }
        >
          <div
            aria-hidden={!isRevealed}
            style={{
              filter: isRevealed ? "blur(0px)" : "blur(6px)",
              transition: "filter 260ms cubic-bezier(0.16, 1, 0.3, 1)",
            }}
            className={[
              "px-3 py-2 text-[12px] leading-relaxed text-primary/90 whitespace-pre-wrap break-words min-h-[44px]",
              !isRevealed ? "select-none pointer-events-none" : "",
            ].join(" ")}
          >
            {value}
          </div>

          <AnimatePresence>
            {!isRevealed && (
              <motion.div
                key="secret-lock-overlay"
                initial={{ opacity: 1, scale: 1 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18, ease: EASE_CRISP }}
                className="absolute inset-0 flex items-center justify-center bg-canvas/35 px-3"
              >
                <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--radius-sm)] border border-hairline group-hover:border-accent/50 bg-recessed text-[11.5px] font-medium text-secondary group-hover:text-primary transition-colors duration-150">
                  <LockIcon
                    className="w-3.5 h-3.5 text-secondary group-hover:text-accent transition-colors duration-150 shrink-0"
                    strokeWidth={1.6}
                  />
                  <span>Скрытый секрет · Нажмите, чтобы открыть</span>
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0.5, filter: "blur(6px)" }}
          animate={{ opacity: 1, filter: "blur(0px)" }}
          transition={{ duration: 0.26, ease: EASE_CRISP }}
        >
          <TextArea
            rows={rows}
            autoGrow={autoGrow}
            maxAutoHeight={maxAutoHeight}
            value={value}
            onChange={(e) => onChange?.(e.target.value)}
            onBlur={onBlur}
            placeholder={placeholder}
            focusStatusText={focusStatusText}
            showTokenHint={showTokenHint}
            className={["font-mono text-[12px]", className].join(" ")}
          />
        </motion.div>
      )}

      {isRevealed && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsRevealed(false);
            }}
            className="h-6 px-2 rounded-[4px] border border-hairline bg-recessed hover:bg-elevated text-[11px] text-secondary hover:text-primary inline-flex items-center gap-1 cursor-pointer"
          >
            <HideIcon className="w-3 h-3" strokeWidth={1.6} />
            <span>Скрыть</span>
          </button>
        </div>
      )}

      <ConfirmDialog
        isOpen={isConfirmOpen}
        icon={<LockIcon className="w-4 h-4" strokeWidth={1.6} />}
        title="Уверены, что хотите узнать чужой секрет?"
        description="Это скрытая информация Мастера. Если открыть её, можно испортить интригу истории."
        cancelLabel="Оставить в тайне"
        onCancel={() => setIsConfirmOpen(false)}
        actions={[
          {
            label: "Открыть секрет",
            onClick: () => {
              setIsConfirmOpen(false);
              setIsRevealed(true);
            },
          },
        ]}
      />
    </div>
  );
}
