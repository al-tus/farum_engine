use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Row};
use tauri::State;
use uuid::Uuid;

use crate::commands::chats::fetch_chat_messages_internal;
use crate::commands::gm::{fetch_scenes_internal, resolve_active_scene_id, row_to_scene};
use crate::error::AppError;
use crate::models::{
    normalize_narrative_person, normalize_narrative_tense, Chat, Message, Scene, StoryAiSpan,
    StoryConfig, StoryDocumentPayload, StoryTurnMode, WorldState,
};
use crate::state::AppState;

pub(crate) fn parse_story_config_str(raw: &str) -> Option<StoryConfig> {
    if raw.trim().is_empty() || raw.trim() == "{}" {
        return Some(StoryConfig::default());
    }
    serde_json::from_str::<StoryConfig>(raw).ok()
}

pub(crate) fn normalize_story_config(mut config: StoryConfig) -> StoryConfig {
    config.default_person = normalize_narrative_person(&config.default_person).to_string();
    config.default_tense = normalize_narrative_tense(&config.default_tense).to_string();
    config.default_pov_entry_id = config
        .default_pov_entry_id
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    config
}

#[tauri::command]
pub fn create_story(
    state: State<'_, AppState>,
    title: String,
    story_config: StoryConfig,
    opening_passage: Option<String>,
    first_chapter_title: Option<String>,
) -> Result<Chat, AppError> {
    let resolved_title = title.trim().to_string();
    if resolved_title.is_empty() {
        return Err(AppError::Validation(
            "Название Истории не может быть пустым".to_string(),
        ));
    }

    let normalized_cfg = normalize_story_config(story_config);
    let chapter_title = first_chapter_title
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Глава 1".to_string());

    let mut conn = state.lock_db()?;
    let now = Utc::now().to_rfc3339();
    let chat_id = Uuid::new_v4().to_string();
    let scene_id = Uuid::new_v4().to_string();
    let story_config_json = serde_json::to_string(&normalized_cfg)?;

    let tx = conn.transaction()?;

    // Story mode is completely detached from player personas (persona_id = NULL)
    tx.execute(
        "
        INSERT INTO chats (
            id, character_id, persona_id, title, mode, story_config_json,
            world_state_json, created_at, updated_at
        ) VALUES (?1, NULL, NULL, ?2, 'story', ?3, '{}', ?4, ?4)
        ",
        params![chat_id, resolved_title, story_config_json, now],
    )?;

    let opening_clean = opening_passage
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let (initial_doc_json, initial_doc_text) = match &opening_clean {
        Some(text) => (
            build_prosemirror_doc_from_segments(&[(text.clone(), None)]),
            text.clone(),
        ),
        None => (empty_prosemirror_doc_json(), String::new()),
    };

    tx.execute(
        "
        INSERT INTO scenes (
            id, chat_id, order_index, title, location_id, context_mode,
            summary, is_closed, pov_mode, pov_entry_id, narrative_person,
            narrative_tense, document_json, document_text, created_at, updated_at
        ) VALUES (?1, ?2, 1, ?3, NULL, 'full', '', 0, NULL, NULL, NULL, NULL, ?4, ?5, ?6, ?6)
        ",
        params![
            scene_id,
            chat_id,
            chapter_title,
            initial_doc_json,
            initial_doc_text,
            now
        ],
    )?;

    let first_chapter = Scene {
        id: scene_id.clone(),
        chat_id: chat_id.clone(),
        order_index: 1,
        title: chapter_title,
        location_id: None,
        context_mode: "full".to_string(),
        summary: String::new(),
        is_closed: false,
        pov_mode: None,
        pov_entry_id: None,
        narrative_person: None,
        narrative_tense: None,
        document_json: Some(initial_doc_json),
        document_text: initial_doc_text,
        created_at: now.clone(),
        updated_at: now.clone(),
    };

    let initial_messages: Vec<Message> = Vec::new();
    let _ = opening_clean;

    tx.commit()?;

    Ok(Chat {
        id: chat_id,
        character_id: None,
        persona_id: None,
        title: resolved_title,
        mode: "story".to_string(),
        gm_config: None,
        story_config: Some(normalized_cfg),
        world_state: Some(WorldState::default()),
        gm_scratchpad: None,
        scenes: vec![first_chapter],
        created_at: now.clone(),
        updated_at: now,
        messages: initial_messages,
    })
}

