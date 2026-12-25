export type ThemePresetId =
  | "brass"
  | "silver"
  | "midnight"
  | "pine"
  | "plum"
  | "copper"
  | "parchment"
  | "mist";

export type ThemeSelectionId = ThemePresetId | "custom";

export interface ThemeColors {
  background: string;
  foreground: string;
  accent: string;
}

export interface ThemePreset {
  id: ThemePresetId;
  name: string;
  colorScheme: "dark" | "light";
  colors: ThemeColors;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "brass",
    name: "Латунь",
    colorScheme: "dark",
    colors: {
      background: "#0A0A0A",
      foreground: "#F2F2F2",
      accent: "#C8A464",
    },
  },
  {
    id: "silver",
    name: "Серебро",
    colorScheme: "dark",
    colors: {
      background: "#0E0F10",
      foreground: "#F1F2F3",
      accent: "#C9CED6",
    },
  },
  {
    id: "midnight",
    name: "Полночь",
    colorScheme: "dark",
    colors: {
      background: "#0A0E16",
      foreground: "#EAEFF8",
      accent: "#8FB3EA",
    },
  },
  {
    id: "pine",
    name: "Хвоя",
    colorScheme: "dark",
    colors: {
      background: "#0A0F0C",
      foreground: "#EBF1ED",
      accent: "#8FC29C",
    },
  },
  {
    id: "plum",
    name: "Слива",
    colorScheme: "dark",
    colors: {
      background: "#0F0B14",
      foreground: "#F0ECF5",
      accent: "#BBA0E2",
    },
  },
  {
    id: "copper",
    name: "Медь",
    colorScheme: "dark",
    colors: {
      background: "#110D0B",
      foreground: "#F4EEEA",
      accent: "#DB9268",
    },
  },
  {
    id: "parchment",
    name: "Пергамент",
    colorScheme: "light",
    colors: {
      background: "#F6F1E7",
      foreground: "#2A241C",
      accent: "#86591B",
    },
  },
  {
    id: "mist",
    name: "Туман",
    colorScheme: "light",
    colors: {
      background: "#F3F5F8",
      foreground: "#1A1E26",
      accent: "#2F5EA8",
    },
  },
];

export const DEFAULT_THEME_PRESET: ThemePresetId = "brass";

export const DEFAULT_CUSTOM_THEME: ThemeColors = {
  ...THEME_PRESETS[0].colors,
};

export function isThemePresetId(value: unknown): value is ThemePresetId {
  return (
    typeof value === "string" &&
    THEME_PRESETS.some((preset) => preset.id === value)
  );
}

export function isThemeSelectionId(value: unknown): value is ThemeSelectionId {
  return value === "custom" || isThemePresetId(value);
}

export function getThemePreset(id: ThemePresetId): ThemePreset {
  return THEME_PRESETS.find((preset) => preset.id === id) ?? THEME_PRESETS[0];
}

export function normalizeHex(raw: string): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split("")
      .map((ch) => ch + ch)
      .join("");
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const normalized = normalizeHex(hex) ?? "#000000";
  const value = parseInt(normalized.slice(1), 16);
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) {
      h = ((gn - bn) / d) % 6;
    } else if (max === gn) {
      h = (bn - rn) / d + 2;
    } else {
      h = (rn - gn) / d + 4;
    }
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : d / max;
  const v = max;

  return { h, s, v };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (hue < 60) {
    rn = c;
    gn = x;
  } else if (hue < 120) {
    rn = x;
    gn = c;
  } else if (hue < 180) {
    gn = c;
    bn = x;
  } else if (hue < 240) {
    gn = x;
    bn = c;
  } else if (hue < 300) {
    rn = x;
    bn = c;
  } else {
    rn = c;
    bn = x;
  }

  return rgbToHex((rn + m) * 255, (gn + m) * 255, (bn + m) * 255);
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const w = Math.max(0, Math.min(1, weightB));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(
    a.r + (b.r - a.r) * w,
    a.g + (b.g - a.g) * w,
    a.b + (b.b - a.b) * w
  );
}

function toLinearChannel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (
    0.2126 * toLinearChannel(r) +
    0.7152 * toLinearChannel(g) +
    0.0722 * toLinearChannel(b)
  );
}

