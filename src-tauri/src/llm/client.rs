use std::time::Duration;

use chrono::Utc;
use futures_util::StreamExt;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::ipc::Channel;
use tauri::State;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use crate::commands::chats::{
    fetch_chat_messages_internal, fetch_message_by_id, row_to_character,
};
use crate::commands::codex::{fetch_codex_entries_internal, parse_world_state_str};
use crate::commands::gm::{fetch_scenes_internal, parse_gm_config_str, resolve_active_scene_id};
use crate::commands::settings::read_settings_from_dir;
use crate::commands::story::{fetch_story_span_by_id, parse_story_config_str};
use crate::error::AppError;
use crate::llm::gm_secrets::GmSecretsStreamFilter;
use crate::llm::prompt_builder::{
    append_continue_scene_remark, build_completion_messages, build_completions_request,
    build_gm_prompt, build_story_prompt, build_story_prompt_with_infill, estimate_tokens,
    SettingsSnapshot, StoryInfillContext,
};
use crate::llm::think_filter::ThinkTagStreamFilter;
use crate::models::{
    Character, CodexEntry, GmConfig, Message, ModelCapabilities, Scene, StoryAiSpan, StoryConfig,
    StoryTurnMode, WorldState,
};
use crate::state::AppState;

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "mode", rename_all = "camelCase")]
pub enum GenerateMode {
    NewReply,
    ContinueScene,
    StoryTurn {
        #[serde(rename = "turnMode", default)]
        turn_mode: Option<String>,
        #[serde(default)]
        draft: Option<String>,
        #[serde(rename = "beatMessageId", default)]
        beat_message_id: Option<String>,
    },
    Regenerate {
        #[serde(rename = "messageId")]
        message_id: String,
    },
    Continue {
        #[serde(rename = "messageId")]
        message_id: String,
    },
}

fn should_append_continue_remark(mode: &GenerateMode, history: &[Message]) -> bool {
    match mode {
        GenerateMode::ContinueScene => true,
        GenerateMode::Regenerate { .. } => {
            let last_active = history.iter().rev().find(|m| {
                if m.context_flag == "muted" {
                    return false;
                }
                m.swipes
                    .get(m.active_swipe)
                    .or_else(|| m.swipes.first())
                    .map(|s| !s.trim().is_empty())
                    .unwrap_or(false)
            });
            matches!(last_active, Some(m) if m.role == "assistant")
        }
        GenerateMode::NewReply | GenerateMode::StoryTurn { .. } | GenerateMode::Continue { .. } => {
            false
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "event", content = "data", rename_all = "camelCase")]
pub enum StreamEvent {
    Started {
        #[serde(rename = "chatId")]
        chat_id: String,
        #[serde(rename = "requestId")]
        request_id: String,
        #[serde(rename = "messageId")]
        message_id: String,
        #[serde(rename = "swipeIndex")]
        swipe_index: usize,
        model: Option<String>,
        #[serde(rename = "prefixContent")]
        prefix_content: String,
    },
    Delta {
        #[serde(rename = "chatId")]
        chat_id: String,
        #[serde(rename = "requestId")]
        request_id: String,
        #[serde(rename = "messageId")]
        message_id: String,
        chunk: String,
        #[serde(rename = "reasoningChunk")]
        reasoning_chunk: Option<String>,
    },
    #[serde(rename = "gmSecretActive")]
    GmSecretActive {
        #[serde(rename = "chatId")]
        chat_id: String,
        #[serde(rename = "requestId")]
        request_id: String,
        #[serde(rename = "messageId")]
        message_id: String,
        active: bool,
    },
    Finished {
        #[serde(rename = "chatId")]
        chat_id: String,
        #[serde(rename = "requestId")]
        request_id: String,
        #[serde(rename = "messageId")]
        message_id: String,
        #[serde(rename = "fullContent")]
        full_content: String,
        #[serde(rename = "tokenCount")]
        token_count: Option<i64>,
    },
    Cancelled {
        #[serde(rename = "chatId")]
        chat_id: String,
        #[serde(rename = "requestId")]
        request_id: String,
        #[serde(rename = "messageId")]
        message_id: String,
        #[serde(rename = "partialContent")]
        partial_content: String,
    },
    Error {
        #[serde(rename = "chatId")]
        chat_id: String,
        #[serde(rename = "requestId")]
        request_id: String,
        #[serde(rename = "messageId")]
        message_id: Option<String>,
        message: String,
    },
}

#[derive(Debug, Deserialize)]
struct SseChunk {
    choices: Option<Vec<SseChoice>>,
    usage: Option<UsageInfo>,
}

#[derive(Debug, Deserialize)]
struct SseChoice {
    delta: Option<SseDelta>,
    message: Option<SseMessage>,
}

#[derive(Debug, Deserialize)]
struct SseDelta {
    content: Option<String>,
    reasoning_content: Option<String>,
    reasoning: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SseMessage {
    content: Option<String>,
    reasoning_content: Option<String>,
    reasoning: Option<String>,
}

#[derive(Debug, Deserialize)]
struct UsageInfo {
    completion_tokens: Option<i64>,
}

struct StreamGuard<'a> {
    state: &'a AppState,
    chat_id: String,
}

impl Drop for StreamGuard<'_> {
    fn drop(&mut self) {
        if let Ok(mut map) = self.state.active_streams.lock() {
            map.remove(&self.chat_id);
        }
    }
}

fn parse_model_entry(entry: &serde_json::Value) -> Option<ModelCapabilities> {
    let obj = entry.as_object()?;
    let id = obj.get("id")?.as_str()?.trim().to_string();
    if id.is_empty() {
        return None;
    }

    let name = obj
        .get("name")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    let context_length = obj
        .get("context_length")
        .or_else(|| obj.get("max_context_length"))
        .and_then(|v| v.as_u64())
        .and_then(|n| usize::try_from(n).ok());

    let max_completion_tokens = obj
        .get("top_provider")
        .and_then(|tp| tp.get("max_completion_tokens"))
        .or_else(|| obj.get("max_completion_tokens"))
        .and_then(|v| v.as_u64())
        .and_then(|n| u32::try_from(n).ok());

    let supported_parameters = obj
        .get("supported_parameters")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|item| item.as_str().map(|s| s.to_string()))
                .collect::<Vec<String>>()
        });

    Some(ModelCapabilities {
        id,
        name,
        context_length,
        max_completion_tokens,
        supported_parameters,
    })
}

fn parse_models_response(body_text: &str) -> Vec<ModelCapabilities> {
    let Ok(val) = serde_json::from_str::<serde_json::Value>(body_text) else {
        return Vec::new();
    };

    if let Some(arr) = val.get("data").and_then(|v| v.as_array()) {
        return arr.iter().filter_map(parse_model_entry).collect();
    }
    if let Some(arr) = val.as_array() {
        return arr.iter().filter_map(parse_model_entry).collect();
    }

    Vec::new()
}

fn is_loopback_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    lower.contains("://localhost")
        || lower.contains("://127.0.0.1")
        || lower.contains("://[::1]")
}

fn format_reqwest_error(err: &reqwest::Error, url: &str) -> String {
    if err.is_timeout() {
        return format!(
            "Таймаут соединения с {url}. Проверьте интернет/Wi-Fi и доступность сервера."
        );
    }

    if err.is_connect() {
        #[cfg(target_os = "android")]
        if is_loopback_url(url) {
            return "Не удалось подключиться к localhost на смартфоне. Для доступа к Ollama / LM Studio на ПК укажите локальный IP компьютера в Wi-Fi (например, http://192.168.1.10:11434/v1) или пробросьте порт через adb reverse.".to_string();
        }
        return format!(
            "Не удалось подключиться к серверу ({url}). Проверьте адрес, доступность сервера и сеть."
        );
    }

    let _ = is_loopback_url;
    format!("Ошибка сети при обращении к API: {err}")
}

