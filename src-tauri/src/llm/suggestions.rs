use std::time::Duration;

use rusqlite::{params, OptionalExtension};
use serde::Deserialize;
use serde_json::Value;
use tauri::State;

use crate::commands::chats::{fetch_chat_messages_internal, row_to_character};
use crate::commands::codex::{fetch_codex_entries_internal, parse_world_state_str};
use crate::commands::settings::read_settings_from_dir;
use crate::error::AppError;
use crate::llm::gm_secrets::GmSecretsStreamFilter;
use crate::llm::prompt_builder::{apply_macros, ChatCompletionMessage, SettingsSnapshot};
use crate::llm::think_filter::ThinkTagStreamFilter;
use crate::models::{
    format_effective_npc_status, Character, CodexEntry, Message, NpcDynamicState, NpcStaticTraits,
    ReplySuggestion, WorldState,
};
use crate::state::AppState;

#[derive(Debug, Deserialize)]
struct SuggestionsApiResponse {
    choices: Option<Vec<SuggestionsApiChoice>>,
}

#[derive(Debug, Deserialize)]
struct SuggestionsApiChoice {
    finish_reason: Option<String>,
    message: Option<SuggestionsApiMessage>,
}

#[derive(Debug, Deserialize)]
struct SuggestionsApiMessage {
    content: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize)]
struct SuggestionsChatRequest {
    model: String,
    messages: Vec<ChatCompletionMessage>,
    stream: bool,
    temperature: f32,
    max_tokens: u32,
}

#[derive(Debug, Deserialize)]
struct RawSuggestionItem {
    #[serde(default)]
    label: String,
    #[serde(default)]
    text: String,
}

fn strip_hidden_tags_for_suggestions(raw: &str) -> String {
    let mut gm_filter = GmSecretsStreamFilter::new();
    let mut visible = gm_filter.push(raw).visible_chunk;
    visible.push_str(&gm_filter.finish().visible_tail);

    let mut think_filter = ThinkTagStreamFilter::new();
    let mut clean = think_filter.push(&visible).visible_chunk;
    clean.push_str(&think_filter.finish().visible_tail);
    clean.trim().to_string()
}

fn truncate_chars(text: &str, max_chars: usize) -> String {
    let trimmed = text.trim();
    if trimmed.chars().count() <= max_chars {
        return trimmed.to_string();
    }
    let truncated: String = trimmed.chars().take(max_chars).collect();
    format!("{}…", truncated.trim_end())
}

fn tail_chars(text: &str, max_chars: usize) -> String {
    let trimmed = text.trim();
    let count = trimmed.chars().count();
    if count <= max_chars {
        return trimmed.to_string();
    }
    let tail: String = trimmed.chars().skip(count - max_chars).collect();
    format!("…{}", tail.trim_start())
}

fn format_open_tone(tone: &str, custom_label: Option<&str>) -> String {
    let base = match tone.trim().to_lowercase().as_str() {
        "hostile" => "враждебное",
        "wary" | "tense" | "secretive" => "настороженное",
        "rival" => "соперничество",
        "fearful" => "опасается / боится",
        "indebted" => "должник / обязан",
        "respectful" => "уважение",
        "friendly" | "warm" => "дружелюбное",
        "ally" => "союзник",
        "affectionate" => "симпатия",
        "romantic" => "влюблённость",
        _ => "нейтральное",
    };
    match custom_label.map(str::trim).filter(|s| !s.is_empty()) {
        Some(lbl) => format!("{base} ({lbl})"),
        None => base.to_string(),
    }
}

pub const DEFAULT_SUGGESTIONS_STYLE_PROMPT: &str = "\
Ты помогаешь игроку в текстовой ролевой игре придумать 3 живых варианта следующего хода от лица персонажа игрока ({{user}}).

