use std::collections::{HashMap, HashSet};
use std::time::Duration;

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use uuid::Uuid;

use crate::commands::codex::{
    fetch_codex_entries_internal, mark_inactive_transient_npcs_stale, parse_world_state_str,
    world_location_changed,
};
use crate::commands::gm::parse_gm_config_str;
use crate::error::AppError;
use crate::llm::prompt_builder::{apply_macros, ChatCompletionMessage, SettingsSnapshot};
use crate::models::{
    normalize_status_persistence, ApplyPatchResult, ArchivistPatchPayload, ArchivistScope,
    CodexEntry, GmConfig, Message, NpcDynamicState, PatchEntryUpdate, WorldState,
};

const ARCHIVIST_SAFETY_OR_EMPTY_ERR: &str = "Модель Архивариуса отказалась обрабатывать этот фрагмент (фильтр безопасности или пустой ответ). Вы можете переключить профиль Архивариуса в Настройки -> Archivist или обновить Кодекс вручную.";

#[derive(Debug, Clone, Serialize)]
pub struct ArchivistResponseFormat {
    #[serde(rename = "type")]
    pub format_type: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ArchivistChatRequest {
    pub model: String,
    pub messages: Vec<ChatCompletionMessage>,
    pub stream: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub response_format: Option<ArchivistResponseFormat>,
}

#[derive(Debug, Deserialize)]
struct ArchivistApiResponse {
    choices: Option<Vec<ArchivistApiChoice>>,
}

#[derive(Debug, Deserialize)]
struct ArchivistApiChoice {
    finish_reason: Option<String>,
    message: Option<ArchivistApiMessage>,
}

#[derive(Debug, Deserialize)]
struct ArchivistApiMessage {
    content: Option<String>,
}

pub fn build_archivist_request(
    model_id: String,
    system_prompt: String,
    user_prompt: String,
    include_response_format: bool,
) -> ArchivistChatRequest {
    ArchivistChatRequest {
        model: model_id,
        messages: vec![
            ChatCompletionMessage {
                role: "system".to_string(),
                content: system_prompt,
            },
            ChatCompletionMessage {
                role: "user".to_string(),
                content: user_prompt,
            },
        ],
        stream: false,
        response_format: if include_response_format {
            Some(ArchivistResponseFormat {
                format_type: "json_object".to_string(),
            })
        } else {
            None
        },
    }
}

pub fn resolve_archivist_endpoint(
    settings: &SettingsSnapshot,
) -> Result<(String, String, String), AppError> {
    let profile = settings
        .archivist
        .profile_id
        .as_deref()
        .and_then(|pid| settings.connections.profiles.iter().find(|p| p.id == pid))
        .cloned()
        .unwrap_or_else(|| settings.active_profile());

    let base_url = profile.base_url.trim().trim_end_matches('/').to_string();
    if base_url.is_empty() {
        return Err(AppError::Validation(
            "Для Архивариуса не указан Base URL API. Настройте профиль в Настройки -> Archivist."
                .to_string(),
        ));
    }

    let model_id = if !settings.archivist.model_override.trim().is_empty() {
        settings.archivist.model_override.trim().to_string()
    } else {
        profile.model_id.trim().to_string()
    };
    if model_id.is_empty() {
        return Err(AppError::Validation(
            "Для Архивариуса не указан Model ID. Выберите профиль или укажите модель в Настройки -> Archivist."
                .to_string(),
        ));
    }

    Ok((base_url, profile.api_key.trim().to_string(), model_id))
}

pub fn extract_json_slice(raw: &str) -> Option<&str> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }

    // Prefer fenced JSON block if present
    let candidate = if let Some(fence_start) = trimmed.find("```") {
        let after_ticks = &trimmed[fence_start + 3..];
        let after_lang = if let Some(nl) = after_ticks.find('\n') {
            &after_ticks[nl + 1..]
        } else {
            after_ticks
        };
        if let Some(fence_end) = after_lang.find("```") {
            after_lang[..fence_end].trim()
        } else {
            trimmed
        }
    } else {
        trimmed
    };

    let start = candidate.find('{')?;
    let end = candidate.rfind('}')?;
    if end < start {
        return None;
    }
    Some(&candidate[start..=end])
}

pub fn parse_archivist_patch_json(raw: &str) -> Result<ArchivistPatchPayload, AppError> {
    let slice = extract_json_slice(raw)
        .ok_or_else(|| AppError::Network(ARCHIVIST_SAFETY_OR_EMPTY_ERR.to_string()))?;
    serde_json::from_str::<ArchivistPatchPayload>(slice)
        .map_err(|e| AppError::Network(format!("Некорректный JSON от Архивариуса: {e}")))
}

pub async fn call_archivist_completion(
    settings: &SettingsSnapshot,
    system_prompt: String,
    user_prompt: String,
) -> Result<String, AppError> {
    let (base_url, api_key, model_id) = resolve_archivist_endpoint(settings)?;
    let url = format!("{base_url}/chat/completions");

    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(90))
        .build()
        .map_err(|e| AppError::Network(format!("Не удалось создать HTTP-клиент: {e}")))?;

    let mut include_response_format = true;
    for attempt in 0..2 {
        let payload = build_archivist_request(
            model_id.clone(),
            system_prompt.clone(),
            user_prompt.clone(),
            include_response_format,
        );

        let mut req = client.post(&url).json(&payload);
        if !api_key.is_empty() {
            req = req.bearer_auth(&api_key);
        }

        let resp = req.send().await.map_err(|e| {
            AppError::Network(format!("Ошибка сети при обращении к Архивариусу: {e}"))
        })?;
        let status = resp.status();
        let body_text = resp.text().await.map_err(|e| {
            AppError::Network(format!("Не удалось прочитать ответ Архивариуса: {e}"))
        })?;

        if !status.is_success() {
            let lower_body = body_text.to_lowercase();
            if attempt == 0
                && include_response_format
                && (status.as_u16() == 400 || status.as_u16() == 422)
                && lower_body.contains("response_format")
            {
                include_response_format = false;
                continue;
            }
            let snippet: String = body_text.chars().take(400).collect();
            return Err(AppError::Network(format!(
                "API Архивариуса вернул HTTP {}: {}",
                status.as_u16(),
                snippet
            )));
        }

        let parsed: ArchivistApiResponse = serde_json::from_str(&body_text).map_err(|e| {
            AppError::Network(format!("Не удалось разобрать ответ API Архивариуса: {e}"))
        })?;

        let choice = parsed
            .choices
            .as_ref()
            .and_then(|c| c.first())
            .ok_or_else(|| AppError::Network(ARCHIVIST_SAFETY_OR_EMPTY_ERR.to_string()))?;

        if let Some(reason) = choice.finish_reason.as_deref() {
            let r = reason.to_lowercase();
            if r == "content_filter" || r == "safety" || r == "recitation" {
                return Err(AppError::Network(ARCHIVIST_SAFETY_OR_EMPTY_ERR.to_string()));
            }
        }

        let content = choice
            .message
            .as_ref()
            .and_then(|m| m.content.as_deref())
            .map(str::trim)
            .unwrap_or("");

        if content.is_empty() {
            return Err(AppError::Network(ARCHIVIST_SAFETY_OR_EMPTY_ERR.to_string()));
        }

        return Ok(content.to_string());
    }

    Err(AppError::Network(ARCHIVIST_SAFETY_OR_EMPTY_ERR.to_string()))
}

