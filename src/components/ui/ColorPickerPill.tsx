import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import { hexToHsv, hsvToHex, normalizeHex } from "../../lib/themes";

interface ColorPickerPillProps {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel: string;
}

const POPOVER_WIDTH = 236;
const POPOVER_HEIGHT = 202;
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

  useDialogFocusTrap(isOpen, popoverRef, { initialFocusRef: svRef });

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

  const handleSvKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    let nextS = hsv.s;
    let nextV = hsv.v;
    if (e.key === "ArrowLeft") nextS = Math.max(0, hsv.s - step);
    else if (e.key === "ArrowRight") nextS = Math.min(1, hsv.s + step);
    else if (e.key === "ArrowDown") nextV = Math.max(0, hsv.v - step);
    else if (e.key === "ArrowUp") nextV = Math.min(1, hsv.v + step);
    else if (e.key === "Home") nextS = 0;
    else if (e.key === "End") nextS = 1;
    else return;
    e.preventDefault();
    emitHsv(hsv.h, nextS, nextV);
  };

  const handleHueKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 15 : 2;
    let nextH = hsv.h;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      nextH = Math.max(0, hsv.h - step);
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      nextH = Math.min(359.99, hsv.h + step);
    } else if (e.key === "Home") {
      nextH = 0;
    } else if (e.key === "End") {
      nextH = 359.99;
    } else {
      return;
    }
    e.preventDefault();
    emitHsv(nextH, hsv.s, hsv.v);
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
        className="h-8 pl-1.5 pr-3 rounded-full bg-input border border-hairline hover:border-[var(--control-border-off-hover)] focus-within:border-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent)] inline-flex items-center gap-2 transition-colors duration-150"
      >
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-label={`Выбрать цвет: ${ariaLabel}`}
          aria-expanded={isOpen}
          data-press="none"
          className="w-[18px] h-[18px] rounded-[var(--radius-xs)] border border-hairline shrink-0 cursor-pointer transition-transform"
          style={{ backgroundColor: normalizedValue }}
        />
        <label className="flex items-center gap-0.5 cursor-text">
          <span className="text-secondary font-mono text-[12.5px] select-none">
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
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`Палитра: ${ariaLabel}`}
            style={{
              top: `${popoverPos.top}px`,
              left: `${popoverPos.left}px`,
              width: `${POPOVER_WIDTH}px`,
            }}
            className="fixed z-layer-popover p-2.5 rounded-[var(--radius-lg)] bg-elevated border border-hairline shadow-[var(--shadow-popover)]"
          >
            <div
              ref={svRef}
              role="slider"
              tabIndex={0}
              aria-label={`Насыщенность и яркость: ${ariaLabel}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(hsv.s * 100)}
              aria-valuetext={`Насыщенность ${Math.round(hsv.s * 100)}%, яркость ${Math.round(hsv.v * 100)}%`}
              onKeyDown={handleSvKeyDown}
              onPointerDown={handleSvPointerDown}
              onPointerMove={handleSvPointerMove}
              className="relative h-[156px] w-full rounded-[var(--radius-md)] cursor-crosshair select-none touch-none overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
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
                className="pointer-events-none absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[var(--shadow-thumb)]"
              />
            </div>

            <div
              ref={hueRef}
              role="slider"
              tabIndex={0}
              aria-label={`Оттенок: ${ariaLabel}`}
              aria-valuemin={0}
              aria-valuemax={360}
              aria-valuenow={Math.round(hsv.h)}
              aria-valuetext={`${Math.round(hsv.h)}°`}
              onKeyDown={handleHueKeyDown}
              onPointerDown={handleHuePointerDown}
              onPointerMove={handleHuePointerMove}
              className="relative mt-2.5 h-[14px] w-full rounded-full cursor-pointer select-none touch-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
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
                className="pointer-events-none absolute top-1/2 w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[var(--shadow-thumb)]"
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
