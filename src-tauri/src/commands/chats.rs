use std::fs;

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Row};
use tauri::State;
use uuid::Uuid;

use crate::commands::gm::{parse_gm_config_str, resolve_active_scene_id};
use crate::commands::story::parse_story_config_str;
use crate::error::AppError;
use crate::models::{Character, Chat, ChatSummary, DbStats, Message};
use crate::state::AppState;

pub(crate) fn row_to_character(row: &Row<'_>) -> Result<Character, rusqlite::Error> {
    let tags_json: String = row.get("tags_json")?;
    let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

    Ok(Character {
        id: row.get("id")?,
        name: row.get("name")?,
        tagline: row.get("tagline")?,
        description: row.get("description")?,
        personality: row.get("personality")?,
        scenario: row.get("scenario")?,
        first_message: row.get("first_message")?,
        example_dialogue: row.get("example_dialogue")?,
        system_prompt: row.get("system_prompt")?,
        post_history_instructions: row.get("post_history_instructions")?,
        avatar_path: row.get("avatar_path")?,
        tags,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

pub(crate) fn row_to_message(row: &Row<'_>) -> Result<Message, rusqlite::Error> {
    let swipes_json: String = row.get("swipes_json")?;
    let swipes: Vec<String> = serde_json::from_str(&swipes_json).unwrap_or_default();
    let active_swipe_raw: i64 = row.get("active_swipe")?;
    let active_swipe = usize::try_from(active_swipe_raw.max(0)).unwrap_or(0);

    Ok(Message {
        id: row.get("id")?,
        chat_id: row.get("chat_id")?,
        role: row.get("role")?,
        swipes,
        active_swipe,
        model: row.get("model")?,
        token_count: row.get("token_count")?,
        scene_id: row.get("scene_id")?,
        context_flag: row.get("context_flag")?,
        ooc_ttl: row.get("ooc_ttl")?,
        gm_hidden_notes: row.get("gm_hidden_notes")?,
        author_draft: row.get("author_draft")?,
        turn_mode: row.get("turn_mode")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

pub(crate) fn fetch_message_by_id(conn: &Connection, message_id: &str) -> Result<Message, AppError> {
    conn.query_row(
        "
        SELECT id, chat_id, role, swipes_json, active_swipe, model, token_count,
               scene_id, context_flag, ooc_ttl, gm_hidden_notes, author_draft, turn_mode,
               created_at, updated_at
        FROM messages
        WHERE id = ?1
        ",
        params![message_id],
        row_to_message,
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Сообщение {message_id} не найдено")))
}

pub(crate) fn fetch_chat_messages_internal(conn: &Connection, chat_id: &str) -> Result<Vec<Message>, AppError> {
    let mut stmt = conn.prepare(
        "
        SELECT id, chat_id, role, swipes_json, active_swipe, model, token_count,
               scene_id, context_flag, ooc_ttl, gm_hidden_notes, author_draft, turn_mode,
               created_at, updated_at
        FROM messages
        WHERE chat_id = ?1
        ORDER BY created_at ASC, rowid ASC
        ",
    )?;

    let rows = stmt.query_map(params![chat_id], row_to_message)?;
    let mut messages = Vec::new();
    for msg in rows {
        messages.push(msg?);
    }
    Ok(messages)
}

fn extract_active_swipe_preview(
    swipes_json: Option<String>,
    active_swipe: Option<i64>,
) -> Option<String> {
    let json = swipes_json?;
    let swipes: Vec<String> = serde_json::from_str(&json).ok()?;
    let idx = usize::try_from(active_swipe.unwrap_or(0).max(0)).unwrap_or(0);
    swipes
        .get(idx)
        .or_else(|| swipes.first())
        .map(|s| s.replace('*', "").split_whitespace().collect::<Vec<_>>().join(" "))
}

#[tauri::command]
pub fn list_characters(state: State<'_, AppState>) -> Result<Vec<Character>, AppError> {
    let conn = state.lock_db()?;
    let mut stmt = conn.prepare(
        "
        SELECT id, name, tagline, description, personality, scenario,
               first_message, example_dialogue, system_prompt, post_history_instructions,
               avatar_path, tags_json, created_at, updated_at
        FROM characters
        ORDER BY updated_at DESC, rowid ASC
        ",
    )?;

    let rows = stmt.query_map([], row_to_character)?;
    let mut characters = Vec::new();
    for ch in rows {
        characters.push(ch?);
    }
    Ok(characters)
}

#[tauri::command]
pub fn upsert_character(
    state: State<'_, AppState>,
    mut character: Character,
) -> Result<Character, AppError> {
    let trimmed_name = character.name.trim().to_string();
    if trimmed_name.is_empty() {
        return Err(AppError::Validation(
            "Имя персонажа не может быть пустым".to_string(),
        ));
    }
    character.name = trimmed_name;

    let now = Utc::now().to_rfc3339();
    if character.id.trim().is_empty() {
        character.id = Uuid::new_v4().to_string();
    }
    if character.created_at.trim().is_empty() {
        character.created_at = now.clone();
    }
    character.updated_at = now;

    let tags_json = serde_json::to_string(&character.tags)?;
    let conn = state.lock_db()?;

    conn.execute(
        "
        INSERT INTO characters (
            id, name, tagline, description, personality, scenario,
            first_message, example_dialogue, system_prompt, post_history_instructions,
            avatar_path, tags_json, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
        ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            tagline = excluded.tagline,
            description = excluded.description,
            personality = excluded.personality,
            scenario = excluded.scenario,
            first_message = excluded.first_message,
            example_dialogue = excluded.example_dialogue,
            system_prompt = excluded.system_prompt,
            post_history_instructions = excluded.post_history_instructions,
            avatar_path = excluded.avatar_path,
            tags_json = excluded.tags_json,
            updated_at = excluded.updated_at
        ",
        params![
            character.id,
            character.name,
            character.tagline,
            character.description,
            character.personality,
            character.scenario,
            character.first_message,
            character.example_dialogue,
            character.system_prompt,
            character.post_history_instructions,
            character.avatar_path,
            tags_json,
            character.created_at,
            character.updated_at,
        ],
    )?;

    Ok(character)
}

#[tauri::command]
pub fn delete_character(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    let conn = state.lock_db()?;
    let affected = conn.execute("DELETE FROM characters WHERE id = ?1", params![id])?;
    if affected == 0 {
        return Err(AppError::NotFound(format!("Персонаж {id} не найден")));
    }
    Ok(())
}

#[tauri::command]
pub fn list_chats(
    state: State<'_, AppState>,
    search: Option<String>,
) -> Result<Vec<ChatSummary>, AppError> {
    let conn = state.lock_db()?;
    let mut stmt = conn.prepare(
        "
        SELECT
            c.id,
            c.character_id,
            c.persona_id,
            c.title,
            c.mode,
            c.gm_config_json,
            c.story_config_json,
            c.world_state_json,
            c.gm_scratchpad,
            c.is_pinned,
            c.created_at,
            c.updated_at,
            ch.name AS character_name,
            ch.avatar_path AS character_avatar_path,
            (SELECT COUNT(*) FROM messages m WHERE m.chat_id = c.id) AS message_count,
            (
                SELECT m.swipes_json
                FROM messages m
                WHERE m.chat_id = c.id
                ORDER BY m.created_at DESC, m.rowid DESC
                LIMIT 1
            ) AS last_swipes_json,
            (
                SELECT m.active_swipe
                FROM messages m
                WHERE m.chat_id = c.id
                ORDER BY m.created_at DESC, m.rowid DESC
                LIMIT 1
            ) AS last_active_swipe,
            (
                SELECT s.document_text
                FROM scenes s
                WHERE s.chat_id = c.id AND trim(s.document_text) != ''
                ORDER BY s.order_index DESC, s.rowid DESC
                LIMIT 1
            ) AS last_story_doc_text
        FROM chats c
        LEFT JOIN characters ch ON ch.id = c.character_id
        ORDER BY c.updated_at DESC, c.rowid DESC
        ",
    )?;

    let normalized_search = search
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty());

    let rows = stmt.query_map([], |row| {
        let last_swipes_json: Option<String> = row.get("last_swipes_json")?;
        let last_active_swipe: Option<i64> = row.get("last_active_swipe")?;
        let last_story_doc_text: Option<String> = row.get("last_story_doc_text")?;
        let mode: String = row.get("mode")?;
        let preview = if mode == "story" {
            last_story_doc_text
                .as_deref()
                .map(|raw| {
                    let cleaned = raw
                        .replace('*', "")
                        .split_whitespace()
                        .collect::<Vec<_>>()
                        .join(" ");
                    let mut out: String = cleaned.chars().take(120).collect();
                    if cleaned.chars().count() > 120 {
                        out.push('…');
                    }
                    out
                })
                .filter(|s| !s.is_empty())
                .or_else(|| extract_active_swipe_preview(last_swipes_json, last_active_swipe))
        } else {
            extract_active_swipe_preview(last_swipes_json, last_active_swipe)
        };
        let gm_config_raw: String = row.get("gm_config_json")?;
        let story_config_raw: String = row.get("story_config_json")?;
        let world_state_raw: String = row.get("world_state_json")?;
        let gm_scratchpad_raw: String = row.get("gm_scratchpad")?;
        let gm_config = if mode == "gm" {
            parse_gm_config_str(&gm_config_raw)
        } else {
            None
        };
        let story_config = if mode == "story" {
            parse_story_config_str(&story_config_raw)
        } else {
            None
        };
        let world_state = if mode == "gm" || mode == "story" {
            crate::commands::codex::parse_world_state_str(&world_state_raw)
        } else {
            None
        };
        let gm_scratchpad = if mode == "gm" {
            Some(gm_scratchpad_raw)
        } else {
            None
        };
        let persona_id: Option<String> = if mode == "story" {
            None
        } else {
            row.get("persona_id")?
        };

        Ok(ChatSummary {
            id: row.get("id")?,
            character_id: row.get("character_id")?,
            persona_id,
            title: row.get("title")?,
            mode,
            gm_config,
            story_config,
            world_state,
            gm_scratchpad,
            character_name: row.get("character_name")?,
            character_avatar_path: row.get("character_avatar_path")?,
            last_message_preview: preview,
            message_count: row.get("message_count")?,
            is_pinned: row.get::<_, i64>("is_pinned").unwrap_or(0) != 0,
            created_at: row.get("created_at")?,
            updated_at: row.get("updated_at")?,
        })
    })?;

    let mut summaries = Vec::new();
    for item in rows {
        let summary = item?;
        if let Some(ref needle) = normalized_search {
            let matches_meta = summary.title.to_lowercase().contains(needle)
                || summary
                    .character_name
                    .as_deref()
                    .unwrap_or("")
                    .to_lowercase()
                    .contains(needle)
                || summary
                    .last_message_preview
                    .as_deref()
                    .unwrap_or("")
                    .to_lowercase()
                    .contains(needle);

            if matches_meta {
                summaries.push(summary);
                continue;
            }

            let has_matching_message: bool = conn
                .query_row(
                    "
                    SELECT EXISTS(
                        SELECT 1 FROM messages
                        WHERE chat_id = ?1 AND lower(swipes_json) LIKE ?2
                    ) OR EXISTS(
                        SELECT 1 FROM scenes
                        WHERE chat_id = ?1 AND lower(document_text) LIKE ?2
                    )
                    ",
                    params![summary.id, format!("%{needle}%")],
                    |row| row.get(0),
                )
                .unwrap_or(false);

            if has_matching_message {
                summaries.push(summary);
            }
        } else {
            summaries.push(summary);
        }
    }

    Ok(summaries)
}

#[tauri::command]
pub fn create_chat(
    state: State<'_, AppState>,
    character_id: Option<String>,
    title: Option<String>,
) -> Result<Chat, AppError> {
    let mut conn = state.lock_db()?;
    let now = Utc::now().to_rfc3339();
    let chat_id = Uuid::new_v4().to_string();

    let (resolved_char_id, char_name, first_message): (
        Option<String>,
        Option<String>,
        Option<String>,
    ) = if let Some(cid) = character_id.filter(|s| !s.trim().is_empty()) {
        let found: Option<(String, String)> = conn
            .query_row(
                "SELECT name, first_message FROM characters WHERE id = ?1",
                params![cid],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;

        match found {
            Some((name, first_msg)) => (Some(cid), Some(name), Some(first_msg)),
            None => return Err(AppError::NotFound(format!("Персонаж {cid} не найден"))),
        }
    } else {
        (None, None, None)
    };

    let resolved_title = title
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .or(char_name)
        .unwrap_or_else(|| "Новый чат".to_string());

    let default_persona_id = crate::commands::personas::resolve_default_persona_id(&conn)?;

    let tx = conn.transaction()?;

    tx.execute(
        "INSERT INTO chats (id, character_id, persona_id, title, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
        params![chat_id, resolved_char_id, default_persona_id, resolved_title, now],
    )?;

    let mut initial_messages = Vec::new();
    if let Some(first_msg) = first_message.filter(|m| !m.trim().is_empty()) {
        let msg_id = Uuid::new_v4().to_string();
        let swipes = vec![first_msg];
        let swipes_json = serde_json::to_string(&swipes)?;

        tx.execute(
            "
            INSERT INTO messages (
                id, chat_id, role, swipes_json, active_swipe, model, token_count, created_at, updated_at
            ) VALUES (?1, ?2, 'assistant', ?3, 0, NULL, NULL, ?4, ?4)
            ",
            params![msg_id, chat_id, swipes_json, now],
        )?;

        initial_messages.push(Message {
            id: msg_id,
            chat_id: chat_id.clone(),
            role: "assistant".to_string(),
            swipes,
            active_swipe: 0,
            model: None,
            token_count: None,
            scene_id: None,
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
        character_id: resolved_char_id,
        persona_id: default_persona_id,
        title: resolved_title,
        mode: "standard".to_string(),
        gm_config: None,
        story_config: None,
        world_state: None,
        gm_scratchpad: None,
        scenes: Vec::new(),
        created_at: now.clone(),
        updated_at: now,
        messages: initial_messages,
    })
}

#[tauri::command]
pub fn rename_chat(
    state: State<'_, AppState>,
    chat_id: String,
    title: String,
) -> Result<(), AppError> {
    let trimmed = title.trim().to_string();
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "Название чата не может быть пустым".to_string(),
        ));
    }

    let now = Utc::now().to_rfc3339();
    let conn = state.lock_db()?;
    let affected = conn.execute(
        "UPDATE chats SET title = ?1, updated_at = ?2 WHERE id = ?3",
        params![trimmed, now, chat_id],
    )?;

    if affected == 0 {
        return Err(AppError::NotFound(format!("Чат {chat_id} не найден")));
    }

    Ok(())
}

#[tauri::command]
pub fn toggle_pin_chat(
    state: State<'_, AppState>,
    chat_id: String,
    pinned: bool,
) -> Result<(), AppError> {
    let conn = state.lock_db()?;
    let affected = conn.execute(
        "UPDATE chats SET is_pinned = ?1 WHERE id = ?2",
        params![if pinned { 1_i64 } else { 0_i64 }, chat_id],
    )?;

    if affected == 0 {
        return Err(AppError::NotFound(format!("Чат {chat_id} не найден")));
    }

    Ok(())
}

#[tauri::command]
pub fn delete_chat(state: State<'_, AppState>, chat_id: String) -> Result<(), AppError> {
    let conn = state.lock_db()?;
    let affected = conn.execute("DELETE FROM chats WHERE id = ?1", params![chat_id])?;
    if affected == 0 {
        return Err(AppError::NotFound(format!("Чат {chat_id} не найден")));
    }
    Ok(())
}

#[tauri::command]
pub fn get_chat_messages(
    state: State<'_, AppState>,
    chat_id: String,
) -> Result<Vec<Message>, AppError> {
    let conn = state.lock_db()?;
    let exists: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM chats WHERE id = ?1)",
        params![chat_id],
        |row| row.get(0),
    )?;

    if !exists {
        return Err(AppError::NotFound(format!("Чат {chat_id} не найден")));
    }

    fetch_chat_messages_internal(&conn, &chat_id)
}

#[tauri::command]
pub fn add_message(
    state: State<'_, AppState>,
    chat_id: String,
    role: String,
    content: String,
    model: Option<String>,
    scene_id: Option<String>,
    context_flag: Option<String>,
    ooc_ttl: Option<i32>,
) -> Result<Message, AppError> {
    if !matches!(role.as_str(), "system" | "user" | "assistant") {
        return Err(AppError::Validation(format!(
            "Недопустимая роль сообщения: {role}"
        )));
    }

    let resolved_flag = context_flag.unwrap_or_else(|| "normal".to_string());
    if !matches!(
        resolved_flag.as_str(),
        "normal" | "pinned" | "muted" | "ooc"
    ) {
        return Err(AppError::Validation(format!(
            "Недопустимый context_flag: {resolved_flag}"
        )));
    }

    let mut conn = state.lock_db()?;
    let chat_info: Option<(String, String)> = conn
        .query_row(
            "SELECT mode, gm_config_json FROM chats WHERE id = ?1",
            params![chat_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    let (chat_mode, gm_config_raw) =
        chat_info.ok_or_else(|| AppError::NotFound(format!("Чат {chat_id} не найден")))?;

    let resolved_scene_id = if scene_id.is_some() {
        scene_id
    } else if chat_mode == "gm" || chat_mode == "story" {
        resolve_active_scene_id(&conn, &chat_id)?
    } else {
        None
    };

    let resolved_ttl = if resolved_flag == "ooc" {
        if let Some(ttl) = ooc_ttl {
            Some(ttl.max(0))
        } else {
            let def_ttl = parse_gm_config_str(&gm_config_raw)
                .map(|c| c.default_ooc_ttl)
                .unwrap_or(2);
            Some(def_ttl.max(1))
        }
    } else {
        None
    };

    let now = Utc::now().to_rfc3339();
    let msg_id = Uuid::new_v4().to_string();
    let swipes = vec![content];
    let swipes_json = serde_json::to_string(&swipes)?;

    let tx = conn.transaction()?;
    tx.execute(
        "
        INSERT INTO messages (
            id, chat_id, role, swipes_json, active_swipe, model, token_count,
            scene_id, context_flag, ooc_ttl, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, 0, ?5, NULL, ?6, ?7, ?8, ?9, ?9)
        ",
        params![
            msg_id,
            chat_id,
            role,
            swipes_json,
            model,
            resolved_scene_id,
            resolved_flag,
            resolved_ttl,
            now
        ],
    )?;

    tx.execute(
        "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
        params![now, chat_id],
    )?;
    if role == "user" && chat_mode != "story" {
        crate::commands::personas::touch_chat_persona_last_used_tx(&tx, &chat_id, &now)?;
    }
    tx.commit()?;

    Ok(Message {
        id: msg_id,
        chat_id,
        role,
        swipes,
        active_swipe: 0,
        model,
        token_count: None,
        scene_id: resolved_scene_id,
        context_flag: resolved_flag,
        ooc_ttl: resolved_ttl,
        gm_hidden_notes: None,
        author_draft: None,
        turn_mode: None,
        created_at: now.clone(),
        updated_at: now,
    })
}

#[tauri::command]
pub fn update_message_content(
    state: State<'_, AppState>,
    message_id: String,
    content: String,
) -> Result<Message, AppError> {
    let mut conn = state.lock_db()?;
    let mut msg = fetch_message_by_id(&conn, &message_id)?;

    if msg.swipes.is_empty() {
        msg.swipes.push(content);
        msg.active_swipe = 0;
    } else {
        let idx = msg.active_swipe.min(msg.swipes.len() - 1);
        msg.swipes[idx] = content;
        msg.active_swipe = idx;
    }

    let now = Utc::now().to_rfc3339();
    let swipes_json = serde_json::to_string(&msg.swipes)?;
    let active_swipe_i64 = i64::try_from(msg.active_swipe).unwrap_or(0);

    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE messages SET swipes_json = ?1, active_swipe = ?2, updated_at = ?3 WHERE id = ?4",
        params![swipes_json, active_swipe_i64, now, message_id],
    )?;
    tx.execute(
        "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
        params![now, msg.chat_id],
    )?;
    tx.commit()?;

    msg.updated_at = now;
    Ok(msg)
}

#[tauri::command]
pub fn switch_message_swipe(
    state: State<'_, AppState>,
    message_id: String,
    swipe_index: usize,
) -> Result<Message, AppError> {
    let conn = state.lock_db()?;
    let mut msg = fetch_message_by_id(&conn, &message_id)?;

    if swipe_index >= msg.swipes.len() {
        return Err(AppError::Validation(format!(
            "Индекс свайпа {swipe_index} выходит за пределы ({})",
            msg.swipes.len()
        )));
    }

    let now = Utc::now().to_rfc3339();
    let swipe_i64 = i64::try_from(swipe_index).unwrap_or(0);

    conn.execute(
        "UPDATE messages SET active_swipe = ?1, updated_at = ?2 WHERE id = ?3",
        params![swipe_i64, now, message_id],
    )?;

    msg.active_swipe = swipe_index;
    msg.updated_at = now;
    Ok(msg)
}

#[tauri::command]
pub fn delete_message(
    state: State<'_, AppState>,
    message_id: String,
    cascade_after: bool,
) -> Result<(), AppError> {
    let mut conn = state.lock_db()?;

    let row_info: Option<(String, String, i64)> = conn
        .query_row(
            "SELECT chat_id, created_at, rowid FROM messages WHERE id = ?1",
            params![message_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .optional()?;

    let (chat_id, created_at, target_rowid) = row_info
        .ok_or_else(|| AppError::NotFound(format!("Сообщение {message_id} не найдено")))?;

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;

    if cascade_after {
        tx.execute(
            "
            DELETE FROM messages
            WHERE chat_id = ?1
              AND (created_at > ?2 OR (created_at = ?2 AND rowid >= ?3))
            ",
            params![chat_id, created_at, target_rowid],
        )?;
    } else {
        tx.execute("DELETE FROM messages WHERE id = ?1", params![message_id])?;
    }

    tx.execute(
        "UPDATE chats SET updated_at = ?1 WHERE id = ?2",
        params![now, chat_id],
    )?;
    tx.commit()?;

    Ok(())
}

#[tauri::command]
pub fn get_db_stats(state: State<'_, AppState>) -> Result<DbStats, AppError> {
    let conn = state.lock_db()?;
    let chats_count: i64 = conn.query_row("SELECT COUNT(*) FROM chats", [], |r| r.get(0))?;
    let messages_count: i64 = conn.query_row("SELECT COUNT(*) FROM messages", [], |r| r.get(0))?;
    let characters_count: i64 =
        conn.query_row("SELECT COUNT(*) FROM characters", [], |r| r.get(0))?;

    let main_size = fs::metadata(&state.db_path).map(|m| m.len()).unwrap_or(0);
    let wal_path = state.db_path.with_extension("db-wal");
    let wal_size = fs::metadata(&wal_path).map(|m| m.len()).unwrap_or(0);

    Ok(DbStats {
        db_path: state.db_path.to_string_lossy().to_string(),
        file_size_bytes: main_size + wal_size,
        chats_count,
        messages_count,
        characters_count,
    })
}