pub fn select_messages_for_scope<'a>(
    all_messages: &'a [Message],
    gm_config: &GmConfig,
    scope: &ArchivistScope,
) -> Vec<&'a Message> {
    let canonical: Vec<&Message> = all_messages
        .iter()
        .filter(|m| m.context_flag != "muted" && m.context_flag != "ooc")
        .filter(|m| {
            m.swipes
                .get(m.active_swipe)
                .or_else(|| m.swipes.first())
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false)
        })
        .collect();

    match scope {
        ArchivistScope::SinceLastSync => {
            if let Some(ref cursor_id) = gm_config.last_archived_message_id {
                if let Some(pos) = canonical.iter().position(|m| &m.id == cursor_id) {
                    return canonical[pos + 1..].to_vec();
                }
            }
            canonical
        }
        ArchivistScope::Scene { scene_id } => canonical
            .into_iter()
            .filter(|m| m.scene_id.as_deref() == Some(scene_id.as_str()))
            .collect(),
        ArchivistScope::LastNMessages { count } => {
            let n = (*count).max(1);
            let skip = canonical.len().saturating_sub(n);
            canonical[skip..].to_vec()
        }
    }
}

pub fn build_archivist_prompts(
    settings: &SettingsSnapshot,
    chat_title: &str,
    world_state: &WorldState,
    codex_entries: &[CodexEntry],
    messages: &[&Message],
    include_scene_summary: bool,
) -> (String, String) {
    let char_name = if chat_title.trim().is_empty() {
        "ГМ"
    } else {
        chat_title.trim()
    };
    let user_name_raw = settings.prompts.persona.name.trim();
    let user_name = if user_name_raw.is_empty() {
        "Игрок"
    } else {
        user_name_raw
    };

    let system_prompt = format!(
        r#"Ты — беспристрастный Архивариус текстовой RPG/литературной кампании.
Твоя задача — извлечь из фрагмента истории ТОЛЬКО реально произошедшие и прямо упомянутые факты в структурированный инкрементальный JSON-патч. Ничего не выдумывай и не домысливай.

ПРАВИЛА:
1. Различай постоянные черты внешности/характера/истории (рост, волосы, глаза, шрамы, роль, манера речи — в `staticTraits` / `appendStaticTraits`) и динамическое состояние (где сейчас находится NPC, изменившееся отношение к герою, итог последней встречи, цель — в `dynamicState` / `updateDynamicState` и `newEncounters`).
2. Если сущность уже есть в индексе Кодекса (по имени или альясу) — ОБЯЗАТЕЛЬНО используй `entryUpdates` с её `targetEntryId`, НИКОГДА не дублируй её в `newEntries`.
3. В `appendStaticTraits` передавай ТОЛЬКО новые замеченные детали, не переписывая уже заполненные поля.
4. Если в сцене упоминается место/локация и встреча с NPC там — создавай связь `met_at` в `newLinks` и запись в `newEncounters`.
5. В инвентарь HUD (`addInventory`) добавляй ТОЛЬКО значимые предметы, деньги, документы, снаряжение и квестовые вещи; игнорируй одноразовый художественный мусор (случайные обрывки, кружки на столе и т.п.), если персонаж не забрал их намеренно.
6. Если в тексте присутствуют блоки `[СКРЫТЫЕ ЗАМЕТКИ МАСТЕРА]`, переноси эти тайные мотивы и интриги СТРОГО в скрытое поле `hiddenMotives` соответствующих карточек (`newEntries` / `entryUpdates`) или в `gmScratchpadAppend` кампании, и НИКОГДА не смешивай их с открытым описанием, `staticTraits`/`facts` или открытой сводкой `sceneSummary`.
7. Для динамического статуса NPC (`statusPersistence` в `dynamicState` / `updateDynamicState`): ставь `"transient"`, если персонаж просто чем-то занят в моменте («стоит у ворот», «пьёт чай», «идёт рядом», «промок»); ставь `"anchored"`, если у персонажа долгое поручение, привязка к месту службы, отъезд или длительное состояние («осталась следить за домом», «дежурит регистратором у ворот», «уехал в столицу», «тяжело ранен»).
8. Для поля `worldStatePatch.protagonistStatus`: при смене сцены или условий убирай протухшие мелкие состояния (вроде «промок под дождём»), сохраняя только актуальные и длительные.
9. {}
10. Если в тексте ничего существенного для Кодекса или состояния мира не произошло — верни пустые массивы (`[]`) и `null`.
11. Отвечай СТРОГО валидным JSON-объектом без пояснений и лишнего текста.

СХЕМА JSON:
{{
  "sceneSummary": string | null,
  "gmScratchpadAppend": string | null,
  "worldStatePatch": {{
    "currentLocationName": string | null,
    "timeOfDay": string | null,
    "dateLabel": string | null,
    "protagonistStatus": string | null,
    "addInventory": string[],
    "removeInventory": string[],
    "addQuests": string[],
    "removeQuests": string[]
  }} | null,
  "newEntries": [
    {{
      "tempId": "new_npc_1",
      "entryType": "npc" | "location" | "faction" | "item" | "lore",
      "name": string,
      "aliases": string[],
      "staticTraits": {{ "role"?: string, "gender"?: string, "age"?: string, "height"?: string, "hair"?: string, "eyes"?: string, "build"?: string, "clothing"?: string, "distinctiveFeatures"?: string, "voiceAndManner"?: string, "facts"?: string[], "region"?: string, "atmosphere"?: string, "description"?: string, "landmarks"?: string[], "summary"?: string }},
      "dynamicState": {{ "currentLocationName"?: string, "relationshipTone"?: "hostile"|"wary"|"rival"|"fearful"|"neutral"|"indebted"|"respectful"|"friendly"|"ally"|"affectionate"|"romantic", "relationshipLabel"?: string, "relationshipNote"?: string, "lastEncounterSummary"?: string, "currentGoal"?: string, "status"?: string, "statusPersistence"?: "transient" | "anchored" }},
      "hiddenMotives": string | null,
      "isActiveInScene": boolean
    }}
  ],
  "entryUpdates": [
    {{
      "targetEntryId": string | null,
      "targetName": string,
      "addAliases": string[],
      "appendStaticTraits": {{ ... }} | null,
      "updateDynamicState": {{ ... }} | null,
      "hiddenMotives": string | null,
      "isActiveInScene": boolean | null
    }}
  ],
  "newLinks": [
    {{
      "sourceRef": string,
      "targetRef": string,
      "relationType": "met_at" | "located_in" | "lives_in" | "works_at" | "member_of" | "owns" | "knows" | "allied_with" | "enemy_of",
      "note": string
    }}
  ],
  "newEncounters": [
    {{
      "entryRef": string,
      "locationRef": string | null,
      "outcome": string,
      "tone": "hostile" | "wary" | "rival" | "fearful" | "neutral" | "indebted" | "respectful" | "friendly" | "ally" | "affectionate" | "romantic"
    }}
  ]
}}"#,
        if include_scene_summary {
            "Поле `sceneSummary` заполни краткой литературной выжимкой этого фрагмента (3-5 предложений, только факты)."
        } else {
            "Поле `sceneSummary` оставь `null`."
        }
    );

    let world_json = serde_json::to_string_pretty(world_state).unwrap_or_else(|_| "{}".to_string());

    let compact_codex: Vec<Value> = codex_entries
        .iter()
        .map(|entry| {
            let mut obj = serde_json::Map::new();
            obj.insert("id".into(), Value::String(entry.id.clone()));
            obj.insert("entryType".into(), Value::String(entry.entry_type.clone()));
            obj.insert("name".into(), Value::String(entry.name.clone()));
            if !entry.aliases.is_empty() {
                obj.insert("aliases".into(), serde_json::json!(entry.aliases));
            }
            obj.insert("staticTraits".into(), entry.static_traits.clone());
            if entry.entry_type == "npc" {
                let dyn_state: NpcDynamicState =
                    serde_json::from_value(entry.dynamic_state.clone()).unwrap_or_default();
                obj.insert(
                    "relationshipTone".into(),
                    Value::String(dyn_state.relationship_tone),
                );
                if !dyn_state.last_encounter_summary.trim().is_empty() {
                    obj.insert(
                        "lastEncounterSummary".into(),
                        Value::String(dyn_state.last_encounter_summary),
                    );
                }
            }
            Value::Object(obj)
        })
        .collect();
    let codex_json =
        serde_json::to_string_pretty(&compact_codex).unwrap_or_else(|_| "[]".to_string());

    let history_lines: Vec<String> = messages
        .iter()
        .filter_map(|msg| {
            let raw = msg
                .swipes
                .get(msg.active_swipe)
                .or_else(|| msg.swipes.first())
                .map(|s| s.as_str())?;
            if raw.trim().is_empty() {
                return None;
            }
            let text = apply_macros(raw.trim(), char_name, user_name);
            let speaker = if msg.role == "user" {
                format!("[Игрок ({user_name})]")
            } else {
                "[Мастер]".to_string()
            };
            let mut block = format!("{speaker}: {text}");
            if let Some(notes) = msg
                .gm_hidden_notes
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                let applied_notes = apply_macros(notes, char_name, user_name);
                block.push_str(&format!("\n[СКРЫТЫЕ ЗАМЕТКИ МАСТЕРА]: {applied_notes}"));
            }
            Some(block)
        })
        .collect();

    let user_prompt = format!(
        "### 1. Текущее состояние мира (WorldState)\n{world_json}\n\n### 2. Индекс текущего Кодекса\n{codex_json}\n\n### 3. Фрагмент истории для анализа\n{}",
        history_lines.join("\n\n")
    );

    (system_prompt, user_prompt)
}

