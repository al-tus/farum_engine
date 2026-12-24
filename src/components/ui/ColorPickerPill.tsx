import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { hexToHsv, hsvToHex, normalizeHex } from "../../lib/themes";

interface ColorPickerPillProps {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel: string;
}

const POPOVER_WIDTH = 236;
const POPOVER_HEIGHT = 200;
const VIEWPORT_PADDING = 10;

export function ColorPickerPill({
  value,
  onChange,
  ariaLabel,
}: ColorPickerPillProps) {
  const normalizedValue = normalizeHex(value) ?? "#000000";
  const [isOpen, setIsOpen] = useState(false);
  const [inputText, setInputText] = useState(() => normalizedValue.slice(1));
  const [hsv, setHsv] = useState(() => hexToHsv(normalizedValue));
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<string | null>(null);

  useEffect(() => {
    setInputText(normalizedValue.slice(1));
    if (lastEmittedRef.current === normalizedValue) {
      lastEmittedRef.current = null;
      return;
    }
    const next = hexToHsv(normalizedValue);
    setHsv((prev) => ({
      h: next.s === 0 || next.v === 0 ? prev.h : next.h,
      s: next.s,
      v: next.v,
    }));
  }, [normalizedValue]);

  const updatePopoverPosition = useCallback(() => {
    const anchor = triggerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PADDING;
    const top =
      spaceBelow >= POPOVER_HEIGHT || rect.top < POPOVER_HEIGHT + VIEWPORT_PADDING
        ? Math.min(
            rect.bottom + 8,
            window.innerHeight - POPOVER_HEIGHT - VIEWPORT_PADDING
          )
        : Math.max(VIEWPORT_PADDING, rect.top - POPOVER_HEIGHT - 8);
    const left = Math.min(
      Math.max(VIEWPORT_PADDING, rect.right - POPOVER_WIDTH),
      window.innerWidth - POPOVER_WIDTH - VIEWPORT_PADDING
    );
    setPopoverPos({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();
  }, [isOpen, updatePopoverPosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (triggerRef.current?.contains(target) ||
          popoverRef.current?.contains(target))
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
      }
    };

    const handleReposition = () => updatePopoverPosition();

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updatePopoverPosition]);

  const emitHsv = (nextH: number, nextS: number, nextV: number) => {
    const hex = hsvToHex(nextH, nextS, nextV);
    lastEmittedRef.current = hex;
    setHsv({ h: nextH, s: nextS, v: nextV });
    setInputText(hex.slice(1));
    onChange(hex);
  };

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const el = svRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    emitHsv(hsv.h, s, v);
  };

  const updateHueFromPointer = (clientX: number) => {
    const el = hueRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const h = ratio * 359.99;
    emitHsv(h, hsv.s, hsv.v);
  };

  const handleSvPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSvFromPointer(e.clientX, e.clientY);
  };

  const handleSvPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateSvFromPointer(e.clientX, e.clientY);
  };

  const handleHuePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateHueFromPointer(e.clientX);
  };

  const handleHuePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateHueFromPointer(e.clientX);
  };

  const commitInput = (raw: string) => {
    const normalized = normalizeHex(raw);
    if (!normalized) {
      setInputText(normalizedValue.slice(1));
      return;
    }
    const next = hexToHsv(normalized);
    setHsv((prev) => ({
      h: next.s === 0 || next.v === 0 ? prev.h : next.h,
      s: next.s,
      v: next.v,
    }));
    lastEmittedRef.current = normalized;
    setInputText(normalized.slice(1));
    if (normalized !== normalizedValue) {
      onChange(normalized);
    }
  };

  const pureHueHex = hsvToHex(hsv.h, 1, 1);

  return (
    <>
      <div
        ref={triggerRef}
        className="h-[32px] pl-1.5 pr-3 rounded-full bg-[var(--inspector-input-bg)] border border-hairline hover:border-[var(--control-border-off-hover)] focus-within:border-accent inline-flex items-center gap-2 transition-colors duration-150"
      >
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-label={`Выбрать цвет: ${ariaLabel}`}
          aria-expanded={isOpen}
          data-press="none"
          className="w-[18px] h-[18px] rounded-[5px] border border-hairline shrink-0 cursor-pointer transition-transform active:scale-95"
          style={{ backgroundColor: normalizedValue }}
        />
        <label className="flex items-center gap-0.5 cursor-text">
          <span className="text-muted/70 font-mono text-[12.5px] select-none">
            #
          </span>
          <input
            type="text"
            value={inputText}
            maxLength={7}
            spellCheck={false}
            aria-label={`${ariaLabel} (HEX)`}
            onChange={(e) => {
              const raw = e.target.value.replace(/^#/, "");
              setInputText(raw);
              if (/^[0-9a-fA-F]{6}$/.test(raw.trim())) {
                const normalized = `#${raw.trim().toUpperCase()}`;
                const next = hexToHsv(normalized);
                setHsv((prev) => ({
                  h: next.s === 0 || next.v === 0 ? prev.h : next.h,
                  s: next.s,
                  v: next.v,
                }));
                lastEmittedRef.current = normalized;
                onChange(normalized);
              }
            }}
            onBlur={() => commitInput(inputText)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitInput(inputText);
                e.currentTarget.blur();
              }
            }}
            className="w-[58px] bg-transparent font-mono text-[12.5px] text-primary uppercase tracking-[0.02em] focus:outline-none"
          />
        </label>
      </div>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={`Палитра: ${ariaLabel}`}
            style={{
              top: `${popoverPos.top}px`,
              left: `${popoverPos.left}px`,
              width: `${POPOVER_WIDTH}px`,
            }}
            className="fixed z-[120] p-2.5 rounded-[12px] bg-elevated border border-hairline shadow-[var(--shadow-popover)]"
          >
            <div
              ref={svRef}
              onPointerDown={handleSvPointerDown}
              onPointerMove={handleSvPointerMove}
              className="relative h-[156px] w-full rounded-[8px] cursor-crosshair select-none touch-none overflow-hidden"
              style={{
                backgroundColor: pureHueHex,
                backgroundImage:
                  "linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, transparent)",
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  left: `${hsv.s * 100}%`,
                  top: `${(1 - hsv.v) * 100}%`,
                  backgroundColor: normalizedValue,
                }}
                className="pointer-events-none absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.65)]"
              />
            </div>

            <div
              ref={hueRef}
              onPointerDown={handleHuePointerDown}
              onPointerMove={handleHuePointerMove}
              className="relative mt-2.5 h-[14px] w-full rounded-[7px] cursor-pointer select-none touch-none"
              style={{
                backgroundImage:
                  "linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)",
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  left: `${(hsv.h / 360) * 100}%`,
                  backgroundColor: pureHueHex,
                }}
                className="pointer-events-none absolute top-1/2 w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.65)]"
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
