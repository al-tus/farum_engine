import {
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { HideIcon, ShowIcon } from "./Icons";
import { estimateTokens } from "../../lib/format";

type TextInputProps = Omit<ComponentPropsWithRef<"input">, "size"> & {
  /** `sm` 28px for dense inspectors, `md` 32px everywhere else. */
  size?: "sm" | "md";
};

/** Tailwind cannot order conflicting utilities, so defaults step aside. */
const hasOwnWidth = (className: string) => /(?:^|\s)w-/.test(className);
const hasOwnTextSize = (className: string) =>
  /\btext-(?:xs|sm|base|lg|xl|\[)/.test(className);

export function TextInput({
  className = "",
  size = "md",
  ...props
}: TextInputProps) {
  return (
    <input
      {...props}
      className={[
        "rounded-[var(--radius-sm)] bg-elevated border border-hairline hover:border-[var(--control-border-off-hover)] focus:border-accent focus:bg-input-focus aria-invalid:border-danger text-primary placeholder:text-secondary disabled:opacity-50 disabled:cursor-not-allowed transition-[border-color,background-color] duration-150",
        size === "sm" ? "h-7 px-2" : "h-8 px-2.5",
        hasOwnWidth(className) ? "" : "w-full",
        hasOwnTextSize(className)
          ? ""
          : size === "sm"
            ? "text-[12px]"
            : "text-[13px]",
        className,
      ].join(" ")}
    />
  );
}

type SecretInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

export function SecretInput({ className = "", ...props }: SecretInputProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="relative flex items-center w-full">
      <input
        {...props}
        type={isVisible ? "text" : "password"}
        className={[
          "w-full h-8 pl-2.5 pr-8 rounded-[var(--radius-sm)] bg-elevated border border-hairline hover:border-[var(--control-border-off-hover)] focus:border-accent focus:bg-input-focus font-mono text-[12.5px] text-primary placeholder:text-secondary disabled:opacity-50 disabled:cursor-not-allowed transition-[border-color,background-color] duration-150",
          className,
        ].join(" ")}
      />
      <button
        type="button"
        disabled={props.disabled}
        onClick={() => setIsVisible((v) => !v)}
        aria-label={isVisible ? "Скрыть ключ" : "Показать ключ"}
        title={isVisible ? "Скрыть" : "Показать"}
        className="absolute right-1.5 w-6 h-6 rounded-[4px] flex items-center justify-center text-secondary hover:text-primary disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none transition-colors duration-150 cursor-pointer"
      >
        {isVisible ? (
          <HideIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
        ) : (
          <ShowIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
        )}
      </button>
    </div>
  );
}

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  autoGrow?: boolean;
  maxAutoHeight?: number;
  showTokenHint?: boolean;
  focusStatusText?: string | null;
}

export function TextArea({
  className = "",
  autoGrow = false,
  maxAutoHeight = 200,
  showTokenHint = false,
  focusStatusText,
  value,
  onFocus,
  onBlur,
  ...props
}: TextAreaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastHeightRef = useRef<number | null>(null);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!autoGrow) return;
    const el = textareaRef.current;
    if (!el) return;

    const prev = lastHeightRef.current ?? el.offsetHeight;
    el.style.transition = "none";
    el.style.height = "auto";
    // scrollHeight leaves out the border that border-box height includes;
    // rounding up keeps fractional borders (125% scaling) from adding a scrollbar.
    const { borderTopWidth, borderBottomWidth } = getComputedStyle(el);
    const borderY =
      Math.ceil(parseFloat(borderTopWidth)) +
      Math.ceil(parseFloat(borderBottomWidth));
    const target = Math.min(el.scrollHeight + borderY, maxAutoHeight);
    if (prev > 0 && prev !== target) {
      el.style.height = `${prev}px`;
      void el.offsetHeight;
    }
    el.style.transition = "";
    el.style.height = `${target}px`;
    lastHeightRef.current = target;
  }, [value, autoGrow, maxAutoHeight]);

  const strValue = typeof value === "string" ? value : "";
  const tokenCount = showTokenHint ? estimateTokens(strValue) : 0;
  const hasFocusOverlay = showTokenHint || Boolean(focusStatusText);

  const hasCustomTextSize = hasOwnTextSize(className);
  const hintLabel = focusStatusText
    ? focusStatusText
    : showTokenHint
      ? `~${tokenCount} ток.`
      : "";

  return (
    <div className={hasFocusOverlay ? "relative" : undefined}>
      <textarea
        ref={textareaRef}
        {...props}
        value={value}
        onFocus={(e) => {
          setIsFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setIsFocused(false);
          onBlur?.(e);
        }}
        style={
          autoGrow
            ? { maxHeight: `${maxAutoHeight}px`, ...props.style }
            : props.style
        }
        className={[
          "w-full rounded-[var(--radius-sm)] bg-elevated border border-hairline hover:border-[var(--control-border-off-hover)] focus:border-accent focus:bg-input-focus px-3 py-2 leading-[1.55] text-primary placeholder:text-secondary disabled:opacity-50 disabled:cursor-not-allowed",
          hasCustomTextSize ? "" : "text-[13px]",
          autoGrow
            ? "resize-none transition-[height,border-color,background-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]"
            : "resize-y transition-[border-color,background-color] duration-150",
          className,
        ].join(" ")}
      />

      {hasFocusOverlay && (
        <span
          aria-hidden="true"
          className={[
            "pointer-events-none absolute right-2 bottom-1.5 px-1 rounded-[var(--radius-sm)] bg-input-focus/90 text-[11px] font-mono text-secondary tabular-nums transition-opacity duration-150 select-none",
            isFocused ? "opacity-100" : "opacity-0",
          ].join(" ")}
        >
          {hintLabel}
        </span>
      )}
    </div>
  );
}