#[tauri::command]
pub fn update_story_config(
    state: State<'_, AppState>,
    chat_id: String,
    story_config: StoryConfig,
) -> Result<StoryConfig, AppError> {
    let normalized = normalize_story_config(story_config);
    let story_config_json = serde_json::to_string(&normalized)?;
    let now = Utc::now().to_rfc3339();
    let conn = state.lock_db()?;

    let existing_mode: Option<String> = conn
        .query_row(
            "SELECT mode FROM chats WHERE id = ?1",
            params![chat_id],
            |row| row.get(0),
        )
        .optional()?;

    match existing_mode.as_deref() {
        None => return Err(AppError::NotFound(format!("История {chat_id} не найдена"))),
        Some("story") => {}
        Some(_) => {
            return Err(AppError::Validation(
                "Стилевой паспорт доступен только для проектов в режиме Истории".to_string(),
            ));
        }
    }

    conn.execute(
        "UPDATE chats SET story_config_json = ?1, updated_at = ?2 WHERE id = ?3",
        params![story_config_json, now, chat_id],
    )?;

    Ok(normalized)
}

#[tauri::command]
pub fn add_story_manual_fragment(
    state: State<'_, AppState>,
    chat_id: String,
    content: String,
    scene_id: Option<String>,
) -> Result<Message, AppError> {
    let trimmed = content.trim().to_string();
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "Текст фрагмента не может быть пустым".to_string(),
        ));
    }

    let mut conn = state.lock_db()?;
    let mode_opt: Option<String> = conn
        .query_row(
            "SELECT mode FROM chats WHERE id = ?1",
            params![chat_id],
            |row| row.get(0),
        )
        .optional()?;

    match mode_opt.as_deref() {
        None => return Err(AppError::NotFound(format!("История {chat_id} не найдена"))),
        Some("story") => {}
        Some(_) => {
            return Err(AppError::Validation(
                "Ручная вставка фрагмента доступна только в режиме Истории".to_string(),
            ));
        }
    }

    let resolved_scene_id = if scene_id.is_some() {
        scene_id
    } else {
        resolve_active_scene_id(&conn, &chat_id)?
    };

    let now = Utc::now().to_rfc3339();
    let msg_id = Uuid::new_v4().to_string();
    let swipes = vec![trimmed];
    let swipes_json = serde_json::to_string(&swipes)?;

    let tx = conn.transaction()?;
    tx.execute(
        "
        INSERT INTO messages (
            id, chat_id, role, swipes_json, active_swipe, model, token_count,
            scene_id, context_flag, ooc_ttl, author_draft, turn_mode, created_at, updated_at
        ) VALUES (?1, ?2, 'assistant', ?3, 0, NULL, NULL, ?4, 'normal', NULL, NULL, 'manual', ?5, ?5)
        ",
        params![msg_id, chat_id, swipes_json, resolved_scene_id, now],
    )?;
    tx.execute(
        "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
        params![now, chat_id],
    )?;
    tx.commit()?;

    Ok(Message {
        id: msg_id,
        chat_id,
        role: "assistant".to_string(),
        swipes,
        active_swipe: 0,
        model: None,
        token_count: None,
        scene_id: resolved_scene_id,
        context_flag: "normal".to_string(),
        ooc_ttl: None,
        gm_hidden_notes: None,
        author_draft: None,
        turn_mode: Some(StoryTurnMode::Manual.as_str().to_string()),
        created_at: now.clone(),
        updated_at: now,
    })
}

pub(crate) fn empty_prosemirror_doc_json() -> String {
    r#"{"type":"doc","content":[{"type":"paragraph"}]}"#.to_string()
}