function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const CUSTOM_THEME_VARS: readonly string[] = [
  "--bg-canvas",
  "--bg-recessed",
  "--bg-surface",
  "--bg-elevated",
  "--bg-hover",
  "--bg-card",
  "--bg-input",
  "--bg-input-focus",
  "--bg-chip",
  "--bg-track",
  "--border-hairline",
  "--border-divider",
  "--text-primary",
  "--text-soft",
  "--text-secondary",
  "--accent",
  "--accent-hover",
  "--accent-subtle",
  "--accent-surface",
  "--text-on-accent",
  "--story-desk",
  "--story-rail",
  "--story-surface",
  "--story-surface-hover",
  "--story-border",
  "--story-ink",
  "--story-ink-muted",
  "--control-track-off",
  "--control-border-off",
  "--control-border-off-hover",
  "--control-thumb-off",
  "--control-thumb-on",
  "--seg-track-bg",
  "--seg-pill-bg",
  "--seg-pill-border",
  "--inspector-rail-bg",
  "--inspector-surface",
  "--inspector-surface-hover",
  "--inspector-card-bg",
  "--inspector-input-bg",
  "--inspector-input-focus-bg",
  "--inspector-chip-bg",
  "--inspector-track-bg",
  "--inspector-divider",
  "--inspector-ink-secondary",
  "--danger",
  "--danger-subtle",
  "--warning",
  "--success",
  "--success-subtle",
  "--xray-system",
  "--xray-world-state",
  "--xray-lore",
  "--xray-lore-radar",
  "--xray-scenes",
  "--xray-pinned",
  "--xray-history",
  "--xray-scratchpad",
  "--tone-hostile",
  "--tone-wary",
  "--tone-fearful",
  "--tone-indebted",
  "--tone-respectful",
  "--tone-friendly",
  "--tone-ally",
  "--tone-affectionate",
  "--tone-romantic",
  "--bg-backdrop",
  "--bg-backdrop-strong",
  "--shadow-popover",
  "--shadow-modal",
  "--shadow-thumb",
  "--shadow-sheet",
];

