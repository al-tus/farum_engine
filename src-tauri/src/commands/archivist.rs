use chrono::Utc;
use rusqlite::{params, OptionalExtension};
use serde::Deserialize;
use tauri::State;
use uuid::Uuid;

use crate::commands::chats::fetch_chat_messages_internal;
use crate::commands::codex::{fetch_codex_entries_internal, parse_world_state_str};
use crate::commands::gm::{parse_gm_config_str, row_to_scene};
use crate::commands::settings::read_settings_from_dir;
use crate::error::AppError;
use crate::llm::archivist::{
    apply_archivist_patch_tx, build_archivist_prompts, build_summarize_scene_prompts,
    call_archivist_completion, extract_json_slice, parse_archivist_patch_json,
    resolve_archivist_endpoint, select_messages_for_scope,
};
use crate::llm::prompt_builder::SettingsSnapshot;
use crate::models::{
    ApplyPatchResult, ArchivistPatchPayload, ArchivistPatchRecord, ArchivistScope, Scene,
};
use crate::state::AppState;

#[derive(Debug, Deserialize)]
struct SummaryResponseJson {
    #[serde(alias = "sceneSummary", alias = "summary")]
    scene_summary: Option<String>,
}

#[tauri::command]
pub async fn test_archivist_connection(state: State<'_, AppState>) -> Result<String, AppError> {
    let settings = SettingsSnapshot::from_json_value(read_settings_from_dir(&state.app_data_dir)?);
    let (_, _, model_id) = resolve_archivist_endpoint(&settings)?;

    let raw = call_archivist_completion(
        &state.http_client,
        &settings,
        "Ответь строго валидным JSON-объектом вида {\"ok\": true} без пояснений.".to_string(),
        "Тест соединения Архивариуса. Верни строго {\"ok\": true}.".to_string(),
    )
    .await?;

    let slice = extract_json_slice(&raw).ok_or_else(|| {
        AppError::Network("Модель Архивариуса ответила, но не вернула JSON-объект.".to_string())
    })?;
    serde_json::from_str::<serde_json::Value>(slice).map_err(|e| {
        AppError::Network(format!(
            "Модель Архивариуса вернула невалидный JSON ({e})."
        ))
    })?;

    Ok(format!("Модель {model_id} ответила валидным JSON"))
}