pub fn build_summarize_scene_prompts(
    settings: &SettingsSnapshot,
    chat_title: &str,
    scene_title: &str,
    messages: &[&Message],
) -> (String, String) {
    let char_name = if chat_title.trim().is_empty() {
        "ГМ"
    } else {
        chat_title.trim()
    };
    let user_name_raw = settings.prompts.persona.name.trim();
    let user_name = if user_name_raw.is_empty() {
        "Игрок"
    } else {
        user_name_raw
    };

    let system_prompt = r#"Ты — Архивариус кампании. Составь краткую литературную выжимку (3–5 предложений, строго по фактам) событий этой сцены.
Отвечай СТРОГО валидным JSON-объектом вида:
{"sceneSummary": "..."}"#
        .to_string();

    let lines: Vec<String> = messages
        .iter()
        .filter_map(|msg| {
            let raw = msg
                .swipes
                .get(msg.active_swipe)
                .or_else(|| msg.swipes.first())
                .map(|s| s.as_str())?;
            if raw.trim().is_empty() {
                return None;
            }
            let text = apply_macros(raw.trim(), char_name, user_name);
            let speaker = if msg.role == "user" {
                format!("[Игрок ({user_name})]")
            } else {
                "[Мастер]".to_string()
            };
            Some(format!("{speaker}: {text}"))
        })
        .collect();

    let user_prompt = format!(
        "### Сцена: {scene_title}\n\n{}",
        lines.join("\n\n")
    );

    (system_prompt, user_prompt)
}