fn parse_inline_markdown_nodes(
    line: &str,
    span_id: Option<&str>,
) -> Vec<serde_json::Value> {
    let mut nodes: Vec<serde_json::Value> = Vec::new();
    let chars: Vec<char> = line.chars().collect();
    let len = chars.len();
    let mut i = 0usize;
    let mut plain = String::new();

    let push_text = |out: &mut Vec<serde_json::Value>,
                     text: &str,
                     bold: bool,
                     italic: bool,
                     sid: Option<&str>| {
        if text.is_empty() {
            return;
        }
        let mut marks: Vec<serde_json::Value> = Vec::new();
        if let Some(id) = sid {
            marks.push(serde_json::json!({
                "type": "aiSpan",
                "attrs": { "spanId": id }
            }));
        }
        if bold {
            marks.push(serde_json::json!({ "type": "bold" }));
        }
        if italic {
            marks.push(serde_json::json!({ "type": "italic" }));
        }
        if marks.is_empty() {
            out.push(serde_json::json!({ "type": "text", "text": text }));
        } else {
            out.push(serde_json::json!({
                "type": "text",
                "text": text,
                "marks": marks
            }));
        }
    };

    while i < len {
        // Bold **...**
        if i + 1 < len && chars[i] == '*' && chars[i + 1] == '*' {
            if let Some(end_rel) = (i + 2..len.saturating_sub(1))
                .find(|&j| chars[j] == '*' && chars[j + 1] == '*')
            {
                let inner: String = chars[i + 2..end_rel].iter().collect();
                if !inner.is_empty() {
                    if !plain.is_empty() {
                        push_text(&mut nodes, &plain, false, false, span_id);
                        plain.clear();
                    }
                    push_text(&mut nodes, &inner, true, false, span_id);
                    i = end_rel + 2;
                    continue;
                }
            }
        }
        // Italic *...*
        if chars[i] == '*' {
            if let Some(end_rel) = (i + 1..len).find(|&j| chars[j] == '*') {
                let inner: String = chars[i + 1..end_rel].iter().collect();
                if !inner.is_empty() {
                    if !plain.is_empty() {
                        push_text(&mut nodes, &plain, false, false, span_id);
                        plain.clear();
                    }
                    push_text(&mut nodes, &inner, false, true, span_id);
                    i = end_rel + 1;
                    continue;
                }
            }
        }
        plain.push(chars[i]);
        i += 1;
    }

    if !plain.is_empty() {
        push_text(&mut nodes, &plain, false, false, span_id);
    }

    nodes
}

pub(crate) fn build_prosemirror_doc_from_segments(segments: &[(String, Option<String>)]) -> String {
    let mut paragraphs: Vec<serde_json::Value> = Vec::new();

    for (raw_text, span_id) in segments {
        let normalized = raw_text.replace("\r\n", "\n");
        for para_block in normalized.split("\n\n") {
            let trimmed = para_block.trim();
            if trimmed.is_empty() {
                continue;
            }
            let lines: Vec<&str> = trimmed.split('\n').collect();
            let mut inline_nodes: Vec<serde_json::Value> = Vec::new();
            for (line_idx, line) in lines.iter().enumerate() {
                if line_idx > 0 {
                    inline_nodes.push(serde_json::json!({ "type": "hardBreak" }));
                }
                inline_nodes.extend(parse_inline_markdown_nodes(line, span_id.as_deref()));
            }
            if inline_nodes.is_empty() {
                paragraphs.push(serde_json::json!({ "type": "paragraph" }));
            } else {
                paragraphs.push(serde_json::json!({
                    "type": "paragraph",
                    "content": inline_nodes
                }));
            }
        }
    }

    if paragraphs.is_empty() {
        paragraphs.push(serde_json::json!({ "type": "paragraph" }));
    }

    serde_json::to_string(&serde_json::json!({
        "type": "doc",
        "content": paragraphs
    }))
    .unwrap_or_else(|_| empty_prosemirror_doc_json())
}