Ключевые правила:
1. Отвечай на ГЛАВНЫЙ АКТУАЛЬНЫЙ МОМЕНТ в самом конце последнего сообщения (прямой вопрос, пауза, действие или вызов, обращённый к {{user}}). Не реагируй на шутки из начала сообщения так, будто финальной реплики не было.
2. Держись характера {{user}}, его отношений с персонажами в сцене и фактов сцены. Не выдумывай с потолка новых персонажей, предметы одежды или левые сюжетные ветки.
3. Точно подстраивайся под стиль последних реплик самого игрока (1-е или 3-е лицо, оформление диалогов и действий, длина, темп). Если игрок ещё не писал, используй естественный живой стиль без лишнего пафоса.
4. Запрещено писать 3 варианта по одному шаблону (например, начинать каждый с «Я [делаю X]. — [говорю Y]»). Меняй конструкцию: один вариант может начинаться сразу с реплики, другой — с короткого жеста и паузы, третий — с действия.
5. Запрещены заезженные ИИ-штампы («тихо хмыкаю», «отряхиваю невидимые пылинки», «понимающий взгляд», «кривая усмешка», «лениво опираясь»). Пиши на чистом, грамотном, разговорном русском без искажённых слов.
6. Три варианта должны давать реально разный выбор по смыслу (например: честный/прямой ответ, уход через иронию или встречный вопрос, неожиданное действие или перевод фокуса).
7. `label` — конкретный короткий ярлык хода (1–3 слова по сути выбора, например: «Выбрать её», «Отшутиться», «Перевести на капитана», а не общие слова вроде «Иронично ответить»).
8. Длина `text` — 1–3 готовых к отправке предложения строго от лица {{user}}, без реплик и реакций за других персонажей.";

fn is_profile_accessible(base_url: &str, api_key: &str) -> bool {
    let url = base_url.trim();
    if url.is_empty() {
        return false;
    }
    if !api_key.trim().is_empty() {
        return true;
    }
    let lower = url.to_lowercase();
    !lower.starts_with("https://")
}

/// Resolves endpoint strictly from `settings.suggestions` (`profileId`, `modelOverride`),
/// falling back to the active chat profile when `profileId` is `None` or missing.
pub fn resolve_suggestions_candidates(settings: &SettingsSnapshot) -> Vec<(String, String, String)> {
    let active = settings.active_profile();
    let chosen = settings
        .suggestions
        .profile_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .and_then(|pid| settings.connections.profiles.iter().find(|p| p.id == pid))
        .unwrap_or(&active);

    let base_url = chosen.base_url.trim().trim_end_matches('/').to_string();
    let api_key = chosen.api_key.trim().to_string();
    let model_id = settings
        .suggestions
        .model_override
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| chosen.model_id.trim().to_string());

    if is_profile_accessible(&base_url, &api_key) && !model_id.is_empty() {
        vec![(base_url, api_key, model_id)]
    } else {
        Vec::new()
    }
}

