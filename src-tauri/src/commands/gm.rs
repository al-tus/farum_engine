use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Row};
use tauri::State;
use uuid::Uuid;

use crate::commands::chats::fetch_message_by_id;
use crate::error::AppError;
use crate::models::{Chat, GmConfig, Message, Scene};
use crate::state::AppState;

pub(crate) fn row_to_scene(row: &Row<'_>) -> Result<Scene, rusqlite::Error> {
    let is_closed_i64: i64 = row.get("is_closed")?;
    Ok(Scene {
        id: row.get("id")?,
        chat_id: row.get("chat_id")?,
        order_index: row.get("order_index")?,
        title: row.get("title")?,
        location_id: row.get("location_id")?,
        context_mode: row.get("context_mode")?,
        summary: row.get("summary")?,
        is_closed: is_closed_i64 != 0,
        pov_mode: row.get("pov_mode")?,
        pov_entry_id: row.get("pov_entry_id")?,
        narrative_person: row.get("narrative_person")?,
        narrative_tense: row.get("narrative_tense")?,
        document_json: row.get("document_json").unwrap_or(None),
        document_text: row.get("document_text").unwrap_or_default(),
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

pub(crate) fn fetch_scenes_internal(
    conn: &Connection,
    chat_id: &str,
) -> Result<Vec<Scene>, AppError> {
    let mut stmt = conn.prepare(
        "
        SELECT id, chat_id, order_index, title, location_id, context_mode,
               summary, is_closed, pov_mode, pov_entry_id, narrative_person,
               narrative_tense, document_json, document_text, created_at, updated_at
        FROM scenes
        WHERE chat_id = ?1
        ORDER BY order_index ASC, created_at ASC, rowid ASC
        ",
    )?;
    let rows = stmt.query_map(params![chat_id], row_to_scene)?;
    let mut scenes = Vec::new();
    for s in rows {
        scenes.push(s?);
    }
    Ok(scenes)
}

pub(crate) fn resolve_active_scene_id(
    conn: &Connection,
    chat_id: &str,
) -> Result<Option<String>, AppError> {
    // Prefer the latest open scene; fall back to the latest scene overall
    let open_id: Option<String> = conn
        .query_row(
            "
            SELECT id FROM scenes
            WHERE chat_id = ?1 AND is_closed = 0
            ORDER BY order_index DESC, rowid DESC
            LIMIT 1
            ",
            params![chat_id],
            |row| row.get(0),
        )
        .optional()?;

    if open_id.is_some() {
        return Ok(open_id);
    }

    let latest_id: Option<String> = conn
        .query_row(
            "
            SELECT id FROM scenes
            WHERE chat_id = ?1
            ORDER BY order_index DESC, rowid DESC
            LIMIT 1
            ",
            params![chat_id],
            |row| row.get(0),
        )
        .optional()?;

    Ok(latest_id)
}

pub(crate) fn parse_gm_config_str(raw: &str) -> Option<GmConfig> {
    if raw.trim().is_empty() || raw.trim() == "{}" {
        return Some(GmConfig::default());
    }
    serde_json::from_str::<GmConfig>(raw).ok()
}

#[tauri::command]
pub fn create_gm_campaign(
    state: State<'_, AppState>,
    title: String,
    gm_config: GmConfig,
    opening_message: Option<String>,
    first_scene_title: Option<String>,
) -> Result<Chat, AppError> {
    let resolved_title = title.trim().to_string();
    if resolved_title.is_empty() {
        return Err(AppError::Validation(
            "Название кампании не может быть пустым".to_string(),
        ));
    }

    let scene_title = first_scene_title
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Сцена 1".to_string());

    let mut conn = state.lock_db()?;
    let now = Utc::now().to_rfc3339();
    let chat_id = Uuid::new_v4().to_string();
    let scene_id = Uuid::new_v4().to_string();
    let gm_config_json = serde_json::to_string(&gm_config)?;

    let default_persona_id = crate::commands::personas::resolve_default_persona_id(&conn)?;
    let tx = conn.transaction()?;

    tx.execute(
        "
        INSERT INTO chats (
            id, character_id, persona_id, title, mode, gm_config_json, created_at, updated_at
        ) VALUES (?1, NULL, ?2, ?3, 'gm', ?4, ?5, ?5)
        ",
        params![chat_id, default_persona_id, resolved_title, gm_config_json, now],
    )?;

    tx.execute(
        "
        INSERT INTO scenes (
            id, chat_id, order_index, title, location_id, context_mode,
            summary, is_closed, created_at, updated_at
        ) VALUES (?1, ?2, 1, ?3, NULL, 'full', '', 0, ?4, ?4)
        ",
        params![scene_id, chat_id, scene_title, now],
    )?;

    let first_scene = Scene {
        id: scene_id.clone(),
        chat_id: chat_id.clone(),
        order_index: 1,
        title: scene_title,
        location_id: None,
        context_mode: "full".to_string(),
        summary: String::new(),
        is_closed: false,
        pov_mode: None,
        pov_entry_id: None,
        narrative_person: None,
        narrative_tense: None,
        document_json: None,
        document_text: String::new(),
        created_at: now.clone(),
        updated_at: now.clone(),
    };

    let effective_opening = opening_message
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| {
            let op = gm_config.opening_prompt.trim().to_string();
            if op.is_empty() { None } else { Some(op) }
        });

    let mut initial_messages = Vec::new();
    if let Some(opening_text) = effective_opening {
        let msg_id = Uuid::new_v4().to_string();
        let swipes = vec![opening_text];
        let swipes_json = serde_json::to_string(&swipes)?;

        tx.execute(
            "
            INSERT INTO messages (
                id, chat_id, role, swipes_json, active_swipe, model, token_count,
                scene_id, context_flag, ooc_ttl, created_at, updated_at
            ) VALUES (?1, ?2, 'assistant', ?3, 0, NULL, NULL, ?4, 'normal', NULL, ?5, ?5)
            ",
            params![msg_id, chat_id, swipes_json, scene_id, now],
        )?;

        initial_messages.push(Message {
            id: msg_id,
            chat_id: chat_id.clone(),
            role: "assistant".to_string(),
            swipes,
            active_swipe: 0,
            model: None,
            token_count: None,
            scene_id: Some(scene_id),
            context_flag: "normal".to_string(),
            ooc_ttl: None,
            gm_hidden_notes: None,
            author_draft: None,
            turn_mode: None,
            created_at: now.clone(),
            updated_at: now.clone(),
        });
    }

    tx.commit()?;

    Ok(Chat {
        id: chat_id,
        character_id: None,
        persona_id: default_persona_id,
        title: resolved_title,
        mode: "gm".to_string(),
        gm_config: Some(gm_config),
        story_config: None,
        world_state: Some(crate::models::WorldState::default()),
        gm_scratchpad: Some(String::new()),
        scenes: vec![first_scene],
        created_at: now.clone(),
        updated_at: now,
        messages: initial_messages,
    })
}

#[tauri::command]
pub fn update_gm_config(
    state: State<'_, AppState>,
    chat_id: String,
    gm_config: GmConfig,
) -> Result<(), AppError> {
    let gm_config_json = serde_json::to_string(&gm_config)?;
    let now = Utc::now().to_rfc3339();
    let conn = state.lock_db()?;
    let affected = conn.execute(
        "UPDATE chats SET gm_config_json = ?1, updated_at = ?2 WHERE id = ?3",
        params![gm_config_json, now, chat_id],
    )?;

    if affected == 0 {
        return Err(AppError::NotFound(format!("Кампания {chat_id} не найдена")));
    }

    Ok(())
}

#[tauri::command]
pub fn list_scenes(state: State<'_, AppState>, chat_id: String) -> Result<Vec<Scene>, AppError> {
    let conn = state.lock_db()?;
    fetch_scenes_internal(&conn, &chat_id)
}

#[tauri::command]
pub fn create_scene(
    state: State<'_, AppState>,
    chat_id: String,
    title: String,
    close_previous: bool,
) -> Result<Scene, AppError> {
    let trimmed_title = title.trim().to_string();
    if trimmed_title.is_empty() {
        return Err(AppError::Validation(
            "Название сцены не может быть пустым".to_string(),
        ));
    }

    let mut conn = state.lock_db()?;
    let exists: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM chats WHERE id = ?1)",
        params![chat_id],
        |r| r.get(0),
    )?;
    if !exists {
        return Err(AppError::NotFound(format!("Чат {chat_id} не найден")));
    }

    let now = Utc::now().to_rfc3339();
    let scene_id = Uuid::new_v4().to_string();
    let max_order: i64 = conn.query_row(
        "SELECT COALESCE(MAX(order_index), 0) FROM scenes WHERE chat_id = ?1",
        params![chat_id],
        |r| r.get(0),
    )?;
    let next_order = max_order + 1;

    let tx = conn.transaction()?;

    if close_previous {
        tx.execute(
            "UPDATE scenes SET is_closed = 1, updated_at = ?1 WHERE chat_id = ?2 AND is_closed = 0",
            params![now, chat_id],
        )?;
        crate::commands::codex::mark_inactive_transient_npcs_stale(&tx, &chat_id, &now)?;
    }

    tx.execute(
        "
        INSERT INTO scenes (
            id, chat_id, order_index, title, location_id, context_mode,
            summary, is_closed, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, NULL, 'full', '', 0, ?5, ?5)
        ",
        params![scene_id, chat_id, next_order, trimmed_title, now],
    )?;

    tx.execute(
        "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
        params![now, chat_id],
    )?;

    tx.commit()?;

    Ok(Scene {
        id: scene_id,
        chat_id,
        order_index: next_order,
        title: trimmed_title,
        location_id: None,
        context_mode: "full".to_string(),
        summary: String::new(),
        is_closed: false,
        pov_mode: None,
        pov_entry_id: None,
        narrative_person: None,
        narrative_tense: None,
        document_json: None,
        document_text: String::new(),
        created_at: now.clone(),
        updated_at: now,
    })
}

