import type { RelationshipTone } from "../types";

export interface ToneMeta {
  value: RelationshipTone;
  label: string;
  badgeClass: string;
  barClass: string;
}

export const RELATIONSHIP_TONE_LIST: ToneMeta[] = [
  {
    value: "hostile",
    label: "Враждебный",
    badgeClass: "text-red-400 border-red-500/35 bg-red-500/12",
    barClass: "bg-red-400/80",
  },
  {
    value: "wary",
    label: "Настороженный",
    badgeClass: "text-amber-400 border-amber-500/35 bg-amber-500/12",
    barClass: "bg-amber-400/80",
  },
  {
    value: "rival",
    label: "Соперник",
    badgeClass: "text-accent border-accent/40 bg-accent-subtle",
    barClass: "bg-accent",
  },
  {
    value: "fearful",
    label: "Опасается / боится",
    badgeClass: "text-slate-300 border-slate-400/30 bg-slate-500/12",
    barClass: "bg-slate-400/75",
  },
  {
    value: "neutral",
    label: "Нейтральный",
    badgeClass: "text-muted border-hairline bg-recessed",
    barClass: "bg-muted/60",
  },
  {
    value: "indebted",
    label: "Должник / обязан",
    badgeClass: "text-yellow-400/90 border-yellow-500/30 bg-yellow-500/10",
    barClass: "bg-yellow-400/75",
  },
  {
    value: "respectful",
    label: "Уважение",
    badgeClass: "text-sky-300 border-sky-400/30 bg-sky-500/12",
    barClass: "bg-sky-300/80",
  },
  {
    value: "friendly",
    label: "Дружелюбный",
    badgeClass: "text-green-400 border-green-500/30 bg-green-500/10",
    barClass: "bg-green-400/80",
  },
  {
    value: "ally",
    label: "Союзник",
    badgeClass: "text-emerald-400 border-emerald-500/35 bg-emerald-500/12",
    barClass: "bg-emerald-400/80",
  },
  {
    value: "affectionate",
    label: "Симпатия",
    badgeClass: "text-rose-300 border-rose-400/30 bg-rose-500/10",
    barClass: "bg-rose-300/80",
  },
  {
    value: "romantic",
    label: "Влюблённость",
    badgeClass: "text-pink-300 border-pink-400/35 bg-pink-500/14",
    barClass: "bg-pink-300/85",
  },
];

const TONE_MAP = new Map<RelationshipTone, ToneMeta>(
  RELATIONSHIP_TONE_LIST.map((t) => [t.value, t])
);

export function normalizeRelationshipTone(raw?: string | null): RelationshipTone {
  const key = (raw ?? "").trim().toLowerCase();
  if (key === "warm") return "friendly";
  if (key === "tense" || key === "secretive") return "wary";
  if (TONE_MAP.has(key as RelationshipTone)) {
    return key as RelationshipTone;
  }
  return "neutral";
}

export function getToneMeta(
  rawTone?: string | null,
  customLabel?: string | null
): { tone: RelationshipTone; label: string; badgeClass: string; barClass: string } {
  const tone = normalizeRelationshipTone(rawTone);
  const base = TONE_MAP.get(tone) ?? TONE_MAP.get("neutral")!;
  const trimmedCustom = customLabel?.trim();
  return {
    tone,
    label: trimmedCustom || base.label,
    badgeClass: base.badgeClass,
    barClass: base.barClass,
  };
}