pub fn build_suggestions_messages(
    settings: &SettingsSnapshot,
    chat_mode: &str,
    chat_title: &str,
    character: Option<&Character>,
    world_state: &WorldState,
    codex_entries: &[CodexEntry],
    history: &[Message],
    draft_hint: Option<&str>,
) -> Vec<ChatCompletionMessage> {
    let raw_user = settings.prompts.persona.name.trim();
    let effective_user = if raw_user.is_empty() { "Вы" } else { raw_user };

    let char_name = if chat_mode == "gm" {
        if chat_title.trim().is_empty() {
            "Мастер"
        } else {
            chat_title.trim()
        }
    } else {
        character
            .map(|c| c.name.as_str())
            .filter(|n| !n.trim().is_empty())
            .unwrap_or("Персонаж")
    };

    let mut context_sections: Vec<String> = Vec::new();

    // 1. Player persona (character voice to emulate)
    let mut persona_block = vec![format!("Имя персонажа игрока: {effective_user}")];
    let persona_desc = settings.prompts.persona.description.trim();
    if !persona_desc.is_empty() {
        persona_block.push(format!(
            "Описание персоны: {}",
            truncate_chars(&apply_macros(persona_desc, char_name, effective_user), 420)
        ));
    }
    context_sections.push(format!("### Игрок ({{user}})\n{}", persona_block.join("\n")));

    // 2. Strictly spoiler-free slice of the current scene
    if chat_mode == "gm" {
        let mut scene_lines: Vec<String> = Vec::new();
        if !world_state.current_location_name.trim().is_empty() {
            scene_lines.push(format!(
                "Локация: {}",
                apply_macros(world_state.current_location_name.trim(), char_name, effective_user)
            ));
        }
        let mut time_parts: Vec<&str> = Vec::new();
        if !world_state.date_label.trim().is_empty() {
            time_parts.push(world_state.date_label.trim());
        }
        if !world_state.time_of_day.trim().is_empty() {
            time_parts.push(world_state.time_of_day.trim());
        }
        if !time_parts.is_empty() {
            scene_lines.push(format!("Время: {}", time_parts.join(", ")));
        }

        // Only NPCs physically present in the scene, strictly WITHOUT secret_notes or radar.
        let active_npcs: Vec<String> = codex_entries
            .iter()
            .filter(|e| e.entry_type == "npc" && e.is_active_in_scene)
            .take(12)
            .map(|npc| {
                let st: NpcStaticTraits =
                    serde_json::from_value(npc.static_traits.clone()).unwrap_or_default();
                let dyn_state: NpcDynamicState =
                    serde_json::from_value(npc.dynamic_state.clone()).unwrap_or_default();

                let mut meta: Vec<String> = Vec::new();
                if let Some(role) = st.role.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                    meta.push(truncate_chars(&apply_macros(role, &npc.name, effective_user), 80));
                }
                let tone_str = format_open_tone(
                    &dyn_state.relationship_tone,
                    dyn_state.relationship_label.as_deref(),
                );
                meta.push(format!(
                    "отношение: {}",
                    apply_macros(&tone_str, &npc.name, effective_user)
                ));
                if dyn_state
                    .status
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .is_some()
                {
                    let eff_status = format_effective_npc_status(&dyn_state);
                    meta.push(format!(
                        "статус: {}",
                        truncate_chars(&apply_macros(&eff_status, &npc.name, effective_user), 100)
                    ));
                }
                format!("- {} ({})", npc.name.trim(), meta.join("; "))
            })
            .collect();

        if !active_npcs.is_empty() {
            scene_lines.push(format!("NPC в текущей сцене:\n{}", active_npcs.join("\n")));
        }

        if !scene_lines.is_empty() {
            context_sections.push(format!("### Текущая сцена\n{}", scene_lines.join("\n")));
        }
    } else if let Some(ch) = character {
        let mut char_lines = vec![format!("Собеседник: {}", ch.name.trim())];
        if !ch.tagline.trim().is_empty() {
            char_lines.push(format!(
                "Роль: {}",
                truncate_chars(&apply_macros(ch.tagline.trim(), char_name, effective_user), 160)
            ));
        }
        if !ch.description.trim().is_empty() {
            char_lines.push(format!(
                "Описание: {}",
                truncate_chars(
                    &apply_macros(ch.description.trim(), char_name, effective_user),
                    360
                )
            ));
        }
        if !ch.scenario.trim().is_empty() {
            char_lines.push(format!(
                "Сценарий: {}",
                truncate_chars(
                    &apply_macros(ch.scenario.trim(), char_name, effective_user),
                    240
                )
            ));
        }
        context_sections.push(format!("### Контекст сцены 1-на-1\n{}", char_lines.join("\n")));
    }

    // 3. Last 5–6 visible messages (no muted, no OOC, no <gm_secrets>).
    // Never truncate the very last message so the final question/action at its end is preserved intact.
    let mut recent_pairs: Vec<(String, String)> = history
        .iter()
        .rev()
        .filter(|m| m.context_flag != "muted" && m.context_flag != "ooc")
        .filter_map(|m| {
            let raw = m
                .swipes
                .get(m.active_swipe)
                .or_else(|| m.swipes.first())
                .map(|s| s.as_str())
                .unwrap_or("");
            let stripped = strip_hidden_tags_for_suggestions(raw);
            if stripped.is_empty() {
                return None;
            }
            let resolved = apply_macros(&stripped, char_name, effective_user);
            let speaker = match m.role.as_str() {
                "user" => format!("Игрок ({effective_user})"),
                "assistant" => char_name.to_string(),
                _ => "Система".to_string(),
            };
            Some((speaker, resolved))
        })
        .take(6)
        .collect();
    recent_pairs.reverse();

    let total_recent = recent_pairs.len();
    let recent: Vec<String> = recent_pairs
        .into_iter()
        .enumerate()
        .map(|(idx, (speaker, resolved))| {
            let body = if idx + 1 == total_recent {
                resolved
            } else {
                tail_chars(&resolved, 1800)
            };
            format!("[{speaker}]: {body}")
        })
        .collect();

    if !recent.is_empty() {
        context_sections.push(format!("### Последние реплики\n{}", recent.join("\n\n")));
    }

    // 4. Optional user draft hint
    if let Some(hint) = draft_hint.map(str::trim).filter(|s| !s.is_empty()) {
        context_sections.push(format!(
            "### Черновик / идея игрока\n\"{}\"\nОформи и развей эту идею в 3 разных по подаче готовых ответа в стиле игрока.",
            apply_macros(hint, char_name, effective_user)
        ));
    }

    let style_template = settings
        .suggestions
        .custom_prompt
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(DEFAULT_SUGGESTIONS_STYLE_PROMPT);
    let resolved_style = apply_macros(style_template, char_name, effective_user);

    let system_prompt = format!(
        "{resolved_style}\n\n\
Формат ответа (СТРОГО обязательно):\n\
Верни СТРОГО валидный JSON-массив ровно из 3 объектов вида:\n\
[{{\"label\": \"...\", \"text\": \"...\"}}]\n\
Никакого текста до или после JSON."
    );

    let user_prompt = context_sections.join("\n\n");

    vec![
        ChatCompletionMessage {
            role: "system".to_string(),
            content: system_prompt,
        },
        ChatCompletionMessage {
            role: "user".to_string(),
            content: user_prompt,
        },
    ]
}

