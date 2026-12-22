mod commands;
mod db;
mod error;
mod llm;
mod models;
mod state;

use tauri::Manager;

use crate::state::AppState;

/// One-time non-destructive migration from legacy `com.farum.app` desktop data dir
/// to the renamed `com.fatum.client` directory so existing chats/settings/avatars are preserved.
#[cfg(not(target_os = "android"))]
fn migrate_legacy_farum_data_dir(new_dir: &std::path::Path) {
    if new_dir.join("fatum.db").exists() {
        return;
    }
    let Some(parent) = new_dir.parent() else {
        return;
    };
    let legacy_dir = parent.join("com.farum.app");
    if !legacy_dir.exists() || legacy_dir == new_dir {
        return;
    }
    let has_legacy_data =
        legacy_dir.join("fatum.db").exists() || legacy_dir.join("settings.json").exists();
    if !has_legacy_data {
        return;
    }

    if std::fs::create_dir_all(new_dir).is_err() {
        return;
    }

    for file_name in ["fatum.db", "fatum.db-wal", "fatum.db-shm", "settings.json"] {
        let src = legacy_dir.join(file_name);
        let dst = new_dir.join(file_name);
        if src.is_file() && !dst.exists() {
            let _ = std::fs::copy(&src, &dst);
        }
    }

    let legacy_avatars = legacy_dir.join("avatars");
    if legacy_avatars.is_dir() {
        let target_avatars = new_dir.join("avatars");
        if std::fs::create_dir_all(&target_avatars).is_ok() {
            if let Ok(entries) = std::fs::read_dir(&legacy_avatars) {
                for entry in entries.flatten() {
                    let src = entry.path();
                    if src.is_file() {
                        if let Some(name) = src.file_name() {
                            let dst = target_avatars.join(name);
                            if !dst.exists() {
                                let _ = std::fs::copy(&src, &dst);
                            }
                        }
                    }
                }
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;
            #[cfg(not(target_os = "android"))]
            migrate_legacy_farum_data_dir(&app_data_dir);
            let (conn, db_path) = db::init_db(&app_data_dir)?;
            app.manage(AppState::new(conn, app_data_dir, db_path));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::settings::load_settings,
            commands::settings::save_settings,
            commands::chats::list_characters,
            commands::chats::upsert_character,
            commands::chats::delete_character,
            commands::chats::list_chats,
            commands::chats::create_chat,
            commands::chats::rename_chat,
            commands::chats::toggle_pin_chat,
            commands::chats::delete_chat,
            commands::chats::get_chat_messages,
            commands::chats::add_message,
            commands::chats::update_message_content,
            commands::chats::switch_message_swipe,
            commands::chats::delete_message,
            commands::chats::get_db_stats,
            commands::gm::create_gm_campaign,
            commands::gm::update_gm_config,
            commands::gm::list_scenes,
            commands::gm::create_scene,
            commands::gm::update_scene,
            commands::gm::delete_scene,
            commands::gm::merge_scene_with_previous,
            commands::gm::set_message_context_flag,
            commands::story::create_story,
            commands::story::update_story_config,
            commands::story::add_story_manual_fragment,
            commands::story::get_story_document,
            commands::story::save_story_chapter_doc,
            commands::story::upsert_story_span,
            commands::story::switch_story_span_swipe,
            commands::story::delete_story_span,
            commands::codex::update_world_state,
            commands::codex::update_gm_scratchpad,
            commands::codex::list_codex_entries,
            commands::codex::upsert_codex_entry,
            commands::codex::delete_codex_entry,
            commands::codex::toggle_entry_active_in_scene,
            commands::codex::acknowledge_ai_update,
            commands::codex::create_codex_link,
            commands::codex::delete_codex_link,
            commands::codex::list_entry_links,
            commands::codex::get_location_dossier,
            commands::codex::add_encounter_log,
            commands::codex::list_encounter_logs,
            commands::codex::delete_encounter_log,
            commands::codex::preview_context,
            commands::archivist::test_archivist_connection,
            commands::archivist::run_archivist,
            commands::archivist::summarize_scene,
            commands::archivist::list_archivist_patches,
            commands::archivist::apply_archivist_patch,
            commands::archivist::reject_archivist_patch,
            commands::bundle::export_chat_bundle,
            commands::bundle::import_chat_bundle,
            commands::cards::import_character_card,
            commands::cards::save_character_avatar,
            commands::cards::save_codex_avatar,
            commands::cards::save_persona_avatar,
            commands::cards::get_avatar_data_url,
            commands::personas::list_personas,
            commands::personas::upsert_persona,
            commands::personas::delete_persona,
            commands::personas::set_default_persona,
            commands::personas::set_chat_persona,
            commands::music::scan_music_folder,
            commands::tts::tts_synthesize_http,
            commands::tts::tts_list_http_voices,
            commands::tts::tts_get_cache_stats,
            commands::tts::tts_clear_cache,
            commands::tts::tts_start_local_server,
            commands::tts::tts_stop_local_server,
            commands::tts::tts_get_local_server_status,
            llm::client::test_connection,
            llm::client::generate_reply,
            llm::client::continue_scene_generation,
            llm::client::transform_story_span,
            llm::client::cancel_generation,
            llm::suggestions::generate_reply_suggestions,
        ])
        .build(tauri::generate_context!())
        .expect("error while building fatum")
        .run(|app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                commands::tts::stop_local_tts_on_exit(app_handle);
            }
        });
}
