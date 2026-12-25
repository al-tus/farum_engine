import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDownIcon, ChevronUpIcon } from "../ui/Icons";
import type { ReplySuggestion } from "../../types";

interface SuggestionItemProps {
  suggestion: ReplySuggestion;
  index: number;
  onSelect: (text: string) => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
  disableClamp?: boolean;
}

export function SuggestionItem({
  suggestion,
  index,
  onSelect,
  buttonRef,
  disableClamp = false,
}: SuggestionItemProps) {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    setIsExpanded(false);
  }, [suggestion.text]);

  useLayoutEffect(() => {
    if (disableClamp) {
      setIsOverflowing(false);
      return;
    }
    const el = textRef.current;
    if (!el || isExpanded) return;

    const measure = () => {
      setIsOverflowing(el.scrollHeight > el.clientHeight + 1);
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [suggestion.text, disableClamp, isExpanded]);

  const showToggle = !disableClamp && (isOverflowing || isExpanded);

  return (
    <div
      style={{ animationDelay: `${index * 90}ms` }}
      className="animate-suggestion-glide group w-full rounded-[10px] border bg-surface/[0.97] hover:bg-accent-surface/90 border-hairline hover:border-accent/45 focus-within:border-accent/50 transition-colors duration-150"
    >
      <button
        ref={buttonRef}
        type="button"
        data-press="none"
        onClick={(e) => {
          e.stopPropagation();
          onSelect(suggestion.text);
        }}
        className={[
          "w-full text-left px-3.5 py-2.5 cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-accent focus-visible:ring-inset rounded-[10px]",
          showToggle ? "pb-1.5" : "",
        ].join(" ")}
      >
        <div className="text-[11.5px] font-medium tracking-wide text-accent/90 group-hover:text-accent transition-colors duration-150 mb-1">
          {suggestion.label}
        </div>

        <p
          ref={textRef}
          className={[
            "text-[13.5px] leading-[20px] text-primary/90 [overflow-wrap:anywhere]",
            !disableClamp && !isExpanded ? "line-clamp-3" : "",
          ].join(" ")}
        >
          {suggestion.text}
        </p>
      </button>

      {showToggle && (
        <div className="px-3.5 pb-2 -mt-0.5 flex justify-end">
          <button
            type="button"
            data-press="none"
            aria-expanded={isExpanded}
            onClick={(e) => {
              e.stopPropagation();
              setIsExpanded((v) => !v);
            }}
            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-secondary hover:text-accent transition-colors cursor-pointer rounded px-1.5 py-0.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
          >
            {isExpanded ? (
              <>
                <span>Свернуть</span>
                <ChevronUpIcon className="w-3 h-3" strokeWidth={1.8} />
              </>
            ) : (
              <>
                <span>Развернуть</span>
                <ChevronDownIcon className="w-3 h-3" strokeWidth={1.8} />
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