fn strip_markdown_fences(raw: &str) -> &str {
    let trimmed = raw.trim();
    if let Some(fence_start) = trimmed.find("```") {
        let after_ticks = &trimmed[fence_start + 3..];
        let after_lang = if let Some(nl) = after_ticks.find('\n') {
            &after_ticks[nl + 1..]
        } else {
            after_ticks
        };
        if let Some(fence_end) = after_lang.find("```") {
            return after_lang[..fence_end].trim();
        }
    }
    trimmed
}

pub fn parse_reply_suggestions_json(raw: &str) -> Result<Vec<ReplySuggestion>, AppError> {
    let mut think_filter = ThinkTagStreamFilter::new();
    let mut clean_raw = think_filter.push(raw).visible_chunk;
    clean_raw.push_str(&think_filter.finish().visible_tail);

    let candidate = strip_markdown_fences(&clean_raw);
    let parsed_val: Option<Value> = serde_json::from_str::<Value>(candidate).ok().or_else(|| {
        if let (Some(a_start), Some(a_end)) = (candidate.find('['), candidate.rfind(']')) {
            if a_end >= a_start {
                if let Ok(v) = serde_json::from_str::<Value>(&candidate[a_start..=a_end]) {
                    return Some(v);
                }
            }
        }
        if let (Some(o_start), Some(o_end)) = (candidate.find('{'), candidate.rfind('}')) {
            if o_end >= o_start {
                if let Ok(v) = serde_json::from_str::<Value>(&candidate[o_start..=o_end]) {
                    return Some(v);
                }
            }
        }
        None
    });

    let val = parsed_val.ok_or_else(|| {
        AppError::Network(
            "Не удалось разобрать JSON с вариантами ответа от модели. Попробуйте ещё раз."
                .to_string(),
        )
    })?;

    let array_val = if let Some(arr) = val.as_array() {
        arr.clone()
    } else if let Some(obj) = val.as_object() {
        obj.get("suggestions")
            .or_else(|| obj.get("options"))
            .or_else(|| obj.get("replies"))
            .or_else(|| obj.get("variants"))
            .or_else(|| obj.get("items"))
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default()
    } else {
        Vec::new()
    };

    let mut items: Vec<ReplySuggestion> = Vec::new();
    for (idx, item) in array_val.into_iter().enumerate() {
        let parsed: RawSuggestionItem = match serde_json::from_value(item) {
            Ok(v) => v,
            Err(_) => continue,
        };
        let text = parsed.text.trim().to_string();
        if text.is_empty() {
            continue;
        }
        let label = parsed.label.trim().to_string();
        items.push(ReplySuggestion {
            label: if label.is_empty() {
                format!("Вариант {}", idx + 1)
            } else {
                label
            },
            text,
        });
        if items.len() >= 3 {
            break;
        }
    }

    if items.is_empty() {
        return Err(AppError::Network(
            "Модель вернула пустой список вариантов ответа. Попробуйте обновить."
                .to_string(),
        ));
    }

    Ok(items)
}