pub fn sanitize_entry_type(raw: &str) -> String {
    match raw.trim().to_lowercase().as_str() {
        "npc" => "npc".to_string(),
        "location" => "location".to_string(),
        "faction" => "faction".to_string(),
        "item" => "item".to_string(),
        _ => "lore".to_string(),
    }
}

pub fn normalize_tone(raw: &str) -> String {
    match raw.trim().to_lowercase().as_str() {
        "hostile" => "hostile".to_string(),
        "wary" | "tense" | "secretive" => "wary".to_string(),
        "rival" => "rival".to_string(),
        "fearful" => "fearful".to_string(),
        "indebted" => "indebted".to_string(),
        "respectful" => "respectful".to_string(),
        "friendly" | "warm" => "friendly".to_string(),
        "ally" => "ally".to_string(),
        "affectionate" => "affectionate".to_string(),
        "romantic" => "romantic".to_string(),
        _ => "neutral".to_string(),
    }
}

fn append_secret_notes_text(existing: &str, incoming: &str) -> String {
    let trimmed_inc = incoming.trim();
    if trimmed_inc.is_empty() {
        return existing.to_string();
    }
    if existing.trim().is_empty() {
        return trimmed_inc.to_string();
    }
    if existing.to_lowercase().contains(&trimmed_inc.to_lowercase()) {
        return existing.to_string();
    }
    format!("{}\n{}", existing.trim_end(), trimmed_inc)
}

fn extract_hidden_motives(
    explicit: Option<&str>,
    traits_json: &Value,
) -> (Value, Option<String>) {
    let mut cleaned_traits = traits_json.clone();
    let mut parts: Vec<String> = Vec::new();
    if let Some(exp) = explicit.map(str::trim).filter(|s| !s.is_empty()) {
        parts.push(exp.to_string());
    }
    if let Some(obj) = cleaned_traits.as_object_mut() {
        for key in ["hiddenMotives", "hidden_motives", "secrets", "secretNotes"] {
            if let Some(val) = obj.remove(key) {
                if let Some(s) = val.as_str().map(str::trim).filter(|s| !s.is_empty()) {
                    parts.push(s.to_string());
                }
            }
        }
    }
    let combined = parts.join("\n").trim().to_string();
    (
        cleaned_traits,
        if combined.is_empty() {
            None
        } else {
            Some(combined)
        },
    )
}

fn is_empty_json_value(val: &Value) -> bool {
    match val {
        Value::Null => true,
        Value::String(s) => s.trim().is_empty(),
        Value::Array(a) => a.is_empty(),
        Value::Object(o) => o.is_empty(),
        _ => false,
    }
}

/// Strictly append-only merge for static traits:
/// - Existing non-empty scalar fields are NEVER overwritten.
/// - String arrays (`facts`, `landmarks`) are merged with case-insensitive deduplication.
pub fn merge_static_traits_append_only(existing: &Value, incoming: &Value) -> Value {
    let mut base = existing.as_object().cloned().unwrap_or_default();
    let Some(inc_obj) = incoming.as_object() else {
        return Value::Object(base);
    };

    for (key, inc_val) in inc_obj {
        if is_empty_json_value(inc_val) {
            continue;
        }

        if let Some(inc_arr) = inc_val.as_array() {
            let mut merged_strings: Vec<String> = base
                .get(key)
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_str().map(|s| s.trim().to_string()))
                        .filter(|s| !s.is_empty())
                        .collect()
                })
                .unwrap_or_default();

            let mut seen: HashSet<String> =
                merged_strings.iter().map(|s| s.to_lowercase()).collect();

            for item in inc_arr {
                if let Some(s) = item.as_str().map(str::trim).filter(|s| !s.is_empty()) {
                    let lower = s.to_lowercase();
                    if seen.insert(lower) {
                        merged_strings.push(s.to_string());
                    }
                }
            }
            base.insert(
                key.clone(),
                Value::Array(merged_strings.into_iter().map(Value::String).collect()),
            );
            continue;
        }

        // Scalar field: fill ONLY if existing is missing or empty
        let existing_is_empty = base.get(key).map(is_empty_json_value).unwrap_or(true);
        if existing_is_empty {
            base.insert(key.clone(), inc_val.clone());
        }
    }

    Value::Object(base)
}

fn merge_dynamic_state(existing: &Value, incoming: &Value) -> Value {
    let mut base = existing.as_object().cloned().unwrap_or_default();
    let Some(inc_obj) = incoming.as_object() else {
        return Value::Object(base);
    };

    let mut updated_status = false;
    for (key, val) in inc_obj {
        if is_empty_json_value(val) {
            continue;
        }
        if key == "relationshipTone" {
            if let Some(s) = val.as_str() {
                base.insert(key.clone(), Value::String(normalize_tone(s)));
                continue;
            }
        }
        if key == "statusPersistence" {
            if let Some(s) = val.as_str() {
                base.insert(
                    key.clone(),
                    Value::String(normalize_status_persistence(Some(s))),
                );
                continue;
            }
        }
        if key == "status" {
            updated_status = true;
        }
        base.insert(key.clone(), val.clone());
    }

    let effective_persistence = normalize_status_persistence(
        base.get("statusPersistence").and_then(|v| v.as_str()),
    );
    if updated_status || effective_persistence == "anchored" {
        base.insert("statusStale".to_string(), Value::Bool(false));
    }

    Value::Object(base)
}

fn merge_aliases(existing: &[String], incoming: &[String]) -> Vec<String> {
    let mut out = existing.to_vec();
    let mut seen: HashSet<String> = out.iter().map(|s| s.trim().to_lowercase()).collect();
    for raw in incoming {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }
        if seen.insert(trimmed.to_lowercase()) {
            out.push(trimmed.to_string());
        }
    }
    out
}

fn register_entry_lookup(
    entry: &CodexEntry,
    by_id: &mut HashMap<String, CodexEntry>,
    by_type_name: &mut HashMap<(String, String), String>,
    by_any_name: &mut HashMap<String, String>,
) {
    let t = entry.entry_type.clone();
    let name_lower = entry.name.trim().to_lowercase();
    if !name_lower.is_empty() {
        by_type_name.insert((t.clone(), name_lower.clone()), entry.id.clone());
        by_any_name
            .entry(name_lower)
            .or_insert_with(|| entry.id.clone());
    }
    for alias in &entry.aliases {
        let al = alias.trim().to_lowercase();
        if !al.is_empty() {
            by_type_name
                .entry((t.clone(), al.clone()))
                .or_insert_with(|| entry.id.clone());
            by_any_name.entry(al).or_insert_with(|| entry.id.clone());
        }
    }
    by_id.insert(entry.id.clone(), entry.clone());
}

