export const ENTRY_TYPE_LABELS_RU: Record<string, string> = {
  npc: "Персонаж",
  location: "Локация",
  faction: "Фракция",
  item: "Предмет",
  lore: "Лор",
  other: "Другое",
};

export const CODEX_FIELD_LABELS: Record<string, string> = {
  age: "Возраст",
  appearance: "Внешность",
  hair: "Волосы",
  eyes: "Глаза",
  build: "Телосложение",
  height: "Рост",
  gender: "Пол",
  clothing: "Одежда",
  distinctiveFeatures: "Особые приметы",
  role: "Роль",
  personality: "Характер",
  voice: "Манера речи",
  voiceAndManner: "Речь и манеры",
  facts: "Ключевые факты",
  region: "Регион",
  atmosphere: "Атмосфера",
  description: "Описание",
  landmarks: "Ориентиры",
  summary: "Сводка",
  currentCondition: "Текущая обстановка",
  latestEvents: "Последние события",
  currentLocationName: "Локация",
  currentLocationId: "Привязка к локации",
  status: "Статус",
  statusPersistence: "Тип статуса",
  statusStale: "Статус устарел",
  currentGoal: "Текущая цель",
  relationshipTone: "Отношение",
  relationshipLabel: "Нюанс",
  relationshipNote: "Заметка",
  lastEncounter: "Последняя встреча",
  lastEncounterSummary: "Последняя встреча",
  hiddenMotives: "Скрытый мотив",
  secretNotes: "Скрытый мотив",
};

export const CODEX_RELATION_LABELS: Record<string, string> = {
  located_in: "Находится в",
  works_at: "Работает в",
  lives_in: "Живёт в",
  member_of: "Состоит в",
  knows: "Знает",
  allied_with: "Союзник",
  enemy_of: "Враг",
  rival_of: "Соперник",
  owns: "Владеет",
  met_at: "Встречались в",
  frequent_at: "Часто бывает",
  related_to: "Связан с",
};

function humanizeFallbackKey(rawKey: string): string {
  const spaced = rawKey
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  if (!spaced) return "Параметр";
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

export function getCodexFieldLabel(key: string): string {
  return CODEX_FIELD_LABELS[key] ?? humanizeFallbackKey(key);
}

export function getCodexRelationLabel(relationType: string): string {
  return CODEX_RELATION_LABELS[relationType] ?? humanizeFallbackKey(relationType);
}

export function getCodexEntryTypeLabel(entryType: string): string {
  return ENTRY_TYPE_LABELS_RU[entryType] ?? humanizeFallbackKey(entryType);
}

export function formatRussianTurns(count: number): string {
  const n = Math.abs(Math.trunc(count));
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 14) {
    return `${count} ходов`;
  }
  if (mod10 === 1) {
    return `${count} ход`;
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return `${count} хода`;
  }
  return `${count} ходов`;
}

export function formatStatusPersistenceLabel(value: unknown): string {
  return String(value ?? "").trim().toLowerCase() === "anchored"
    ? "Закреплённый"
    : "Моментный";
}
