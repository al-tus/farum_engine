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
               summary, is_closed, created_at, updated_at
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

    let tx = conn.transaction()?;

    tx.execute(
        "
        INSERT INTO chats (
            id, character_id, title, mode, gm_config_json, created_at, updated_at
        ) VALUES (?1, NULL, ?2, 'gm', ?3, ?4, ?4)
        ",
        params![chat_id, resolved_title, gm_config_json, now],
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
            created_at: now.clone(),
            updated_at: now.clone(),
        });
    }

    tx.commit()?;

    Ok(Chat {
        id: chat_id,
        character_id: None,
        title: resolved_title,
        mode: "gm".to_string(),
        gm_config: Some(gm_config),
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
                   summary, is_closed, created_at, updated_at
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

    let now = Utc::now().to_rfc3339();
    scene.updated_at = now.clone();
    let is_closed_i64: i64 = if scene.is_closed { 1 } else { 0 };

    conn.execute(
        "
        UPDATE scenes
        SET title = ?1, context_mode = ?2, summary = ?3, is_closed = ?4, updated_at = ?5
        WHERE id = ?6
        ",
        params![
            scene.title,
            scene.context_mode,
            scene.summary,
            is_closed_i64,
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
