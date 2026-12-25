export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "F";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function formatShortTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.ceil(trimmed.length / 3.5);
}

/** `1234` → `1.2k`, `128000` → `128k`. */
export function formatCompactTokens(n: number): string {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return k >= 100
    ? `${Math.round(k)}k`
    : `${k.toFixed(1).replace(/\.0$/, "")}k`;
}

/** `Глава 2 · Прилив`; default titles that repeat the number collapse to `Глава 2`. */
export function formatNumberedTitle(
  label: string,
  index: number,
  title: string
): string {
  const base = `${label} ${index}`;
  const trimmed = title.trim();
  if (!trimmed) return base;
  const rest = trimmed.toLowerCase().startsWith(base.toLowerCase())
    ? trimmed.slice(base.length)
    : null;
  if (rest !== null && !/^\d/.test(rest)) {
    return /[\p{L}\p{N}]/u.test(rest) ? trimmed : base;
  }
  return `${base} · ${trimmed}`;
}

/** Picks the Russian form: `pluralRu(2, "модель", "модели", "моделей")` → `модели`. */
export function pluralRu(
  count: number,
  one: string,
  few: string,
  many: string
): string {
  const n = Math.abs(Math.trunc(count));
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 14) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

/** `formatCount(1200, "слово", "слова", "слов")` → `1 200 слов`. */
export function formatCount(
  count: number,
  one: string,
  few: string,
  many: string
): string {
  return `${count.toLocaleString("ru-RU")} ${pluralRu(count, one, few, many)}`;
}

/** One-line list preview: message text without Markdown marks. */
export function stripMarkdown(text: string): string {
  return text
    .replace(/^\s{0,3}(?:>\s?|#{1,6}\s+|[-*+]\s+)+/gm, "")
    .replace(/```\w*/g, "")
    .replace(/(\*\*|__|~~|`)/g, "")
    .replace(/(^|[^\p{L}\p{N}*])\*([^*\n]+)\*/gu, "$1$2")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