pub(crate) fn row_to_story_span(row: &Row<'_>) -> Result<StoryAiSpan, rusqlite::Error> {
    let swipes_raw: String = row.get("swipes_json")?;
    let swipes: Vec<String> = serde_json::from_str(&swipes_raw).unwrap_or_default();
    let active_i64: i64 = row.get("active_swipe")?;
    let active_swipe = usize::try_from(active_i64)
        .unwrap_or(0)
        .min(swipes.len().saturating_sub(1));

    Ok(StoryAiSpan {
        id: row.get("id")?,
        chat_id: row.get("chat_id")?,
        scene_id: row.get("scene_id")?,
        beat_text: row.get("beat_text")?,
        turn_mode: row.get("turn_mode")?,
        swipes,
        active_swipe,
        model: row.get("model")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

pub(crate) fn fetch_story_spans_internal(
    conn: &Connection,
    chat_id: &str,
) -> Result<Vec<StoryAiSpan>, AppError> {
    let mut stmt = conn.prepare(
        "
        SELECT id, chat_id, scene_id, beat_text, turn_mode, swipes_json,
               active_swipe, model, created_at, updated_at
        FROM story_ai_spans
        WHERE chat_id = ?1
        ORDER BY created_at ASC, rowid ASC
        ",
    )?;
    let rows = stmt.query_map(params![chat_id], row_to_story_span)?;
    let mut spans = Vec::new();
    for item in rows {
        spans.push(item?);
    }
    Ok(spans)
}

pub(crate) fn fetch_story_span_by_id(
    conn: &Connection,
    span_id: &str,
) -> Result<StoryAiSpan, AppError> {
    conn.query_row(
        "
        SELECT id, chat_id, scene_id, beat_text, turn_mode, swipes_json,
               active_swipe, model, created_at, updated_at
        FROM story_ai_spans
        WHERE id = ?1
        ",
        params![span_id],
        row_to_story_span,
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("ИИ-область {span_id} не найдена")))
}

/// Lazily converts legacy Story chapters (stored in `messages`) into rich-text `scenes.document_json`,
/// `scenes.document_text`, and independent `story_ai_spans` rows on first open.
pub(crate) fn ensure_story_scenes_migrated_internal(
    conn: &mut Connection,
    chat_id: &str,
) -> Result<(), AppError> {
    let mode_opt: Option<String> = conn
        .query_row(
            "SELECT mode FROM chats WHERE id = ?1",
            params![chat_id],
            |row| row.get(0),
        )
        .optional()?;
    if mode_opt.as_deref() != Some("story") {
        return Ok(());
    }

    let scenes = fetch_scenes_internal(conn, chat_id)?;
    let needs_migration = scenes.iter().any(|s| s.document_json.is_none());
    if !needs_migration {
        return Ok(());
    }

    let all_messages = fetch_chat_messages_internal(conn, chat_id)?;
    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;

    for (scene_idx, scene) in scenes.iter().enumerate() {
        if scene.document_json.is_some() {
            continue;
        }

        let scene_msgs: Vec<&Message> = all_messages
            .iter()
            .filter(|m| {
                m.scene_id.as_deref() == Some(scene.id.as_str())
                    || (scene_idx == 0 && m.scene_id.is_none())
            })
            .collect();

        let mut segments: Vec<(String, Option<String>)> = Vec::new();
        let mut plain_parts: Vec<String> = Vec::new();
        let mut pending_beat: Option<String> = None;

        for msg in scene_msgs {
            let active_text = msg
                .swipes
                .get(msg.active_swipe)
                .or_else(|| msg.swipes.first())
                .map(|s| s.trim())
                .unwrap_or("");
            if active_text.is_empty() {
                continue;
            }

            if msg.role == "user" {
                if let Some(prev_beat) = pending_beat.take() {
                    segments.push((prev_beat.clone(), None));
                    plain_parts.push(prev_beat);
                }
                pending_beat = Some(active_text.to_string());
                continue;
            }

            if msg.role != "assistant" {
                continue;
            }

            let beat_text = pending_beat.take().or_else(|| {
                msg.author_draft
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(|s| s.to_string())
            });
            let is_manual = msg.turn_mode.as_deref() == Some("manual")
                && beat_text.is_none()
                && msg.swipes.len() <= 1;

            if is_manual {
                segments.push((active_text.to_string(), None));
                plain_parts.push(active_text.to_string());
            } else {
                let span_id = Uuid::new_v4().to_string();
                let turn_mode = msg
                    .turn_mode
                    .clone()
                    .unwrap_or_else(|| {
                        if beat_text.is_some() {
                            "weave".to_string()
                        } else {
                            "continue".to_string()
                        }
                    });
                let swipes_json = serde_json::to_string(&msg.swipes)?;
                let active_i64 = i64::try_from(msg.active_swipe).unwrap_or(0);

                tx.execute(
                    "
                    INSERT INTO story_ai_spans (
                        id, chat_id, scene_id, beat_text, turn_mode, swipes_json,
                        active_swipe, model, created_at, updated_at
                    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
                    ",
                    params![
                        span_id,
                        chat_id,
                        scene.id,
                        beat_text.unwrap_or_default(),
                        turn_mode,
                        swipes_json,
                        active_i64,
                        msg.model,
                        if msg.created_at.is_empty() { &now } else { &msg.created_at },
                        if msg.updated_at.is_empty() { &now } else { &msg.updated_at },
                    ],
                )?;

                segments.push((active_text.to_string(), Some(span_id)));
                plain_parts.push(active_text.to_string());
            }
        }

        if let Some(orphaned_beat) = pending_beat.take() {
            segments.push((orphaned_beat.clone(), None));
            plain_parts.push(orphaned_beat);
        }

        let doc_json = if segments.is_empty() {
            empty_prosemirror_doc_json()
        } else {
            build_prosemirror_doc_from_segments(&segments)
        };
        let doc_text = plain_parts.join("\n\n");

        tx.execute(
            "UPDATE scenes SET document_json = ?1, document_text = ?2 WHERE id = ?3",
            params![doc_json, doc_text, scene.id],
        )?;
    }

    tx.commit()?;
    Ok(())
}

#[tauri::command]
pub fn get_story_document(
    state: State<'_, AppState>,
    chat_id: String,
) -> Result<StoryDocumentPayload, AppError> {
    let mut conn = state.lock_db()?;
    ensure_story_scenes_migrated_internal(&mut conn, &chat_id)?;
    let scenes = fetch_scenes_internal(&conn, &chat_id)?;
    let spans = fetch_story_spans_internal(&conn, &chat_id)?;
    Ok(StoryDocumentPayload { scenes, spans })
}

#[tauri::command]
pub fn save_story_chapter_doc(
    state: State<'_, AppState>,
    chat_id: String,
    scene_id: String,
    document_json: String,
    document_text: String,
) -> Result<Scene, AppError> {
    let mut conn = state.lock_db()?;
    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;

    let updated_rows = tx.execute(
        "
        UPDATE scenes
        SET document_json = ?1, document_text = ?2, updated_at = ?3
        WHERE id = ?4 AND chat_id = ?5
        ",
        params![document_json, document_text, now, scene_id, chat_id],
    )?;
    if updated_rows == 0 {
        return Err(AppError::NotFound(format!("Глава {scene_id} не найдена")));
    }

    tx.execute(
        "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
        params![now, chat_id],
    )?;
    tx.commit()?;

    let scene = conn.query_row(
        "
        SELECT id, chat_id, order_index, title, location_id, context_mode,
               summary, is_closed, pov_mode, pov_entry_id, narrative_person,
               narrative_tense, document_json, document_text, created_at, updated_at
        FROM scenes
        WHERE id = ?1
        ",
        params![scene_id],
        row_to_scene,
    )?;
    Ok(scene)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub fn upsert_story_span(
    state: State<'_, AppState>,
    chat_id: String,
    scene_id: String,
    span_id: Option<String>,
    beat_text: String,
    turn_mode: Option<String>,
    swipes: Vec<String>,
    active_swipe: Option<usize>,
    model: Option<String>,
) -> Result<StoryAiSpan, AppError> {
    let conn = state.lock_db()?;
    let now = Utc::now().to_rfc3339();
    let resolved_id = span_id
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let resolved_mode = StoryTurnMode::from_opt(turn_mode.as_deref())
        .as_str()
        .to_string();
    let safe_active = active_swipe
        .unwrap_or(0)
        .min(swipes.len().saturating_sub(1));
    let active_i64 = i64::try_from(safe_active).unwrap_or(0);
    let swipes_json = serde_json::to_string(&swipes)?;

    let existing_created: Option<String> = conn
        .query_row(
            "SELECT created_at FROM story_ai_spans WHERE id = ?1",
            params![resolved_id],
            |row| row.get(0),
        )
        .optional()?;

    let created_at = existing_created.unwrap_or_else(|| now.clone());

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
            model = COALESCE(excluded.model, story_ai_spans.model),
            updated_at = excluded.updated_at
        ",
        params![
            resolved_id,
            chat_id,
            scene_id,
            beat_text,
            resolved_mode,
            swipes_json,
            active_i64,
            model,
            created_at,
            now
        ],
    )?;

    fetch_story_span_by_id(&conn, &resolved_id)
}

#[tauri::command]
pub fn switch_story_span_swipe(
    state: State<'_, AppState>,
    span_id: String,
    swipe_index: usize,
) -> Result<StoryAiSpan, AppError> {
    let conn = state.lock_db()?;
    let existing = fetch_story_span_by_id(&conn, &span_id)?;
    if existing.swipes.is_empty() {
        return Ok(existing);
    }
    let clamped = swipe_index.min(existing.swipes.len() - 1);
    let idx_i64 = i64::try_from(clamped).unwrap_or(0);
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE story_ai_spans SET active_swipe = ?1, updated_at = ?2 WHERE id = ?3",
        params![idx_i64, now, span_id],
    )?;
    fetch_story_span_by_id(&conn, &span_id)
}

#[tauri::command]
pub fn delete_story_span(
    state: State<'_, AppState>,
    span_id: String,
) -> Result<(), AppError> {
    let conn = state.lock_db()?;
    conn.execute("DELETE FROM story_ai_spans WHERE id = ?1", params![span_id])?;
    Ok(())
}