#[tauri::command]
pub async fn run_archivist(
    state: State<'_, AppState>,
    chat_id: String,
    scope: ArchivistScope,
) -> Result<ArchivistPatchRecord, AppError> {
    let mut settings = SettingsSnapshot::from_json_value(read_settings_from_dir(&state.app_data_dir)?);

    let (
        chat_title,
        world_state,
        codex_entries,
        sys_prompt,
        user_prompt,
        target_scene_id,
        last_analyzed_msg_id,
    ) = {
        let conn = state.lock_db()?;
        crate::commands::personas::apply_chat_persona_to_settings(&conn, &chat_id, &mut settings)?;
        let row: Option<(String, String, String, String)> = conn
            .query_row(
                "SELECT title, mode, gm_config_json, world_state_json FROM chats WHERE id = ?1",
                params![chat_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()?;

        let (chat_title, chat_mode, gm_config_raw, world_state_raw) =
            row.ok_or_else(|| AppError::NotFound(format!("Чат {chat_id} не найден")))?;
        if chat_mode != "gm" {
            return Err(AppError::Validation(
                "Архивариус работает только в кампаниях GM-режима".to_string(),
            ));
        }

        let gm_config = parse_gm_config_str(&gm_config_raw).unwrap_or_default();
        let world_state = parse_world_state_str(&world_state_raw).unwrap_or_default();
        let codex_entries = fetch_codex_entries_internal(&conn, &chat_id)?;
        let all_messages = fetch_chat_messages_internal(&conn, &chat_id)?;

        let selected = select_messages_for_scope(&all_messages, &gm_config, &scope);
        if selected.is_empty() {
            return Err(AppError::Validation(
                "Нет новых каноничных сообщений для анализа Архивариусом.".to_string(),
            ));
        }

        let target_scene_id = match &scope {
            ArchivistScope::Scene { scene_id } => Some(scene_id.clone()),
            _ => selected.last().and_then(|m| m.scene_id.clone()),
        };
        let last_msg_id = selected.last().map(|m| m.id.clone());
        let include_scene_summary = matches!(scope, ArchivistScope::Scene { .. });

        let (sys_prompt, user_prompt) = build_archivist_prompts(
            &settings,
            &chat_title,
            &world_state,
            &codex_entries,
            &selected,
            include_scene_summary,
        );

        (
            chat_title,
            world_state,
            codex_entries,
            sys_prompt,
            user_prompt,
            target_scene_id,
            last_msg_id,
        )
    };
    let _ = (&chat_title, &world_state, &codex_entries);

    let raw_response =
        call_archivist_completion(&state.http_client, &settings, sys_prompt, user_prompt).await?;
    let patch = parse_archivist_patch_json(&raw_response)?;

    let mut conn = state.lock_db()?;
    let patch_id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let patch_json = serde_json::to_string(&patch)?;

    conn.execute(
        "
        INSERT INTO archivist_patches (id, chat_id, scene_id, patch_json, status, created_at)
        VALUES (?1, ?2, ?3, ?4, 'pending', ?5)
        ",
        params![patch_id, chat_id, target_scene_id, patch_json, now],
    )?;

    let final_status = if settings.archivist.auto_apply {
        apply_archivist_patch_tx(
            &mut conn,
            &patch_id,
            &chat_id,
            target_scene_id.as_deref(),
            last_analyzed_msg_id.as_deref(),
            &patch,
        )?;
        "applied".to_string()
    } else {
        "pending".to_string()
    };

    Ok(ArchivistPatchRecord {
        id: patch_id,
        chat_id,
        scene_id: target_scene_id,
        patch,
        status: final_status,
        created_at: now,
    })
}

#[tauri::command]
pub async fn summarize_scene(
    state: State<'_, AppState>,
    chat_id: String,
    scene_id: String,
) -> Result<Scene, AppError> {
    let mut settings = SettingsSnapshot::from_json_value(read_settings_from_dir(&state.app_data_dir)?);

    let (sys_prompt, user_prompt) = {
        let conn = state.lock_db()?;
        crate::commands::personas::apply_chat_persona_to_settings(&conn, &chat_id, &mut settings)?;
        let (chat_title, chat_mode): (String, String) = conn
            .query_row(
                "SELECT title, mode FROM chats WHERE id = ?1",
                params![chat_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?
            .ok_or_else(|| AppError::NotFound(format!("Чат {chat_id} не найден")))?;

        let scene = conn
            .query_row(
                "
                SELECT id, chat_id, order_index, title, location_id, context_mode,
                       summary, is_closed, pov_mode, pov_entry_id, narrative_person,
                       narrative_tense, document_json, document_text, created_at, updated_at
                FROM scenes
                WHERE id = ?1 AND chat_id = ?2
                ",
                params![scene_id, chat_id],
                row_to_scene,
            )
            .optional()?
            .ok_or_else(|| AppError::NotFound(format!("Сцена {scene_id} не найдена")))?;

        if chat_mode == "story" && !scene.document_text.trim().is_empty() {
            let synthetic = crate::models::Message {
                id: format!("doc-{}", scene.id),
                chat_id: chat_id.clone(),
                role: "assistant".to_string(),
                swipes: vec![scene.document_text.trim().to_string()],
                active_swipe: 0,
                model: None,
                token_count: None,
                scene_id: Some(scene.id.clone()),
                context_flag: "normal".to_string(),
                ooc_ttl: None,
                gm_hidden_notes: None,
                author_draft: None,
                turn_mode: None,
                created_at: scene.created_at.clone(),
                updated_at: scene.updated_at.clone(),
            };
            build_summarize_scene_prompts(&settings, &chat_title, &scene.title, &[&synthetic])
        } else {
            let all_messages = fetch_chat_messages_internal(&conn, &chat_id)?;
            let gm_config = parse_gm_config_str("{}").unwrap_or_default();
            let scope = ArchivistScope::Scene {
                scene_id: scene_id.clone(),
            };
            let mut selected = select_messages_for_scope(&all_messages, &gm_config, &scope);
            if chat_mode == "story" {
                selected.retain(|m| m.role == "assistant");
            }
            if selected.is_empty() {
                return Err(AppError::Validation(
                    "В этой сцене нет каноничных сообщений для сводки.".to_string(),
                ));
            }

            build_summarize_scene_prompts(&settings, &chat_title, &scene.title, &selected)
        }
    };

    let raw_response =
        call_archivist_completion(&state.http_client, &settings, sys_prompt, user_prompt).await?;
    let summary_text = if let Some(slice) = extract_json_slice(&raw_response) {
        if let Ok(parsed) = serde_json::from_str::<SummaryResponseJson>(slice) {
            parsed
                .scene_summary
                .unwrap_or_else(|| raw_response.trim().to_string())
        } else {
            raw_response.trim().to_string()
        }
    } else {
        raw_response.trim().to_string()
    };

    let trimmed_summary = summary_text.trim().to_string();
    if trimmed_summary.is_empty() {
        return Err(AppError::Network(
            "Архивариус вернул пустую сводку сцены.".to_string(),
        ));
    }

    let conn = state.lock_db()?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE scenes SET summary = ?1, updated_at = ?2 WHERE id = ?3 AND chat_id = ?4",
        params![trimmed_summary, now, scene_id, chat_id],
    )?;

    let updated = conn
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
        )?;

    Ok(updated)
}

#[tauri::command]
pub fn list_archivist_patches(
    state: State<'_, AppState>,
    chat_id: String,
    status: Option<String>,
) -> Result<Vec<ArchivistPatchRecord>, AppError> {
    let conn = state.lock_db()?;
    let mut records = Vec::new();

    let mut stmt = conn.prepare(
        "
        SELECT id, chat_id, scene_id, patch_json, status, created_at
        FROM archivist_patches
        WHERE chat_id = ?1
          AND (?2 IS NULL OR status = ?2)
        ORDER BY created_at DESC, rowid DESC
        ",
    )?;

    let status_param = status.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    let rows = stmt.query_map(params![chat_id, status_param], |row| {
        let patch_json: String = row.get("patch_json")?;
        let patch: ArchivistPatchPayload =
            serde_json::from_str(&patch_json).unwrap_or_default();
        Ok(ArchivistPatchRecord {
            id: row.get("id")?,
            chat_id: row.get("chat_id")?,
            scene_id: row.get("scene_id")?,
            patch,
            status: row.get("status")?,
            created_at: row.get("created_at")?,
        })
    })?;

    for r in rows {
        records.push(r?);
    }
    Ok(records)
}

#[tauri::command]
pub fn apply_archivist_patch(
    state: State<'_, AppState>,
    patch_id: String,
    curated_payload: ArchivistPatchPayload,
) -> Result<ApplyPatchResult, AppError> {
    let mut conn = state.lock_db()?;
    let patch_row: Option<(String, Option<String>, String)> = conn
        .query_row(
            "SELECT chat_id, scene_id, created_at FROM archivist_patches WHERE id = ?1",
            params![patch_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;

    let (chat_id, scene_id, created_at) = patch_row
        .ok_or_else(|| AppError::NotFound(format!("Патч Архивариуса {patch_id} не найден")))?;

    let last_analyzed_msg_id: Option<String> = if let Some(ref sid) = scene_id {
        conn.query_row(
            "
            SELECT id FROM messages
            WHERE chat_id = ?1 AND scene_id = ?2 AND context_flag NOT IN ('muted', 'ooc')
            ORDER BY created_at DESC, rowid DESC
            LIMIT 1
            ",
            params![chat_id, sid],
            |r| r.get(0),
        )
        .optional()?
    } else {
        conn.query_row(
            "
            SELECT id FROM messages
            WHERE chat_id = ?1 AND created_at <= ?2 AND context_flag NOT IN ('muted', 'ooc')
            ORDER BY created_at DESC, rowid DESC
            LIMIT 1
            ",
            params![chat_id, created_at],
            |r| r.get(0),
        )
        .optional()?
    };

    apply_archivist_patch_tx(
        &mut conn,
        &patch_id,
        &chat_id,
        scene_id.as_deref(),
        last_analyzed_msg_id.as_deref(),
        &curated_payload,
    )
}

#[tauri::command]
pub fn reject_archivist_patch(
    state: State<'_, AppState>,
    patch_id: String,
) -> Result<(), AppError> {
    let conn = state.lock_db()?;
    let affected = conn.execute(
        "UPDATE archivist_patches SET status = 'rejected' WHERE id = ?1",
        params![patch_id],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound(format!(
            "Патч Архивариуса {patch_id} не найден"
        )));
    }
    Ok(())
}