#[tauri::command]
pub async fn test_connection(
    state: State<'_, AppState>,
    base_url: String,
    api_key: String,
) -> Result<Vec<ModelCapabilities>, AppError> {
    let trimmed_url = base_url.trim().trim_end_matches('/').to_string();
    if trimmed_url.is_empty() {
        return Err(AppError::Validation("Укажите Base URL".to_string()));
    }

    let endpoint = format!("{trimmed_url}/models");
    let mut req = state
        .http_client
        .get(&endpoint)
        .timeout(Duration::from_secs(10));

    let trimmed_key = api_key.trim();
    if !trimmed_key.is_empty() {
        req = req.bearer_auth(trimmed_key);
    }

    let response = req
        .send()
        .await
        .map_err(|err| AppError::Network(format_reqwest_error(&err, &trimmed_url)))?;
    let status = response.status();
    if !status.is_success() {
        let body = response.text().await.unwrap_or_default();
        let detail = body.chars().take(240).collect::<String>();
        return Err(AppError::Validation(if detail.is_empty() {
            format!("Сервер вернул HTTP {status}")
        } else {
            format!("HTTP {status}: {detail}")
        }));
    }

    let body_text = response.text().await?;
    let models = parse_models_response(&body_text);

    if let Ok(mut cache) = state.model_capabilities.lock() {
        cache.insert(trimmed_url, models.clone());
    }

    Ok(models)
}

#[tauri::command]
pub fn cancel_generation(state: State<'_, AppState>, chat_id: String) -> Result<(), AppError> {
    let streams = state.lock_streams()?;
    if let Some(token) = streams.get(&chat_id) {
        token.cancel();
    }
    Ok(())
}

