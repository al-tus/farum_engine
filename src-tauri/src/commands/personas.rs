use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Row, Transaction};
use serde::Deserialize;
use tauri::State;
use uuid::Uuid;

use crate::commands::cards::cleanup_orphan_avatar_if_unused;
use crate::error::AppError;
use crate::llm::prompt_builder::{PersonaConfig, SettingsSnapshot};
use crate::models::Persona;
use crate::state::AppState;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersonaInput {
    pub id: Option<String>,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub private_note: String,
    pub avatar_path: Option<String>,
    pub is_default: Option<bool>,
}

pub(crate) fn row_to_persona(row: &Row<'_>) -> Result<Persona, rusqlite::Error> {
    let is_default_i64: i64 = row.get("is_default")?;
    Ok(Persona {
        id: row.get("id")?,
        name: row.get("name")?,
        description: row.get("description")?,
        private_note: row.get("private_note")?,
        avatar_path: row.get("avatar_path")?,
        is_default: is_default_i64 != 0,
        last_used_at: row.get("last_used_at")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

pub(crate) fn fetch_personas_internal(conn: &Connection) -> Result<Vec<Persona>, AppError> {
    let mut stmt = conn.prepare(
        "
        SELECT
            id, name, description, private_note, avatar_path,
            is_default, last_used_at, created_at, updated_at
        FROM personas
        ORDER BY last_used_at DESC, updated_at DESC, rowid DESC
        ",
    )?;
    let rows = stmt.query_map([], row_to_persona)?;
    let mut list = Vec::new();
    for item in rows {
        list.push(item?);
    }
    Ok(list)
}

pub(crate) fn resolve_default_persona_id(conn: &Connection) -> Result<Option<String>, AppError> {
    let explicit: Option<String> = conn
        .query_row(
            "
            SELECT id FROM personas
            WHERE is_default = 1
            ORDER BY last_used_at DESC, rowid DESC
            LIMIT 1
            ",
            [],
            |row| row.get(0),
        )
        .optional()?;
    if explicit.is_some() {
        return Ok(explicit);
    }

    let fallback: Option<String> = conn
        .query_row(
            "
            SELECT id FROM personas
            ORDER BY last_used_at DESC, rowid DESC
            LIMIT 1
            ",
            [],
            |row| row.get(0),
        )
        .optional()?;
    Ok(fallback)
}

/// Resolves ONLY LLM-safe persona fields (`name` and `description`) for a chat.
/// `private_note` is deliberately never queried or exposed here so it can never leak
/// into main completions, GM prompts, Context X-Ray, Archivist, or Reply Suggestions.
pub(crate) fn resolve_persona_config_for_chat(
    conn: &Connection,
    chat_id: &str,
) -> Result<Option<PersonaConfig>, AppError> {
    let chat_meta: Option<(String, Option<String>)> = conn
        .query_row(
            "SELECT mode, persona_id FROM chats WHERE id = ?1",
            params![chat_id],
            |row| Ok((row.get(0)?, row.get::<_, Option<String>>(1)?)),
        )
        .optional()?;

    let (chat_mode, bound_id) = match chat_meta {
        Some((mode, pid)) => (mode, pid),
        None => (String::new(), None),
    };

    // Story mode is strictly detached from player personas.
    if chat_mode == "story" {
        return Ok(None);
    }

    if let Some(pid) = bound_id {
        let found: Option<(String, String)> = conn
            .query_row(
                "SELECT name, description FROM personas WHERE id = ?1",
                params![pid],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        if let Some((name, description)) = found {
            return Ok(Some(PersonaConfig { name, description }));
        }
    }

    let fallback: Option<(String, String)> = conn
        .query_row(
            "
            SELECT name, description FROM personas
            ORDER BY is_default DESC, last_used_at DESC, rowid DESC
            LIMIT 1
            ",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;

    Ok(fallback.map(|(name, description)| PersonaConfig { name, description }))
}

pub(crate) fn apply_chat_persona_to_settings(
    conn: &Connection,
    chat_id: &str,
    settings: &mut SettingsSnapshot,
) -> Result<(), AppError> {
    let chat_mode: Option<String> = conn
        .query_row(
            "SELECT mode FROM chats WHERE id = ?1",
            params![chat_id],
            |row| row.get(0),
        )
        .optional()?;
    if chat_mode.as_deref() == Some("story") {
        settings.prompts.persona = PersonaConfig {
            name: String::new(),
            description: String::new(),
        };
        return Ok(());
    }
    if let Some(persona) = resolve_persona_config_for_chat(conn, chat_id)? {
        settings.prompts.persona = persona;
    }
    Ok(())
}

pub(crate) fn touch_chat_persona_last_used_tx(
    tx: &Transaction<'_>,
    chat_id: &str,
    now: &str,
) -> Result<(), AppError> {
    let bound_id: Option<String> = tx
        .query_row(
            "SELECT persona_id FROM chats WHERE id = ?1",
            params![chat_id],
            |row| row.get::<_, Option<String>>(0),
        )
        .optional()?
        .flatten();

    if let Some(pid) = bound_id {
        tx.execute(
            "UPDATE personas SET last_used_at = ?1 WHERE id = ?2",
            params![now, pid],
        )?;
    }
    Ok(())
}

fn upsert_persona_internal(
    conn: &mut Connection,
    input: PersonaInput,
) -> Result<(Persona, Option<String>), AppError> {
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::Validation(
            "Имя персоны не может быть пустым".to_string(),
        ));
    }

    let description = input.description.trim().to_string();
    let private_note = input.private_note.trim().to_string();
    let avatar_path = input
        .avatar_path
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let now = Utc::now().to_rfc3339();
    let id = input
        .id
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| Uuid::new_v4().to_string());

    let tx = conn.transaction()?;

    let existing: Option<(String, String, bool, Option<String>)> = tx
        .query_row(
            "SELECT created_at, last_used_at, is_default, avatar_path FROM personas WHERE id = ?1",
            params![id],
            |row| {
                let def: i64 = row.get(2)?;
                Ok((row.get(0)?, row.get(1)?, def != 0, row.get(3)?))
            },
        )
        .optional()?;

    let total_count: i64 = tx.query_row("SELECT COUNT(*) FROM personas", [], |row| row.get(0))?;

    let (created_at, last_used_at, final_is_default, removed_avatar) = match existing {
        Some((prev_created, prev_last_used, prev_default, prev_avatar)) => {
            // Preserve last_used_at on normal edits so cards in Settings do not jump around.
            let mut next_default = input.is_default.unwrap_or(prev_default);
            if total_count <= 1 {
                next_default = true;
            }
            if next_default {
                tx.execute("UPDATE personas SET is_default = 0 WHERE id != ?1", params![id])?;
            } else if prev_default {
                // Demoting the default persona -> promote the next most recently used persona.
                if let Some(next_id) = tx
                    .query_row(
                        "SELECT id FROM personas WHERE id != ?1 ORDER BY last_used_at DESC, rowid DESC LIMIT 1",
                        params![id],
                        |row| row.get::<_, String>(0),
                    )
                    .optional()?
                {
                    tx.execute(
                        "UPDATE personas SET is_default = 1 WHERE id = ?1",
                        params![next_id],
                    )?;
                } else {
                    next_default = true;
                }
            }

            let old_to_clean = match prev_avatar {
                Some(prev) if avatar_path.as_deref() != Some(prev.as_str()) => Some(prev),
                _ => None,
            };

            tx.execute(
                "
                UPDATE personas
                SET name = ?1, description = ?2, private_note = ?3, avatar_path = ?4,
                    is_default = ?5, updated_at = ?6
                WHERE id = ?7
                ",
                params![
                    name,
                    description,
                    private_note,
                    avatar_path,
                    if next_default { 1i64 } else { 0i64 },
                    now,
                    id,
                ],
            )?;

            (prev_created, prev_last_used, next_default, old_to_clean)
        }
        None => {
            let next_default = if total_count == 0 {
                true
            } else {
                input.is_default.unwrap_or(false)
            };
            if next_default {
                tx.execute("UPDATE personas SET is_default = 0", [])?;
            }

            tx.execute(
                "
                INSERT INTO personas (
                    id, name, description, private_note, avatar_path,
                    is_default, last_used_at, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?7)
                ",
                params![
                    id,
                    name,
                    description,
                    private_note,
                    avatar_path,
                    if next_default { 1i64 } else { 0i64 },
                    now,
                ],
            )?;

            (now.clone(), now.clone(), next_default, None)
        }
    };

    tx.commit()?;

    let saved = Persona {
        id,
        name,
        description,
        private_note,
        avatar_path,
        is_default: final_is_default,
        last_used_at,
        created_at,
        updated_at: now,
    };

    Ok((saved, removed_avatar))
}

fn delete_persona_internal(
    conn: &mut Connection,
    id: &str,
) -> Result<(Vec<Persona>, Option<String>), AppError> {
    let total_count: i64 = conn.query_row("SELECT COUNT(*) FROM personas", [], |row| row.get(0))?;
    if total_count <= 1 {
        return Err(AppError::Validation(
            "Нельзя удалить единственную персону — в приложении должна оставаться хотя бы одна."
                .to_string(),
        ));
    }

    let target: Option<(bool, Option<String>)> = conn
        .query_row(
            "SELECT is_default, avatar_path FROM personas WHERE id = ?1",
            params![id],
            |row| {
                let def: i64 = row.get(0)?;
                Ok((def != 0, row.get(1)?))
            },
        )
        .optional()?;

    let (was_default, old_avatar) =
        target.ok_or_else(|| AppError::NotFound(format!("Персона {id} не найдена")))?;

    let tx = conn.transaction()?;

    let fallback_default_id: Option<String> = if was_default {
        tx.query_row(
            "
            SELECT id FROM personas
            WHERE id != ?1
            ORDER BY last_used_at DESC, rowid DESC
            LIMIT 1
            ",
            params![id],
            |row| row.get(0),
        )
        .optional()?
    } else {
        tx.query_row(
            "
            SELECT id FROM personas
            WHERE id != ?1
            ORDER BY is_default DESC, last_used_at DESC, rowid DESC
            LIMIT 1
            ",
            params![id],
            |row| row.get(0),
        )
        .optional()?
    };

    if let Some(ref replacement_id) = fallback_default_id {
        tx.execute(
            "UPDATE chats SET persona_id = ?1 WHERE persona_id = ?2 AND mode != 'story'",
            params![replacement_id, id],
        )?;
        if was_default {
            tx.execute(
                "UPDATE personas SET is_default = 1 WHERE id = ?1",
                params![replacement_id],
            )?;
        }
    }

    tx.execute("DELETE FROM personas WHERE id = ?1", params![id])?;
    tx.commit()?;

    let remaining = fetch_personas_internal(conn)?;
    Ok((remaining, old_avatar))
}

fn set_default_persona_internal(conn: &mut Connection, id: &str) -> Result<Vec<Persona>, AppError> {
    let exists: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM personas WHERE id = ?1)",
        params![id],
        |row| row.get(0),
    )?;
    if !exists {
        return Err(AppError::NotFound(format!("Персона {id} не найдена")));
    }

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;
    tx.execute("UPDATE personas SET is_default = 0", [])?;
    tx.execute(
        "UPDATE personas SET is_default = 1, last_used_at = ?1, updated_at = ?1 WHERE id = ?2",
        params![now, id],
    )?;
    tx.commit()?;

    fetch_personas_internal(conn)
}

