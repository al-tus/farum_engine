export type AiImportMode =
  | "gm_campaign"
  | "codex_batch"
  | "npc"
  | "location"
  | "generic_entry";

export interface AiImportModeMeta {
  id: AiImportMode;
  label: string;
  description: string;
}

export const AI_IMPORT_MODES: AiImportModeMeta[] = [
  {
    id: "gm_campaign",
    label: "Вся кампания (GM)",
    description:
      "Сеттинг, первая сцена, стартовый пост Мастера, World State, сущности Кодекса и связи.",
  },
  {
    id: "codex_batch",
    label: "Весь Кодекс",
    description:
      "Набор локаций, NPC, фракций, предметов и лора, связи между ними и опциональный World State.",
  },
  {
    id: "npc",
    label: "NPC",
    description:
      "Подробная карточка одного персонажа с внешностью, характером, статусом и секретом.",
  },
  {
    id: "location",
    label: "Локация",
    description:
      "Одна карточка локации с регионом, атмосферой, ориентирами и текущей обстановкой.",
  },
  {
    id: "generic_entry",
    label: "Лор / Предмет / Фракция",
    description:
      "Одна карточка общего шаблона: организация, артефакт или статья лора.",
  },
];

const CODEX_RULES_BLOCK = [
  "Справочник полей Кодекса:",
   '- Не добавляй технические идентификаторы (id, chatId, currentLocationId, createdAt, updatedAt). Для указания локации NPC и в связях links ("from", "to") используй просто точные имена сущностей.',
  '- aliases: только конкретные имена, их падежные формы, фамилии, прозвища и уникальные титулы (например: ["Лира", "Лиру", "Лире", "Рыжая"]). Строго запрещено добавлять общие слова вроде «город», «замок», «лавка», «таверна», «стражник» — по алиасам работает автоподгрузка карточек, и общие слова будут ложно срабатывать.',
  '- "relationshipTone": строго одно из значений: "hostile" | "wary" | "rival" | "fearful" | "neutral" | "indebted" | "respectful" | "friendly" | "ally" | "affectionate" | "romantic".',
  '- "statusPersistence": строго "transient" (сиюминутное/моментное занятие, которое устаревает при смене сцены) или "anchored" (долгое поручение, постоянная работа, отъезд или состояние, которое сохраняется между сценами).',
  '- "secretNotes": скрытые мотивы, тайны и закулисные зацепки только для ведущего (НЕ открытые факты из биографии).',
  '- Допустимые значения entryType: строго "npc", "location" или "faction" (используй "faction" также для организаций, артефактов и ключевых понятий лора — других типов не придумывай).',
  '- isActiveInScene: ставь true только тем NPC и локациям, которые физически присутствуют прямо в первой стартовой сцене рядом с {{user}}; всем остальным (закадровым персонажам, другим местам) ставь false.',
  '- alwaysInclude: принудительно прикрепляет карточку целиком к каждому ходу, даже если о ней не упоминают. Почти всегда ставь false; true — только для фундаментальных законов мира или постоянного спутника, который не отходит от {{user}}.',
  '- relationshipLabel: короткий нюанс отношения для бейджа в интерфейсе (2–4 слова, например «ценит пунктуальность» или «скрытая неприязнь»), либо null.',

].join("\n");

const RELATION_TYPES_HINT =
  'Допустимые "relationType" для связей: "located_in" | "frequent_at" | "owns" | "member_of" | "allied_with" | "rival_of" | "met_at" | "knows" | "related_to" | "works_at" | "lives_in" | "enemy_of".';

const OUTPUT_FOOTER = [
  "Требования к формату ответа:",
  "- Верни СТРОГО валидный JSON внутри одного блока ```json ... ``` без комментариев (// или /* */) внутри JSON и без висячих запятых.",
  "- Не добавляй лишних пояснений вне блока кода.",
  "",
  "МОЯ ИДЕЯ: [опишите здесь идею мира / персонажа / локации]",
  "(Если ниже ничего не дописано — не придумывай мир наугад: сначала задай 2–3 коротких вопроса о сеттинге, тоне и роли {{user}}, и только после ответа выдай итоговый JSON.)"
].join("\n");

