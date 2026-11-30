import { createDefaultGmConfig, type HiddenRule } from "../types";

export function normalizeStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const item of raw) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(trimmed);
      }
    }
    return out;
  }

  if (typeof raw === "string") {
    return raw
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return [];
}

export function normalizeAliasList(raw: unknown, entryName: string): string[] {
  const list = Array.isArray(raw)
    ? normalizeStringArray(raw)
    : typeof raw === "string"
      ? raw
          .split(/[,;\n]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const nameLower = entryName.trim().toLowerCase();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const alias of list) {
    const low = alias.toLowerCase();
    if (!low || low === nameLower || seen.has(low)) continue;
    seen.add(low);
    out.push(alias);
  }
  return out;
}

export function createDefaultHiddenRulesForParser(
  rawRules: unknown[]
): HiddenRule[] {
  const valid: HiddenRule[] = [];
  for (let i = 0; i < rawRules.length; i += 1) {
    const item = rawRules[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const title = typeof rec.title === "string" ? rec.title.trim() : "";
    const content = typeof rec.content === "string" ? rec.content.trim() : "";
    if (!title && !content) continue;
    valid.push({
      id:
        typeof rec.id === "string" && rec.id.trim()
          ? rec.id.trim()
          : `imported_rule_${i}`,
      title: title || `Правило ${i + 1}`,
      content,
      enabled: typeof rec.enabled === "boolean" ? rec.enabled : true,
      builtin: typeof rec.builtin === "boolean" ? rec.builtin : false,
    });
  }
  return valid.length > 0 ? valid : createDefaultGmConfig().hiddenRules;
}