fn resolve_entry_ref(
    raw_ref: &str,
    by_id: &HashMap<String, CodexEntry>,
    temp_map: &HashMap<String, String>,
    by_any_name: &HashMap<String, String>,
) -> Option<String> {
    let trimmed = raw_ref.trim();
    if trimmed.is_empty() {
        return None;
    }
    if by_id.contains_key(trimmed) {
        return Some(trimmed.to_string());
    }
    if let Some(id) = temp_map.get(trimmed) {
        return Some(id.clone());
    }
    let lower = trimmed.to_lowercase();
    if let Some(id) = temp_map.get(&lower) {
        return Some(id.clone());
    }
    by_any_name.get(&lower).cloned()
}

fn resolve_npc_location_id_in_dynamic(
    dyn_val: &mut Value,
    by_type_name: &HashMap<(String, String), String>,
) {
    let Some(obj) = dyn_val.as_object_mut() else {
        return;
    };
    let loc_name = obj
        .get("currentLocationName")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_lowercase());
    if let Some(name_lower) = loc_name {
        if let Some(loc_id) = by_type_name.get(&("location".to_string(), name_lower)) {
            obj.insert(
                "currentLocationId".to_string(),
                Value::String(loc_id.clone()),
            );
        }
    }
}

fn apply_string_list_patch(current: &[String], to_add: &[String], to_remove: &[String]) -> Vec<String> {
    let remove_set: HashSet<String> = to_remove
        .iter()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .collect();

    let mut out: Vec<String> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    for item in current {
        let trimmed = item.trim();
        if trimmed.is_empty() {
            continue;
        }
        let lower = trimmed.to_lowercase();
        if remove_set.contains(&lower) {
            continue;
        }
        if seen.insert(lower) {
            out.push(trimmed.to_string());
        }
    }

    for item in to_add {
        let trimmed = item.trim();
        if trimmed.is_empty() {
            continue;
        }
        let lower = trimmed.to_lowercase();
        if remove_set.contains(&lower) {
            continue;
        }
        if seen.insert(lower) {
            out.push(trimmed.to_string());
        }
    }

    out
}

