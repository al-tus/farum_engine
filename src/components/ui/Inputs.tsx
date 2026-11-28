import { useState, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

type TextInputProps = InputHTMLAttributes<HTMLInputElement>;

export function TextInput({ className = "", ...props }: TextInputProps) {
  return (
    <input
      {...props}
      className={[
        "w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent text-[13px] text-primary placeholder:text-muted focus:outline-none transition-colors duration-150",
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
          "w-full h-8 pl-2.5 pr-8 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent font-mono text-[12.5px] text-primary placeholder:text-muted focus:outline-none transition-colors duration-150",
          className,
        ].join(" ")}
      />
      <button
        type="button"
        onClick={() => setIsVisible((v) => !v)}
        aria-label={isVisible ? "Скрыть ключ" : "Показать ключ"}
        title={isVisible ? "Скрыть" : "Показать"}
        className="absolute right-1.5 w-6 h-6 rounded-[4px] flex items-center justify-center text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
      >
        {isVisible ? (
          <EyeOff className="w-3.5 h-3.5" strokeWidth={1.6} />
        ) : (
          <Eye className="w-3.5 h-3.5" strokeWidth={1.6} />
        )}
      </button>
    </div>
  );
}

type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export function TextArea({ className = "", ...props }: TextAreaProps) {
  return (
    <textarea
      {...props}
      className={[
        "w-full rounded-[var(--radius-sm)] bg-elevated border border-hairline focus:border-accent px-3 py-2 text-[13px] leading-[1.55] text-primary placeholder:text-muted focus:outline-none transition-colors duration-150 resize-y",
        className,
      ].join(" ")}
    />
  );
}