const NPC_SCHEMA_EXAMPLE = `{
  "entryType": "npc",
  "name": "Имя NPC",
  "aliases": ["Имя", "Имени", "Именем", "Прозвище"],
  "isActiveInScene": true,
  "alwaysInclude": false,
  "staticTraits": {
    "role": "Должность или социальная роль",
    "gender": "Пол",
    "age": "Возраст",
    "height": "Рост",
    "hair": "Волосы",
    "eyes": "Глаза",
    "build": "Телосложение",
    "distinctiveFeatures": "Особые приметы",
    "voiceAndManner": "Голос, интонации и манера речи",
    "facts": [
      "Ключевой открытый факт 1",
      "Ключевой открытый факт 2"
    ]
  },
  "dynamicState": {
    "currentLocation": "Точное имя локации или null",
    "relationshipTone": "neutral",
    "relationshipLabel": null,
    "relationshipNote": "Краткая заметка о текущем отношении к {{user}}",
    "lastEncounterSummary": "",
    "currentGoal": "Текущая цель NPC",
    "status": "Чем занят сейчас",
    "statusPersistence": "transient"
  },
  "secretNotes": "Скрытый мотив или тайна для ведущего"
}`;

const LOCATION_SCHEMA_EXAMPLE = `{
  "entryType": "location",
  "name": "Название локации",
  "aliases": ["Название", "Названии", "Сокращение"],
  "isActiveInScene": true,
  "alwaysInclude": false,
  "staticTraits": {
    "region": "Регион или район",
    "atmosphere": "Настроение, свет, звуки, запахи",
    "description": "Подробное литературное описание места",
    "landmarks": [
      "Приметный ориентир 1",
      "Приметный ориентир 2"
    ]
  },
  "dynamicState": {
    "currentCondition": "Текущая обстановка в локации",
    "latestEvents": "Недавние заметные события"
  },
  "secretNotes": "Скрытые детали, ловушки или тайники для ведущего"
}`;

const GENERIC_SCHEMA_EXAMPLE = `{
  "entryType": "item",
  "name": "Название",
  "aliases": ["Название", "Названия", "Обиходное имя"],
  "isActiveInScene": false,
  "alwaysInclude": false,
  "staticTraits": {
    "summary": "Чёткое краткое описание сущности",
    "facts": [
      "Важный факт или свойство 1",
      "Важный факт или свойство 2"
    ]
  },
  "dynamicState": {
    "status": "Актуальное состояние или положение дел"
  },
  "secretNotes": "Скрытая природа, секретная повестка или истинное происхождение"
}`;

const GM_CAMPAIGN_SCHEMA_EXAMPLE = `{
  "title": "Название кампании",
  "firstSceneTitle": "Название первой сцены",
  "systemPrompt": "Только сеттинг, атмосфера, ключевые правила мира, роль {{user}} и центральный конфликт.",
  "openingMessage": "Выразительный стартовый пост ведущего: окружение, детали сцены и крючок, оставляющий первый шаг за {{user}}.",
  "worldState": {
    "currentLocation": "Точное имя стартовой локации из entities",
    "timeOfDay": "Время суток",
    "dateLabel": "День 1",
    "protagonistStatus": "Стартовое состояние {{user}}",
    "inventory": ["Стартовый предмет"],
    "activeQuests": ["Первая зацепка или цель"]
  },
  "entities": [
    {
      "entryType": "location",
      "name": "Имя стартовой локации",
      "aliases": ["Локация", "Локации"],
      "isActiveInScene": true,
      "alwaysInclude": false,
      "staticTraits": {
        "region": "Регион",
        "atmosphere": "Атмосфера",
        "description": "Описание локации",
        "landmarks": ["Ориентир"]
      },
      "dynamicState": {
        "currentCondition": "Текущая обстановка",
        "latestEvents": "Недавние события"
      },
      "secretNotes": "Скрытая деталь локации"
    },
    {
      "entryType": "npc",
      "name": "Имя персонажа",
      "aliases": ["Имя", "Имени", "Прозвище"],
      "isActiveInScene": true,
      "alwaysInclude": false,
      "staticTraits": {
        "role": "Роль",
        "gender": "Пол",
        "age": "Возраст",
        "height": "Рост",
        "hair": "Волосы",
        "eyes": "Глаза",
        "build": "Телосложение",
        "distinctiveFeatures": "Особые приметы",
        "voiceAndManner": "Речь и манера",
        "facts": ["Факт 1"]
      },
      "dynamicState": {
        "currentLocation": "Имя стартовой локации",
        "relationshipTone": "wary",
        "relationshipLabel": null,
        "relationshipNote": "Причина текущего отношения",
        "lastEncounterSummary": "",
        "currentGoal": "Цель NPC",
        "status": "Занятие на старте сцены",
        "statusPersistence": "transient"
      },
      "secretNotes": "Скрытый мотив NPC"
    },
    {
      "entryType": "faction",
      "name": "Название фракции или предмета/лора",
      "aliases": ["Краткое имя"],
      "isActiveInScene": false,
      "alwaysInclude": false,
      "staticTraits": {
        "summary": "Суть и роль в мире",
        "facts": ["Известный факт"]
      },
      "dynamicState": {
        "status": "Текущее положение"
      },
      "secretNotes": "Тайна для ведущего"
    }
  ],
  "links": [
    {
      "from": "Имя персонажа",
      "to": "Имя стартовой локации",
      "relationType": "located_in",
      "note": "Краткое пояснение связи"
    }
  ]
}`;