#[tauri::command]
pub fn update_scene(
    state: State<'_, AppState>,
    scene_id: String,
    title: Option<String>,
    context_mode: Option<String>,
    summary: Option<String>,
    is_closed: Option<bool>,
    pov_mode: Option<String>,
    pov_entry_id: Option<String>,
    narrative_person: Option<String>,
    narrative_tense: Option<String>,
) -> Result<Scene, AppError> {
    if let Some(ref mode) = context_mode {
        if !matches!(mode.as_str(), "full" | "summary" | "muted") {
            return Err(AppError::Validation(format!(
                "Недопустимый режим контекста сцены: {mode}"
            )));
        }
    }

    let conn = state.lock_db()?;
    let mut scene = conn
        .query_row(
            "
            SELECT id, chat_id, order_index, title, location_id, context_mode,
                   summary, is_closed, pov_mode, pov_entry_id, narrative_person,
                   narrative_tense, document_json, document_text, created_at, updated_at
            FROM scenes
            WHERE id = ?1
            ",
            params![scene_id],
            row_to_scene,
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("Сцена {scene_id} не найдена")))?;

    if let Some(next_title) = title {
        let trimmed = next_title.trim().to_string();
        if trimmed.is_empty() {
            return Err(AppError::Validation(
                "Название сцены не может быть пустым".to_string(),
            ));
        }
        scene.title = trimmed;
    }
    if let Some(next_mode) = context_mode {
        scene.context_mode = next_mode;
    }
    if let Some(next_summary) = summary {
        scene.summary = next_summary;
    }
    let was_closed = scene.is_closed;
    if let Some(next_closed) = is_closed {
        scene.is_closed = next_closed;
    }

    if let Some(raw_pov_mode) = pov_mode {
        let cleaned = raw_pov_mode.trim().to_ascii_lowercase();
        if cleaned.is_empty() || cleaned == "inherit" {
            scene.pov_mode = None;
            scene.pov_entry_id = None;
        } else if cleaned == "omniscient" {
            scene.pov_mode = Some("omniscient".to_string());
            scene.pov_entry_id = None;
        } else if cleaned == "focal" {
            scene.pov_mode = Some("focal".to_string());
        } else {
            return Err(AppError::Validation(format!(
                "Недопустимый режим POV: {raw_pov_mode}"
            )));
        }
    }

    if let Some(raw_pov_id) = pov_entry_id {
        let cleaned = raw_pov_id.trim().to_string();
        if cleaned.is_empty() {
            scene.pov_entry_id = None;
        } else {
            scene.pov_entry_id = Some(cleaned);
            if scene.pov_mode.as_deref() != Some("omniscient") {
                scene.pov_mode = Some("focal".to_string());
            }
        }
    }

    if let Some(raw_person) = narrative_person {
        let cleaned = raw_person.trim().to_ascii_lowercase();
        if cleaned.is_empty() || cleaned == "inherit" {
            scene.narrative_person = None;
        } else if matches!(cleaned.as_str(), "first" | "third") {
            scene.narrative_person = Some(cleaned);
        } else {
            return Err(AppError::Validation(format!(
                "Недопустимое лицо повествования: {raw_person}"
            )));
        }
    }

    if let Some(raw_tense) = narrative_tense {
        let cleaned = raw_tense.trim().to_ascii_lowercase();
        if cleaned.is_empty() || cleaned == "inherit" {
            scene.narrative_tense = None;
        } else if matches!(cleaned.as_str(), "past" | "present") {
            scene.narrative_tense = Some(cleaned);
        } else {
            return Err(AppError::Validation(format!(
                "Недопустимое время повествования: {raw_tense}"
            )));
        }
    }

    let now = Utc::now().to_rfc3339();
    scene.updated_at = now.clone();
    let is_closed_i64: i64 = if scene.is_closed { 1 } else { 0 };

    conn.execute(
        "
        UPDATE scenes
        SET title = ?1, context_mode = ?2, summary = ?3, is_closed = ?4,
            pov_mode = ?5, pov_entry_id = ?6, narrative_person = ?7,
            narrative_tense = ?8, updated_at = ?9
        WHERE id = ?10
        ",
        params![
            scene.title,
            scene.context_mode,
            scene.summary,
            is_closed_i64,
            scene.pov_mode,
            scene.pov_entry_id,
            scene.narrative_person,
            scene.narrative_tense,
            now,
            scene_id
        ],
    )?;

    if !was_closed && scene.is_closed {
        crate::commands::codex::mark_inactive_transient_npcs_stale(&conn, &scene.chat_id, &now)?;
    }

    Ok(scene)
}

