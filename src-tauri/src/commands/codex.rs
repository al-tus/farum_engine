use std::collections::{HashMap, HashSet};

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Row};
use tauri::State;
use uuid::Uuid;

use crate::commands::chats::{fetch_chat_messages_internal, row_to_character};
use crate::commands::gm::{fetch_scenes_internal, parse_gm_config_str, resolve_active_scene_id};
use crate::commands::settings::read_settings_from_dir;
use crate::commands::story::parse_story_config_str;
use crate::error::AppError;
use crate::llm::prompt_builder::{
    build_gm_prompt, build_standard_preview, build_story_prompt, SettingsSnapshot,
};
use crate::models::{
    normalize_status_persistence, Character, CodexEntry, CodexLink, ContextPreview, EncounterLog,
    LinkedNpcItem, LinkedOtherItem, LocationDossier, NpcDynamicState, StoryTurnMode, WorldState,
};
use crate::state::AppState;

pub(crate) fn parse_world_state_str(raw: &str) -> Option<WorldState> {
    if raw.trim().is_empty() || raw.trim() == "{}" {
        return Some(WorldState::default());
    }
    serde_json::from_str::<WorldState>(raw).ok()
}

pub(crate) fn row_to_codex_entry(row: &Row<'_>) -> Result<CodexEntry, rusqlite::Error> {
    let aliases_json: String = row.get("aliases_json")?;
    let static_json: String = row.get("static_traits_json")?;
    let dynamic_json: String = row.get("dynamic_state_json")?;
    let active_i64: i64 = row.get("is_active_in_scene")?;
    let always_i64: i64 = row.get("always_include")?;
    let ai_i64: i64 = row.get("updated_by_ai")?;

    Ok(CodexEntry {
        id: row.get("id")?,
        chat_id: row.get("chat_id")?,
        entry_type: row.get("entry_type")?,
        name: row.get("name")?,
        aliases: serde_json::from_str(&aliases_json).unwrap_or_default(),
        static_traits: serde_json::from_str(&static_json)
            .unwrap_or_else(|_| serde_json::json!({})),
        dynamic_state: serde_json::from_str(&dynamic_json)
            .unwrap_or_else(|_| serde_json::json!({})),
        secret_notes: row.get("secret_notes")?,
        avatar_path: row.get("avatar_path")?,
        is_active_in_scene: active_i64 != 0,
        always_include: always_i64 != 0,
        updated_by_ai: ai_i64 != 0,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

fn row_to_codex_link(row: &Row<'_>) -> Result<CodexLink, rusqlite::Error> {
    Ok(CodexLink {
        id: row.get("id")?,
        chat_id: row.get("chat_id")?,
        source_id: row.get("source_id")?,
        target_id: row.get("target_id")?,
        relation_type: row.get("relation_type")?,
        note: row.get("note")?,
        created_at: row.get("created_at")?,
    })
}

fn row_to_encounter_log(row: &Row<'_>) -> Result<EncounterLog, rusqlite::Error> {
    Ok(EncounterLog {
        id: row.get("id")?,
        chat_id: row.get("chat_id")?,
        entry_id: row.get("entry_id")?,
        location_id: row.get("location_id")?,
        scene_id: row.get("scene_id")?,
        outcome: row.get("outcome")?,
        tone: row.get("tone")?,
        created_at: row.get("created_at")?,
    })
}

pub(crate) fn fetch_codex_entries_internal(
    conn: &Connection,
    chat_id: &str,
) -> Result<Vec<CodexEntry>, AppError> {
    let mut stmt = conn.prepare(
        "
        SELECT id, chat_id, entry_type, name, aliases_json, static_traits_json,
               dynamic_state_json, secret_notes, avatar_path, is_active_in_scene,
               always_include, updated_by_ai, created_at, updated_at
        FROM codex_entries
        WHERE chat_id = ?1
        ORDER BY is_active_in_scene DESC, always_include DESC, name ASC
        ",
    )?;
    let rows = stmt.query_map(params![chat_id], row_to_codex_entry)?;
    let mut out = Vec::new();
    for item in rows {
        out.push(item?);
    }
    Ok(out)
}

fn fetch_codex_entry_by_id(conn: &Connection, entry_id: &str) -> Result<CodexEntry, AppError> {
    conn.query_row(
        "
        SELECT id, chat_id, entry_type, name, aliases_json, static_traits_json,
               dynamic_state_json, secret_notes, avatar_path, is_active_in_scene,
               always_include, updated_by_ai, created_at, updated_at
        FROM codex_entries
        WHERE id = ?1
        ",
        params![entry_id],
        row_to_codex_entry,
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Запись Кодекса {entry_id} не найдена")))
}

pub(crate) fn world_location_changed(prev: &WorldState, next: &WorldState) -> bool {
    let id_changed = match next
        .current_location_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(new_id) => prev
            .current_location_id
            .as_deref()
            .map(str::trim)
            .map(|old_id| !old_id.eq_ignore_ascii_case(new_id))
            .unwrap_or(true),
        None => false,
    };

    let new_name = next.current_location_name.trim();
    let name_changed = if new_name.is_empty() {
        false
    } else {
        let old_name = prev.current_location_name.trim();
        !old_name.eq_ignore_ascii_case(new_name)
    };

    id_changed || name_changed
}

fn mark_npc_dynamic_json_stale_if_transient(raw_json: &str) -> Option<String> {
    let mut val: serde_json::Value = serde_json::from_str(raw_json).ok()?;
    let dyn_state: NpcDynamicState = serde_json::from_value(val.clone()).unwrap_or_default();
    let persistence = normalize_status_persistence(Some(&dyn_state.status_persistence));
    let has_status = dyn_state
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .is_some();

    if persistence != "transient" || !has_status || dyn_state.status_stale {
        return None;
    }

    if let Some(obj) = val.as_object_mut() {
        obj.insert(
            "statusPersistence".to_string(),
            serde_json::Value::String(persistence),
        );
        obj.insert("statusStale".to_string(), serde_json::Value::Bool(true));
        serde_json::to_string(&val).ok()
    } else {
        None
    }
}

pub(crate) fn mark_npc_status_stale_if_transient(
    conn: &Connection,
    entry_id: &str,
    now: &str,
) -> Result<bool, AppError> {
    let row: Option<(String, String)> = conn
        .query_row(
            "SELECT entry_type, dynamic_state_json FROM codex_entries WHERE id = ?1",
            params![entry_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;

    let Some((entry_type, dyn_raw)) = row else {
        return Ok(false);
    };
    if entry_type != "npc" {
        return Ok(false);
    }
    if let Some(updated_json) = mark_npc_dynamic_json_stale_if_transient(&dyn_raw) {
        conn.execute(
            "UPDATE codex_entries SET dynamic_state_json = ?1, updated_at = ?2 WHERE id = ?3",
            params![updated_json, now, entry_id],
        )?;
        return Ok(true);
    }
    Ok(false)
}

pub(crate) fn mark_inactive_transient_npcs_stale(
    conn: &Connection,
    chat_id: &str,
    now: &str,
) -> Result<usize, AppError> {
    let mut stmt = conn.prepare(
        "
        SELECT id, dynamic_state_json
        FROM codex_entries
        WHERE chat_id = ?1
          AND entry_type = 'npc'
          AND is_active_in_scene = 0
          AND always_include = 0
        ",
    )?;
    let rows = stmt.query_map(params![chat_id], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
    })?;

    let mut updates: Vec<(String, String)> = Vec::new();
    for item in rows {
        let (id, dyn_raw) = item?;
        if let Some(next_json) = mark_npc_dynamic_json_stale_if_transient(&dyn_raw) {
            updates.push((id, next_json));
        }
    }
    drop(stmt);

    let count = updates.len();
    for (id, next_json) in updates {
        conn.execute(
            "UPDATE codex_entries SET dynamic_state_json = ?1, updated_at = ?2 WHERE id = ?3",
            params![next_json, now, id],
        )?;
    }
    Ok(count)
}

#[tauri::command]
pub fn update_world_state(
    state: State<'_, AppState>,
    chat_id: String,
    world_state: WorldState,
) -> Result<(), AppError> {
    let conn = state.lock_db()?;
    update_world_state_internal(&conn, &chat_id, &world_state)
}

pub(crate) fn update_world_state_internal(
    conn: &Connection,
    chat_id: &str,
    world_state: &WorldState,
) -> Result<(), AppError> {
    let prev_raw: Option<String> = conn
        .query_row(
            "SELECT world_state_json FROM chats WHERE id = ?1",
            params![chat_id],
            |r| r.get(0),
        )
        .optional()?;

    let Some(prev_json) = prev_raw else {
        return Err(AppError::NotFound(format!("Чат {chat_id} не найден")));
    };
    let prev_ws = parse_world_state_str(&prev_json).unwrap_or_default();

    let json = serde_json::to_string(world_state)?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE chats SET world_state_json = ?1, updated_at = ?2 WHERE id = ?3",
        params![json, now, chat_id],
    )?;

    if world_location_changed(&prev_ws, world_state) {
        mark_inactive_transient_npcs_stale(conn, chat_id, &now)?;
    }

    Ok(())
}

#[tauri::command]
pub fn update_gm_scratchpad(
    state: State<'_, AppState>,
    chat_id: String,
    scratchpad: String,
) -> Result<(), AppError> {
    let now = Utc::now().to_rfc3339();
    let conn = state.lock_db()?;
    let affected = conn.execute(
        "UPDATE chats SET gm_scratchpad = ?1, updated_at = ?2 WHERE id = ?3",
        params![scratchpad, now, chat_id],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound(format!("Чат {chat_id} не найден")));
    }
    Ok(())
}

#[tauri::command]
pub fn list_codex_entries(
    state: State<'_, AppState>,
    chat_id: String,
    entry_type: Option<String>,
    search: Option<String>,
) -> Result<Vec<CodexEntry>, AppError> {
    let conn = state.lock_db()?;
    let entries = fetch_codex_entries_internal(&conn, &chat_id)?;
    let type_filter = entry_type.map(|t| t.trim().to_lowercase()).filter(|t| !t.is_empty());
    let search_filter = search.map(|s| s.trim().to_lowercase()).filter(|s| !s.is_empty());

    Ok(entries
        .into_iter()
        .filter(|e| {
            if let Some(ref tf) = type_filter {
                if e.entry_type.to_lowercase() != *tf {
                    return false;
                }
            }
            if let Some(ref needle) = search_filter {
                let haystack = format!(
                    "{} {} {} {}",
                    e.name,
                    e.aliases.join(" "),
                    e.static_traits,
                    e.dynamic_state
                )
                .to_lowercase();
                if !haystack.contains(needle) {
                    return false;
                }
            }
            true
        })
        .collect())
}

#[tauri::command]
pub fn upsert_codex_entry(
    state: State<'_, AppState>,
    entry: CodexEntry,
) -> Result<CodexEntry, AppError> {
    let conn = state.lock_db()?;
    upsert_codex_entry_internal(&conn, entry)
}

pub(crate) fn upsert_codex_entry_internal(
    conn: &Connection,
    mut entry: CodexEntry,
) -> Result<CodexEntry, AppError> {
    let trimmed_name = entry.name.trim().to_string();
    if trimmed_name.is_empty() {
        return Err(AppError::Validation(
            "Название записи Кодекса не может быть пустым".to_string(),
        ));
    }
    if !matches!(
        entry.entry_type.as_str(),
        "npc" | "location" | "faction" | "item" | "lore"
    ) {
        return Err(AppError::Validation(format!(
            "Недопустимый тип записи Кодекса: {}",
            entry.entry_type
        )));
    }
    entry.name = trimmed_name;

    let now = Utc::now().to_rfc3339();
    let is_new = entry.id.trim().is_empty();
    if is_new {
        entry.id = Uuid::new_v4().to_string();
    }
    if entry.created_at.trim().is_empty() {
        entry.created_at = now.clone();
    }
    entry.updated_at = now;

    if entry.entry_type == "npc" {
        let prev_dyn: Option<NpcDynamicState> = if !is_new {
            conn.query_row(
                "SELECT dynamic_state_json FROM codex_entries WHERE id = ?1",
                params![entry.id],
                |r| r.get::<_, String>(0),
            )
            .optional()?
            .and_then(|s| serde_json::from_str::<NpcDynamicState>(&s).ok())
        } else {
            None
        };

        let next_dyn: NpcDynamicState =
            serde_json::from_value(entry.dynamic_state.clone()).unwrap_or_default();
        let persistence = normalize_status_persistence(Some(&next_dyn.status_persistence));
        let next_status = next_dyn.status.as_deref().map(str::trim).unwrap_or("");
        let prev_status = prev_dyn
            .as_ref()
            .and_then(|d| d.status.as_deref())
            .map(str::trim)
            .unwrap_or("");

        let should_clear_stale = is_new
            || persistence == "anchored"
            || (!next_status.is_empty() && next_status != prev_status);

        if let Some(obj) = entry.dynamic_state.as_object_mut() {
            obj.insert(
                "statusPersistence".to_string(),
                serde_json::Value::String(persistence),
            );
            if should_clear_stale {
                obj.insert("statusStale".to_string(), serde_json::Value::Bool(false));
            }
        }
    }

    let aliases_json = serde_json::to_string(&entry.aliases)?;
    let static_json = serde_json::to_string(&entry.static_traits)?;
    let dynamic_json = serde_json::to_string(&entry.dynamic_state)?;
    let active_i64: i64 = if entry.is_active_in_scene { 1 } else { 0 };
    let always_i64: i64 = if entry.always_include { 1 } else { 0 };
    let ai_i64: i64 = if entry.updated_by_ai { 1 } else { 0 };

    conn.execute(
        "
        INSERT INTO codex_entries (
            id, chat_id, entry_type, name, aliases_json, static_traits_json,
            dynamic_state_json, secret_notes, avatar_path, is_active_in_scene,
            always_include, updated_by_ai, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
        ON CONFLICT(id) DO UPDATE SET
            entry_type = excluded.entry_type,
            name = excluded.name,
            aliases_json = excluded.aliases_json,
            static_traits_json = excluded.static_traits_json,
            dynamic_state_json = excluded.dynamic_state_json,
            secret_notes = excluded.secret_notes,
            avatar_path = excluded.avatar_path,
            is_active_in_scene = excluded.is_active_in_scene,
            always_include = excluded.always_include,
            updated_by_ai = excluded.updated_by_ai,
            updated_at = excluded.updated_at
        ",
        params![
            entry.id,
            entry.chat_id,
            entry.entry_type,
            entry.name,
            aliases_json,
            static_json,
            dynamic_json,
            entry.secret_notes,
            entry.avatar_path,
            active_i64,
            always_i64,
            ai_i64,
            entry.created_at,
            entry.updated_at,
        ],
    )?;

    Ok(entry)
}

#[tauri::command]
pub fn delete_codex_entry(state: State<'_, AppState>, entry_id: String) -> Result<(), AppError> {
    let conn = state.lock_db()?;
    let affected = conn.execute("DELETE FROM codex_entries WHERE id = ?1", params![entry_id])?;
    if affected == 0 {
        return Err(AppError::NotFound(format!(
            "Запись Кодекса {entry_id} не найдена"
        )));
    }
    Ok(())
}

#[tauri::command]
pub fn toggle_entry_active_in_scene(
    state: State<'_, AppState>,
    entry_id: String,
    is_active: bool,
) -> Result<CodexEntry, AppError> {
    let conn = state.lock_db()?;
    toggle_entry_active_in_scene_internal(&conn, &entry_id, is_active)
}

pub(crate) fn toggle_entry_active_in_scene_internal(
    conn: &Connection,
    entry_id: &str,
    is_active: bool,
) -> Result<CodexEntry, AppError> {
    let now = Utc::now().to_rfc3339();
    let active_i64: i64 = if is_active { 1 } else { 0 };
    let affected = conn.execute(
        "UPDATE codex_entries SET is_active_in_scene = ?1, updated_at = ?2 WHERE id = ?3",
        params![active_i64, now, entry_id],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound(format!(
            "Запись Кодекса {entry_id} не найдена"
        )));
    }
    if !is_active {
        mark_npc_status_stale_if_transient(conn, entry_id, &now)?;
    }
    fetch_codex_entry_by_id(conn, entry_id)
}

#[tauri::command]
pub fn acknowledge_ai_update(
    state: State<'_, AppState>,
    entry_id: String,
) -> Result<CodexEntry, AppError> {
    let conn = state.lock_db()?;
    let now = Utc::now().to_rfc3339();
    let affected = conn.execute(
        "UPDATE codex_entries SET updated_by_ai = 0, updated_at = ?1 WHERE id = ?2",
        params![now, entry_id],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound(format!(
            "Запись Кодекса {entry_id} не найдена"
        )));
    }
    fetch_codex_entry_by_id(&conn, &entry_id)
}

#[tauri::command]
pub fn create_codex_link(
    state: State<'_, AppState>,
    chat_id: String,
    source_id: String,
    target_id: String,
    relation_type: String,
    note: String,
) -> Result<CodexLink, AppError> {
    if source_id == target_id {
        return Err(AppError::Validation(
            "Нельзя связать запись Кодекса саму с собой".to_string(),
        ));
    }

    let conn = state.lock_db()?;
    let existing: Option<CodexLink> = conn
        .query_row(
            "
            SELECT id, chat_id, source_id, target_id, relation_type, note, created_at
            FROM codex_links
            WHERE chat_id = ?1
              AND ((source_id = ?2 AND target_id = ?3) OR (source_id = ?3 AND target_id = ?2))
              AND relation_type = ?4
            LIMIT 1
            ",
            params![chat_id, source_id, target_id, relation_type],
            row_to_codex_link,
        )
        .optional()?;

    if let Some(link) = existing {
        return Ok(link);
    }

    let link = CodexLink {
        id: Uuid::new_v4().to_string(),
        chat_id,
        source_id,
        target_id,
        relation_type,
        note,
        created_at: Utc::now().to_rfc3339(),
    };

    conn.execute(
        "
        INSERT INTO codex_links (id, chat_id, source_id, target_id, relation_type, note, created_at)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
        ",
        params![
            link.id,
            link.chat_id,
            link.source_id,
            link.target_id,
            link.relation_type,
            link.note,
            link.created_at,
        ],
    )?;

    Ok(link)
}

#[tauri::command]
pub fn delete_codex_link(state: State<'_, AppState>, link_id: String) -> Result<(), AppError> {
    let conn = state.lock_db()?;
    let affected = conn.execute("DELETE FROM codex_links WHERE id = ?1", params![link_id])?;
    if affected == 0 {
        return Err(AppError::NotFound(format!("Связь {link_id} не найдена")));
    }
    Ok(())
}

#[tauri::command]
pub fn list_entry_links(
    state: State<'_, AppState>,
    entry_id: String,
) -> Result<Vec<CodexLink>, AppError> {
    let conn = state.lock_db()?;
    let mut stmt = conn.prepare(
        "
        SELECT id, chat_id, source_id, target_id, relation_type, note, created_at
        FROM codex_links
        WHERE source_id = ?1 OR target_id = ?1
        ORDER BY created_at DESC, rowid DESC
        ",
    )?;
    let rows = stmt.query_map(params![entry_id], row_to_codex_link)?;
    let mut links = Vec::new();
    for l in rows {
        links.push(l?);
    }
    Ok(links)
}

pub(crate) fn build_location_dossier_internal(
    conn: &Connection,
    location_id: &str,
) -> Result<LocationDossier, AppError> {
    let location = fetch_codex_entry_by_id(conn, location_id)?;
    let all_entries = fetch_codex_entries_internal(conn, &location.chat_id)?;
    let entries_by_id: HashMap<String, CodexEntry> = all_entries
        .iter()
        .cloned()
        .map(|e| (e.id.clone(), e))
        .collect();

    // Collect deduplicated links: target_entry_id -> (relation_type, note)
    let mut seen_ids: HashSet<String> = HashSet::new();
    let mut relations: Vec<(String, String, String)> = Vec::new();

    // 1. Direct codex_links (either direction)
    let mut link_stmt = conn.prepare(
        "
        SELECT id, chat_id, source_id, target_id, relation_type, note, created_at
        FROM codex_links
        WHERE chat_id = ?1 AND (source_id = ?2 OR target_id = ?2)
        ORDER BY created_at DESC, rowid DESC
        ",
    )?;
    let links = link_stmt.query_map(params![location.chat_id, location_id], row_to_codex_link)?;
    for link_res in links {
        let link = link_res?;
        let other_id = if link.source_id == location_id {
            link.target_id
        } else {
            link.source_id
        };
        if other_id != location_id && seen_ids.insert(other_id.clone()) {
            relations.push((other_id, link.relation_type, link.note));
        }
    }

    // 2. encounter_logs referencing this location_id
    let mut enc_stmt = conn.prepare(
        "
        SELECT DISTINCT entry_id
        FROM encounter_logs
        WHERE chat_id = ?1 AND location_id = ?2
        ",
    )?;
    let enc_ids = enc_stmt.query_map(params![location.chat_id, location_id], |row| {
        row.get::<_, String>(0)
    })?;
    for eid_res in enc_ids {
        let eid = eid_res?;
        if eid != location_id && seen_ids.insert(eid.clone()) {
            relations.push((eid, "met_at".to_string(), String::new()));
        }
    }

    // 3. NPCs whose dynamicState.currentLocationId == location_id
    for entry in &all_entries {
        if entry.id == location_id || entry.entry_type != "npc" {
            continue;
        }
        let dyn_state: NpcDynamicState =
            serde_json::from_value(entry.dynamic_state.clone()).unwrap_or_default();
        if dyn_state.current_location_id.as_deref() == Some(location_id)
            && seen_ids.insert(entry.id.clone())
        {
            relations.push((entry.id.clone(), "located_in".to_string(), String::new()));
        }
    }

    let mut linked_npcs: Vec<LinkedNpcItem> = Vec::new();
    let mut other_linked_entries: Vec<LinkedOtherItem> = Vec::new();

    for (entry_id, relation_type, link_note) in relations {
        let Some(entry) = entries_by_id.get(&entry_id).cloned() else {
            continue;
        };
        if entry.entry_type == "npc" {
            let last_encounter: Option<EncounterLog> = conn
                .query_row(
                    "
                    SELECT id, chat_id, entry_id, location_id, scene_id, outcome, tone, created_at
                    FROM encounter_logs
                    WHERE entry_id = ?1
                    ORDER BY created_at DESC, rowid DESC
                    LIMIT 1
                    ",
                    params![entry.id],
                    row_to_encounter_log,
                )
                .optional()?;

            linked_npcs.push(LinkedNpcItem {
                entry,
                relation_type,
                link_note,
                last_encounter,
            });
        } else {
            other_linked_entries.push(LinkedOtherItem {
                entry,
                relation_type,
                link_note,
            });
        }
    }

    Ok(LocationDossier {
        location,
        linked_npcs,
        other_linked_entries,
    })
}

#[tauri::command]
pub fn get_location_dossier(
    state: State<'_, AppState>,
    location_id: String,
) -> Result<LocationDossier, AppError> {
    let conn = state.lock_db()?;
    build_location_dossier_internal(&conn, &location_id)
}

pub(crate) fn add_encounter_log_internal(
    conn: &mut Connection,
    chat_id: &str,
    entry_id: &str,
    location_id: Option<String>,
    scene_id: Option<String>,
    outcome: String,
    tone: String,
) -> Result<EncounterLog, AppError> {
    let trimmed_outcome = outcome.trim().to_string();
    if trimmed_outcome.is_empty() {
        return Err(AppError::Validation(
            "Описание итога встречи не может быть пустым".to_string(),
        ));
    }

    let mut entry = fetch_codex_entry_by_id(conn, entry_id)?;
    let now = Utc::now().to_rfc3339();
    let log = EncounterLog {
        id: Uuid::new_v4().to_string(),
        chat_id: chat_id.to_string(),
        entry_id: entry_id.to_string(),
        location_id: location_id.clone(),
        scene_id,
        outcome: trimmed_outcome.clone(),
        tone: if tone.trim().is_empty() {
            "neutral".to_string()
        } else {
            tone.trim().to_string()
        },
        created_at: now.clone(),
    };

    let tx = conn.transaction()?;

    tx.execute(
        "
        INSERT INTO encounter_logs (
            id, chat_id, entry_id, location_id, scene_id, outcome, tone, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
        ",
        params![
            log.id,
            log.chat_id,
            log.entry_id,
            log.location_id,
            log.scene_id,
            log.outcome,
            log.tone,
            log.created_at,
        ],
    )?;

    // Update NPC dynamic_state with lastEncounterSummary & relationshipTone
    if entry.entry_type == "npc" {
        let mut dyn_state: NpcDynamicState =
            serde_json::from_value(entry.dynamic_state.clone()).unwrap_or_default();
        dyn_state.last_encounter_summary = trimmed_outcome;
        dyn_state.relationship_tone = log.tone.clone();
        if let Some(ref loc_id) = location_id {
            if dyn_state.current_location_id.is_none() {
                dyn_state.current_location_id = Some(loc_id.clone());
            }
        }
        entry.dynamic_state = serde_json::to_value(&dyn_state)?;
        let dynamic_json = serde_json::to_string(&entry.dynamic_state)?;
        tx.execute(
            "UPDATE codex_entries SET dynamic_state_json = ?1, updated_at = ?2 WHERE id = ?3",
            params![dynamic_json, now, entry.id],
        )?;
    }

    // Ensure met_at link exists when location_id is provided
    if let Some(ref loc_id) = location_id {
        let link_exists: bool = tx.query_row(
            "
            SELECT EXISTS(
                SELECT 1 FROM codex_links
                WHERE chat_id = ?1
                  AND ((source_id = ?2 AND target_id = ?3) OR (source_id = ?3 AND target_id = ?2))
            )
            ",
            params![chat_id, entry_id, loc_id],
            |r| r.get(0),
        )?;

        if !link_exists {
            let link_id = Uuid::new_v4().to_string();
            tx.execute(
                "
                INSERT INTO codex_links (id, chat_id, source_id, target_id, relation_type, note, created_at)
                VALUES (?1, ?2, ?3, ?4, 'met_at', '', ?5)
                ",
                params![link_id, chat_id, entry_id, loc_id, now],
            )?;
        }
    }

    tx.commit()?;
    Ok(log)
}

#[tauri::command]
pub fn add_encounter_log(
    state: State<'_, AppState>,
    chat_id: String,
    entry_id: String,
    location_id: Option<String>,
    scene_id: Option<String>,
    outcome: String,
    tone: String,
) -> Result<EncounterLog, AppError> {
    let mut conn = state.lock_db()?;
    add_encounter_log_internal(&mut conn, &chat_id, &entry_id, location_id, scene_id, outcome, tone)
}

#[tauri::command]
pub fn list_encounter_logs(
    state: State<'_, AppState>,
    entry_id: String,
) -> Result<Vec<EncounterLog>, AppError> {
    let conn = state.lock_db()?;
    let mut stmt = conn.prepare(
        "
        SELECT id, chat_id, entry_id, location_id, scene_id, outcome, tone, created_at
        FROM encounter_logs
        WHERE entry_id = ?1
        ORDER BY created_at DESC, rowid DESC
        ",
    )?;
    let rows = stmt.query_map(params![entry_id], row_to_encounter_log)?;
    let mut logs = Vec::new();
    for l in rows {
        logs.push(l?);
    }
    Ok(logs)
}

#[tauri::command]
pub fn delete_encounter_log(state: State<'_, AppState>, log_id: String) -> Result<(), AppError> {
    let conn = state.lock_db()?;
    let affected = conn.execute("DELETE FROM encounter_logs WHERE id = ?1", params![log_id])?;
    if affected == 0 {
        return Err(AppError::NotFound(format!(
            "Запись встречи {log_id} не найдена"
        )));
    }
    Ok(())
}

#[tauri::command]
pub fn preview_context(
    state: State<'_, AppState>,
    chat_id: String,
) -> Result<ContextPreview, AppError> {
    let settings_val = read_settings_from_dir(&state.app_data_dir)?;
    let mut settings = SettingsSnapshot::from_json_value(settings_val);

    let conn = state.lock_db()?;
    crate::commands::personas::apply_chat_persona_to_settings(&conn, &chat_id, &mut settings)?;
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

    let history = fetch_chat_messages_internal(&conn, &chat_id)?;

    if chat_mode == "story" {
        let story_config = parse_story_config_str(&story_config_raw).unwrap_or_default();
        let world_state = parse_world_state_str(&world_state_raw).unwrap_or_default();
        let scenes = fetch_scenes_internal(&conn, &chat_id)?;
        let codex_entries = fetch_codex_entries_internal(&conn, &chat_id)?;
        let active_scene_id = resolve_active_scene_id(&conn, &chat_id)?;

        let built = build_story_prompt(
            &settings,
            &chat_title,
            &story_config,
            &world_state,
            &scenes,
            &codex_entries,
            &history,
            active_scene_id.as_deref(),
            StoryTurnMode::Continue,
            None,
        );
        return Ok(built.preview);
    }

    if chat_mode == "gm" {
        let gm_config = parse_gm_config_str(&gm_config_raw).unwrap_or_default();
        let world_state = parse_world_state_str(&world_state_raw).unwrap_or_default();
        let scenes = fetch_scenes_internal(&conn, &chat_id)?;
        let codex_entries = fetch_codex_entries_internal(&conn, &chat_id)?;

        let built = build_gm_prompt(
            &settings,
            &chat_title,
            &gm_config,
            &world_state,
            &gm_scratchpad,
            &scenes,
            &codex_entries,
            &history,
        );
        return Ok(built.preview);
    }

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

    Ok(build_standard_preview(&settings, character.as_ref(), &history))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::apply_migrations;

    #[test]
    fn location_dossier_aggregates_npcs_without_duplicates_and_includes_last_encounter() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        apply_migrations(&mut conn).unwrap();

        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO chats (id, character_id, title, mode, created_at, updated_at) VALUES ('c1', NULL, 'Кампания', 'gm', ?1, ?1)",
            params![now],
        )
        .unwrap();

        // Create 1 location + 2 NPCs
        conn.execute(
            "INSERT INTO codex_entries (id, chat_id, entry_type, name, static_traits_json, dynamic_state_json, created_at, updated_at) VALUES ('loc1', 'c1', 'location', 'Белый Порт', '{\"description\":\"Туманная гавань\"}', '{}', ?1, ?1)",
            params![now],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO codex_entries (id, chat_id, entry_type, name, static_traits_json, dynamic_state_json, created_at, updated_at) VALUES ('npc1', 'c1', 'npc', 'Капитан Орлов', '{\"role\":\"Контрабандист\",\"height\":\"182 см\"}', '{\"currentLocationId\":\"loc1\",\"relationshipTone\":\"tense\"}', ?1, ?1)",
            params![now],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO codex_entries (id, chat_id, entry_type, name, static_traits_json, dynamic_state_json, created_at, updated_at) VALUES ('npc2', 'c1', 'npc', 'Ирма', '{\"role\":\"Трактирщица\"}', '{}', ?1, ?1)",
            params![now],
        )
        .unwrap();

        // Link npc1 explicitly AND also add encounter log at loc1 (should NOT duplicate npc1)
        conn.execute(
            "INSERT INTO codex_links (id, chat_id, source_id, target_id, relation_type, note, created_at) VALUES ('l1', 'c1', 'npc1', 'loc1', 'stationed_at', 'У третьего причала', ?1)",
            params![now],
        )
        .unwrap();

        // Add encounter log for npc2 at loc1 (should auto-create met_at link and update npc2 dynamic_state)
        add_encounter_log_internal(
            &mut conn,
            "c1",
            "npc2",
            Some("loc1".to_string()),
            None,
            "Передала запечатанный конверт".to_string(),
            "friendly".to_string(),
        )
        .unwrap();

        let dossier = build_location_dossier_internal(&conn, "loc1").unwrap();
        assert_eq!(dossier.location.name, "Белый Порт");
        assert_eq!(dossier.linked_npcs.len(), 2);

        let orlov = dossier
            .linked_npcs
            .iter()
            .find(|n| n.entry.id == "npc1")
            .unwrap();
        assert_eq!(orlov.relation_type, "stationed_at");
        assert_eq!(orlov.link_note, "У третьего причала");

        let irma = dossier
            .linked_npcs
            .iter()
            .find(|n| n.entry.id == "npc2")
            .unwrap();
        assert_eq!(
            irma.last_encounter.as_ref().unwrap().outcome,
            "Передала запечатанный конверт"
        );
        assert_eq!(irma.entry.dynamic_state["relationshipTone"], "friendly");
    }

    #[test]
    fn test_transient_vs_anchored_status_decay() {
        use crate::llm::archivist::apply_archivist_patch_tx;
        use crate::models::{
            format_effective_npc_status, ArchivistPatchPayload, PatchEntryUpdate,
        };

        let mut conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        apply_migrations(&mut conn).unwrap();

        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO chats (id, character_id, title, mode, world_state_json, created_at, updated_at) VALUES ('c1', NULL, 'Кампания', 'gm', '{\"currentLocationName\":\"Ворота\"}', ?1, ?1)",
            params![now],
        )
        .unwrap();

        conn.execute(
            "INSERT INTO codex_entries (id, chat_id, entry_type, name, static_traits_json, dynamic_state_json, is_active_in_scene, always_include, created_at, updated_at) VALUES ('npc_tr', 'c1', 'npc', 'Стражник', '{}', '{\"status\":\"стоит у ворот\",\"statusPersistence\":\"transient\",\"statusStale\":false}', 1, 0, ?1, ?1)",
            params![now],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO codex_entries (id, chat_id, entry_type, name, static_traits_json, dynamic_state_json, is_active_in_scene, always_include, created_at, updated_at) VALUES ('npc_tr_idle', 'c1', 'npc', 'Гонец', '{}', '{\"status\":\"пьёт чай у причала\",\"statusPersistence\":\"transient\",\"statusStale\":false}', 0, 0, ?1, ?1)",
            params![now],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO codex_entries (id, chat_id, entry_type, name, static_traits_json, dynamic_state_json, is_active_in_scene, always_include, created_at, updated_at) VALUES ('npc_anch', 'c1', 'npc', 'Регистратор', '{}', '{\"status\":\"дежурит у ворот\",\"statusPersistence\":\"anchored\",\"statusStale\":false}', 1, 0, ?1, ?1)",
            params![now],
        )
        .unwrap();

        // 1. Removing transient NPC from scene sets statusStale = true
        let updated_tr = toggle_entry_active_in_scene_internal(&conn, "npc_tr", false).unwrap();
        let tr_dyn: NpcDynamicState =
            serde_json::from_value(updated_tr.dynamic_state.clone()).unwrap();
        assert!(tr_dyn.status_stale);
        assert_eq!(
            format_effective_npc_status(&tr_dyn),
            "Неизвестно (последний раз: стоит у ворот)"
        );

        // Removing anchored NPC from scene preserves statusStale = false
        let updated_anch =
            toggle_entry_active_in_scene_internal(&conn, "npc_anch", false).unwrap();
        let anch_dyn: NpcDynamicState =
            serde_json::from_value(updated_anch.dynamic_state.clone()).unwrap();
        assert!(!anch_dyn.status_stale);
        assert_eq!(format_effective_npc_status(&anch_dyn), "дежурит у ворот");

        // 2. Changing location in WorldState decays inactive transient NPCs, leaves anchored intact
        let next_ws = WorldState {
            current_location_name: "Таверна".to_string(),
            ..Default::default()
        };
        update_world_state_internal(&conn, "c1", &next_ws).unwrap();

        let idle_after = fetch_codex_entry_by_id(&conn, "npc_tr_idle").unwrap();
        let idle_dyn: NpcDynamicState =
            serde_json::from_value(idle_after.dynamic_state).unwrap();
        assert!(idle_dyn.status_stale);
        assert_eq!(
            format_effective_npc_status(&idle_dyn),
            "Неизвестно (последний раз: пьёт чай у причала)"
        );

        let anch_after = fetch_codex_entry_by_id(&conn, "npc_anch").unwrap();
        let anch_after_dyn: NpcDynamicState =
            serde_json::from_value(anch_after.dynamic_state).unwrap();
        assert!(!anch_after_dyn.status_stale);

        // 3. Updating status via upsert_codex_entry resets statusStale = false
        let mut manual_update = fetch_codex_entry_by_id(&conn, "npc_tr").unwrap();
        manual_update.dynamic_state["status"] = serde_json::json!("зашёл в таверну");
        let saved_manual = upsert_codex_entry_internal(&conn, manual_update).unwrap();
        let saved_dyn: NpcDynamicState =
            serde_json::from_value(saved_manual.dynamic_state).unwrap();
        assert!(!saved_dyn.status_stale);
        assert_eq!(format_effective_npc_status(&saved_dyn), "зашёл в таверну");

        // 4. Updating status via apply_archivist_patch resets statusStale = false
        let patch = ArchivistPatchPayload {
            entry_updates: vec![PatchEntryUpdate {
                target_entry_id: Some("npc_tr_idle".to_string()),
                target_name: "Гонец".to_string(),
                add_aliases: vec![],
                append_static_traits: None,
                update_dynamic_state: Some(serde_json::json!({
                    "status": "доставляет письмо на площадь",
                    "statusPersistence": "transient"
                })),
                hidden_motives: None,
                is_active_in_scene: None,
            }],
            ..Default::default()
        };
        apply_archivist_patch_tx(&mut conn, "p1", "c1", None, None, &patch).unwrap();
        let patched_idle = fetch_codex_entry_by_id(&conn, "npc_tr_idle").unwrap();
        let patched_dyn: NpcDynamicState =
            serde_json::from_value(patched_idle.dynamic_state).unwrap();
        assert!(!patched_dyn.status_stale);
        assert_eq!(
            format_effective_npc_status(&patched_dyn),
            "доставляет письмо на площадь"
        );
    }
}