fn set_chat_persona_internal(
    conn: &mut Connection,
    chat_id: &str,
    persona_id: &str,
) -> Result<Vec<Persona>, AppError> {
    let chat_mode: Option<String> = conn
        .query_row(
            "SELECT mode FROM chats WHERE id = ?1",
            params![chat_id],
            |row| row.get(0),
        )
        .optional()?;
    match chat_mode.as_deref() {
        None => return Err(AppError::NotFound(format!("Чат {chat_id} не найден"))),
        Some("story") => {
            return Err(AppError::Validation(
                "Режим Истории не использует персону игрока".to_string(),
            ));
        }
        _ => {}
    }

    let persona_exists: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM personas WHERE id = ?1)",
        params![persona_id],
        |row| row.get(0),
    )?;
    if !persona_exists {
        return Err(AppError::NotFound(format!(
            "Персона {persona_id} не найдена"
        )));
    }

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE chats SET persona_id = ?1 WHERE id = ?2",
        params![persona_id, chat_id],
    )?;
    tx.execute(
        "UPDATE personas SET last_used_at = ?1 WHERE id = ?2",
        params![now, persona_id],
    )?;
    tx.commit()?;

    fetch_personas_internal(conn)
}

#[tauri::command]
pub fn list_personas(state: State<'_, AppState>) -> Result<Vec<Persona>, AppError> {
    let conn = state.lock_db()?;
    fetch_personas_internal(&conn)
}

