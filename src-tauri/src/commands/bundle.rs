use std::collections::HashMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

use crate::commands::chats::{fetch_chat_messages_internal, row_to_character};
use crate::commands::codex::{fetch_codex_entries_internal, parse_world_state_str};
use crate::commands::gm::{fetch_scenes_internal, parse_gm_config_str};
use crate::commands::story::{fetch_story_spans_internal, parse_story_config_str};
use crate::error::AppError;
use crate::models::{
    CodexEntry, CodexLink, EncounterLog, GmConfig, Message, Scene, StoryAiSpan, StoryConfig,
    WorldState,
};
use crate::state::AppState;

pub const BUNDLE_FORMAT: &str = "fatum_chat_bundle";
pub const BUNDLE_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BundleCharacter {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub tagline: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub personality: String,
    #[serde(default)]
    pub scenario: String,
    #[serde(default)]
    pub first_message: String,
    #[serde(default)]
    pub example_dialogue: String,
    #[serde(default)]
    pub system_prompt: String,
    #[serde(default)]
    pub post_history_instructions: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub avatar_base64: Option<String>,
    #[serde(default)]
    pub avatar_ext: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BundleAvatar {
    pub base64: String,
    pub ext: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct BundleCodex {
    pub entities: Vec<CodexEntry>,
    pub links: Vec<CodexLink>,
    pub encounters: Vec<EncounterLog>,
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub avatars: HashMap<String, BundleAvatar>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BundleChatMeta {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub gm_config: Option<GmConfig>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub story_config: Option<StoryConfig>,
    #[serde(default)]
    pub gm_scratchpad: Option<String>,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatBundle {
    pub format: String,
    pub version: u32,
    pub exported_at: String,
    pub mode: String,
    pub chat: BundleChatMeta,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub character: Option<BundleCharacter>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub scenes: Vec<Scene>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub story_spans: Vec<StoryAiSpan>,
    #[serde(default)]
    pub messages: Vec<Message>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub codex: Option<BundleCodex>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub world_state: Option<WorldState>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportBundleResult {
    pub file_name: String,
    pub json: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportBundleResult {
    pub chat_id: String,
    pub title: String,
    pub mode: String,
}

fn sanitize_filename(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .map(|c| {
            if matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
                || c.is_control()
            {
                '_'
            } else {
                c
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('.').trim();
    if trimmed.is_empty() {
        "chat-export".to_string()
    } else {
        trimmed.chars().take(64).collect()
    }
}

fn encode_local_avatar(
    app_data_dir: Option<&Path>,
    avatar_path: Option<&str>,
) -> (Option<String>, Option<String>) {
    let (Some(dir), Some(rel_str)) = (app_data_dir, avatar_path) else {
        return (None, None);
    };
    let rel = PathBuf::from(rel_str);
    if rel.is_absolute()
        || rel.components().any(|c| matches!(c, Component::ParentDir))
    {
        return (None, None);
    }
    let full = dir.join(&rel);
    let Ok(bytes) = fs::read(&full) else {
        return (None, None);
    };
    let ext = full
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_lowercase())
        .filter(|s| matches!(s.as_str(), "png" | "jpg" | "jpeg" | "webp"))
        .unwrap_or_else(|| "png".to_string());
    (Some(STANDARD.encode(&bytes)), Some(ext))
}

fn decode_and_save_avatar(
    app_data_dir: Option<&Path>,
    char_id: &str,
    b64: Option<&str>,
    ext: Option<&str>,
) -> Result<Option<String>, AppError> {
    let (Some(dir), Some(raw_b64)) = (app_data_dir, b64) else {
        return Ok(None);
    };
    let trimmed = raw_b64.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    let payload = if let Some((_, rest)) = trimmed.split_once(";base64,") {
        rest
    } else {
        trimmed
    };
    let Ok(bytes) = STANDARD.decode(payload) else {
        return Ok(None);
    };
    let safe_ext = ext
        .map(|s| s.trim().to_lowercase())
        .filter(|s| matches!(s.as_str(), "png" | "jpg" | "jpeg" | "webp"))
        .unwrap_or_else(|| "png".to_string());
    let avatars_dir = dir.join("avatars");
    fs::create_dir_all(&avatars_dir)?;
    let rel_path = format!("avatars/{char_id}.{safe_ext}");
    fs::write(dir.join(&rel_path), &bytes)?;
    Ok(Some(rel_path))
}

pub(crate) fn export_chat_bundle_internal(
    conn: &Connection,
    app_data_dir: Option<&Path>,
    chat_id: &str,
) -> Result<ExportBundleResult, AppError> {
    let row: Option<(
        Option<String>,
        String,
        String,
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
                   world_state_json, gm_scratchpad, created_at, updated_at
            FROM chats
            WHERE id = ?1
            ",
            params![chat_id],
            |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get(5)?,
                    r.get(6)?,
                    r.get(7)?,
                    r.get(8)?,
                ))
            },
        )
        .optional()?;

    let (
        character_id,
        title,
        mode,
        gm_config_raw,
        story_config_raw,
        world_state_raw,
        gm_scratchpad,
        created_at,
        updated_at,
    ) = row.ok_or_else(|| AppError::NotFound(format!("Чат {chat_id} не найден")))?;

    let character = if let Some(cid) = character_id {
        let ch_opt = conn
            .query_row(
                "
                SELECT id, name, tagline, description, personality, scenario,
                       first_message, example_dialogue, system_prompt, post_history_instructions,
                       avatar_path, tags_json, created_at, updated_at
                FROM characters WHERE id = ?1
                ",
                params![cid],
                row_to_character,
            )
            .optional()?;
        ch_opt.map(|ch| {
            let (avatar_base64, avatar_ext) =
                encode_local_avatar(app_data_dir, ch.avatar_path.as_deref());
            BundleCharacter {
                id: ch.id,
                name: ch.name,
                tagline: ch.tagline,
                description: ch.description,
                personality: ch.personality,
                scenario: ch.scenario,
                first_message: ch.first_message,
                example_dialogue: ch.example_dialogue,
                system_prompt: ch.system_prompt,
                post_history_instructions: ch.post_history_instructions,
                tags: ch.tags,
                avatar_base64,
                avatar_ext,
            }
        })
    } else {
        None
    };

    let messages = fetch_chat_messages_internal(conn, chat_id)?;

    let (gm_config, story_config, scratch_opt, scenes, codex, world_state) =
        if mode == "gm" || mode == "story" {
            let cfg = if mode == "gm" {
                parse_gm_config_str(&gm_config_raw)
            } else {
                None
            };
            let scfg = if mode == "story" {
                parse_story_config_str(&story_config_raw)
            } else {
                None
            };
            let scenes = fetch_scenes_internal(conn, chat_id)?;
            let entities = fetch_codex_entries_internal(conn, chat_id)?;

            let mut link_stmt = conn.prepare(
                "
                SELECT id, chat_id, source_id, target_id, relation_type, note, created_at
                FROM codex_links
                WHERE chat_id = ?1
                ORDER BY created_at ASC, rowid ASC
                ",
            )?;
            let links = link_stmt
                .query_map(params![chat_id], |r| {
                    Ok(CodexLink {
                        id: r.get("id")?,
                        chat_id: r.get("chat_id")?,
                        source_id: r.get("source_id")?,
                        target_id: r.get("target_id")?,
                        relation_type: r.get("relation_type")?,
                        note: r.get("note")?,
                        created_at: r.get("created_at")?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;

            let mut enc_stmt = conn.prepare(
                "
                SELECT id, chat_id, entry_id, location_id, scene_id, outcome, tone, created_at
                FROM encounter_logs
                WHERE chat_id = ?1
                ORDER BY created_at ASC, rowid ASC
                ",
            )?;
            let encounters = enc_stmt
                .query_map(params![chat_id], |r| {
                    Ok(EncounterLog {
                        id: r.get("id")?,
                        chat_id: r.get("chat_id")?,
                        entry_id: r.get("entry_id")?,
                        location_id: r.get("location_id")?,
                        scene_id: r.get("scene_id")?,
                        outcome: r.get("outcome")?,
                        tone: r.get("tone")?,
                        created_at: r.get("created_at")?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;

            let mut codex_avatars: HashMap<String, BundleAvatar> = HashMap::new();
            for e in &entities {
                if let (Some(base64), Some(ext)) =
                    encode_local_avatar(app_data_dir, e.avatar_path.as_deref())
                {
                    codex_avatars.insert(e.id.clone(), BundleAvatar { base64, ext });
                }
            }

            let ws = parse_world_state_str(&world_state_raw);
            let scratch = if mode == "gm" {
                Some(gm_scratchpad)
            } else {
                None
            };
            (
                cfg,
                scfg,
                scratch,
                scenes,
                Some(BundleCodex {
                    entities,
                    links,
                    encounters,
                    avatars: codex_avatars,
                }),
                ws,
            )
        } else {
            (None, None, None, Vec::new(), None, None)
        };

    let story_spans = if mode == "story" {
        fetch_story_spans_internal(conn, chat_id)?
    } else {
        Vec::new()
    };

    let safe_name = sanitize_filename(&title);
    let bundle = ChatBundle {
        format: BUNDLE_FORMAT.to_string(),
        version: BUNDLE_VERSION,
        exported_at: Utc::now().to_rfc3339(),
        mode,
        chat: BundleChatMeta {
            id: chat_id.to_string(),
            title,
            gm_config,
            story_config,
            gm_scratchpad: scratch_opt,
            created_at,
            updated_at,
        },
        character,
        scenes,
        story_spans,
        messages,
        codex,
        world_state,
    };

    let json = serde_json::to_string_pretty(&bundle)?;
    Ok(ExportBundleResult {
        file_name: format!("{safe_name}.fatum.json"),
        json,
    })
}

pub(crate) fn import_chat_bundle_internal(
    conn: &mut Connection,
    app_data_dir: Option<&Path>,
    json_content: &str,
) -> Result<ImportBundleResult, AppError> {
    let bundle: ChatBundle = serde_json::from_str(json_content).map_err(|e| {
        AppError::Validation(format!("Некорректный JSON файла экспорта: {e}"))
    })?;

    if bundle.format != BUNDLE_FORMAT {
        return Err(AppError::Validation(format!(
            "Неизвестный формат файла: ожидается '{BUNDLE_FORMAT}'"
        )));
    }
    if bundle.version != BUNDLE_VERSION {
        return Err(AppError::Validation(format!(
            "Неподдерживаемая версия бандла: {}",
            bundle.version
        )));
    }
    if !matches!(bundle.mode.as_str(), "standard" | "gm" | "story") {
        return Err(AppError::Validation(format!(
            "Недопустимый режим чата: {}",
            bundle.mode
        )));
    }

    let now = Utc::now().to_rfc3339();
    let new_chat_id = Uuid::new_v4().to_string();
    let imported_title = if bundle.chat.title.trim().is_empty() {
        "Импортированный чат".to_string()
    } else {
        bundle.chat.title.trim().to_string()
    };

    // Pre-generate UUID remapping tables so cross-references (cursor, locations, scenes) stay consistent
    let mut scene_id_map: HashMap<String, String> = HashMap::new();
    for s in &bundle.scenes {
        scene_id_map.insert(s.id.clone(), Uuid::new_v4().to_string());
    }

    let mut entity_id_map: HashMap<String, String> = HashMap::new();
    if let Some(ref codex) = bundle.codex {
        for e in &codex.entities {
            entity_id_map.insert(e.id.clone(), Uuid::new_v4().to_string());
        }
    }

    let mut message_id_map: HashMap<String, String> = HashMap::new();
    for m in &bundle.messages {
        message_id_map.insert(m.id.clone(), Uuid::new_v4().to_string());
    }

    // Remap GmConfig, StoryConfig & WorldState references
    let remapped_gm_config = bundle.chat.gm_config.clone().map(|mut cfg| {
        cfg.last_archived_message_id = cfg
            .last_archived_message_id
            .and_then(|old_id| message_id_map.get(&old_id).cloned());
        cfg
    });

    let remapped_story_config = bundle.chat.story_config.clone().map(|mut cfg| {
        cfg.default_pov_entry_id = cfg
            .default_pov_entry_id
            .and_then(|old_id| entity_id_map.get(&old_id).cloned());
        cfg.last_archived_message_id = cfg
            .last_archived_message_id
            .and_then(|old_id| message_id_map.get(&old_id).cloned());
        crate::commands::story::normalize_story_config(cfg)
    });

    let remapped_world_state = bundle.world_state.clone().map(|mut ws| {
        ws.current_location_id = ws
            .current_location_id
            .and_then(|old_id| entity_id_map.get(&old_id).cloned());
        ws
    });

    let tx = conn.transaction()?;

    // 1. Optional bundled character -> always insert fresh UUID copy so existing characters aren't overwritten
    let new_char_id = if let Some(ref ch) = bundle.character {
        let cid = Uuid::new_v4().to_string();
        let avatar_path = decode_and_save_avatar(
            app_data_dir,
            &cid,
            ch.avatar_base64.as_deref(),
            ch.avatar_ext.as_deref(),
        )?;
        let tags_json = serde_json::to_string(&ch.tags)?;
        tx.execute(
            "
            INSERT INTO characters (
                id, name, tagline, description, personality, scenario,
                first_message, example_dialogue, system_prompt, post_history_instructions,
                avatar_path, tags_json, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13)
            ",
            params![
                cid,
                if ch.name.trim().is_empty() {
                    "Персонаж".to_string()
                } else {
                    ch.name.trim().to_string()
                },
                ch.tagline,
                ch.description,
                ch.personality,
                ch.scenario,
                ch.first_message,
                ch.example_dialogue,
                ch.system_prompt,
                ch.post_history_instructions,
                avatar_path,
                tags_json,
                now,
            ],
        )?;
        Some(cid)
    } else {
        None
    };

    // 2. Insert chat row
    let gm_config_json = if bundle.mode == "gm" {
        serde_json::to_string(&remapped_gm_config.unwrap_or_default())?
    } else {
        "{}".to_string()
    };
    let story_config_json = if bundle.mode == "story" {
        serde_json::to_string(&remapped_story_config.unwrap_or_default())?
    } else {
        "{}".to_string()
    };
    let world_state_json = if bundle.mode == "gm" || bundle.mode == "story" {
        serde_json::to_string(&remapped_world_state.unwrap_or_default())?
    } else {
        "{}".to_string()
    };
    let gm_scratchpad = if bundle.mode == "gm" {
        bundle.chat.gm_scratchpad.clone().unwrap_or_default()
    } else {
        String::new()
    };
    let created_at = if bundle.chat.created_at.trim().is_empty() {
        now.clone()
    } else {
        bundle.chat.created_at.clone()
    };

    let persona_id = if bundle.mode == "story" {
        None
    } else {
        crate::commands::personas::resolve_default_persona_id(&tx)?
    };
    tx.execute(
        "
        INSERT INTO chats (
            id, character_id, persona_id, title, mode, gm_config_json,
            story_config_json, world_state_json, gm_scratchpad, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
        ",
        params![
            new_chat_id,
            new_char_id,
            persona_id,
            imported_title,
            bundle.mode,
            gm_config_json,
            story_config_json,
            world_state_json,
            gm_scratchpad,
            created_at,
            now,
        ],
    )?;

    // 3. Insert Codex entities first (scenes & encounters reference them)
    if let Some(ref codex) = bundle.codex {
        for e in &codex.entities {
            let new_eid = entity_id_map
                .get(&e.id)
                .cloned()
                .unwrap_or_else(|| Uuid::new_v4().to_string());
            let entry_type = match e.entry_type.as_str() {
                "npc" | "location" | "faction" | "item" | "lore" => e.entry_type.as_str(),
                _ => "lore",
            };
            let mut dyn_val = e.dynamic_state.clone();
            if let Some(obj) = dyn_val.as_object_mut() {
                if let Some(old_loc) = obj
                    .get("currentLocationId")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
                {
                    if let Some(new_loc) = entity_id_map.get(&old_loc) {
                        obj.insert(
                            "currentLocationId".to_string(),
                            serde_json::Value::String(new_loc.clone()),
                        );
                    } else {
                        obj.remove("currentLocationId");
                    }
                }
            }
            let imported_avatar_path = if let Some(av) = codex.avatars.get(&e.id) {
                decode_and_save_avatar(
                    app_data_dir,
                    &format!("codex-{new_eid}"),
                    Some(&av.base64),
                    Some(&av.ext),
                )?
            } else {
                None
            };
            tx.execute(
                "
                INSERT INTO codex_entries (
                    id, chat_id, entry_type, name, aliases_json, static_traits_json,
                    dynamic_state_json, secret_notes, avatar_path, is_active_in_scene,
                    always_include, updated_by_ai, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
                ",
                params![
                    new_eid,
                    new_chat_id,
                    entry_type,
                    e.name,
                    serde_json::to_string(&e.aliases)?,
                    serde_json::to_string(&e.static_traits)?,
                    serde_json::to_string(&dyn_val)?,
                    e.secret_notes,
                    imported_avatar_path,
                    if e.is_active_in_scene { 1i64 } else { 0i64 },
                    if e.always_include { 1i64 } else { 0i64 },
                    if e.updated_by_ai { 1i64 } else { 0i64 },
                    if e.created_at.is_empty() { &now } else { &e.created_at },
                    if e.updated_at.is_empty() { &now } else { &e.updated_at },
                ],
            )?;
        }
    }

    // 4. Insert scenes
    // Pre-generate new IDs for Story AI spans so document_json marks can be remapped cleanly
    let mut span_id_map: HashMap<String, String> = HashMap::new();
    for sp in &bundle.story_spans {
        span_id_map.insert(sp.id.clone(), Uuid::new_v4().to_string());
    }

    for s in &bundle.scenes {
        let new_sid = scene_id_map
            .get(&s.id)
            .cloned()
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        let remapped_loc = s
            .location_id
            .as_ref()
            .and_then(|old_loc| entity_id_map.get(old_loc).cloned());
        let remapped_pov_entry = s
            .pov_entry_id
            .as_ref()
            .and_then(|old_pov| entity_id_map.get(old_pov).cloned());
        let ctx_mode = match s.context_mode.as_str() {
            "full" | "summary" | "muted" => s.context_mode.as_str(),
            _ => "full",
        };
        let remapped_doc_json = s.document_json.as_ref().map(|raw| {
            let mut updated = raw.clone();
            for (old_id, new_id) in &span_id_map {
                updated = updated.replace(old_id, new_id);
            }
            updated
        });
        tx.execute(
            "
            INSERT INTO scenes (
                id, chat_id, order_index, title, location_id, context_mode,
                summary, is_closed, pov_mode, pov_entry_id, narrative_person,
                narrative_tense, document_json, document_text, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
            ",
            params![
                new_sid,
                new_chat_id,
                s.order_index,
                s.title,
                remapped_loc,
                ctx_mode,
                s.summary,
                if s.is_closed { 1i64 } else { 0i64 },
                s.pov_mode,
                remapped_pov_entry,
                s.narrative_person,
                s.narrative_tense,
                remapped_doc_json,
                s.document_text,
                if s.created_at.is_empty() { &now } else { &s.created_at },
                if s.updated_at.is_empty() { &now } else { &s.updated_at },
            ],
        )?;
    }

    // 4b. Insert Story AI spans
    for sp in &bundle.story_spans {
        let Some(new_sid) = scene_id_map.get(&sp.scene_id) else {
            continue;
        };
        let new_span_id = span_id_map
            .get(&sp.id)
            .cloned()
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        let active_i64 = i64::try_from(sp.active_swipe).unwrap_or(0);
        tx.execute(
            "
            INSERT INTO story_ai_spans (
                id, chat_id, scene_id, beat_text, turn_mode, swipes_json,
                active_swipe, model, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
            ",
            params![
                new_span_id,
                new_chat_id,
                new_sid,
                sp.beat_text,
                sp.turn_mode,
                serde_json::to_string(&sp.swipes)?,
                active_i64,
                sp.model,
                if sp.created_at.is_empty() { &now } else { &sp.created_at },
                if sp.updated_at.is_empty() { &now } else { &sp.updated_at },
            ],
        )?;
    }

    // 5. Insert messages
    for m in &bundle.messages {
        let new_mid = message_id_map
            .get(&m.id)
            .cloned()
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        let remapped_sid = m
            .scene_id
            .as_ref()
            .and_then(|old_sid| scene_id_map.get(old_sid).cloned());
        let role = match m.role.as_str() {
            "system" | "user" | "assistant" => m.role.as_str(),
            _ => "assistant",
        };
        let active_i64 = i64::try_from(m.active_swipe).unwrap_or(0);
        tx.execute(
            "
            INSERT INTO messages (
                id, chat_id, role, swipes_json, active_swipe, model, token_count,
                scene_id, context_flag, ooc_ttl, gm_hidden_notes, author_draft,
                turn_mode, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
            ",
            params![
                new_mid,
                new_chat_id,
                role,
                serde_json::to_string(&m.swipes)?,
                active_i64,
                m.model,
                m.token_count,
                remapped_sid,
                m.context_flag,
                m.ooc_ttl,
                m.gm_hidden_notes,
                m.author_draft,
                m.turn_mode,
                if m.created_at.is_empty() { &now } else { &m.created_at },
                if m.updated_at.is_empty() { &now } else { &m.updated_at },
            ],
        )?;
    }

    // 6. Insert links & encounter logs
    if let Some(ref codex) = bundle.codex {
        for l in &codex.links {
            let Some(new_src) = entity_id_map.get(&l.source_id) else {
                continue;
            };
            let Some(new_tgt) = entity_id_map.get(&l.target_id) else {
                continue;
            };
            tx.execute(
                "
                INSERT INTO codex_links (
                    id, chat_id, source_id, target_id, relation_type, note, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
                ",
                params![
                    Uuid::new_v4().to_string(),
                    new_chat_id,
                    new_src,
                    new_tgt,
                    l.relation_type,
                    l.note,
                    if l.created_at.is_empty() { &now } else { &l.created_at },
                ],
            )?;
        }

        for enc in &codex.encounters {
            let Some(new_entry_id) = entity_id_map.get(&enc.entry_id) else {
                continue;
            };
            let new_loc_id = enc
                .location_id
                .as_ref()
                .and_then(|old_id| entity_id_map.get(old_id).cloned());
            let new_scene_id = enc
                .scene_id
                .as_ref()
                .and_then(|old_id| scene_id_map.get(old_id).cloned());
            tx.execute(
                "
                INSERT INTO encounter_logs (
                    id, chat_id, entry_id, location_id, scene_id, outcome, tone, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                ",
                params![
                    Uuid::new_v4().to_string(),
                    new_chat_id,
                    new_entry_id,
                    new_loc_id,
                    new_scene_id,
                    enc.outcome,
                    enc.tone,
                    if enc.created_at.is_empty() { &now } else { &enc.created_at },
                ],
            )?;
        }
    }

    tx.commit()?;

    Ok(ImportBundleResult {
        chat_id: new_chat_id,
        title: imported_title,
        mode: bundle.mode,
    })
}

#[tauri::command]
pub fn export_chat_bundle(
    state: State<'_, AppState>,
    chat_id: String,
) -> Result<ExportBundleResult, AppError> {
    let conn = state.lock_db()?;
    export_chat_bundle_internal(&conn, Some(&state.app_data_dir), &chat_id)
}

#[tauri::command]
pub fn import_chat_bundle(
    state: State<'_, AppState>,
    json_content: String,
) -> Result<ImportBundleResult, AppError> {
    let mut conn = state.lock_db()?;
    import_chat_bundle_internal(&mut conn, Some(&state.app_data_dir), &json_content)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::codex::get_location_dossier;
    use crate::db::init_db_in_memory;
    use crate::models::NpcDynamicState;

    #[test]
    fn round_trip_export_and_import_gm_bundle_creates_independent_copy() {
        let mut conn = init_db_in_memory().unwrap();
        let now = Utc::now().to_rfc3339();

        let gm_cfg = GmConfig {
            system_prompt: "Секретный стиль ГМ".to_string(),
            last_archived_message_id: Some("msg_2".to_string()),
            ..Default::default()
        };
        let ws = WorldState {
            current_location_id: Some("loc_1".to_string()),
            current_location_name: "Порт Верда".to_string(),
            inventory: vec!["Компас".to_string()],
            active_quests: vec!["Найти капитана".to_string()],
            ..Default::default()
        };

        conn.execute(
            "INSERT INTO chats (id, title, mode, gm_config_json, world_state_json, gm_scratchpad, created_at, updated_at) VALUES ('chat_orig', 'Хроники Верды', 'gm', ?1, ?2, 'Засада в доках', ?3, ?3)",
            params![
                serde_json::to_string(&gm_cfg).unwrap(),
                serde_json::to_string(&ws).unwrap(),
                now
            ],
        )
        .unwrap();

        conn.execute(
            "INSERT INTO codex_entries (id, chat_id, entry_type, name, aliases_json, static_traits_json, dynamic_state_json, secret_notes, is_active_in_scene, always_include, updated_by_ai, created_at, updated_at) VALUES ('loc_1', 'chat_orig', 'location', 'Порт Верда', '[]', '{\"description\":\"Шумная гавань\"}', '{}', 'Контрабандный туннель под пирсом', 1, 0, 0, ?1, ?1)",
            params![now],
        )
        .unwrap();

        let npc_dyn = serde_json::to_value(NpcDynamicState {
            current_location_id: Some("loc_1".to_string()),
            relationship_tone: "respectful".to_string(),
            relationship_label: Some("уважает как равного".to_string()),
            relationship_note: "Доверяет делу".to_string(),
            last_encounter_summary: "Выдала пропуск".to_string(),
            ..Default::default()
        })
        .unwrap();
        conn.execute(
            "INSERT INTO codex_entries (id, chat_id, entry_type, name, aliases_json, static_traits_json, dynamic_state_json, secret_notes, is_active_in_scene, always_include, updated_by_ai, created_at, updated_at) VALUES ('npc_1', 'chat_orig', 'npc', 'Мира', '[]', '{\"hair\":\"Рыжие\"}', ?1, 'Тайный агент гильдии', 1, 0, 1, ?2, ?2)",
            params![serde_json::to_string(&npc_dyn).unwrap(), now],
        )
        .unwrap();

        conn.execute(
            "INSERT INTO codex_links (id, chat_id, source_id, target_id, relation_type, note, created_at) VALUES ('lnk_1', 'chat_orig', 'npc_1', 'loc_1', 'works_at', 'Смотритель маяка', ?1)",
            params![now],
        )
        .unwrap();

        conn.execute(
            "INSERT INTO scenes (id, chat_id, order_index, title, location_id, context_mode, summary, is_closed, created_at, updated_at) VALUES ('sc_1', 'chat_orig', 1, 'Прибытие', 'loc_1', 'full', 'Игрок сошёл на берег', 0, ?1, ?1)",
            params![now],
        )
        .unwrap();

        conn.execute(
            "INSERT INTO messages (id, chat_id, role, swipes_json, active_swipe, scene_id, context_flag, gm_hidden_notes, created_at, updated_at) VALUES ('msg_2', 'chat_orig', 'assistant', '[\"Туман над водой.\"]', 0, 'sc_1', 'normal', '[NPC: Мира] Следит за игроком', ?1, ?1)",
            params![now],
        )
        .unwrap();

        conn.execute(
            "INSERT INTO encounter_logs (id, chat_id, entry_id, location_id, scene_id, outcome, tone, created_at) VALUES ('enc_1', 'chat_orig', 'npc_1', 'loc_1', 'sc_1', 'Выдала пропуск', 'respectful', ?1)",
            params![now],
        )
        .unwrap();

        // Export & import back into the same DB
        let exported = export_chat_bundle_internal(&conn, None, "chat_orig").unwrap();
        assert_eq!(exported.file_name, "Хроники Верды.fatum.json");

        let imported = import_chat_bundle_internal(&mut conn, None, &exported.json).unwrap();
        assert_ne!(imported.chat_id, "chat_orig");
        assert_eq!(imported.title, "Хроники Верды");
        assert_eq!(imported.mode, "gm");

        let chat_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM chats", [], |r| r.get(0))
            .unwrap();
        assert_eq!(chat_count, 2);

        // Verify imported entries have brand-new UUIDs and preserved links/secrets/cursor
        let new_entries = fetch_codex_entries_internal(&conn, &imported.chat_id).unwrap();
        assert_eq!(new_entries.len(), 2);
        for e in &new_entries {
            assert!(e.id != "loc_1" && e.id != "npc_1");
        }
        let new_loc = new_entries.iter().find(|e| e.entry_type == "location").unwrap();
        let new_npc = new_entries.iter().find(|e| e.entry_type == "npc").unwrap();
        assert_eq!(new_npc.secret_notes, "Тайный агент гильдии");

        let new_dyn: NpcDynamicState =
            serde_json::from_value(new_npc.dynamic_state.clone()).unwrap();
        assert_eq!(new_dyn.current_location_id.as_deref(), Some(new_loc.id.as_str()));
        assert_eq!(new_dyn.relationship_label.as_deref(), Some("уважает как равного"));

        let new_msgs = fetch_chat_messages_internal(&conn, &imported.chat_id).unwrap();
        assert_eq!(new_msgs.len(), 1);
        assert_ne!(new_msgs[0].id, "msg_2");
        assert_eq!(
            new_msgs[0].gm_hidden_notes.as_deref(),
            Some("[NPC: Мира] Следит за игроком")
        );

        let (new_cfg_raw, new_ws_raw, new_scratch): (String, String, String) = conn
            .query_row(
                "SELECT gm_config_json, world_state_json, gm_scratchpad FROM chats WHERE id = ?1",
                params![imported.chat_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();
        assert_eq!(new_scratch, "Засада в доках");
        let new_cfg = parse_gm_config_str(&new_cfg_raw).unwrap();
        assert_eq!(
            new_cfg.last_archived_message_id.as_deref(),
            Some(new_msgs[0].id.as_str())
        );
        let new_ws = parse_world_state_str(&new_ws_raw).unwrap();
        assert_eq!(new_ws.current_location_id.as_deref(), Some(new_loc.id.as_str()));

        // Unused import check prevention
        let _ = get_location_dossier;
    }

    #[test]
    fn round_trip_export_and_import_story_bundle_preserves_passport_pov_drafts_and_no_persona() {
        let mut conn = init_db_in_memory().unwrap();
        let now = Utc::now().to_rfc3339();

        // Seed a default persona to verify Story import never binds a player persona
        conn.execute(
            "INSERT INTO personas (id, name, description, private_note, is_default, last_used_at, created_at, updated_at) VALUES ('p1', 'Игрок', 'Описание', '', 1, ?1, ?1, ?1)",
            params![now],
        )
        .unwrap();

        let story_cfg = StoryConfig {
            synopsis: "Город на сваях".to_string(),
            style_passport: "Плотная образная проза".to_string(),
            style_sample: "Дождь стучал по жести.".to_string(),
            default_pov_entry_id: Some("char_1".to_string()),
            default_person: "third".to_string(),
            default_tense: "past".to_string(),
            last_archived_message_id: None,
        };

        conn.execute(
            "INSERT INTO chats (id, persona_id, title, mode, story_config_json, world_state_json, created_at, updated_at) VALUES ('st_orig', NULL, 'Солёный ветер', 'story', ?1, '{\"currentLocationName\":\"Набережная\"}', ?2, ?2)",
            params![serde_json::to_string(&story_cfg).unwrap(), now],
        )
        .unwrap();

        conn.execute(
            "INSERT INTO codex_entries (id, chat_id, entry_type, name, aliases_json, static_traits_json, dynamic_state_json, secret_notes, is_active_in_scene, always_include, updated_by_ai, created_at, updated_at) VALUES ('char_1', 'st_orig', 'npc', 'Алина', '[]', '{\"role\":\"Картограф\"}', '{}', '', 1, 0, 0, ?1, ?1)",
            params![now],
        )
        .unwrap();

        conn.execute(
            "INSERT INTO scenes (id, chat_id, order_index, title, context_mode, summary, is_closed, pov_mode, pov_entry_id, narrative_person, narrative_tense, created_at, updated_at) VALUES ('ch_1', 'st_orig', 1, 'Глава 1', 'full', '', 0, 'focal', 'char_1', 'first', 'present', ?1, ?1)",
            params![now],
        )
        .unwrap();

        conn.execute(
            "INSERT INTO messages (id, chat_id, role, swipes_json, active_swipe, scene_id, context_flag, author_draft, turn_mode, created_at, updated_at) VALUES ('m_1', 'st_orig', 'assistant', '[\"Алина раскрыла карту.\"]', 0, 'ch_1', 'normal', 'Алина достаёт карту', 'weave', ?1, ?1)",
            params![now],
        )
        .unwrap();

        let exported = export_chat_bundle_internal(&conn, None, "st_orig").unwrap();
        let imported = import_chat_bundle_internal(&mut conn, None, &exported.json).unwrap();
        assert_eq!(imported.mode, "story");
        assert_ne!(imported.chat_id, "st_orig");

        let (persona_id, story_cfg_raw): (Option<String>, String) = conn
            .query_row(
                "SELECT persona_id, story_config_json FROM chats WHERE id = ?1",
                params![imported.chat_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert!(persona_id.is_none());

        let new_entries = fetch_codex_entries_internal(&conn, &imported.chat_id).unwrap();
        assert_eq!(new_entries.len(), 1);
        let new_char_id = &new_entries[0].id;
        assert_ne!(new_char_id, "char_1");

        let new_cfg = parse_story_config_str(&story_cfg_raw).unwrap();
        assert_eq!(new_cfg.style_passport, "Плотная образная проза");
        assert_eq!(new_cfg.style_sample, "Дождь стучал по жести.");
        assert_eq!(new_cfg.default_pov_entry_id.as_deref(), Some(new_char_id.as_str()));

        let new_scenes = fetch_scenes_internal(&conn, &imported.chat_id).unwrap();
        assert_eq!(new_scenes.len(), 1);
        assert_eq!(new_scenes[0].pov_mode.as_deref(), Some("focal"));
        assert_eq!(new_scenes[0].pov_entry_id.as_deref(), Some(new_char_id.as_str()));
        assert_eq!(new_scenes[0].narrative_person.as_deref(), Some("first"));
        assert_eq!(new_scenes[0].narrative_tense.as_deref(), Some("present"));

        let new_msgs = fetch_chat_messages_internal(&conn, &imported.chat_id).unwrap();
        assert_eq!(new_msgs.len(), 1);
        assert_eq!(new_msgs[0].author_draft.as_deref(), Some("Алина достаёт карту"));
        assert_eq!(new_msgs[0].turn_mode.as_deref(), Some("weave"));
    }
}
