use chrono::Utc;
use rusqlite::{params, OptionalExtension};
use tauri::State;
use uuid::Uuid;

use crate::commands::gm::resolve_active_scene_id;
use crate::error::AppError;
use crate::models::{
    normalize_narrative_person, normalize_narrative_tense, Chat, Message, Scene, StoryConfig,
    StoryTurnMode, WorldState,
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

    tx.execute(
        "
        INSERT INTO scenes (
            id, chat_id, order_index, title, location_id, context_mode,
            summary, is_closed, pov_mode, pov_entry_id, narrative_person,
            narrative_tense, created_at, updated_at
        ) VALUES (?1, ?2, 1, ?3, NULL, 'full', '', 0, NULL, NULL, NULL, NULL, ?4, ?4)
        ",
        params![scene_id, chat_id, chapter_title, now],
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
        created_at: now.clone(),
        updated_at: now.clone(),
    };

    let mut initial_messages = Vec::new();
    if let Some(opening_text) = opening_passage
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
    {
        let msg_id = Uuid::new_v4().to_string();
        let swipes = vec![opening_text];
        let swipes_json = serde_json::to_string(&swipes)?;

        tx.execute(
            "
            INSERT INTO messages (
                id, chat_id, role, swipes_json, active_swipe, model, token_count,
                scene_id, context_flag, ooc_ttl, author_draft, turn_mode, created_at, updated_at
            ) VALUES (?1, ?2, 'assistant', ?3, 0, NULL, NULL, ?4, 'normal', NULL, NULL, 'manual', ?5, ?5)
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
            turn_mode: Some(StoryTurnMode::Manual.as_str().to_string()),
            created_at: now.clone(),
            updated_at: now.clone(),
        });
    }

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