export function applyThemeToDocument(
  themePreset: ThemeSelectionId,
  customTheme?: ThemeColors
): void {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  const style = html.style;

  if (themePreset !== "custom") {
    for (const cssVar of CUSTOM_THEME_VARS) {
      style.removeProperty(cssVar);
    }
    style.removeProperty("color-scheme");
    if (themePreset === "brass") {
      html.removeAttribute("data-theme");
    } else {
      html.setAttribute("data-theme", themePreset);
    }
    return;
  }

  html.removeAttribute("data-theme");

  const bg =
    normalizeHex(customTheme?.background ?? "") ??
    DEFAULT_CUSTOM_THEME.background;
  const fg =
    normalizeHex(customTheme?.foreground ?? "") ??
    DEFAULT_CUSTOM_THEME.foreground;
  const accent =
    normalizeHex(customTheme?.accent ?? "") ?? DEFAULT_CUSTOM_THEME.accent;

  const isLight = relativeLuminance(bg) > 0.35;
  const textSecondary = mixHex(fg, bg, isLight ? 0.36 : 0.42);
  const accentHover = isLight
    ? mixHex(accent, "#000000", 0.16)
    : mixHex(accent, "#FFFFFF", 0.18);
  const accentSubtle = hexToRgba(accent, isLight ? 0.12 : 0.14);
  const accentSurface = mixHex(bg, accent, isLight ? 0.14 : 0.12);
  const textOnAccent = relativeLuminance(accent) > 0.42 ? "#0B0A08" : "#FFFFFF";

  const recessed = isLight
    ? mixHex(bg, "#000000", 0.05)
    : mixHex(bg, "#000000", 0.42);
  const surface = isLight
    ? mixHex(bg, "#FFFFFF", 0.48)
    : mixHex(bg, "#FFFFFF", 0.035);
  const elevated = isLight
    ? mixHex(bg, "#FFFFFF", 0.78)
    : mixHex(bg, "#FFFFFF", 0.065);
  const hairline = hexToRgba(fg, isLight ? 0.13 : 0.1);
  const divider = hexToRgba(fg, isLight ? 0.09 : 0.07);
  const bgHover = isLight
    ? mixHex(bg, fg, 0.04)
    : mixHex(bg, "#FFFFFF", 0.065);
  const bgCard = isLight
    ? mixHex(bg, "#FFFFFF", 0.28)
    : mixHex(bg, "#FFFFFF", 0.02);
  const bgInput = isLight ? "#FFFFFF" : mixHex(bg, "#FFFFFF", 0.045);
  const bgInputFocus = isLight ? "#FFFFFF" : mixHex(bg, "#FFFFFF", 0.075);
  const bgChip = isLight
    ? mixHex(bg, fg, 0.06)
    : mixHex(bg, "#FFFFFF", 0.06);
  const bgTrack = isLight
    ? mixHex(bg, fg, 0.12)
    : mixHex(bg, "#FFFFFF", 0.09);
  const textSoft = mixHex(fg, bg, isLight ? 0.14 : 0.12);

  const vars: Record<string, string> = {
    "--bg-canvas": bg,
    "--bg-recessed": recessed,
    "--bg-surface": surface,
    "--bg-elevated": elevated,
    "--bg-hover": bgHover,
    "--bg-card": bgCard,
    "--bg-input": bgInput,
    "--bg-input-focus": bgInputFocus,
    "--bg-chip": bgChip,
    "--bg-track": bgTrack,
    "--border-hairline": hairline,
    "--border-divider": divider,

    "--text-primary": fg,
    "--text-soft": textSoft,
    "--text-secondary": textSecondary,
    "--accent": accent,
    "--accent-hover": accentHover,
    "--accent-subtle": accentSubtle,
    "--accent-surface": accentSurface,
    "--text-on-accent": textOnAccent,

    "--story-desk": isLight
      ? mixHex(bg, "#000000", 0.055)
      : mixHex(bg, "#FFFFFF", 0.015),
    "--story-rail": isLight
      ? mixHex(bg, "#000000", 0.075)
      : mixHex(bg, "#FFFFFF", 0.025),
    "--story-surface": isLight
      ? mixHex(bg, "#FFFFFF", 0.55)
      : mixHex(bg, "#FFFFFF", 0.05),
    "--story-surface-hover": isLight
      ? mixHex(bg, "#FFFFFF", 0.12)
      : mixHex(bg, "#FFFFFF", 0.085),
    "--story-border": hairline,
    "--story-ink": fg,
    "--story-ink-muted": textSecondary,

    "--control-track-off": isLight
      ? mixHex(bg, fg, 0.18)
      : mixHex(bg, "#FFFFFF", 0.13),
    "--control-border-off": hexToRgba(fg, isLight ? 0.16 : 0.09),
    "--control-border-off-hover": hexToRgba(fg, isLight ? 0.3 : 0.2),
    "--control-thumb-off": isLight ? "#FFFFFF" : mixHex(fg, bg, 0.12),
    "--control-thumb-on": textOnAccent,
    "--seg-track-bg": isLight
      ? mixHex(bg, fg, 0.06)
      : mixHex(bg, "#FFFFFF", 0.04),
    "--seg-pill-bg": isLight ? "#FFFFFF" : mixHex(bg, "#FFFFFF", 0.11),
    "--seg-pill-border": hexToRgba(fg, isLight ? 0.14 : 0.09),

    "--inspector-rail-bg": recessed,
    "--inspector-surface": surface,
    "--inspector-surface-hover": bgHover,
    "--inspector-card-bg": bgCard,
    "--inspector-input-bg": bgInput,
    "--inspector-input-focus-bg": bgInputFocus,
    "--inspector-chip-bg": bgChip,
    "--inspector-track-bg": bgTrack,
    "--inspector-divider": divider,
    "--inspector-ink-secondary": textSoft,

    "--danger": isLight ? "#B03835" : "#D96D65",
    "--danger-subtle": isLight
      ? "rgba(176, 56, 53, 0.1)"
      : "rgba(217, 109, 101, 0.14)",
    "--warning": isLight ? "#875500" : "#D8A550",
    "--success": isLight ? "#236D40" : "#5FB87C",
    "--success-subtle": isLight
      ? "rgba(35, 109, 64, 0.11)"
      : "rgba(95, 184, 124, 0.14)",

    "--xray-system": isLight ? "#767B84" : "#7A7A82",
    "--xray-world-state": isLight ? "#356C94" : "#6B8CAE",
    "--xray-lore": isLight ? "#2E7D63" : "#63A696",
    "--xray-lore-radar": isLight ? "#A2A6AE" : "#52525B",
    "--xray-scenes": isLight ? "#856E2C" : "#8B7A5A",
    "--xray-pinned": isLight ? "#71599E" : "#7D7496",
    "--xray-history": accent,
    "--xray-scratchpad": isLight ? "#A64F4E" : "#A6706C",

    "--tone-hostile": isLight ? "#A6332D" : "#E87A72",
    "--tone-wary": isLight ? "#8A5A00" : "#E5AF55",
    "--tone-fearful": isLight ? "#4D5868" : "#B4BECE",
    "--tone-indebted": isLight ? "#7A6300" : "#DFC359",
    "--tone-respectful": isLight ? "#1D648F" : "#78C2EA",
    "--tone-friendly": isLight ? "#226D3D" : "#68C884",
    "--tone-ally": isLight ? "#196B59" : "#5CC8A4",
    "--tone-affectionate": isLight ? "#A13A55" : "#E896A8",
    "--tone-romantic": isLight ? "#9B366F" : "#E694C2",

    "--bg-backdrop": isLight
      ? "rgba(18, 18, 22, 0.46)"
      : "rgba(4, 4, 6, 0.72)",
    "--bg-backdrop-strong": isLight
      ? "rgba(18, 18, 22, 0.72)"
      : "rgba(4, 4, 6, 0.84)",
    "--shadow-popover": isLight
      ? "0 10px 28px rgba(0, 0, 0, 0.12), 0 2px 6px rgba(0, 0, 0, 0.06)"
      : "0 14px 38px rgba(0, 0, 0, 0.52)",
    "--shadow-modal": isLight
      ? "0 20px 56px rgba(0, 0, 0, 0.16), 0 4px 14px rgba(0, 0, 0, 0.08)"
      : "0 24px 72px rgba(0, 0, 0, 0.72)",
    "--shadow-thumb": isLight
      ? "0 1px 3px rgba(0, 0, 0, 0.24), 0 0 0 1px rgba(0, 0, 0, 0.08)"
      : "0 1px 4px rgba(0, 0, 0, 0.55)",
    "--shadow-sheet": isLight
      ? "0 -14px 44px rgba(0, 0, 0, 0.16)"
      : "0 -20px 60px rgba(0, 0, 0, 0.72)",
  };

  style.colorScheme = isLight ? "light" : "dark";
  for (const [key, value] of Object.entries(vars)) {
    style.setProperty(key, value);
  }
}
