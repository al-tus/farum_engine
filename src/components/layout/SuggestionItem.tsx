import { useLayoutEffect, useRef, useState } from "react";
import { useCanHover } from "../../hooks/useCanHover";
import type { ReplySuggestion } from "../../types";

const COLLAPSED_HEIGHT = 40;

interface SuggestionItemProps {
  suggestion: ReplySuggestion;
  index: number;
  onSelect: (text: string) => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}

export function SuggestionItem({
  suggestion,
  index,
  onSelect,
  buttonRef,
}: SuggestionItemProps) {
  const canHover = useCanHover();
  const textRef = useRef<HTMLParagraphElement>(null);
  const [fullHeight, setFullHeight] = useState<number>(COLLAPSED_HEIGHT);
  const [isHovered, setIsHovered] = useState(false);

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;

    const measure = () => {
      setFullHeight(el.scrollHeight);
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [suggestion.text]);

  const isOverflowing = canHover && fullHeight > COLLAPSED_HEIGHT + 2;

  return (
    <button
      ref={buttonRef}
      type="button"
      data-press="none"
      onClick={(e) => {
        e.stopPropagation();
        onSelect(suggestion.text);
      }}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") {
          setIsHovered(true);
        }
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") {
          setIsHovered(false);
        }
      }}
      onFocus={(e) => {
        if (e.currentTarget.matches(":focus-visible")) {
          setIsHovered(true);
        }
      }}
      onBlur={() => setIsHovered(false)}
      style={{ animationDelay: `${index * 90}ms` }}
      className={[
        "animate-suggestion-glide group w-full text-left rounded-[10px] px-3.5 py-2.5 border flex items-stretch gap-3 transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent",
        index === 0
          ? "bg-accent-surface/85 hover:bg-accent-surface border-accent/35 hover:border-accent/55"
          : "bg-surface/95 hover:bg-accent-surface/75 border-hairline hover:border-accent/40",
      ].join(" ")}
    >
      <div className="flex-1 min-w-0">
        <div className="text-[11.5px] font-medium tracking-wide text-accent/90 group-hover:text-accent transition-colors duration-150 mb-0.5">
          {suggestion.label}
        </div>

        <div
          className="relative overflow-hidden"
          style={{
            height: isOverflowing
              ? isHovered
                ? `${fullHeight}px`
                : `${COLLAPSED_HEIGHT}px`
              : "auto",
            transition: isOverflowing
              ? "height 280ms cubic-bezier(0.22, 1, 0.36, 1)"
              : undefined,
          }}
        >
          <p
            ref={textRef}
            className="text-[13.5px] leading-[20px] text-primary/90 [overflow-wrap:anywhere]"
          >
            {suggestion.text}
          </p>

          {isOverflowing && (
            <span
              aria-hidden="true"
              style={{
                background: isHovered
                  ? "transparent"
                  : index === 0
                    ? "linear-gradient(to right, rgba(27, 23, 16, 0) 0%, rgba(27, 23, 16, 0.92) 42%, rgba(27, 23, 16, 0.98) 100%)"
                    : "linear-gradient(to right, rgba(17, 17, 19, 0) 0%, rgba(17, 17, 19, 0.92) 42%, rgba(17, 17, 19, 0.98) 100%)",
              }}
              className={[
                "absolute bottom-0 right-0 pl-8 pr-0.5 h-[20px] leading-[20px] text-[13.5px] text-primary/70 pointer-events-none transition-opacity duration-200 select-none",
                isHovered ? "opacity-0" : "opacity-100",
              ].join(" ")}
            >
              ...
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