const CODEX_BATCH_SCHEMA_EXAMPLE = `{
  "worldState": {
    "currentLocation": "Точное имя локации (опционально)",
    "timeOfDay": "Время суток",
    "dateLabel": "Текущая дата или день",
    "protagonistStatus": "Состояние героя",
    "inventory": ["Предмет"],
    "activeQuests": ["Активная задача"]
  },
  "entities": [
    ${LOCATION_SCHEMA_EXAMPLE.replace(/\n/g, "\n    ")},
    ${NPC_SCHEMA_EXAMPLE.replace(/\n/g, "\n    ")},
    {
      "entryType": "lore",
      "name": "Ключевой элемент лора / предмет / фракция",
      "aliases": ["Алиас"],
      "isActiveInScene": false,
      "alwaysInclude": false,
      "staticTraits": {
        "summary": "Краткое описание",
        "facts": ["Факт 1"]
      },
      "dynamicState": {
        "status": "Текущее состояние"
      },
      "secretNotes": "Скрытая подоплёка"
    }
  ],
  "links": [
    {
      "from": "Имя NPC",
      "to": "Название локации",
      "relationType": "located_in",
      "note": "Пояснение связи"
    }
  ]
}`;

/**
 * Generates a clean, self-contained Russian prompt instruction for an external
 * LLM without mixing any user settings, 18+ flags, or existing Codex entries.
 */
export function generateAiImportPrompt(mode: AiImportMode): string {
  switch (mode) {
    case "gm_campaign":
      return [
        "Ты — литературный редактор и геймдизайнер настольных ролевых миров. По моей идее ниже подготовь стартовый пакет интерактивной кампании в формате строгого JSON для движка Кодекса.",
        "",
        "Важное правило для поля systemPrompt:",
        "Базовые правила ведения, стиль прозы, запрет играть за игрока и механики ролевой системы уже встроены в приложение — НЕ дублируй их в systemPrompt. В поле systemPrompt опиши только конкретный сеттинг, атмосферу, роль {{user}} и особенности этого мира.",
        "",
        CODEX_RULES_BLOCK,
        RELATION_TYPES_HINT,
        "",
        "JSON-схема ответа (используй ровно эти имена полей):",
        "```json",
        GM_CAMPAIGN_SCHEMA_EXAMPLE,
        "```",
        "",
        OUTPUT_FOOTER,
      ].join("\n");

    case "codex_batch":
      return [
        "Ты — литературный редактор и архивариус художественных миров. По моему описанию ниже структурируй пакет записей для энциклопедии мира (Кодекса): локации, NPC, фракции, предметы, статьи лора и связи между ними.",
        "Поле worldState включай только если в моей идее явно задана текущая обстановка/время/квесты; иначе можешь опустить worldState.",
        "",
        CODEX_RULES_BLOCK,
        RELATION_TYPES_HINT,
        "",
        "JSON-схема ответа:",
        "```json",
        CODEX_BATCH_SCHEMA_EXAMPLE,
        "```",
        "",
        OUTPUT_FOOTER,
      ].join("\n");

    case "npc":
      return [
        "Ты — литературный редактор персонажей для интерактивной прозы. По моей идее ниже создай одну детальную карточку NPC в формате строгого JSON.",
        "",
        CODEX_RULES_BLOCK,
        "",
        "JSON-схема ответа:",
        "```json",
        NPC_SCHEMA_EXAMPLE,
        "```",
        "",
        OUTPUT_FOOTER,
      ].join("\n");

    case "location":
      return [
        "Ты — литературный редактор игровых миров. По моей идее ниже создай одну выразительную карточку локации в формате строгого JSON.",
        "",
        CODEX_RULES_BLOCK,
        "",
        "JSON-схема ответа:",
        "```json",
        LOCATION_SCHEMA_EXAMPLE,
        "```",
        "",
        OUTPUT_FOOTER,
      ].join("\n");

    case "generic_entry":
      return [
        'Ты — литературный редактор энциклопедии мира. По моей идее ниже создай одну карточку Кодекса в формате строгого JSON, выбрав подходящий тип "entryType": "item" (предмет/артефакт), "faction" (фракция/организация) или "lore" (правило мира/историческое событие/явление).',
        "",
        CODEX_RULES_BLOCK,
        "",
        "JSON-схема ответа (укажи одно конкретное строковое значение в entryType):",
        "```json",
        GENERIC_SCHEMA_EXAMPLE,
        "```",
        "",
        OUTPUT_FOOTER,
      ].join("\n");
  }
}