#[tauri::command]
pub async fn generate_reply_suggestions(
    state: State<'_, AppState>,
    chat_id: String,
    draft_hint: Option<String>,
) -> Result<Vec<ReplySuggestion>, AppError> {
    let settings_val = read_settings_from_dir(&state.app_data_dir)?;
    let mut settings = SettingsSnapshot::from_json_value(settings_val);
    let candidates = resolve_suggestions_candidates(&settings);

    if candidates.is_empty() {
        return Err(AppError::Validation(
            "Для выбранного профиля подсказок не задан Base URL, API-ключ или Model ID (проверьте Настройки -> Assistants)"
                .to_string(),
        ));
    }

    let (chat_mode, chat_title, world_state, codex_entries, character, history) = {
        let conn = state.lock_db()?;
        let chat_row: Option<(Option<String>, String, String, String)> = conn
            .query_row(
                "SELECT character_id, title, mode, world_state_json FROM chats WHERE id = ?1",
                params![chat_id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
            .optional()?;

        let (character_id, chat_title, chat_mode, world_state_raw) =
            chat_row.ok_or_else(|| AppError::NotFound(format!("Чат {chat_id} не найден")))?;

        crate::commands::personas::apply_chat_persona_to_settings(&conn, &chat_id, &mut settings)?;

        let world_state = if chat_mode == "gm" {
            parse_world_state_str(&world_state_raw).unwrap_or_default()
        } else {
            WorldState::default()
        };

        let codex_entries = if chat_mode == "gm" {
            fetch_codex_entries_internal(&conn, &chat_id)?
        } else {
            Vec::new()
        };

        let character: Option<Character> = if let Some(cid) = character_id {
            conn.query_row(
                "
                SELECT id, name, tagline, description, personality, scenario,
                       first_message, example_dialogue, system_prompt, post_history_instructions,
                       avatar_path, tags_json, created_at, updated_at
                FROM characters WHERE id = ?1
                ",
                params![cid],
                row_to_character,
            )
            .optional()?
        } else {
            None
        };

        let history = fetch_chat_messages_internal(&conn, &chat_id)?;
        (
            chat_mode,
            chat_title,
            world_state,
            codex_entries,
            character,
            history,
        )
    };

    let messages = build_suggestions_messages(
        &settings,
        &chat_mode,
        &chat_title,
        character.as_ref(),
        &world_state,
        &codex_entries,
        &history,
        draft_hint.as_deref(),
    );

    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(12))
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| AppError::Network(format!("Не удалось создать HTTP-клиент: {e}")))?;

    let mut last_err: Option<AppError> = None;

    for (base_url, api_key, model_id) in candidates {
        let url = format!("{base_url}/chat/completions");
        let payload = SuggestionsChatRequest {
            model: model_id,
            messages: messages.clone(),
            stream: false,
            temperature: 0.8,
            max_tokens: 1500,
        };

        let mut req = client.post(&url).json(&payload);
        if !api_key.is_empty() {
            req = req.bearer_auth(&api_key);
        }

        let resp = match req.send().await {
            Ok(r) => r,
            Err(e) => {
                last_err = Some(AppError::Network(format!(
                    "Ошибка сети при генерации подсказок: {e}"
                )));
                continue;
            }
        };

        let status = resp.status();
        let body_text = match resp.text().await {
            Ok(t) => t,
            Err(e) => {
                last_err = Some(AppError::Network(format!(
                    "Не удалось прочитать ответ API: {e}"
                )));
                continue;
            }
        };

        if !status.is_success() {
            let snippet: String = body_text.chars().take(300).collect();
            last_err = Some(AppError::Network(format!(
                "API подсказок вернул HTTP {}: {}",
                status.as_u16(),
                snippet
            )));
            continue;
        }

        let parsed: SuggestionsApiResponse = match serde_json::from_str(&body_text) {
            Ok(p) => p,
            Err(e) => {
                last_err = Some(AppError::Network(format!(
                    "Некорректный JSON-ответ API подсказок: {e}"
                )));
                continue;
            }
        };

        let choice = match parsed.choices.as_ref().and_then(|c| c.first()) {
            Some(c) => c,
            None => {
                last_err = Some(AppError::Network(
                    "API не вернул варианты ответа".to_string(),
                ));
                continue;
            }
        };

        if let Some(reason) = choice.finish_reason.as_deref() {
            let r = reason.to_lowercase();
            if r == "content_filter" || r == "safety" || r == "recitation" {
                last_err = Some(AppError::Network(
                    "Модель заблокировала генерацию подсказок фильтром безопасности".to_string(),
                ));
                continue;
            }
        }

        let content = choice
            .message
            .as_ref()
            .and_then(|m| m.content.as_deref())
            .map(str::trim)
            .unwrap_or("");

        if content.is_empty() {
            last_err = Some(AppError::Network(
                "Модель вернула пустой ответ".to_string(),
            ));
            continue;
        }

        match parse_reply_suggestions_json(content) {
            Ok(items) => return Ok(items),
            Err(e) => {
                last_err = Some(e);
                continue;
            }
        }
    }

    Err(last_err.unwrap_or_else(|| {
        AppError::Network("Не удалось получить варианты ответа от модели".to_string())
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_fenced_and_wrapped_reply_suggestions() {
        let fenced = r#"Вот три варианта:
```json
[
  {"label": "Отшутиться", "text": "— А я думал, ты приглашаешь на ужин."},
  {"label": "Надавить", "text": "Он шагнул ближе. — Отвечай прямо сейчас."},
  {"label": "Осмотреться", "text": "Промолчав, он медленно обвёл взглядом углы комнаты."}
]
```"#;
        let items = parse_reply_suggestions_json(fenced).unwrap();
        assert_eq!(items.len(), 3);
        assert_eq!(items[0].label, "Отшутиться");
        assert!(items[2].text.contains("Промолчав"));

        let wrapped = r#"<think>думаю</think>{"suggestions": [{"label": "Тон", "text": "Привет!"}]}"#;
        let items2 = parse_reply_suggestions_json(wrapped).unwrap();
        assert_eq!(items2.len(), 1);
        assert_eq!(items2[0].text, "Привет!");
    }

    #[test]
    fn suggestions_context_excludes_secrets_radar_and_gm_rules() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "Лиам".to_string();
        settings.prompts.persona.description = "Наблюдательный капитан".to_string();
        settings.prompts.gm_global_system_prompt = "СЕКРЕТНЫЙ_ГЛОБАЛ".to_string();

        let active_npc = CodexEntry {
            id: "npc1".to_string(),
            chat_id: "c1".to_string(),
            entry_type: "npc".to_string(),
            name: "Элион".to_string(),
            aliases: vec![],
            static_traits: json!({"role": "Телохранитель"}),
            dynamic_state: json!({
                "relationshipTone": "friendly",
                "status": "стоит у двери"
            }),
            secret_notes: "ТАЙНА_УБИЙЦЫ_НЕ_ПОКАЗЫВАТЬ".to_string(),
            avatar_path: None,
            is_active_in_scene: true,
            always_include: false,
            updated_by_ai: false,
            created_at: String::new(),
            updated_at: String::new(),
        };

        let offscreen_npc = CodexEntry {
            id: "npc2".to_string(),
            chat_id: "c1".to_string(),
            entry_type: "npc".to_string(),
            name: "Тайный Лорд".to_string(),
            aliases: vec![],
            static_traits: json!({"role": "Злодей"}),
            dynamic_state: json!({"currentGoal": "Убить всех"}),
            secret_notes: "ЗАКАДРОВЫЙ_СПОЙЛЕР".to_string(),
            avatar_path: None,
            is_active_in_scene: false,
            always_include: false,
            updated_by_ai: false,
            created_at: String::new(),
            updated_at: String::new(),
        };

        let history = vec![
            Message {
                id: "m1".to_string(),
                chat_id: "c1".to_string(),
                role: "assistant".to_string(),
                swipes: vec![
                    "Элион кивнул.\n\n<gm_secrets>\nОн хочет отравить вино!\n</gm_secrets>"
                        .to_string(),
                ],
                active_swipe: 0,
                model: None,
                token_count: None,
                scene_id: None,
                context_flag: "normal".to_string(),
                ooc_ttl: None,
                gm_hidden_notes: Some("СКРЫТАЯ_ЗАМЕТКА".to_string()),
                author_draft: None,
                turn_mode: None,
                created_at: String::new(),
                updated_at: String::new(),
            },
            Message {
                id: "m2".to_string(),
                chat_id: "c1".to_string(),
                role: "user".to_string(),
                swipes: vec!["Сделай сцену мрачнее".to_string()],
                active_swipe: 0,
                model: None,
                token_count: None,
                scene_id: None,
                context_flag: "ooc".to_string(),
                ooc_ttl: Some(2),
                gm_hidden_notes: None,
                author_draft: None,
                turn_mode: None,
                created_at: String::new(),
                updated_at: String::new(),
            },
        ];

        let msgs = build_suggestions_messages(
            &settings,
            "gm",
            "Порт",
            None,
            &WorldState {
                current_location_name: "Таверна".to_string(),
                time_of_day: "Ночь".to_string(),
                ..WorldState::default()
            },
            &[active_npc, offscreen_npc],
            &history,
            Some("Спросить про корабль"),
        );

        let full: String = msgs
            .iter()
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n");

        assert!(full.contains("Лиам"));
        assert!(full.contains("Элион"));
        assert!(full.contains("Таверна"));
        assert!(full.contains("Спросить про корабль"));
        assert!(!full.contains("ТАЙНА_УБИЙЦЫ_НЕ_ПОКАЗЫВАТЬ"));
        assert!(!full.contains("ЗАКАДРОВЫЙ_СПОЙЛЕР"));
        assert!(!full.contains("Тайный Лорд"));
        assert!(!full.contains("отравить вино"));
        assert!(!full.contains("СКРЫТАЯ_ЗАМЕТКА"));
        assert!(!full.contains("СЕКРЕТНЫЙ_ГЛОБАЛ"));
        assert!(!full.contains("Сделай сцену мрачнее"));
    }

    #[test]
    fn suggestions_route_follows_suggestions_settings_not_archivist() {
        let mut settings = SettingsSnapshot::default();
        settings.connections.profiles[0].api_key = "primary-key".to_string();
        settings.connections.profiles[0].model_id = "main-model".to_string();
        settings.connections.profiles.push(crate::llm::prompt_builder::ApiProfileConfig {
            id: "fast-arch".to_string(),
            name: "Fast".to_string(),
            base_url: "https://openrouter.ai/api/v1".to_string(),
            api_key: "arch-key".to_string(),
            model_id: "arch-fast-model".to_string(),
            cached_models: vec![],
        });
        // Even if Archivist points elsewhere, suggestions with profile_id=None use primary chat profile
        settings.archivist.profile_id = Some("fast-arch".to_string());

        let default_candidates = resolve_suggestions_candidates(&settings);
        assert_eq!(default_candidates.len(), 1);
        assert_eq!(default_candidates[0].2, "main-model");

        // When suggestions has its own profile and model override, use them strictly
        settings.suggestions.profile_id = Some("fast-arch".to_string());
        settings.suggestions.model_override = Some("custom-fast-model".to_string());
        let custom_candidates = resolve_suggestions_candidates(&settings);
        assert_eq!(custom_candidates.len(), 1);
        assert_eq!(custom_candidates[0].2, "custom-fast-model");
        assert_eq!(custom_candidates[0].1, "arch-key");

        // Missing API key on HTTPS suggestions profile returns no accessible candidates
        settings.connections.profiles[1].api_key.clear();
        assert!(resolve_suggestions_candidates(&settings).is_empty());
    }

    #[test]
    fn custom_suggestions_prompt_keeps_json_format_guard() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "Лиам".to_string();
        settings.suggestions.custom_prompt =
            Some("Пиши от имени {{user}} максимально кратко и резко.".to_string());

        let msgs = build_suggestions_messages(
            &settings,
            "standard",
            "Нора",
            None,
            &WorldState::default(),
            &[],
            &[],
            None,
        );

        assert!(msgs[0]
            .content
            .contains("Пиши от имени Лиам максимально кратко и резко."));
        assert!(msgs[0].content.contains("Верни СТРОГО валидный JSON-массив"));
        assert!(!msgs[0].content.contains("тихо хмыкаю"));
    }

    #[test]
    fn preserves_full_last_message_and_uses_tail_for_older_messages() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "Лиам".to_string();

        let older_prefix = "НАЧАЛО_СТАРОГО_".repeat(160);
        let older_suffix = "ФИНАЛ_СТАРОГО_СООБЩЕНИЯ";
        let older_text = format!("{older_prefix}{older_suffix}");

        let last_prefix = "Шутка в начале длинного поста Мастера. ";
        let last_body = "Описание таверны и разговоров вокруг. ".repeat(70);
        let last_question = "Капитан смотрит прямо на {{user}}: — Так ты идёшь с нами или остаёшься?";
        let last_text = format!("{last_prefix}{last_body}{last_question}");

        let history = vec![
            Message {
                id: "m1".to_string(),
                chat_id: "c1".to_string(),
                role: "user".to_string(),
                swipes: vec![older_text],
                active_swipe: 0,
                model: None,
                token_count: None,
                scene_id: None,
                context_flag: "normal".to_string(),
                ooc_ttl: None,
                gm_hidden_notes: None,
                author_draft: None,
                turn_mode: None,
                created_at: String::new(),
                updated_at: String::new(),
            },
            Message {
                id: "m2".to_string(),
                chat_id: "c1".to_string(),
                role: "assistant".to_string(),
                swipes: vec![last_text],
                active_swipe: 0,
                model: None,
                token_count: None,
                scene_id: None,
                context_flag: "normal".to_string(),
                ooc_ttl: None,
                gm_hidden_notes: None,
                author_draft: None,
                turn_mode: None,
                created_at: String::new(),
                updated_at: String::new(),
            },
        ];

        let msgs = build_suggestions_messages(
            &settings,
            "gm",
            "Порт",
            None,
            &WorldState::default(),
            &[],
            &history,
            None,
        );

        assert!(msgs[0].content.contains("ГЛАВНЫЙ АКТУАЛЬНЫЙ МОМЕНТ"));
        assert!(msgs[0].content.contains("тихо хмыкаю"));
        assert!(msgs[0].content.contains("от лица персонажа игрока (Лиам)"));

        // Older message keeps tail (not start)
        assert!(!msgs[1].content.contains(&older_prefix));
        assert!(msgs[1].content.contains(older_suffix));

        // Very last message is NEVER truncated
        assert!(msgs[1].content.contains(last_prefix));
        assert!(msgs[1]
            .content
            .contains("Капитан смотрит прямо на Лиам: — Так ты идёшь с нами или остаёшься?"));
    }
}
