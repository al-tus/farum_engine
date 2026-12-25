import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckIcon, ChevronDownIcon } from "../ui/Icons";
import {
  THEME_PRESETS,
  getThemePreset,
  type ThemePreset,
  type ThemeSelectionId,
} from "../../lib/themes";

interface ThemePresetSelectProps {
  value: ThemeSelectionId;
  onSelect: (preset: ThemePreset) => void;
}

const MENU_WIDTH = 204;
const VIEWPORT_PADDING = 10;

export function ThemePresetSelect({
  value,
  onSelect,
}: ThemePresetSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const activeLabel =
    value === "custom" ? "Своя" : getThemePreset(value).name;

  const updateMenuPosition = useCallback(() => {
    const anchor = triggerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const estimatedHeight = (THEME_PRESETS.length + (value === "custom" ? 1 : 0)) * 34 + 16;
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PADDING;
    const top =
      spaceBelow >= estimatedHeight || rect.top < estimatedHeight + VIEWPORT_PADDING
        ? Math.min(
            rect.bottom + 6,
            window.innerHeight - estimatedHeight - VIEWPORT_PADDING
          )
        : Math.max(VIEWPORT_PADDING, rect.top - estimatedHeight - 6);
    const left = Math.min(
      Math.max(VIEWPORT_PADDING, rect.right - MENU_WIDTH),
      window.innerWidth - MENU_WIDTH - VIEWPORT_PADDING
    );
    setMenuPos({ top, left });
  }, [value]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (triggerRef.current?.contains(target) ||
          menuRef.current?.contains(target))
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
        const buttons = Array.from(
          menuRef.current?.querySelectorAll<HTMLButtonElement>('button[role="option"]') ?? []
        );
        if (buttons.length === 0) return;
        e.preventDefault();
        const activeIdx = buttons.findIndex((b) => b === document.activeElement);
        let nextIdx = activeIdx;
        if (e.key === "Home") nextIdx = 0;
        else if (e.key === "End") nextIdx = buttons.length - 1;
        else if (e.key === "ArrowDown") nextIdx = activeIdx < 0 ? 0 : (activeIdx + 1) % buttons.length;
        else if (e.key === "ArrowUp") nextIdx = activeIdx <= 0 ? buttons.length - 1 : activeIdx - 1;
        buttons[nextIdx]?.focus();
      }
    };

    const handleReposition = () => updateMenuPosition();

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    useEffect(() => {
    if (!isOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      const selected = menuRef.current?.querySelector<HTMLButtonElement>(
        'button[role="option"][aria-selected="true"]'
      );
      const first = menuRef.current?.querySelector<HTMLButtonElement>(
        'button[role="option"]'
      );
      (selected ?? first)?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen]);

  return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      const selected = menuRef.current?.querySelector<HTMLButtonElement>(
        'button[role="option"][aria-selected="true"]'
      );
      const first = menuRef.current?.querySelector<HTMLButtonElement>(
        'button[role="option"]'
      );
      (selected ?? first)?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={(e) => {
          if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setIsOpen(true);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Пресет темы оформления"
        data-press="none"
        className="h-[32px] px-3.5 rounded-full bg-input border border-hairline hover:border-[var(--control-border-off-hover)] inline-flex items-center gap-2 text-[13px] text-primary cursor-pointer transition-colors duration-150"
      >
        <span>{activeLabel}</span>
        <ChevronDownIcon
          className={[
            "w-3.5 h-3.5 text-secondary transition-transform duration-150",
            isOpen ? "rotate-180" : "",
          ].join(" ")}
          strokeWidth={1.7}
        />
      </button>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label="Выбор темы"
            style={{
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              width: `${MENU_WIDTH}px`,
            }}
            className="fixed z-[120] p-1.5 rounded-[11px] bg-elevated border border-hairline shadow-[var(--shadow-popover)] space-y-0.5"
          >
            {THEME_PRESETS.map((preset) => {
              const isActive = value === preset.id;
              useEffect(() => {
    if (!isOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      const selected = menuRef.current?.querySelector<HTMLButtonElement>(
        'button[role="option"][aria-selected="true"]'
      );
      const first = menuRef.current?.querySelector<HTMLButtonElement>(
        'button[role="option"]'
      );
      (selected ?? first)?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen]);

  return (
                <button
                  key={preset.id}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onClick={() => {
                    onSelect(preset);
                    setIsOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={[
                    "w-full h-[32px] px-2.5 rounded-[7px] flex items-center justify-between gap-2 text-left text-[13px] transition-colors duration-150 cursor-pointer",
                    isActive
                      ? "bg-hover text-primary font-medium"
                      : "text-secondary hover:text-primary hover:bg-hover",
                  ].join(" ")}
                >
                  <span className="truncate">{preset.name}</span>
                  {isActive && (
                    <CheckIcon
                      className="w-3.5 h-3.5 text-accent shrink-0"
                      strokeWidth={2}
                    />
                  )}
                </button>
              );
            })}

            {value === "custom" && (
              <div className="mt-1 pt-1 border-t border-divider">
                <div className="w-full h-[30px] px-2.5 rounded-[7px] flex items-center justify-between gap-2 text-[13px] bg-hover text-primary font-medium">
                  <span className="truncate">Своя</span>
                  <CheckIcon
                    className="w-3.5 h-3.5 text-accent shrink-0"
                    strokeWidth={2}
                  />
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