pub fn apply_archivist_patch_tx(
    conn: &mut Connection,
    patch_id: &str,
    chat_id: &str,
    target_scene_id: Option<&str>,
    last_analyzed_msg_id: Option<&str>,
    curated: &ArchivistPatchPayload,
) -> Result<ApplyPatchResult, AppError> {
    let now = Utc::now().to_rfc3339();
    let existing_entries = fetch_codex_entries_internal(conn, chat_id)?;

    let mut by_id: HashMap<String, CodexEntry> = HashMap::new();
    let mut by_type_name: HashMap<(String, String), String> = HashMap::new();
    let mut by_any_name: HashMap<String, String> = HashMap::new();
    for entry in &existing_entries {
        register_entry_lookup(entry, &mut by_id, &mut by_type_name, &mut by_any_name);
    }

    let mut temp_map: HashMap<String, String> = HashMap::new();
    let mut dirty_entry_ids: HashSet<String> = HashSet::new();
    let mut created_entries = 0usize;
    let mut updated_entries = 0usize;

    let tx = conn.transaction()?;

    // 1. Apply newEntries with deduplication against existing entries
    for new_item in &curated.new_entries {
        let trimmed_name = new_item.name.trim().to_string();
        if trimmed_name.is_empty() {
            continue;
        }
        let entry_type = sanitize_entry_type(&new_item.entry_type);
        let name_lower = trimmed_name.to_lowercase();

        // Check if entity already exists by (entry_type, name) or (entry_type, alias)
        let mut matched_id = by_type_name.get(&(entry_type.clone(), name_lower.clone())).cloned();
        if matched_id.is_none() {
            for alias in &new_item.aliases {
                let al = alias.trim().to_lowercase();
                if let Some(id) = by_type_name.get(&(entry_type.clone(), al)) {
                    matched_id = Some(id.clone());
                    break;
                }
            }
        }

        if let Some(existing_id) = matched_id {
            let (clean_static, extracted_secret) =
                extract_hidden_motives(new_item.hidden_motives.as_deref(), &new_item.static_traits);
            if let Some(existing) = by_id.get_mut(&existing_id) {
                existing.aliases = merge_aliases(&existing.aliases, &new_item.aliases);
                existing.static_traits =
                    merge_static_traits_append_only(&existing.static_traits, &clean_static);
                existing.dynamic_state =
                    merge_dynamic_state(&existing.dynamic_state, &new_item.dynamic_state);
                if let Some(ref sec) = extracted_secret {
                    existing.secret_notes = append_secret_notes_text(&existing.secret_notes, sec);
                }
                if new_item.is_active_in_scene {
                    existing.is_active_in_scene = true;
                }
                existing.updated_by_ai = true;
                existing.updated_at = now.clone();
                dirty_entry_ids.insert(existing_id.clone());
                updated_entries += 1;
                let updated_clone = existing.clone();
                register_entry_lookup(
                    &updated_clone,
                    &mut by_id,
                    &mut by_type_name,
                    &mut by_any_name,
                );
            }
            if !new_item.temp_id.trim().is_empty() {
                temp_map.insert(new_item.temp_id.trim().to_string(), existing_id.clone());
            }
            temp_map.insert(name_lower, existing_id);
            continue;
        }

        let (clean_static, extracted_secret) =
            extract_hidden_motives(new_item.hidden_motives.as_deref(), &new_item.static_traits);
        let new_id = Uuid::new_v4().to_string();
        let entry = CodexEntry {
            id: new_id.clone(),
            chat_id: chat_id.to_string(),
            entry_type: entry_type.clone(),
            name: trimmed_name,
            aliases: merge_aliases(&[], &new_item.aliases),
            static_traits: merge_static_traits_append_only(&Value::Object(Map::new()), &clean_static),
            dynamic_state: merge_dynamic_state(&Value::Object(Map::new()), &new_item.dynamic_state),
            secret_notes: extracted_secret.unwrap_or_default(),
            avatar_path: None,
            is_active_in_scene: new_item.is_active_in_scene,
            always_include: false,
            updated_by_ai: true,
            created_at: now.clone(),
            updated_at: now.clone(),
        };

        tx.execute(
            "
            INSERT INTO codex_entries (
                id, chat_id, entry_type, name, aliases_json, static_traits_json,
                dynamic_state_json, secret_notes, is_active_in_scene,
                always_include, updated_by_ai, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, 1, ?10, ?10)
            ",
            params![
                entry.id,
                entry.chat_id,
                entry.entry_type,
                entry.name,
                serde_json::to_string(&entry.aliases)?,
                serde_json::to_string(&entry.static_traits)?,
                serde_json::to_string(&entry.dynamic_state)?,
                entry.secret_notes,
                if entry.is_active_in_scene { 1i64 } else { 0i64 },
                now,
            ],
        )?;

        if !new_item.temp_id.trim().is_empty() {
            temp_map.insert(new_item.temp_id.trim().to_string(), new_id.clone());
        }
        temp_map.insert(name_lower, new_id.clone());
        register_entry_lookup(&entry, &mut by_id, &mut by_type_name, &mut by_any_name);
        dirty_entry_ids.insert(new_id);
        created_entries += 1;
    }

    // 2. Apply entryUpdates
    for upd in &curated.entry_updates {
        let target_id = resolve_entry_update_id(upd, &by_id, &temp_map, &by_any_name);
        let Some(eid) = target_id else {
            continue;
        };
        let Some(existing) = by_id.get_mut(&eid) else {
            continue;
        };

        let mut changed = false;
        if !upd.add_aliases.is_empty() {
            let merged = merge_aliases(&existing.aliases, &upd.add_aliases);
            if merged != existing.aliases {
                existing.aliases = merged;
                changed = true;
            }
        }
        if let Some(ref append_static) = upd.append_static_traits {
            let (clean_static, extracted_secret) =
                extract_hidden_motives(upd.hidden_motives.as_deref(), append_static);
            let merged = merge_static_traits_append_only(&existing.static_traits, &clean_static);
            if merged != existing.static_traits {
                existing.static_traits = merged;
                changed = true;
            }
            if let Some(ref sec) = extracted_secret {
                let next_sec = append_secret_notes_text(&existing.secret_notes, sec);
                if next_sec != existing.secret_notes {
                    existing.secret_notes = next_sec;
                    changed = true;
                }
            }
        } else if let Some(ref sec) = upd.hidden_motives {
            let next_sec = append_secret_notes_text(&existing.secret_notes, sec);
            if next_sec != existing.secret_notes {
                existing.secret_notes = next_sec;
                changed = true;
            }
        }
        if let Some(ref dyn_upd) = upd.update_dynamic_state {
            let merged = merge_dynamic_state(&existing.dynamic_state, dyn_upd);
            if merged != existing.dynamic_state {
                existing.dynamic_state = merged;
                changed = true;
            }
        }
        if let Some(active) = upd.is_active_in_scene {
            if existing.is_active_in_scene != active {
                existing.is_active_in_scene = active;
                changed = true;
            }
        }

        if changed {
            existing.updated_by_ai = true;
            existing.updated_at = now.clone();
            if !dirty_entry_ids.contains(&eid) {
                updated_entries += 1;
            }
            dirty_entry_ids.insert(eid.clone());
            let updated_clone = existing.clone();
            register_entry_lookup(
                &updated_clone,
                &mut by_id,
                &mut by_type_name,
                &mut by_any_name,
            );
        }
    }

    // Resolve location references inside NPC dynamic states, then flush all dirty entries
    let mut dirty_ids_sorted: Vec<String> = dirty_entry_ids.into_iter().collect();
    dirty_ids_sorted.sort();
    for eid in dirty_ids_sorted {
        if let Some(entry) = by_id.get_mut(&eid) {
            if entry.entry_type == "npc" {
                resolve_npc_location_id_in_dynamic(&mut entry.dynamic_state, &by_type_name);
            }
            tx.execute(
                "
                UPDATE codex_entries
                SET aliases_json = ?1,
                    static_traits_json = ?2,
                    dynamic_state_json = ?3,
                    secret_notes = ?4,
                    is_active_in_scene = ?5,
                    updated_by_ai = 1,
                    updated_at = ?6
                WHERE id = ?7
                ",
                params![
                    serde_json::to_string(&entry.aliases)?,
                    serde_json::to_string(&entry.static_traits)?,
                    serde_json::to_string(&entry.dynamic_state)?,
                    entry.secret_notes,
                    if entry.is_active_in_scene { 1i64 } else { 0i64 },
                    now,
                    entry.id,
                ],
            )?;
        }
    }

    // 3. Apply newLinks (deduplicated)
    let mut created_links = 0usize;
    for link in &curated.new_links {
        let Some(source_id) =
            resolve_entry_ref(&link.source_ref, &by_id, &temp_map, &by_any_name)
        else {
            continue;
        };
        let Some(target_id) =
            resolve_entry_ref(&link.target_ref, &by_id, &temp_map, &by_any_name)
        else {
            continue;
        };
        if source_id == target_id {
            continue;
        }
        let rel_type = if link.relation_type.trim().is_empty() {
            "related_to".to_string()
        } else {
            link.relation_type.trim().to_string()
        };

        let exists: bool = tx.query_row(
            "
            SELECT EXISTS(
                SELECT 1 FROM codex_links
                WHERE chat_id = ?1
                  AND relation_type = ?4
                  AND ((source_id = ?2 AND target_id = ?3) OR (source_id = ?3 AND target_id = ?2))
            )
            ",
            params![chat_id, source_id, target_id, rel_type],
            |r| r.get(0),
        )?;

        if !exists {
            tx.execute(
                "
                INSERT INTO codex_links (id, chat_id, source_id, target_id, relation_type, note, created_at)
                VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
                ",
                params![
                    Uuid::new_v4().to_string(),
                    chat_id,
                    source_id,
                    target_id,
                    rel_type,
                    link.note.trim(),
                    now,
                ],
            )?;
            created_links += 1;
        }
    }

    // 4. Apply newEncounters + sync NPC dynamic_state
    let mut created_encounters = 0usize;
    for enc in &curated.new_encounters {
        let outcome = enc.outcome.trim();
        if outcome.is_empty() {
            continue;
        }
        let Some(entry_id) =
            resolve_entry_ref(&enc.entry_ref, &by_id, &temp_map, &by_any_name)
        else {
            continue;
        };
        let location_id = enc
            .location_ref
            .as_deref()
            .and_then(|r| resolve_entry_ref(r, &by_id, &temp_map, &by_any_name));
        let tone = normalize_tone(&enc.tone);

        tx.execute(
            "
            INSERT INTO encounter_logs (
                id, chat_id, entry_id, location_id, scene_id, outcome, tone, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
            ",
            params![
                Uuid::new_v4().to_string(),
                chat_id,
                entry_id,
                location_id,
                target_scene_id,
                outcome,
                tone,
                now,
            ],
        )?;
        created_encounters += 1;

        if let Some(entry) = by_id.get_mut(&entry_id) {
            if entry.entry_type == "npc" {
                let mut dyn_state: NpcDynamicState =
                    serde_json::from_value(entry.dynamic_state.clone()).unwrap_or_default();
                dyn_state.last_encounter_summary = outcome.to_string();
                dyn_state.relationship_tone = tone;
                if let Some(ref loc_id) = location_id {
                    if dyn_state.current_location_id.is_none() {
                        dyn_state.current_location_id = Some(loc_id.clone());
                    }
                }
                entry.dynamic_state = serde_json::to_value(&dyn_state)?;
                tx.execute(
                    "UPDATE codex_entries SET dynamic_state_json = ?1, updated_by_ai = 1, updated_at = ?2 WHERE id = ?3",
                    params![serde_json::to_string(&entry.dynamic_state)?, now, entry.id],
                )?;
            }
        }
    }

    // 5. Apply worldStatePatch
    let mut world_state_updated = false;
    if let Some(ref ws_patch) = curated.world_state_patch {
        let current_ws_raw: String = tx.query_row(
            "SELECT world_state_json FROM chats WHERE id = ?1",
            params![chat_id],
            |r| r.get(0),
        )?;
        let mut ws = parse_world_state_str(&current_ws_raw).unwrap_or_default();
        let prev_ws = ws.clone();

        if let Some(loc_name) = ws_patch
            .current_location_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            ws.current_location_name = loc_name.to_string();
            ws.current_location_id = by_type_name
                .get(&("location".to_string(), loc_name.to_lowercase()))
                .cloned();
            world_state_updated = true;
        }
        if let Some(tod) = ws_patch
            .time_of_day
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            ws.time_of_day = tod.to_string();
            world_state_updated = true;
        }
        if let Some(dl) = ws_patch
            .date_label
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            ws.date_label = dl.to_string();
            world_state_updated = true;
        }
        if let Some(ps) = ws_patch
            .protagonist_status
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            ws.protagonist_status = ps.to_string();
            world_state_updated = true;
        }
        if !ws_patch.add_inventory.is_empty() || !ws_patch.remove_inventory.is_empty() {
            let next_inv = apply_string_list_patch(
                &ws.inventory,
                &ws_patch.add_inventory,
                &ws_patch.remove_inventory,
            );
            if next_inv != ws.inventory {
                ws.inventory = next_inv;
                world_state_updated = true;
            }
        }
        if !ws_patch.add_quests.is_empty() || !ws_patch.remove_quests.is_empty() {
            let next_quests = apply_string_list_patch(
                &ws.active_quests,
                &ws_patch.add_quests,
                &ws_patch.remove_quests,
            );
            if next_quests != ws.active_quests {
                ws.active_quests = next_quests;
                world_state_updated = true;
            }
        }

        if world_state_updated {
            tx.execute(
                "UPDATE chats SET world_state_json = ?1, updated_at = ?2 WHERE id = ?3",
                params![serde_json::to_string(&ws)?, now, chat_id],
            )?;
            if world_location_changed(&prev_ws, &ws) {
                mark_inactive_transient_npcs_stale(&tx, chat_id, &now)?;
            }
        }
    }

    // 6. Apply sceneSummary & gmScratchpadAppend
    let mut scene_summary_updated = false;
    if let (Some(sid), Some(summary)) = (
        target_scene_id,
        curated
            .scene_summary
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty()),
    ) {
        let affected = tx.execute(
            "UPDATE scenes SET summary = ?1, updated_at = ?2 WHERE id = ?3",
            params![summary, now, sid],
        )?;
        scene_summary_updated = affected > 0;
    }

    if let Some(scratch_add) = curated
        .gm_scratchpad_append
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let existing_scratch: String = tx
            .query_row(
                "SELECT gm_scratchpad FROM chats WHERE id = ?1",
                params![chat_id],
                |r| r.get(0),
            )
            .unwrap_or_default();
        let next_scratch = append_secret_notes_text(&existing_scratch, scratch_add);
        if next_scratch != existing_scratch {
            tx.execute(
                "UPDATE chats SET gm_scratchpad = ?1, updated_at = ?2 WHERE id = ?3",
                params![next_scratch, now, chat_id],
            )?;
        }
    }

    // 7. Update archivist_patches status & gm_config.lastArchivedMessageId
    let curated_json = serde_json::to_string(curated)?;
    let updated_patch_rows = tx.execute(
        "UPDATE archivist_patches SET patch_json = ?1, status = 'applied' WHERE id = ?2",
        params![curated_json, patch_id],
    )?;
    if updated_patch_rows == 0 {
        tx.execute(
            "INSERT INTO archivist_patches (id, chat_id, scene_id, patch_json, status, created_at) VALUES (?1, ?2, ?3, ?4, 'applied', ?5)",
            params![patch_id, chat_id, target_scene_id, curated_json, now],
        )?;
    }

    if let Some(msg_id) = last_analyzed_msg_id {
        let gm_raw: Option<String> = tx
            .query_row(
                "SELECT gm_config_json FROM chats WHERE id = ?1",
                params![chat_id],
                |r| r.get(0),
            )
            .optional()?;
        if let Some(raw) = gm_raw {
            let mut cfg = parse_gm_config_str(&raw).unwrap_or_default();
            cfg.last_archived_message_id = Some(msg_id.to_string());
            tx.execute(
                "UPDATE chats SET gm_config_json = ?1, updated_at = ?2 WHERE id = ?3",
                params![serde_json::to_string(&cfg)?, now, chat_id],
            )?;
        }
    }

    tx.commit()?;

    Ok(ApplyPatchResult {
        patch_id: patch_id.to_string(),
        created_entries,
        updated_entries,
        created_links,
        created_encounters,
        world_state_updated,
        scene_summary_updated,
    })
}