#[tauri::command]
pub fn upsert_persona(
    state: State<'_, AppState>,
    persona: PersonaInput,
) -> Result<Persona, AppError> {
    let mut conn = state.lock_db()?;
    let (saved, removed_avatar) = upsert_persona_internal(&mut conn, persona)?;
    if let Some(old_rel) = removed_avatar {
        cleanup_orphan_avatar_if_unused(&state.app_data_dir, &conn, &old_rel, None);
    }
    Ok(saved)
}

#[tauri::command]
pub fn delete_persona(
    state: State<'_, AppState>,
    id: String,
) -> Result<Vec<Persona>, AppError> {
    let mut conn = state.lock_db()?;
    let (remaining, old_avatar) = delete_persona_internal(&mut conn, &id)?;
    if let Some(old_rel) = old_avatar {
        cleanup_orphan_avatar_if_unused(&state.app_data_dir, &conn, &old_rel, None);
    }
    Ok(remaining)
}

#[tauri::command]
pub fn set_default_persona(
    state: State<'_, AppState>,
    id: String,
) -> Result<Vec<Persona>, AppError> {
    let mut conn = state.lock_db()?;
    set_default_persona_internal(&mut conn, &id)
}

#[tauri::command]
pub fn set_chat_persona(
    state: State<'_, AppState>,
    chat_id: String,
    persona_id: String,
) -> Result<Vec<Persona>, AppError> {
    let mut conn = state.lock_db()?;
    set_chat_persona_internal(&mut conn, &chat_id, &persona_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{init_db_in_memory, seed_initial_persona_from_values};
    use crate::llm::archivist::build_archivist_prompts;
    use crate::llm::prompt_builder::{build_completion_messages, build_gm_prompt};
    use crate::llm::suggestions::build_suggestions_messages;
    use crate::models::{GmConfig, Message, WorldState};

    #[test]
    fn seeds_legacy_persona_and_backfills_existing_chats() {
        let mut conn = init_db_in_memory().unwrap();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO chats (id, character_id, title, mode, created_at, updated_at) VALUES ('c1', NULL, 'Старый чат', 'standard', ?1, ?1)",
            params![now],
        )
        .unwrap();

        seed_initial_persona_from_values(&mut conn, Some("Артём"), Some("Детектив в плаще"))
            .unwrap();

        let personas = fetch_personas_internal(&conn).unwrap();
        assert_eq!(personas.len(), 1);
        assert_eq!(personas[0].name, "Артём");
        assert_eq!(personas[0].description, "Детектив в плаще");
        assert!(personas[0].is_default);

        let bound_id: Option<String> = conn
            .query_row("SELECT persona_id FROM chats WHERE id = 'c1'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(bound_id.as_deref(), Some(personas[0].id.as_str()));
    }

    #[test]
    fn prevents_deleting_last_persona_and_promotes_next_lru_when_deleting_default() {
        let mut conn = init_db_in_memory().unwrap();
        let (p1, _) = upsert_persona_internal(
            &mut conn,
            PersonaInput {
                id: Some("p1".to_string()),
                name: "Персона 1".to_string(),
                description: "Описание 1".to_string(),
                private_note: "Сеттинг 1".to_string(),
                avatar_path: None,
                is_default: Some(true),
            },
        )
        .unwrap();

        // Deleting sole persona must fail
        assert!(delete_persona_internal(&mut conn, &p1.id).is_err());

        // Add two more personas with explicit timestamps
        conn.execute(
            "INSERT INTO personas (id, name, description, private_note, avatar_path, is_default, last_used_at, created_at, updated_at)
             VALUES ('p2', 'Персона 2', 'Desc 2', 'Note 2', NULL, 0, '2026-01-02T00:00:00Z', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO personas (id, name, description, private_note, avatar_path, is_default, last_used_at, created_at, updated_at)
             VALUES ('p3', 'Персона 3', 'Desc 3', 'Note 3', NULL, 0, '2026-01-05T00:00:00Z', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')",
            [],
        )
        .unwrap();

        // Bind chat to p1
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO chats (id, character_id, persona_id, title, mode, created_at, updated_at) VALUES ('c1', NULL, 'p1', 'Чат', 'standard', ?1, ?1)",
            params![now],
        )
        .unwrap();

        // Deleting default p1 promotes p3 (most recently used) and reassigns c1 to p3
        let (remaining, _) = delete_persona_internal(&mut conn, "p1").unwrap();
        assert_eq!(remaining.len(), 2);
        let p3 = remaining.iter().find(|p| p.id == "p3").unwrap();
        assert!(p3.is_default);

        let reassigned: Option<String> = conn
            .query_row("SELECT persona_id FROM chats WHERE id = 'c1'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(reassigned.as_deref(), Some("p3"));
    }

    #[test]
    fn editing_persona_preserves_lru_order_while_chat_switch_bumps_to_top() {
        let mut conn = init_db_in_memory().unwrap();
        conn.execute(
            "INSERT INTO personas (id, name, description, private_note, avatar_path, is_default, last_used_at, created_at, updated_at)
             VALUES ('p_old', 'Старая', '', '', NULL, 1, '2025-01-01T00:00:00Z', '2025-01-01T00:00:00Z', '2025-01-01T00:00:00Z')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO personas (id, name, description, private_note, avatar_path, is_default, last_used_at, created_at, updated_at)
             VALUES ('p_new', 'Новая', '', '', NULL, 0, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')",
            [],
        )
        .unwrap();

        // Editing p_old should NOT change its last_used_at
        let (edited, _) = upsert_persona_internal(
            &mut conn,
            PersonaInput {
                id: Some("p_old".to_string()),
                name: "Старая (правки)".to_string(),
                description: "Новое описание".to_string(),
                private_note: "Заметка".to_string(),
                avatar_path: None,
                is_default: Some(true),
            },
        )
        .unwrap();
        assert_eq!(edited.last_used_at, "2025-01-01T00:00:00Z");

        let ordered = fetch_personas_internal(&conn).unwrap();
        assert_eq!(ordered[0].id, "p_new");
        assert_eq!(ordered[1].id, "p_old");

        // Switching a chat to p_old bumps p_old to #1 LRU
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO chats (id, character_id, persona_id, title, mode, created_at, updated_at) VALUES ('c1', NULL, 'p_new', 'Чат', 'standard', ?1, ?1)",
            params![now],
        )
        .unwrap();
        let after_switch = set_chat_persona_internal(&mut conn, "c1", "p_old").unwrap();
        assert_eq!(after_switch[0].id, "p_old");
    }

    #[test]
    fn private_note_never_leaks_to_any_llm_pipeline() {
        let mut conn = init_db_in_memory().unwrap();
        let secret_note = "SUPER_SECRET_PRIVATE_NOTE_DO_NOT_LEAK_991";
        upsert_persona_internal(
            &mut conn,
            PersonaInput {
                id: Some("p_secret".to_string()),
                name: "Каэль".to_string(),
                description: "Скрытный следопыт с севера.".to_string(),
                private_note: secret_note.to_string(),
                avatar_path: None,
                is_default: Some(true),
            },
        )
        .unwrap();

        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO chats (id, character_id, persona_id, title, mode, created_at, updated_at) VALUES ('c1', NULL, 'p_secret', 'Кампания', 'gm', ?1, ?1)",
            params![now],
        )
        .unwrap();

        let mut settings = SettingsSnapshot::from_json_value(serde_json::json!({}));
        apply_chat_persona_to_settings(&conn, "c1", &mut settings).unwrap();
        assert_eq!(settings.prompts.persona.name, "Каэль");
        assert_eq!(
            settings.prompts.persona.description,
            "Скрытный следопыт с севера."
        );

        let sample_msg = Message {
            id: "m1".to_string(),
            chat_id: "c1".to_string(),
            role: "assistant".to_string(),
            swipes: vec!["Привет, {{user}}!".to_string()],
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
            updated_at: now,
        };

        // 1. Standard completion
        let std_msgs = build_completion_messages(&settings, None, &[sample_msg.clone()]);
        let std_joined = std_msgs
            .iter()
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n");
        assert!(std_joined.contains("Каэль"));
        assert!(!std_joined.contains(secret_note));

        // 2. GM prompt
        let gm_built = build_gm_prompt(
            &settings,
            "Кампания",
            &GmConfig::default(),
            &WorldState::default(),
            "",
            &[],
            &[],
            &[sample_msg.clone()],
        );
        let gm_joined = gm_built
            .llm_messages
            .iter()
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n");
        assert!(gm_joined.contains("Каэль"));
        assert!(!gm_joined.contains(secret_note));

        // 3. Suggestions prompt
        let sug_msgs = build_suggestions_messages(
            &settings,
            "gm",
            "Кампания",
            None,
            &WorldState::default(),
            &[],
            &[sample_msg.clone()],
            None,
        );
        let sug_joined = sug_msgs
            .iter()
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n");
        assert!(sug_joined.contains("Каэль"));
        assert!(!sug_joined.contains(secret_note));

        // 4. Archivist prompt
        let (arch_sys, arch_user) = build_archivist_prompts(
            &settings,
            "Кампания",
            &WorldState::default(),
            &[],
            &[&sample_msg],
            false,
        );
        assert!(arch_user.contains("Каэль") || arch_sys.contains("Каэль"));
        assert!(!arch_sys.contains(secret_note));
        assert!(!arch_user.contains(secret_note));
    }
}
