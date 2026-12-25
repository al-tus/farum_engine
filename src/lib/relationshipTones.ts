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
    badgeClass: "text-tone-hostile border-tone-hostile/35 bg-tone-hostile/12",
    barClass: "bg-tone-hostile/80",
  },
  {
    value: "wary",
    label: "Настороженный",
    badgeClass: "text-tone-wary border-tone-wary/35 bg-tone-wary/12",
    barClass: "bg-tone-wary/80",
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
    badgeClass: "text-tone-fearful border-tone-fearful/35 bg-tone-fearful/12",
    barClass: "bg-tone-fearful/75",
  },
  {
    value: "neutral",
    label: "Нейтральный",
    badgeClass: "text-secondary border-hairline bg-recessed",
    barClass: "bg-secondary/60",
  },
  {
    value: "indebted",
    label: "Должник / обязан",
    badgeClass: "text-tone-indebted border-tone-indebted/35 bg-tone-indebted/12",
    barClass: "bg-tone-indebted/75",
  },
  {
    value: "respectful",
    label: "Уважение",
    badgeClass: "text-tone-respectful border-tone-respectful/35 bg-tone-respectful/12",
    barClass: "bg-tone-respectful/80",
  },
  {
    value: "friendly",
    label: "Дружелюбный",
    badgeClass: "text-tone-friendly border-tone-friendly/35 bg-tone-friendly/12",
    barClass: "bg-tone-friendly/80",
  },
  {
    value: "ally",
    label: "Союзник",
    badgeClass: "text-tone-ally border-tone-ally/35 bg-tone-ally/12",
    barClass: "bg-tone-ally/80",
  },
  {
    value: "affectionate",
    label: "Симпатия",
    badgeClass: "text-tone-affectionate border-tone-affectionate/35 bg-tone-affectionate/12",
    barClass: "bg-tone-affectionate/80",
  },
  {
    value: "romantic",
    label: "Влюблённость",
    badgeClass: "text-tone-romantic border-tone-romantic/35 bg-tone-romantic/14",
    barClass: "bg-tone-romantic/85",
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