fn resolve_entry_update_id(
    upd: &PatchEntryUpdate,
    by_id: &HashMap<String, CodexEntry>,
    temp_map: &HashMap<String, String>,
    by_any_name: &HashMap<String, String>,
) -> Option<String> {
    if let Some(ref tid) = upd.target_entry_id {
        let trimmed = tid.trim();
        if !trimmed.is_empty() {
            if by_id.contains_key(trimmed) {
                return Some(trimmed.to_string());
            }
            if let Some(mapped) = temp_map.get(trimmed) {
                return Some(mapped.clone());
            }
        }
    }
    resolve_entry_ref(&upd.target_name, by_id, temp_map, by_any_name)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_db_in_memory;
    use crate::models::{NpcStaticTraits, PatchNewEntry};

    #[test]
    fn test_archivist_payload_has_no_forbidden_samplers() {
        let req = build_archivist_request(
            "gemini-3.5-flash-lite".to_string(),
            "sys".to_string(),
            "usr".to_string(),
            true,
        );
        let val = serde_json::to_value(&req).unwrap();
        let obj = val.as_object().unwrap();

        for forbidden in [
            "frequency_penalty",
            "presence_penalty",
            "temperature",
            "top_p",
            "top_k",
            "min_p",
            "repetition_penalty",
            "max_tokens",
        ] {
            assert!(
                !obj.contains_key(forbidden),
                "forbidden key {forbidden} leaked into Archivist request"
            );
        }

        assert_eq!(req.messages.last().unwrap().role, "user");
        assert!(obj.contains_key("response_format"));
    }

    #[test]
    fn test_extract_json_from_markdown_fence() {
        let raw = r#"Вот результат анализа сцены:

```json
{
  "sceneSummary": "Герой договорился с капитаном стражи у северных ворот.",
  "newEntries": [
    {
      "tempId": "new_npc_1",
      "entryType": "npc",
      "name": "Капитан Бранд",
      "staticTraits": { "role": "Капитан стражи", "height": "высокий" },
      "isActiveInScene": true
    }
  ]
}
```

Надеюсь, это поможет!"#;

        let parsed = parse_archivist_patch_json(raw).expect("must extract and parse fenced JSON");
        assert_eq!(
            parsed.scene_summary.as_deref(),
            Some("Герой договорился с капитаном стражи у северных ворот.")
        );
        assert_eq!(parsed.new_entries.len(), 1);
        assert_eq!(parsed.new_entries[0].name, "Капитан Бранд");
        assert!(parsed.entry_updates.is_empty());
        assert!(parsed.new_links.is_empty());
        assert!(parsed.new_encounters.is_empty());
    }

    #[test]
    fn test_append_only_static_merge_and_dedup() {
        let mut conn = init_db_in_memory().unwrap();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO chats (id, title, mode, gm_config_json, world_state_json, gm_scratchpad, created_at, updated_at) VALUES ('ch1', 'Test GM', 'gm', '{}', '{}', '', ?1, ?1)",
            params![now],
        )
        .unwrap();

        let existing_static = serde_json::to_value(NpcStaticTraits {
            hair: Some("Чёрные".to_string()),
            eyes: Some("Серые".to_string()),
            height: None,
            facts: vec!["Служит в доках".to_string()],
            ..Default::default()
        })
        .unwrap();

        conn.execute(
            "INSERT INTO codex_entries (id, chat_id, entry_type, name, aliases_json, static_traits_json, dynamic_state_json, secret_notes, is_active_in_scene, always_include, updated_by_ai, created_at, updated_at) VALUES ('npc_mira', 'ch1', 'npc', 'Мира', '[]', ?1, '{}', '', 1, 0, 0, ?2, ?2)",
            params![serde_json::to_string(&existing_static).unwrap(), now],
        )
        .unwrap();

        // Patch attempts to overwrite hair/eyes, fill empty height, duplicate fact (case-insensitive), add new fact,
        // AND also proposes a duplicate entry "мира" in newEntries.
        let payload = ArchivistPatchPayload {
            new_entries: vec![PatchNewEntry {
                temp_id: "new_mira".to_string(),
                entry_type: "npc".to_string(),
                name: "мира".to_string(),
                aliases: vec!["Тень".to_string()],
                static_traits: serde_json::json!({
                    "hair": "Блондинка",
                    "eyes": "Зелёные",
                    "height": "168 см",
                    "facts": ["служит в доках", "Знает контрабандистов"]
                }),
                dynamic_state: serde_json::json!({
                    "relationshipTone": "tense",
                    "status": "Насторожена"
                }),
                hidden_motives: None,
                is_active_in_scene: true,
            }],
            entry_updates: vec![],
            ..Default::default()
        };

        let result =
            apply_archivist_patch_tx(&mut conn, "patch_1", "ch1", None, None, &payload).unwrap();
        assert_eq!(result.created_entries, 0, "duplicate NPC must NOT create new row");
        assert_eq!(result.updated_entries, 1);

        let entries = fetch_codex_entries_internal(&conn, "ch1").unwrap();
        assert_eq!(entries.len(), 1);
        let mira = &entries[0];
        assert!(mira.updated_by_ai);
        assert_eq!(mira.aliases, vec!["Тень".to_string()]);

        let st: NpcStaticTraits = serde_json::from_value(mira.static_traits.clone()).unwrap();
        assert_eq!(st.hair.as_deref(), Some("Чёрные"));
        assert_eq!(st.eyes.as_deref(), Some("Серые"));
        assert_eq!(st.height.as_deref(), Some("168 см"));
        assert_eq!(
            st.facts,
            vec![
                "Служит в доках".to_string(),
                "Знает контрабандистов".to_string()
            ]
        );
    }
}