#[tauri::command]
pub fn delete_scene(state: State<'_, AppState>, scene_id: String) -> Result<(), AppError> {
    let mut conn = state.lock_db()?;

    let target_info: Option<(String, i64)> = conn
        .query_row(
            "SELECT chat_id, order_index FROM scenes WHERE id = ?1",
            params![scene_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;

    let (chat_id, order_index) = target_info
        .ok_or_else(|| AppError::NotFound(format!("Сцена {scene_id} не найдена")))?;

    // Prefer previous scene; otherwise next scene; otherwise NULL
    let neighbor_id: Option<String> = conn
        .query_row(
            "
            SELECT id FROM scenes
            WHERE chat_id = ?1 AND id != ?2 AND order_index < ?3
            ORDER BY order_index DESC
            LIMIT 1
            ",
            params![chat_id, scene_id, order_index],
            |row| row.get(0),
        )
        .optional()?
        .or_else(|| {
            conn.query_row(
                "
                SELECT id FROM scenes
                WHERE chat_id = ?1 AND id != ?2
                ORDER BY order_index ASC
                LIMIT 1
                ",
                params![chat_id, scene_id],
                |row| row.get(0),
            )
            .optional()
            .unwrap_or(None)
        });

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;

    tx.execute(
        "UPDATE messages SET scene_id = ?1 WHERE scene_id = ?2",
        params![neighbor_id, scene_id],
    )?;
    tx.execute("DELETE FROM scenes WHERE id = ?1", params![scene_id])?;
    tx.execute(
        "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
        params![now, chat_id],
    )?;

    tx.commit()?;
    Ok(())
}

pub(crate) fn merge_prosemirror_docs(
    prev_json: Option<&str>,
    next_json: Option<&str>,
) -> Option<String> {
    let parse_content = |raw: Option<&str>| -> Vec<serde_json::Value> {
        let Some(s) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
            return Vec::new();
        };
        serde_json::from_str::<serde_json::Value>(s)
            .ok()
            .and_then(|v| v.get("content").and_then(|c| c.as_array()).cloned())
            .unwrap_or_default()
    };

    let mut combined = parse_content(prev_json);
    let next_nodes = parse_content(next_json);
    // Drop single trailing empty paragraph before appending non-empty content
    if !next_nodes.is_empty() && combined.len() == 1 {
        let is_empty_para = combined[0].get("type").and_then(|t| t.as_str()) == Some("paragraph")
            && combined[0].get("content").is_none();
        if is_empty_para {
            combined.clear();
        }
    }
    combined.extend(next_nodes);
    if combined.is_empty() {
        combined.push(serde_json::json!({ "type": "paragraph" }));
    }
    serde_json::to_string(&serde_json::json!({
        "type": "doc",
        "content": combined,
    }))
    .ok()
}

pub(crate) fn merge_scene_with_previous_internal(
    conn: &mut Connection,
    chat_id: &str,
    scene_id: &str,
) -> Result<Vec<Scene>, AppError> {
    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;

    let scenes = fetch_scenes_internal(&tx, chat_id)?;
    let target_idx = scenes
        .iter()
        .position(|s| s.id == scene_id)
        .ok_or_else(|| AppError::NotFound(format!("Сцена {scene_id} не найдена")))?;

    if target_idx == 0 {
        return Err(AppError::Validation(
            "Первую базовую сцену нельзя удалить или объединить с предыдущей".to_string(),
        ));
    }

    let prev_scene_id = scenes[target_idx - 1].id.clone();
    let was_last_scene = target_idx + 1 == scenes.len();

    // 1. Move all messages, encounter logs, and Story AI spans from target_scene into prev_scene
    tx.execute(
        "UPDATE messages SET scene_id = ?1 WHERE chat_id = ?2 AND scene_id = ?3",
        params![prev_scene_id, chat_id, scene_id],
    )?;
    tx.execute(
        "UPDATE encounter_logs SET scene_id = ?1 WHERE chat_id = ?2 AND scene_id = ?3",
        params![prev_scene_id, chat_id, scene_id],
    )?;
    tx.execute(
        "UPDATE story_ai_spans SET scene_id = ?1 WHERE chat_id = ?2 AND scene_id = ?3",
        params![prev_scene_id, chat_id, scene_id],
    )?;

    // Merge Story document_json / document_text if both scenes have rich-text documents
    let prev_scene = &scenes[target_idx - 1];
    let target_scene = &scenes[target_idx];
    if prev_scene.document_json.is_some() || target_scene.document_json.is_some() {
        let merged_text = match (
            prev_scene.document_text.trim().is_empty(),
            target_scene.document_text.trim().is_empty(),
        ) {
            (true, true) => String::new(),
            (true, false) => target_scene.document_text.clone(),
            (false, true) => prev_scene.document_text.clone(),
            (false, false) => format!(
                "{}\n\n{}",
                prev_scene.document_text.trim_end(),
                target_scene.document_text.trim_start()
            ),
        };
        let merged_json = merge_prosemirror_docs(
            prev_scene.document_json.as_deref(),
            target_scene.document_json.as_deref(),
        );
        tx.execute(
            "UPDATE scenes SET document_json = ?1, document_text = ?2, updated_at = ?3 WHERE id = ?4",
            params![merged_json, merged_text, now, prev_scene_id],
        )?;
    }

    // 2. Dismiss any pending Archivist patches from the canceled scene split
    tx.execute(
        "
        UPDATE archivist_patches
        SET status = 'rejected'
        WHERE chat_id = ?1
          AND status = 'pending'
          AND (scene_id = ?2 OR (?3 = 1 AND scene_id = ?4))
        ",
        params![
            chat_id,
            scene_id,
            if was_last_scene { 1i64 } else { 0i64 },
            prev_scene_id
        ],
    )?;

    // 3. If target_scene was the latest/active scene, reopen prev_scene as 'full' and drop stale summary
    if was_last_scene {
        tx.execute(
            "
            UPDATE scenes
            SET context_mode = 'full',
                summary = '',
                is_closed = 0,
                updated_at = ?1
            WHERE id = ?2 AND chat_id = ?3
            ",
            params![now, prev_scene_id, chat_id],
        )?;
    }

    // 4. Delete target_scene and compact order_index for remaining scenes (1, 2, 3...)
    tx.execute(
        "DELETE FROM scenes WHERE id = ?1 AND chat_id = ?2",
        params![scene_id, chat_id],
    )?;

    let mut next_order = 1i64;
    for scene in scenes.iter().filter(|s| s.id != scene_id) {
        if scene.order_index != next_order {
            tx.execute(
                "UPDATE scenes SET order_index = ?1, updated_at = ?2 WHERE id = ?3",
                params![next_order, now, scene.id],
            )?;
        }
        next_order += 1;
    }

    tx.execute(
        "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
        params![now, chat_id],
    )?;

    tx.commit()?;
    fetch_scenes_internal(conn, chat_id)
}

#[tauri::command]
pub fn merge_scene_with_previous(
    state: State<'_, AppState>,
    chat_id: String,
    scene_id: String,
) -> Result<Vec<Scene>, AppError> {
    let mut conn = state.lock_db()?;
    merge_scene_with_previous_internal(&mut conn, &chat_id, &scene_id)
}

#[tauri::command]
pub fn set_message_context_flag(
    state: State<'_, AppState>,
    message_id: String,
    context_flag: String,
    ooc_ttl: Option<i32>,
) -> Result<Message, AppError> {
    if !matches!(
        context_flag.as_str(),
        "normal" | "pinned" | "muted" | "ooc"
    ) {
        return Err(AppError::Validation(format!(
            "Недопустимый context_flag: {context_flag}"
        )));
    }

    let mut conn = state.lock_db()?;
    let mut msg = fetch_message_by_id(&conn, &message_id)?;

    let resolved_ttl = if context_flag == "ooc" {
        if let Some(ttl) = ooc_ttl {
            Some(ttl.max(0))
        } else {
            let gm_raw: String = conn
                .query_row(
                    "SELECT gm_config_json FROM chats WHERE id = ?1",
                    params![msg.chat_id],
                    |r| r.get(0),
                )
                .unwrap_or_default();
            let default_ttl = parse_gm_config_str(&gm_raw)
                .map(|c| c.default_ooc_ttl)
                .unwrap_or(2);
            Some(default_ttl.max(1))
        }
    } else {
        None
    };

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE messages SET context_flag = ?1, ooc_ttl = ?2, updated_at = ?3 WHERE id = ?4",
        params![context_flag, resolved_ttl, now, message_id],
    )?;
    tx.execute(
        "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
        params![now, msg.chat_id],
    )?;
    tx.commit()?;

    msg.context_flag = context_flag;
    msg.ooc_ttl = resolved_ttl;
    msg.updated_at = now;
    Ok(msg)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::chats::fetch_chat_messages_internal;
    use crate::db::init_db_in_memory;

    fn seed_chat_with_three_scenes(conn: &Connection) {
        let now = "2026-01-01T00:00:00Z";
        conn.execute(
            "INSERT INTO chats (id, title, mode, created_at, updated_at) VALUES ('c1', 'Кампания', 'gm', ?1, ?1)",
            params![now],
        )
        .unwrap();

        conn.execute(
            "INSERT INTO scenes (id, chat_id, order_index, title, context_mode, summary, is_closed, created_at, updated_at) VALUES ('s1', 'c1', 1, 'Глава 1', 'summary', 'Старая сводка 1', 1, '2026-01-01T00:00:01Z', ?1)",
            params![now],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO scenes (id, chat_id, order_index, title, context_mode, summary, is_closed, created_at, updated_at) VALUES ('s2', 'c1', 2, 'Глава 2', 'summary', 'Случайная сводка 2', 1, '2026-01-01T00:00:02Z', ?1)",
            params![now],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO scenes (id, chat_id, order_index, title, context_mode, summary, is_closed, created_at, updated_at) VALUES ('s3', 'c1', 3, 'Глава 3', 'full', '', 0, '2026-01-01T00:00:03Z', ?1)",
            params![now],
        )
        .unwrap();

        conn.execute(
            "INSERT INTO messages (id, chat_id, role, swipes_json, active_swipe, scene_id, context_flag, created_at, updated_at) VALUES ('m1', 'c1', 'assistant', '[\"Начало\"]', 0, 's1', 'normal', '2026-01-01T00:00:10Z', ?1)",
            params![now],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO messages (id, chat_id, role, swipes_json, active_swipe, scene_id, context_flag, created_at, updated_at) VALUES ('m2', 'c1', 'user', '[\"Ход во второй\"]', 0, 's2', 'normal', '2026-01-01T00:00:20Z', ?1)",
            params![now],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO messages (id, chat_id, role, swipes_json, active_swipe, scene_id, context_flag, created_at, updated_at) VALUES ('m3', 'c1', 'assistant', '[\"Ход в третьей\"]', 0, 's3', 'normal', '2026-01-01T00:00:30Z', ?1)",
            params![now],
        )
        .unwrap();
    }

    #[test]
    fn merge_scene_protects_first_scene() {
        let mut conn = init_db_in_memory().unwrap();
        seed_chat_with_three_scenes(&conn);

        let err = merge_scene_with_previous_internal(&mut conn, "c1", "s1").unwrap_err();
        assert!(matches!(err, AppError::Validation(_)));
        assert_eq!(fetch_scenes_internal(&conn, "c1").unwrap().len(), 3);
    }

    #[test]
    fn merge_last_scene_moves_messages_reopens_prev_as_full_and_clears_summary_and_patches() {
        let mut conn = init_db_in_memory().unwrap();
        seed_chat_with_three_scenes(&conn);

        conn.execute(
            "INSERT INTO archivist_patches (id, chat_id, scene_id, patch_json, status, created_at) VALUES ('p1', 'c1', 's2', '{}', 'pending', '2026-01-01T00:01:00Z')",
            [],
        )
        .unwrap();

        let remaining = merge_scene_with_previous_internal(&mut conn, "c1", "s3").unwrap();
        assert_eq!(remaining.len(), 2);
        assert_eq!(remaining[1].id, "s2");
        assert_eq!(remaining[1].order_index, 2);
        assert_eq!(remaining[1].context_mode, "full");
        assert_eq!(remaining[1].summary, "");
        assert!(!remaining[1].is_closed);

        let msgs = fetch_chat_messages_internal(&conn, "c1").unwrap();
        assert_eq!(msgs.len(), 3);
        assert_eq!(msgs[2].scene_id.as_deref(), Some("s2"));

        let active_id = resolve_active_scene_id(&conn, "c1").unwrap();
        assert_eq!(active_id.as_deref(), Some("s2"));

        let pending_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM archivist_patches WHERE chat_id = 'c1' AND status = 'pending'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(pending_count, 0);
    }

    #[test]
    fn merge_middle_scene_moves_messages_and_renumbers_following_scenes() {
        let mut conn = init_db_in_memory().unwrap();
        seed_chat_with_three_scenes(&conn);

        let remaining = merge_scene_with_previous_internal(&mut conn, "c1", "s2").unwrap();
        assert_eq!(remaining.len(), 2);
        assert_eq!(remaining[0].id, "s1");
        assert_eq!(remaining[0].order_index, 1);
        assert_eq!(remaining[1].id, "s3");
        assert_eq!(remaining[1].order_index, 2);
        assert!(!remaining[1].is_closed);

        let msgs = fetch_chat_messages_internal(&conn, "c1").unwrap();
        assert_eq!(msgs[1].scene_id.as_deref(), Some("s1"));
    }
}