#[tauri::command]
pub async fn generate_reply(
    state: State<'_, AppState>,
    chat_id: String,
    mode: GenerateMode,
    on_event: Channel<StreamEvent>,
) -> Result<Message, AppError> {
    let request_id = Uuid::new_v4().to_string();

    // 1. Register cancellation token for this chat
    let cancel_token = CancellationToken::new();
    {
        let mut streams = state.lock_streams()?;
        if streams.contains_key(&chat_id) {
            return Err(AppError::Validation(
                "Генерация для этого чата уже выполняется".to_string(),
            ));
        }
        streams.insert(chat_id.clone(), cancel_token.clone());
    }
    let _guard = StreamGuard {
        state: &state,
        chat_id: chat_id.clone(),
    };

    // Handle Story Manual Insertion immediately without requiring LLM connection settings
    if let GenerateMode::StoryTurn {
        ref turn_mode,
        ref draft,
        ..
    } = mode
    {
        if StoryTurnMode::from_opt(turn_mode.as_deref()) == StoryTurnMode::Manual {
            let text = draft
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .ok_or_else(|| {
                    AppError::Validation("Текст фрагмента для ручной вставки пуст".to_string())
                })?
                .to_string();

            let saved = {
                let mut conn = state.lock_db()?;
                let active_scene_id = resolve_active_scene_id(&conn, &chat_id)?;
                let now = Utc::now().to_rfc3339();
                let msg_id = Uuid::new_v4().to_string();
                let swipes = vec![text.clone()];
                let swipes_json = serde_json::to_string(&swipes)?;
                let est_tokens = i64::try_from(estimate_tokens(&text)).ok();

                let tx = conn.transaction()?;
                tx.execute(
                    "
                    INSERT INTO messages (
                        id, chat_id, role, swipes_json, active_swipe, model, token_count,
                        scene_id, context_flag, ooc_ttl, author_draft, turn_mode, created_at, updated_at
                    ) VALUES (?1, ?2, 'assistant', ?3, 0, NULL, ?4, ?5, 'normal', NULL, NULL, 'manual', ?6, ?6)
                    ",
                    params![msg_id, chat_id, swipes_json, est_tokens, active_scene_id, now],
                )?;
                tx.execute(
                    "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
                    params![now, chat_id],
                )?;
                tx.commit()?;

                Message {
                    id: msg_id,
                    chat_id: chat_id.clone(),
                    role: "assistant".to_string(),
                    swipes,
                    active_swipe: 0,
                    model: None,
                    token_count: est_tokens,
                    scene_id: active_scene_id,
                    context_flag: "normal".to_string(),
                    ooc_ttl: None,
                    gm_hidden_notes: None,
                    author_draft: None,
                    turn_mode: Some(StoryTurnMode::Manual.as_str().to_string()),
                    created_at: now.clone(),
                    updated_at: now,
                }
            };

            let _ = on_event.send(StreamEvent::Started {
                chat_id: chat_id.clone(),
                request_id: request_id.clone(),
                message_id: saved.id.clone(),
                swipe_index: 0,
                model: None,
                prefix_content: String::new(),
            });
            let _ = on_event.send(StreamEvent::Finished {
                chat_id: chat_id.clone(),
                request_id: request_id.clone(),
                message_id: saved.id.clone(),
                full_content: text,
                token_count: saved.token_count,
            });
            return Ok(saved);
        }
    }

    // 2. Load settings snapshot
    let settings_val = read_settings_from_dir(&state.app_data_dir)?;
    let mut settings = SettingsSnapshot::from_json_value(settings_val);
    let profile = settings.active_profile();

    let base_url = profile.base_url.trim().trim_end_matches('/').to_string();
    if base_url.is_empty() {
        let msg = "Не указан Base URL активного профиля API".to_string();
        let _ = on_event.send(StreamEvent::Error {
            chat_id: chat_id.clone(),
            request_id: request_id.clone(),
            message_id: None,
            message: msg.clone(),
        });
        return Err(AppError::Validation(msg));
    }

    let model_id = profile.model_id.trim().to_string();
    if model_id.is_empty() {
        let msg = "Не указан Model ID в настройках подключения".to_string();
        let _ = on_event.send(StreamEvent::Error {
            chat_id: chat_id.clone(),
            request_id: request_id.clone(),
            message_id: None,
            message: msg.clone(),
        });
        return Err(AppError::Validation(msg));
    }

    // 3. Load chat, optional character, GM/Story metadata/scenes, and messages; prepare DB row
    let (
        chat_mode,
        chat_title,
        gm_config,
        story_config,
        world_state,
        gm_scratchpad,
        scenes,
        codex_entries,
        character,
        history_for_prompt,
        story_active_scene_id,
        story_turn_mode,
        story_author_draft,
        target_msg_id,
        target_swipe_idx,
        prefix_text,
        backup_swipes,
    ) = {
        let mut conn = state.lock_db()?;

        let chat_row: Option<(
            Option<String>,
            String,
            String,
            String,
            String,
            String,
            String,
        )> = conn
            .query_row(
                "
                SELECT character_id, title, mode, gm_config_json, story_config_json,
                       world_state_json, gm_scratchpad
                FROM chats
                WHERE id = ?1
                ",
                params![chat_id],
                |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                        row.get(5)?,
                        row.get(6)?,
                    ))
                },
            )
            .optional()?;

        let (
            character_id,
            chat_title,
            chat_mode,
            gm_config_raw,
            story_config_raw,
            world_state_raw,
            gm_scratchpad,
        ) = chat_row.ok_or_else(|| AppError::NotFound(format!("Чат {chat_id} не найден")))?;

        crate::commands::personas::apply_chat_persona_to_settings(&conn, &chat_id, &mut settings)?;

        let gm_config: Option<GmConfig> = if chat_mode == "gm" {
            parse_gm_config_str(&gm_config_raw)
        } else {
            None
        };

        let story_config: Option<StoryConfig> = if chat_mode == "story" {
            parse_story_config_str(&story_config_raw)
        } else {
            None
        };

        let world_state: WorldState = if chat_mode == "gm" || chat_mode == "story" {
            parse_world_state_str(&world_state_raw).unwrap_or_default()
        } else {
            WorldState::default()
        };

        let scenes: Vec<Scene> = if chat_mode == "gm" || chat_mode == "story" {
            fetch_scenes_internal(&conn, &chat_id)?
        } else {
            Vec::new()
        };

        let codex_entries: Vec<CodexEntry> = if chat_mode == "gm" || chat_mode == "story" {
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

        let all_messages = fetch_chat_messages_internal(&conn, &chat_id)?;
        let active_scene_id = if chat_mode == "gm" || chat_mode == "story" {
            resolve_active_scene_id(&conn, &chat_id)?
        } else {
            None
        };
        let now = Utc::now().to_rfc3339();

        let (
            history_for_prompt,
            story_active_scene_id,
            story_turn_mode,
            story_author_draft,
            target_msg_id,
            target_swipe_idx,
            prefix_text,
            backup_swipes,
        ) = match &mode {
            GenerateMode::StoryTurn {
                turn_mode,
                draft,
                beat_message_id,
            } => {
                let resolved_turn = StoryTurnMode::from_opt(turn_mode.as_deref());
                let draft_from_beat = beat_message_id.as_deref().and_then(|bid| {
                    all_messages
                        .iter()
                        .find(|m| m.id == bid)
                        .and_then(|m| m.swipes.get(m.active_swipe).or_else(|| m.swipes.first()))
                        .map(|s| s.trim())
                        .filter(|s| !s.is_empty())
                        .map(|s| s.to_string())
                });
                let cleaned_draft = if resolved_turn == StoryTurnMode::Continue {
                    None
                } else {
                    draft_from_beat.or_else(|| {
                        draft
                            .as_deref()
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                            .map(|s| s.to_string())
                    })
                };
                if resolved_turn == StoryTurnMode::Polish && cleaned_draft.is_none() {
                    return Err(AppError::Validation(
                        "Для режима шлифовки требуется набросок соавтора".to_string(),
                    ));
                }

                // When the Beat is already stored as an independent `user` message (`beat_message_id`),
                // do not duplicate it into `author_draft` on the `assistant` response so their lifecycles
                // remain strictly decoupled.
                let stored_author_draft = if beat_message_id.is_some() {
                    None
                } else {
                    cleaned_draft.clone()
                };

                let new_msg_id = Uuid::new_v4().to_string();
                let swipes = vec![String::new()];
                let swipes_json = serde_json::to_string(&swipes)?;
                let turn_mode_str = resolved_turn.as_str().to_string();

                let tx = conn.transaction()?;
                tx.execute(
                    "
                    INSERT INTO messages (
                        id, chat_id, role, swipes_json, active_swipe, model, token_count,
                        scene_id, context_flag, ooc_ttl, author_draft, turn_mode, created_at, updated_at
                    ) VALUES (?1, ?2, 'assistant', ?3, 0, ?4, NULL, ?5, 'normal', NULL, ?6, ?7, ?8, ?8)
                    ",
                    params![
                        new_msg_id,
                        chat_id,
                        swipes_json,
                        model_id,
                        active_scene_id,
                        stored_author_draft,
                        turn_mode_str,
                        now
                    ],
                )?;
                tx.execute(
                    "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
                    params![now, chat_id],
                )?;
                tx.commit()?;

                (
                    all_messages,
                    active_scene_id,
                    resolved_turn,
                    cleaned_draft,
                    new_msg_id,
                    0usize,
                    String::new(),
                    None,
                )
            }
            GenerateMode::NewReply | GenerateMode::ContinueScene => {
                let is_story = chat_mode == "story";
                // If a Story chapter ends with an unanswered Beat (`role == "user"`),
                // e.g. after a failed generation or deleted LLM reply, weave that Beat automatically.
                let trailing_story_beat = if is_story {
                    all_messages
                        .iter()
                        .rev()
                        .find(|m| {
                            m.context_flag != "muted"
                                && (active_scene_id.is_none() || m.scene_id == active_scene_id)
                        })
                        .filter(|m| m.role == "user")
                        .and_then(|m| m.swipes.get(m.active_swipe).or_else(|| m.swipes.first()))
                        .map(|s| s.trim())
                        .filter(|s| !s.is_empty())
                        .map(|s| s.to_string())
                } else {
                    None
                };
                let resolved_turn = if trailing_story_beat.is_some() {
                    StoryTurnMode::Weave
                } else {
                    StoryTurnMode::Continue
                };
                let turn_mode_col: Option<&str> = if is_story {
                    Some(resolved_turn.as_str())
                } else {
                    None
                };
                let new_msg_id = Uuid::new_v4().to_string();
                let swipes = vec![String::new()];
                let swipes_json = serde_json::to_string(&swipes)?;

                let tx = conn.transaction()?;
                tx.execute(
                    "
                    INSERT INTO messages (
                        id, chat_id, role, swipes_json, active_swipe, model, token_count,
                        scene_id, context_flag, ooc_ttl, author_draft, turn_mode, created_at, updated_at
                    ) VALUES (?1, ?2, 'assistant', ?3, 0, ?4, NULL, ?5, 'normal', NULL, NULL, ?6, ?7, ?7)
                    ",
                    params![
                        new_msg_id,
                        chat_id,
                        swipes_json,
                        model_id,
                        active_scene_id,
                        turn_mode_col,
                        now
                    ],
                )?;
                tx.execute(
                    "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
                    params![now, chat_id],
                )?;
                tx.commit()?;

                (
                    all_messages,
                    active_scene_id,
                    resolved_turn,
                    trailing_story_beat,
                    new_msg_id,
                    0usize,
                    String::new(),
                    None,
                )
            }
            GenerateMode::Regenerate { message_id } => {
                let mut existing = fetch_message_by_id(&conn, message_id)?;
                if existing.chat_id != chat_id {
                    return Err(AppError::Validation(
                        "Сообщение не принадлежит выбранному чату".to_string(),
                    ));
                }
                if existing.role != "assistant" {
                    return Err(AppError::Validation(
                        "Регенерировать можно только сообщения ассистента".to_string(),
                    ));
                }

                let prev_swipes = existing.swipes.clone();
                let prev_active = existing.active_swipe;

                let pos = all_messages
                    .iter()
                    .position(|m| m.id == *message_id)
                    .unwrap_or(all_messages.len());
                let history = all_messages[..pos].to_vec();

                let preceding_beat_draft = if chat_mode == "story" {
                    history
                        .last()
                        .filter(|m| m.role == "user" && m.scene_id == existing.scene_id)
                        .and_then(|m| m.swipes.get(m.active_swipe).or_else(|| m.swipes.first()))
                        .map(|s| s.trim())
                        .filter(|s| !s.is_empty())
                        .map(|s| s.to_string())
                } else {
                    None
                };
                let stored_draft = preceding_beat_draft.or_else(|| {
                    existing
                        .author_draft
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .map(|s| s.to_string())
                });
                let regen_turn_mode = match existing.turn_mode.as_deref() {
                    Some("polish") if stored_draft.is_some() => StoryTurnMode::Polish,
                    Some("continue") => StoryTurnMode::Continue,
                    _ if stored_draft.is_some() => StoryTurnMode::Weave,
                    _ => StoryTurnMode::Continue,
                };
                let regen_draft = if regen_turn_mode == StoryTurnMode::Continue {
                    None
                } else {
                    stored_draft
                };
                let regen_scene_id = existing.scene_id.clone().or(active_scene_id);

                existing.swipes.push(String::new());
                let new_swipe_idx = existing.swipes.len() - 1;
                let swipes_json = serde_json::to_string(&existing.swipes)?;
                let idx_i64 = i64::try_from(new_swipe_idx).unwrap_or(0);

                conn.execute(
                    "UPDATE messages SET swipes_json = ?1, active_swipe = ?2, model = ?3, updated_at = ?4 WHERE id = ?5",
                    params![swipes_json, idx_i64, model_id, now, message_id],
                )?;

                (
                    history,
                    regen_scene_id,
                    regen_turn_mode,
                    regen_draft,
                    message_id.clone(),
                    new_swipe_idx,
                    String::new(),
                    Some((prev_swipes, prev_active)),
                )
            }
            GenerateMode::Continue { message_id } => {
                let existing = fetch_message_by_id(&conn, message_id)?;
                if existing.chat_id != chat_id {
                    return Err(AppError::Validation(
                        "Сообщение не принадлежит выбранному чату".to_string(),
                    ));
                }

                let pos = all_messages
                    .iter()
                    .position(|m| m.id == *message_id)
                    .map(|idx| idx + 1)
                    .unwrap_or(all_messages.len());
                let history = all_messages[..pos].to_vec();

                let prefix = existing
                    .swipes
                    .get(existing.active_swipe)
                    .cloned()
                    .unwrap_or_default();
                let cont_scene_id = existing.scene_id.clone().or(active_scene_id);

                (
                    history,
                    cont_scene_id,
                    StoryTurnMode::Continue,
                    None,
                    message_id.clone(),
                    existing.active_swipe,
                    prefix,
                    None,
                )
            }
        };

        (
            chat_mode,
            chat_title,
            gm_config,
            story_config,
            world_state,
            gm_scratchpad,
            scenes,
            codex_entries,
            character,
            history_for_prompt,
            story_active_scene_id,
            story_turn_mode,
            story_author_draft,
            target_msg_id,
            target_swipe_idx,
            prefix_text,
            backup_swipes,
        )
    };

    let _ = on_event.send(StreamEvent::Started {
        chat_id: chat_id.clone(),
        request_id: request_id.clone(),
        message_id: target_msg_id.clone(),
        swipe_index: target_swipe_idx,
        model: Some(model_id.clone()),
        prefix_content: prefix_text.clone(),
    });

    // 4. Build prompt messages and dynamic sampler payload
    let mut prompt_messages = if chat_mode == "story" {
        let scfg = story_config.unwrap_or_default();
        build_story_prompt(
            &settings,
            &chat_title,
            &scfg,
            &world_state,
            &scenes,
            &codex_entries,
            &history_for_prompt,
            story_active_scene_id.as_deref(),
            story_turn_mode,
            story_author_draft.as_deref(),
        )
        .llm_messages
    } else if chat_mode == "gm" {
        let cfg = gm_config.unwrap_or_default();
        build_gm_prompt(
            &settings,
            &chat_title,
            &cfg,
            &world_state,
            &gm_scratchpad,
            &scenes,
            &codex_entries,
            &history_for_prompt,
        )
        .llm_messages
    } else {
        build_completion_messages(&settings, character.as_ref(), &history_for_prompt)
    };

    if chat_mode != "story" && should_append_continue_remark(&mode, &history_for_prompt) {
        let char_name = if chat_mode == "gm" {
            if chat_title.trim().is_empty() {
                "Мастер"
            } else {
                chat_title.trim()
            }
        } else {
            character
                .as_ref()
                .map(|c| c.name.as_str())
                .filter(|n| !n.trim().is_empty())
                .unwrap_or("Assistant")
        };
        append_continue_scene_remark(
            &mut prompt_messages,
            &settings,
            chat_mode == "gm",
            char_name,
        );
    }

    let supported_from_profile = profile
        .cached_models
        .iter()
        .find(|m| m.id == model_id)
        .and_then(|m| m.supported_parameters.clone());

    let supported_from_cache = if supported_from_profile.is_some() {
        None
    } else if let Ok(cache) = state.model_capabilities.lock() {
        cache
            .get(&base_url)
            .and_then(|list| list.iter().find(|m| m.id == model_id))
            .and_then(|m| m.supported_parameters.clone())
    } else {
        None
    };

    let supported_params = supported_from_profile.or(supported_from_cache);

    let endpoint = format!("{base_url}/chat/completions");
    let use_stream = settings.general.streaming;

    let payload = build_completions_request(
        model_id.clone(),
        prompt_messages,
        use_stream,
        &settings.generation,
        supported_params.as_deref(),
    );

    let mut req = state.http_client.post(&endpoint).json(&payload);
    if !use_stream {
        req = req.timeout(Duration::from_secs(600));
    }

    let trimmed_key = profile.api_key.trim();
    if !trimmed_key.is_empty() {
        req = req.bearer_auth(trimmed_key);
    }

    // 5. Execute request with cancellation support (timeout covers waiting for response headers;
    // active streams use an idle-chunk timeout so long chapters never cut off mid-generation)
    let send_result = tokio::select! {
        _ = cancel_token.cancelled() => {
            return handle_cancelled(
                &state,
                &chat_id,
                &request_id,
                &target_msg_id,
                target_swipe_idx,
                &prefix_text,
                "",
                &mode,
                backup_swipes,
                &on_event,
            );
        }
        res = tokio::time::timeout(Duration::from_secs(if use_stream { 180 } else { 600 }), req.send()) => res,
    };

    let response = match send_result {
        Ok(Ok(resp)) => resp,
        Ok(Err(err)) => {
            let err_msg = format_reqwest_error(&err, &base_url);
            rollback_if_empty(&state, &target_msg_id, &mode, backup_swipes);
            let _ = on_event.send(StreamEvent::Error {
                chat_id: chat_id.clone(),
                request_id: request_id.clone(),
                message_id: Some(target_msg_id.clone()),
                message: err_msg.clone(),
            });
            return Err(AppError::Validation(err_msg));
        }
        Err(_) => {
            let err_msg = format!(
                "Таймаут ожидания ответа от {base_url} (сервер не начал ответ за 180 сек)."
            );
            rollback_if_empty(&state, &target_msg_id, &mode, backup_swipes);
            let _ = on_event.send(StreamEvent::Error {
                chat_id: chat_id.clone(),
                request_id: request_id.clone(),
                message_id: Some(target_msg_id.clone()),
                message: err_msg.clone(),
            });
            return Err(AppError::Validation(err_msg));
        }
    };

    let status = response.status();
    if !status.is_success() {
        let body = response.text().await.unwrap_or_default();
        let detail = body.chars().take(320).collect::<String>();
        let err_msg = if detail.is_empty() {
            format!("API вернул ошибку HTTP {status}")
        } else {
            format!("HTTP {status}: {detail}")
        };
        rollback_if_empty(&state, &target_msg_id, &mode, backup_swipes);
        let _ = on_event.send(StreamEvent::Error {
            chat_id: chat_id.clone(),
            request_id: request_id.clone(),
            message_id: Some(target_msg_id.clone()),
            message: err_msg.clone(),
        });
        return Err(AppError::Validation(err_msg));
    }

    let mut generated = String::new();
    let mut usage_tokens: Option<i64> = None;
    let mut was_cancelled = false;
    let mut think_filter = ThinkTagStreamFilter::new();
    let mut secret_filter = if chat_mode == "gm" {
        Some(GmSecretsStreamFilter::new())
    } else {
        None
    };

    if use_stream {
        let mut byte_stream = response.bytes_stream();
        let mut raw_buffer: Vec<u8> = Vec::new();
        let mut sse_done = false;

        loop {
            let next_chunk = tokio::select! {
                _ = cancel_token.cancelled() => {
                    was_cancelled = true;
                    break;
                }
                item = tokio::time::timeout(Duration::from_secs(180), byte_stream.next()) => {
                    match item {
                        Ok(chunk) => chunk,
                        Err(_) => {
                            let err_msg = "Поток генерации прерван: сервер не присылал данные более 180 сек.".to_string();
                            rollback_if_empty(&state, &target_msg_id, &mode, backup_swipes);
                            let _ = on_event.send(StreamEvent::Error {
                                chat_id: chat_id.clone(),
                                request_id: request_id.clone(),
                                message_id: Some(target_msg_id.clone()),
                                message: err_msg.clone(),
                            });
                            return Err(AppError::Validation(err_msg));
                        }
                    }
                }
            };

            match next_chunk {
                Some(Ok(bytes)) => {
                    raw_buffer.extend_from_slice(&bytes);

                    while let Some(newline_pos) = raw_buffer.iter().position(|&b| b == b'\n') {
                        let line_bytes: Vec<u8> = raw_buffer.drain(..=newline_pos).collect();
                        let line = String::from_utf8_lossy(&line_bytes);
                        let trimmed = line.trim_end_matches(['\r', '\n']).trim();

                        if trimmed.is_empty() || trimmed.starts_with(':') {
                            continue;
                        }

                        if let Some(data_payload) = trimmed.strip_prefix("data:") {
                            let data = data_payload.trim();
                            if data == "[DONE]" {
                                sse_done = true;
                                break;
                            }

                            if let Ok(parsed) = serde_json::from_str::<SseChunk>(data) {
                                if let Some(u) = parsed.usage {
                                    if u.completion_tokens.is_some() {
                                        usage_tokens = u.completion_tokens;
                                    }
                                }
                                if let Some(choices) = parsed.choices {
                                    if let Some(first) = choices.into_iter().next() {
                                        if let Some(delta) = first.delta {
                                            let content_piece = delta.content.unwrap_or_default();
                                            let think_out = think_filter.push(&content_piece);
                                            let reasoning_piece = match (
                                                delta.reasoning_content.or(delta.reasoning),
                                                think_out.reasoning_chunk,
                                            ) {
                                                (Some(a), Some(b)) => Some(format!("{a}{b}")),
                                                (Some(a), None) => Some(a),
                                                (None, Some(b)) => Some(b),
                                                (None, None) => None,
                                            };

                                            let visible_piece = if let Some(ref mut flt) =
                                                secret_filter
                                            {
                                                if think_out.visible_chunk.is_empty() {
                                                    String::new()
                                                } else {
                                                    let out = flt.push(&think_out.visible_chunk);
                                                    if out.entered_secret_mode {
                                                        let _ = on_event.send(
                                                            StreamEvent::GmSecretActive {
                                                                chat_id: chat_id.clone(),
                                                                request_id: request_id.clone(),
                                                                message_id: target_msg_id.clone(),
                                                                active: true,
                                                            },
                                                        );
                                                    }
                                                    out.visible_chunk
                                                }
                                            } else {
                                                think_out.visible_chunk
                                            };

                                            if !visible_piece.is_empty() {
                                                generated.push_str(&visible_piece);
                                            }
                                            if !visible_piece.is_empty() || reasoning_piece.is_some()
                                            {
                                                let _ = on_event.send(StreamEvent::Delta {
                                                    chat_id: chat_id.clone(),
                                                    request_id: request_id.clone(),
                                                    message_id: target_msg_id.clone(),
                                                    chunk: visible_piece,
                                                    reasoning_chunk: reasoning_piece,
                                                });
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    if sse_done {
                        break;
                    }
                }
                Some(Err(err)) => {
                    let err_msg = format!("Ошибка чтения потока SSE: {err}");
                    if generated.is_empty() {
                        rollback_if_empty(&state, &target_msg_id, &mode, backup_swipes);
                    } else {
                        let _ = persist_generated_content(
                            &state,
                            &chat_id,
                            &target_msg_id,
                            target_swipe_idx,
                            &format!("{prefix_text}{generated}"),
                            None,
                            &model_id,
                            usage_tokens,
                        );
                    }
                    let _ = on_event.send(StreamEvent::Error {
                        chat_id: chat_id.clone(),
                        request_id: request_id.clone(),
                        message_id: Some(target_msg_id.clone()),
                        message: err_msg.clone(),
                    });
                    return Err(AppError::Validation(err_msg));
                }
                None => break,
            }
        }
    } else {
        let body_text = response.text().await?;
        if let Ok(parsed) = serde_json::from_str::<SseChunk>(&body_text) {
            if let Some(u) = parsed.usage {
                usage_tokens = u.completion_tokens;
            }
            if let Some(choices) = parsed.choices {
                if let Some(first) = choices.into_iter().next() {
                    if let Some(msg) = first.message {
                        let raw_reasoning = msg.reasoning_content.or(msg.reasoning);
                        if let Some(content) = msg.content {
                            let think_out = think_filter.push(&content);
                            let combined_reasoning =
                                match (raw_reasoning, think_out.reasoning_chunk) {
                                    (Some(a), Some(b)) => Some(format!("{a}{b}")),
                                    (Some(a), None) => Some(a),
                                    (None, Some(b)) => Some(b),
                                    (None, None) => None,
                                };
                            let visible_piece = if let Some(ref mut flt) = secret_filter {
                                let out = flt.push(&think_out.visible_chunk);
                                if out.entered_secret_mode {
                                    let _ = on_event.send(StreamEvent::GmSecretActive {
                                        chat_id: chat_id.clone(),
                                        request_id: request_id.clone(),
                                        message_id: target_msg_id.clone(),
                                        active: true,
                                    });
                                }
                                out.visible_chunk
                            } else {
                                think_out.visible_chunk
                            };
                            if !visible_piece.is_empty() || combined_reasoning.is_some() {
                                if !visible_piece.is_empty() {
                                    generated.push_str(&visible_piece);
                                }
                                let _ = on_event.send(StreamEvent::Delta {
                                    chat_id: chat_id.clone(),
                                    request_id: request_id.clone(),
                                    message_id: target_msg_id.clone(),
                                    chunk: visible_piece,
                                    reasoning_chunk: combined_reasoning,
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    if was_cancelled {
        return handle_cancelled(
            &state,
            &chat_id,
            &request_id,
            &target_msg_id,
            target_swipe_idx,
            &prefix_text,
            &generated,
            &mode,
            backup_swipes,
            &on_event,
        );
    }

    let think_tail = think_filter.finish();
    let extracted_hidden_notes = if let Some(mut flt) = secret_filter {
        if !think_tail.visible_tail.is_empty() {
            let out = flt.push(&think_tail.visible_tail);
            if out.entered_secret_mode {
                let _ = on_event.send(StreamEvent::GmSecretActive {
                    chat_id: chat_id.clone(),
                    request_id: request_id.clone(),
                    message_id: target_msg_id.clone(),
                    active: true,
                });
            }
            if !out.visible_chunk.is_empty() {
                generated.push_str(&out.visible_chunk);
                let _ = on_event.send(StreamEvent::Delta {
                    chat_id: chat_id.clone(),
                    request_id: request_id.clone(),
                    message_id: target_msg_id.clone(),
                    chunk: out.visible_chunk,
                    reasoning_chunk: None,
                });
            }
        }
        let tail = flt.finish();
        if !tail.visible_tail.is_empty() {
            generated.push_str(&tail.visible_tail);
            let _ = on_event.send(StreamEvent::Delta {
                chat_id: chat_id.clone(),
                request_id: request_id.clone(),
                message_id: target_msg_id.clone(),
                chunk: tail.visible_tail,
                reasoning_chunk: None,
            });
        }
        let trimmed_secret = tail.hidden_notes.trim().to_string();
        if trimmed_secret.is_empty() {
            None
        } else {
            Some(trimmed_secret)
        }
    } else {
        if !think_tail.visible_tail.is_empty() {
            generated.push_str(&think_tail.visible_tail);
            let _ = on_event.send(StreamEvent::Delta {
                chat_id: chat_id.clone(),
                request_id: request_id.clone(),
                message_id: target_msg_id.clone(),
                chunk: think_tail.visible_tail,
                reasoning_chunk: None,
            });
        }
        None
    };

    if generated.trim().is_empty() && prefix_text.is_empty() && extracted_hidden_notes.is_none() {
        let err_msg = "Модель вернула пустой ответ".to_string();
        rollback_if_empty(&state, &target_msg_id, &mode, backup_swipes);
        let _ = on_event.send(StreamEvent::Error {
            chat_id: chat_id.clone(),
            request_id: request_id.clone(),
            message_id: Some(target_msg_id.clone()),
            message: err_msg.clone(),
        });
        return Err(AppError::Validation(err_msg));
    }

    let full_content = if chat_mode == "gm" || chat_mode == "story" {
        format!("{prefix_text}{generated}").trim_end().to_string()
    } else {
        format!("{prefix_text}{generated}")
    };
    let estimated = i64::try_from(estimate_tokens(&full_content)).ok();
    let final_tokens = usage_tokens.or(estimated);

    let saved = persist_generated_content(
        &state,
        &chat_id,
        &target_msg_id,
        target_swipe_idx,
        &full_content,
        extracted_hidden_notes,
        &model_id,
        final_tokens,
    )?;

    if chat_mode == "gm" {
        if let Ok(conn) = state.lock_db() {
            let _ = conn.execute(
                "
                UPDATE messages
                SET ooc_ttl = ooc_ttl - 1
                WHERE chat_id = ?1
                  AND context_flag = 'ooc'
                  AND ooc_ttl IS NOT NULL
                  AND ooc_ttl > 0
                ",
                params![chat_id],
            );
        }
    }

    let _ = on_event.send(StreamEvent::Finished {
        chat_id: chat_id.clone(),
        request_id: request_id.clone(),
        message_id: saved.id.clone(),
        full_content,
        token_count: saved.token_count,
    });

    Ok(saved)
}

#[tauri::command]
pub async fn continue_scene_generation(
    state: State<'_, AppState>,
    chat_id: String,
    on_event: Channel<StreamEvent>,
) -> Result<Message, AppError> {
    generate_reply(state, chat_id, GenerateMode::ContinueScene, on_event).await
}

/// Crash-safe in-place Story span transformation / rewrite for the continuous document editor.
/// Streams tokens via `StreamEvent` (using `message_id = resolved_span_id`) and persists the new
/// swipe into `story_ai_spans` ONLY when non-empty prose is produced. Existing Beat & prior swipes
/// are never lost on LLM error, empty output, or cancellation.
#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn transform_story_span(
    state: State<'_, AppState>,
    chat_id: String,
    scene_id: String,
    span_id: Option<String>,
    turn_mode: String,
    beat_text: String,
    prefix_text: String,
    suffix_text: String,
    on_event: Channel<StreamEvent>,
) -> Result<StoryAiSpan, AppError> {
    let settings = SettingsSnapshot::from_json_value(read_settings_from_dir(&state.app_data_dir)?);

    let profile = settings.active_profile();

    let base_url = profile.base_url.trim().trim_end_matches('/').to_string();
    let model_id = profile.model_id.trim().to_string();
    if base_url.is_empty() || model_id.is_empty() {
        return Err(AppError::Validation(
            "Укажите Base URL и Model ID в настройках подключения".to_string(),
        ));
    }

    let resolved_turn = StoryTurnMode::from_opt(Some(&turn_mode));
    let trimmed_beat = beat_text.trim().to_string();
    if resolved_turn == StoryTurnMode::Polish && trimmed_beat.is_empty() {
        return Err(AppError::Validation(
            "Для режима шлифовки требуется выделенный текст или набросок".to_string(),
        ));
    }

    let request_id = Uuid::new_v4().to_string();
    let cancel_token = CancellationToken::new();
    {
        let mut streams = state.active_streams.lock().map_err(|_| {
            AppError::Validation("Не удалось получить доступ к активным потокам".to_string())
        })?;
        if let Some(prev) = streams.insert(chat_id.clone(), cancel_token.clone()) {
            prev.cancel();
        }
    }
    let _guard = StreamGuard {
        state: &state,
        chat_id: chat_id.clone(),
    };

    let (
        chat_title,
        story_config,
        world_state,
        scenes,
        codex_entries,
        resolved_span_id,
        existing_span,
    ) = {
        let conn = state.lock_db()?;
        let row: Option<(String, String, String, String)> = conn
            .query_row(
                "SELECT title, mode, story_config_json, world_state_json FROM chats WHERE id = ?1",
                params![chat_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()?;
        let (chat_title, chat_mode, story_config_raw, world_state_raw) =
            row.ok_or_else(|| AppError::NotFound(format!("История {chat_id} не найдена")))?;
        if chat_mode != "story" {
            return Err(AppError::Validation(
                "transform_story_span доступен только для режима Истории".to_string(),
            ));
        }

        let story_config = parse_story_config_str(&story_config_raw).unwrap_or_default();
        let world_state = parse_world_state_str(&world_state_raw).unwrap_or_default();
        let scenes = fetch_scenes_internal(&conn, &chat_id)?;
        let codex_entries = fetch_codex_entries_internal(&conn, &chat_id)?;

        let clean_span_id = span_id
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let existing_span = if let Some(ref sid) = clean_span_id {
            fetch_story_span_by_id(&conn, sid).ok()
        } else {
            None
        };
        let resolved_span_id = clean_span_id.unwrap_or_else(|| Uuid::new_v4().to_string());

        // Persist updated Beat text immediately if this span already exists so an LLM failure never loses edits
        if let Some(ref existing) = existing_span {
            let now = Utc::now().to_rfc3339();
            let _ = conn.execute(
                "UPDATE story_ai_spans SET beat_text = ?1, turn_mode = ?2, updated_at = ?3 WHERE id = ?4",
                params![trimmed_beat, resolved_turn.as_str(), now, existing.id],
            );
        }

        (
            chat_title,
            story_config,
            world_state,
            scenes,
            codex_entries,
            resolved_span_id,
            existing_span,
        )
    };

    let target_swipe_idx = existing_span
        .as_ref()
        .map(|s| s.swipes.len())
        .unwrap_or(0);

    let _ = on_event.send(StreamEvent::Started {
        chat_id: chat_id.clone(),
        request_id: request_id.clone(),
        message_id: resolved_span_id.clone(),
        swipe_index: target_swipe_idx,
        model: Some(model_id.clone()),
        prefix_content: String::new(),
    });

    let prompt_messages = build_story_prompt_with_infill(
        &settings,
        &chat_title,
        &story_config,
        &world_state,
        &scenes,
        &codex_entries,
        &[],
        Some(scene_id.as_str()),
        resolved_turn,
        if trimmed_beat.is_empty() {
            None
        } else {
            Some(trimmed_beat.as_str())
        },
        Some(StoryInfillContext {
            prefix_text: prefix_text.as_str(),
            suffix_text: suffix_text.as_str(),
        }),
    )
    .llm_messages;

    let supported_from_profile = profile
        .cached_models
        .iter()
        .find(|m| m.id == model_id)
        .and_then(|m| m.supported_parameters.clone());
    let supported_from_cache = if supported_from_profile.is_some() {
        None
    } else if let Ok(cache) = state.model_capabilities.lock() {
        cache
            .get(&base_url)
            .and_then(|list| list.iter().find(|m| m.id == model_id))
            .and_then(|m| m.supported_parameters.clone())
    } else {
        None
    };
    let supported_params = supported_from_profile.or(supported_from_cache);

    let endpoint = format!("{base_url}/chat/completions");
    let use_stream = settings.general.streaming;
    let payload = build_completions_request(
        model_id.clone(),
        prompt_messages,
        use_stream,
        &settings.generation,
        supported_params.as_deref(),
    );

    let mut req = state.http_client.post(&endpoint).json(&payload);
    if !use_stream {
        req = req.timeout(Duration::from_secs(600));
    }
    let trimmed_key = profile.api_key.trim();
    if !trimmed_key.is_empty() {
        req = req.bearer_auth(trimmed_key);
    }

    let send_result = tokio::select! {
        _ = cancel_token.cancelled() => {
            let _ = on_event.send(StreamEvent::Cancelled {
                chat_id: chat_id.clone(),
                request_id: request_id.clone(),
                message_id: resolved_span_id.clone(),
                partial_content: String::new(),
            });
            return Err(AppError::Validation("Генерация отменена".to_string()));
        }
        res = tokio::time::timeout(Duration::from_secs(if use_stream { 180 } else { 600 }), req.send()) => res,
    };

    let response = match send_result {
        Ok(Ok(resp)) => resp,
        Ok(Err(err)) => {
            let err_msg = format_reqwest_error(&err, &base_url);
            let _ = on_event.send(StreamEvent::Error {
                chat_id: chat_id.clone(),
                request_id: request_id.clone(),
                message_id: Some(resolved_span_id.clone()),
                message: err_msg.clone(),
            });
            return Err(AppError::Validation(err_msg));
        }
        Err(_) => {
            let err_msg = format!(
                "Таймаут ожидания ответа от {base_url} (сервер не начал ответ за 180 сек)."
            );
            let _ = on_event.send(StreamEvent::Error {
                chat_id: chat_id.clone(),
                request_id: request_id.clone(),
                message_id: Some(resolved_span_id.clone()),
                message: err_msg.clone(),
            });
            return Err(AppError::Validation(err_msg));
        }
    };

    let status = response.status();
    if !status.is_success() {
        let body = response.text().await.unwrap_or_default();
        let detail = body.chars().take(320).collect::<String>();
        let err_msg = if detail.is_empty() {
            format!("API вернул ошибку HTTP {status}")
        } else {
            format!("HTTP {status}: {detail}")
        };
        let _ = on_event.send(StreamEvent::Error {
            chat_id: chat_id.clone(),
            request_id: request_id.clone(),
            message_id: Some(resolved_span_id.clone()),
            message: err_msg.clone(),
        });
        return Err(AppError::Validation(err_msg));
    }

    let mut generated = String::new();
    let mut was_cancelled = false;
    let mut think_filter = ThinkTagStreamFilter::new();

    if use_stream {
        let mut byte_stream = response.bytes_stream();
        let mut raw_buffer: Vec<u8> = Vec::new();
        let mut sse_done = false;

        loop {
            let next_chunk = tokio::select! {
                _ = cancel_token.cancelled() => {
                    was_cancelled = true;
                    break;
                }
                item = tokio::time::timeout(Duration::from_secs(180), byte_stream.next()) => {
                    match item {
                        Ok(chunk) => chunk,
                        Err(_) => {
                            let err_msg = "Поток генерации прерван: сервер не присылал данные более 180 сек.".to_string();
                            let _ = on_event.send(StreamEvent::Error {
                                chat_id: chat_id.clone(),
                                request_id: request_id.clone(),
                                message_id: Some(resolved_span_id.clone()),
                                message: err_msg.clone(),
                            });
                            return Err(AppError::Validation(err_msg));
                        }
                    }
                }
            };

            match next_chunk {
                Some(Ok(bytes)) => {
                    raw_buffer.extend_from_slice(&bytes);
                    while let Some(newline_pos) = raw_buffer.iter().position(|&b| b == b'\n') {
                        let line_bytes: Vec<u8> = raw_buffer.drain(..=newline_pos).collect();
                        let line = String::from_utf8_lossy(&line_bytes);
                        let trimmed = line.trim_end_matches(['\r', '\n']).trim();
                        if trimmed.is_empty() || trimmed.starts_with(':') {
                            continue;
                        }
                        if let Some(data_payload) = trimmed.strip_prefix("data:") {
                            let data = data_payload.trim();
                            if data == "[DONE]" {
                                sse_done = true;
                                break;
                            }
                            if let Ok(parsed) = serde_json::from_str::<SseChunk>(data) {
                                if let Some(choices) = parsed.choices {
                                    if let Some(first) = choices.into_iter().next() {
                                        if let Some(delta) = first.delta {
                                            let content_piece = delta.content.unwrap_or_default();
                                            let think_out = think_filter.push(&content_piece);
                                            let reasoning_piece = match (
                                                delta.reasoning_content.or(delta.reasoning),
                                                think_out.reasoning_chunk,
                                            ) {
                                                (Some(a), Some(b)) => Some(format!("{a}{b}")),
                                                (Some(a), None) => Some(a),
                                                (None, Some(b)) => Some(b),
                                                (None, None) => None,
                                            };
                                            if !think_out.visible_chunk.is_empty() {
                                                generated.push_str(&think_out.visible_chunk);
                                            }
                                            if !think_out.visible_chunk.is_empty()
                                                || reasoning_piece.is_some()
                                            {
                                                let _ = on_event.send(StreamEvent::Delta {
                                                    chat_id: chat_id.clone(),
                                                    request_id: request_id.clone(),
                                                    message_id: resolved_span_id.clone(),
                                                    chunk: think_out.visible_chunk,
                                                    reasoning_chunk: reasoning_piece,
                                                });
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if sse_done {
                        break;
                    }
                }
                Some(Err(err)) => {
                    let err_msg = format!("Ошибка чтения потока SSE: {err}");
                    let _ = on_event.send(StreamEvent::Error {
                        chat_id: chat_id.clone(),
                        request_id: request_id.clone(),
                        message_id: Some(resolved_span_id.clone()),
                        message: err_msg.clone(),
                    });
                    return Err(AppError::Validation(err_msg));
                }
                None => break,
            }
        }
    } else {
        let body_text = response.text().await?;
        if let Ok(parsed) = serde_json::from_str::<SseChunk>(&body_text) {
            if let Some(choices) = parsed.choices {
                if let Some(first) = choices.into_iter().next() {
                    if let Some(msg) = first.message {
                        if let Some(content) = msg.content {
                            let think_out = think_filter.push(&content);
                            if !think_out.visible_chunk.is_empty() {
                                generated.push_str(&think_out.visible_chunk);
                                let _ = on_event.send(StreamEvent::Delta {
                                    chat_id: chat_id.clone(),
                                    request_id: request_id.clone(),
                                    message_id: resolved_span_id.clone(),
                                    chunk: think_out.visible_chunk,
                                    reasoning_chunk: think_out.reasoning_chunk,
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    let think_tail = think_filter.finish();
    if !think_tail.visible_tail.is_empty() {
        generated.push_str(&think_tail.visible_tail);
        let _ = on_event.send(StreamEvent::Delta {
            chat_id: chat_id.clone(),
            request_id: request_id.clone(),
            message_id: resolved_span_id.clone(),
            chunk: think_tail.visible_tail,
            reasoning_chunk: None,
        });
    }

    let full_content = generated.trim().to_string();
    if was_cancelled && full_content.is_empty() {
        let _ = on_event.send(StreamEvent::Cancelled {
            chat_id: chat_id.clone(),
            request_id: request_id.clone(),
            message_id: resolved_span_id.clone(),
            partial_content: String::new(),
        });
        return Err(AppError::Validation("Генерация отменена".to_string()));
    }

    if full_content.is_empty() {
        let err_msg = "Модель вернула пустой ответ".to_string();
        let _ = on_event.send(StreamEvent::Error {
            chat_id: chat_id.clone(),
            request_id: request_id.clone(),
            message_id: Some(resolved_span_id.clone()),
            message: err_msg.clone(),
        });
        return Err(AppError::Validation(err_msg));
    }

    let saved_span = {
        let conn = state.lock_db()?;
        let now = Utc::now().to_rfc3339();
        let mut swipes = existing_span
            .as_ref()
            .map(|s| s.swipes.clone())
            .unwrap_or_default();
        swipes.push(full_content.clone());
        let active_idx = swipes.len() - 1;
        let active_i64 = i64::try_from(active_idx).unwrap_or(0);
        let swipes_json = serde_json::to_string(&swipes)?;
        let created_at = existing_span
            .as_ref()
            .map(|s| s.created_at.clone())
            .unwrap_or_else(|| now.clone());

        conn.execute(
            "
            INSERT INTO story_ai_spans (
                id, chat_id, scene_id, beat_text, turn_mode, swipes_json,
                active_swipe, model, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
            ON CONFLICT(id) DO UPDATE SET
                scene_id = excluded.scene_id,
                beat_text = excluded.beat_text,
                turn_mode = excluded.turn_mode,
                swipes_json = excluded.swipes_json,
                active_swipe = excluded.active_swipe,
                model = excluded.model,
                updated_at = excluded.updated_at
            ",
            params![
                resolved_span_id,
                chat_id,
                scene_id,
                trimmed_beat,
                resolved_turn.as_str(),
                swipes_json,
                active_i64,
                model_id,
                created_at,
                now
            ],
        )?;
        let _ = conn.execute(
            "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
            params![now, chat_id],
        );

        fetch_story_span_by_id(&conn, &resolved_span_id)?
    };

    let estimated = i64::try_from(estimate_tokens(&full_content)).ok();
    if was_cancelled {
        let _ = on_event.send(StreamEvent::Cancelled {
            chat_id: chat_id.clone(),
            request_id: request_id.clone(),
            message_id: saved_span.id.clone(),
            partial_content: full_content,
        });
    } else {
        let _ = on_event.send(StreamEvent::Finished {
            chat_id: chat_id.clone(),
            request_id: request_id.clone(),
            message_id: saved_span.id.clone(),
            full_content,
            token_count: estimated,
        });
    }

    Ok(saved_span)
}

#[allow(clippy::too_many_arguments)]
fn handle_cancelled(
    state: &AppState,
    chat_id: &str,
    request_id: &str,
    target_msg_id: &str,
    target_swipe_idx: usize,
    prefix_text: &str,
    generated: &str,
    mode: &GenerateMode,
    backup_swipes: Option<(Vec<String>, usize)>,
    on_event: &Channel<StreamEvent>,
) -> Result<Message, AppError> {
    if generated.is_empty() {
        rollback_if_empty(state, target_msg_id, mode, backup_swipes);
        let _ = on_event.send(StreamEvent::Cancelled {
            chat_id: chat_id.to_string(),
            request_id: request_id.to_string(),
            message_id: target_msg_id.to_string(),
            partial_content: prefix_text.to_string(),
        });
        return Err(AppError::Validation("Генерация отменена".to_string()));
    }

    let partial_content = format!("{prefix_text}{generated}");
    let estimated = i64::try_from(estimate_tokens(&partial_content)).ok();
    let saved = persist_generated_content(
        state,
        chat_id,
        target_msg_id,
        target_swipe_idx,
        &partial_content,
        None,
        "",
        estimated,
    )?;

    let _ = on_event.send(StreamEvent::Cancelled {
        chat_id: chat_id.to_string(),
        request_id: request_id.to_string(),
        message_id: saved.id.clone(),
        partial_content,
    });

    Ok(saved)
}

fn rollback_if_empty(
    state: &AppState,
    target_msg_id: &str,
    mode: &GenerateMode,
    backup_swipes: Option<(Vec<String>, usize)>,
) {
    if let Ok(conn) = state.lock_db() {
        match mode {
            GenerateMode::NewReply
            | GenerateMode::ContinueScene
            | GenerateMode::StoryTurn { .. } => {
                let _ = conn.execute("DELETE FROM messages WHERE id = ?1", params![target_msg_id]);
            }
            GenerateMode::Regenerate { .. } => {
                if let Some((prev_swipes, prev_active)) = backup_swipes {
                    if let Ok(json) = serde_json::to_string(&prev_swipes) {
                        let active_i64 = i64::try_from(prev_active).unwrap_or(0);
                        let _ = conn.execute(
                            "UPDATE messages SET swipes_json = ?1, active_swipe = ?2 WHERE id = ?3",
                            params![json, active_i64, target_msg_id],
                        );
                    }
                }
            }
            GenerateMode::Continue { .. } => {}
        }
    }
}

fn persist_generated_content(
    state: &AppState,
    chat_id: &str,
    message_id: &str,
    swipe_idx: usize,
    content: &str,
    gm_hidden_notes: Option<String>,
    model_id: &str,
    token_count: Option<i64>,
) -> Result<Message, AppError> {
    let mut conn = state.lock_db()?;
    let mut msg = fetch_message_by_id(&conn, message_id)?;

    if swipe_idx < msg.swipes.len() {
        msg.swipes[swipe_idx] = content.to_string();
    } else {
        msg.swipes.push(content.to_string());
    }
    msg.active_swipe = swipe_idx.min(msg.swipes.len().saturating_sub(1));

    if let Some(new_notes) = gm_hidden_notes.filter(|s| !s.trim().is_empty()) {
        msg.gm_hidden_notes = match msg.gm_hidden_notes.take() {
            Some(prev) if !prev.trim().is_empty() => Some(format!("{prev}\n\n{new_notes}")),
            _ => Some(new_notes),
        };
    }

    let now = Utc::now().to_rfc3339();
    let swipes_json = serde_json::to_string(&msg.swipes)?;
    let active_i64 = i64::try_from(msg.active_swipe).unwrap_or(0);
    let model_opt = if model_id.is_empty() {
        msg.model.clone()
    } else {
        Some(model_id.to_string())
    };

    let tx = conn.transaction()?;
    tx.execute(
        "
        UPDATE messages
        SET swipes_json = ?1, active_swipe = ?2, model = ?3, token_count = ?4, gm_hidden_notes = ?5, updated_at = ?6
        WHERE id = ?7
        ",
        params![
            swipes_json,
            active_i64,
            model_opt,
            token_count,
            msg.gm_hidden_notes,
            now,
            message_id
        ],
    )?;
    tx.execute(
        "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
        params![now, chat_id],
    )?;
    tx.commit()?;

    msg.model = model_opt;
    msg.token_count = token_count;
    msg.updated_at = now;
    Ok(msg)
}
