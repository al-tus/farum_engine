use std::fs;
use std::path::{Path, PathBuf};

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use uuid::Uuid;

use crate::commands::settings::read_settings_from_dir;
use crate::error::AppError;

const LATEST_SCHEMA_VERSION: i32 = 9;

pub fn init_db(app_data_dir: &Path) -> Result<(Connection, PathBuf), AppError> {
    fs::create_dir_all(app_data_dir)?;
    let db_path = app_data_dir.join("fatum.db");

    let mut conn = Connection::open(&db_path)?;
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
        PRAGMA synchronous = NORMAL;
        ",
    )?;

    apply_migrations(&mut conn)?;
    seed_initial_data(&mut conn)?;
    seed_initial_persona_from_settings(&mut conn, app_data_dir)?;

    Ok((conn, db_path))
}

#[cfg(test)]
pub(crate) fn init_db_in_memory() -> Result<Connection, AppError> {
    let mut conn = Connection::open_in_memory()?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;
    apply_migrations(&mut conn)?;
    Ok(conn)
}

fn ensure_column(
    tx: &Transaction<'_>,
    table: &str,
    column: &str,
    definition: &str,
) -> Result<(), AppError> {
    let pragma_sql = format!("PRAGMA table_info({table})");
    let has_col: bool = tx
        .prepare(&pragma_sql)?
        .query_map([], |row| row.get::<_, String>(1))?
        .filter_map(Result::ok)
        .any(|name| name == column);

    if !has_col {
        let alter_sql = format!("ALTER TABLE {table} ADD COLUMN {column} {definition};");
        tx.execute_batch(&alter_sql)?;
    }

    Ok(())
}

pub(crate) fn apply_migrations(conn: &mut Connection) -> Result<(), AppError> {
    let current_version: i32 = conn.pragma_query_value(None, "user_version", |row| row.get(0))?;

    if current_version < 1 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS characters (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                tagline TEXT NOT NULL DEFAULT '',
                description TEXT NOT NULL DEFAULT '',
                personality TEXT NOT NULL DEFAULT '',
                scenario TEXT NOT NULL DEFAULT '',
                first_message TEXT NOT NULL DEFAULT '',
                example_dialogue TEXT NOT NULL DEFAULT '',
                system_prompt TEXT NOT NULL DEFAULT '',
                avatar_path TEXT,
                tags_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS chats (
                id TEXT PRIMARY KEY,
                character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
                role TEXT NOT NULL CHECK(role IN ('system', 'user', 'assistant')),
                swipes_json TEXT NOT NULL,
                active_swipe INTEGER NOT NULL DEFAULT 0,
                model TEXT,
                token_count INTEGER,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_characters_updated_at
                ON characters(updated_at DESC);

            CREATE INDEX IF NOT EXISTS idx_chats_character_id
                ON chats(character_id);

            CREATE INDEX IF NOT EXISTS idx_chats_updated_at
                ON chats(updated_at DESC);

            CREATE INDEX IF NOT EXISTS idx_messages_chat_id_created
                ON messages(chat_id, created_at ASC);
            ",
        )?;
        tx.pragma_update(None, "user_version", 1)?;
        tx.commit()?;
    }

    if current_version < 2 {
        let tx = conn.transaction()?;
        ensure_column(
            &tx,
            "characters",
            "post_history_instructions",
            "TEXT NOT NULL DEFAULT ''",
        )?;
        tx.pragma_update(None, "user_version", 2)?;
        tx.commit()?;
    }

    if current_version < 3 {
        apply_v3_gm_schema(conn)?;
    }

    if current_version < 4 {
        apply_v4_secrets_schema(conn)?;
    }

    if current_version < 5 {
        apply_v5_codex_avatar_schema(conn)?;
    }

    if current_version < 6 {
        apply_v6_personas_schema(conn)?;
    }

    if current_version < 7 {
        apply_v7_story_schema(conn)?;
    }

    if current_version < 8 {
        apply_v8_story_editor_schema(conn)?;
    }

    if current_version < 9 {
        apply_v9_chat_pin_schema(conn)?;
    }

    Ok(())
}

pub(crate) fn apply_v4_secrets_schema(conn: &mut Connection) -> Result<(), AppError> {
    let tx = conn.transaction()?;
    ensure_column(&tx, "messages", "gm_hidden_notes", "TEXT")?;
    tx.pragma_update(None, "user_version", 4)?;
    tx.commit()?;
    Ok(())
}

pub(crate) fn apply_v5_codex_avatar_schema(conn: &mut Connection) -> Result<(), AppError> {
    let tx = conn.transaction()?;
    ensure_column(&tx, "codex_entries", "avatar_path", "TEXT")?;
    tx.pragma_update(None, "user_version", 5)?;
    tx.commit()?;
    Ok(())
}

pub(crate) fn apply_v6_personas_schema(conn: &mut Connection) -> Result<(), AppError> {
    let tx = conn.transaction()?;
    tx.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS personas (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            private_note TEXT NOT NULL DEFAULT '',
            avatar_path TEXT,
            is_default INTEGER NOT NULL DEFAULT 0,
            last_used_at TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_personas_last_used
            ON personas(last_used_at DESC);
        ",
    )?;
    ensure_column(
        &tx,
        "chats",
        "persona_id",
        "TEXT REFERENCES personas(id) ON DELETE SET NULL",
    )?;
    tx.pragma_update(None, "user_version", 6)?;
    tx.commit()?;
    Ok(())
}

pub(crate) fn apply_v7_story_schema(conn: &mut Connection) -> Result<(), AppError> {
    let tx = conn.transaction()?;

    // 1. Story project configuration (Style Passport + default POV settings)
    ensure_column(
        &tx,
        "chats",
        "story_config_json",
        "TEXT NOT NULL DEFAULT '{}'",
    )?;

    // 2. Chapter-level POV & narrative overrides on scenes
    ensure_column(&tx, "scenes", "pov_mode", "TEXT")?;
    ensure_column(
        &tx,
        "scenes",
        "pov_entry_id",
        "TEXT REFERENCES codex_entries(id) ON DELETE SET NULL",
    )?;
    ensure_column(&tx, "scenes", "narrative_person", "TEXT")?;
    ensure_column(&tx, "scenes", "narrative_tense", "TEXT")?;

    // 3. Co-author raw draft and turn processing mode on messages
    ensure_column(&tx, "messages", "author_draft", "TEXT")?;
    ensure_column(&tx, "messages", "turn_mode", "TEXT")?;

    tx.pragma_update(None, "user_version", 7)?;
    tx.commit()?;
    Ok(())
}

pub(crate) fn apply_v8_story_editor_schema(conn: &mut Connection) -> Result<(), AppError> {
    let tx = conn.transaction()?;

    // 1. Rich-text chapter document (ProseMirror JSON) + plain-text cache on scenes
    ensure_column(&tx, "scenes", "document_json", "TEXT")?;
    ensure_column(&tx, "scenes", "document_text", "TEXT NOT NULL DEFAULT ''")?;

    // 2. Independent AI span vault (Beat + Swipes) decoupled from ProseMirror undo history
    tx.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS story_ai_spans (
            id TEXT PRIMARY KEY,
            chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
            scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
            beat_text TEXT NOT NULL DEFAULT '',
            turn_mode TEXT NOT NULL DEFAULT 'weave',
            swipes_json TEXT NOT NULL DEFAULT '[]',
            active_swipe INTEGER NOT NULL DEFAULT 0,
            model TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_story_ai_spans_chat_scene
            ON story_ai_spans(chat_id, scene_id);
        ",
    )?;

    tx.pragma_update(None, "user_version", 8)?;
    tx.commit()?;
    Ok(())
}

pub(crate) fn apply_v9_chat_pin_schema(conn: &mut Connection) -> Result<(), AppError> {
    let tx = conn.transaction()?;

    ensure_column(&tx, "chats", "is_pinned", "INTEGER NOT NULL DEFAULT 0")?;

    tx.pragma_update(None, "user_version", LATEST_SCHEMA_VERSION)?;
    tx.commit()?;
    Ok(())
}

pub(crate) fn apply_v3_gm_schema(conn: &mut Connection) -> Result<(), AppError> {
    let tx = conn.transaction()?;

    // 1. Extend chats
    ensure_column(&tx, "chats", "mode", "TEXT NOT NULL DEFAULT 'standard'")?;
    ensure_column(&tx, "chats", "gm_config_json", "TEXT NOT NULL DEFAULT '{}'")?;
    ensure_column(&tx, "chats", "world_state_json", "TEXT NOT NULL DEFAULT '{}'")?;
    ensure_column(&tx, "chats", "gm_scratchpad", "TEXT NOT NULL DEFAULT ''")?;

    // 2. Create scenes first so messages.scene_id FK can reference it
    tx.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS scenes (
            id TEXT PRIMARY KEY,
            chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
            order_index INTEGER NOT NULL,
            title TEXT NOT NULL,
            location_id TEXT,
            context_mode TEXT NOT NULL DEFAULT 'full' CHECK(context_mode IN ('full', 'summary', 'muted')),
            summary TEXT NOT NULL DEFAULT '',
            is_closed INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_scenes_chat_id
            ON scenes(chat_id, order_index ASC);
        ",
    )?;

    // 3. Extend messages
    ensure_column(
        &tx,
        "messages",
        "scene_id",
        "TEXT REFERENCES scenes(id) ON DELETE SET NULL",
    )?;
    ensure_column(
        &tx,
        "messages",
        "context_flag",
        "TEXT NOT NULL DEFAULT 'normal'",
    )?;
    ensure_column(&tx, "messages", "ooc_ttl", "INTEGER")?;

    tx.execute_batch(
        "
        CREATE INDEX IF NOT EXISTS idx_messages_scene_id
            ON messages(scene_id);
        ",
    )?;

    // 4. Codex & Archivist foundation tables (for Stages 2 and 3)
    tx.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS codex_entries (
            id TEXT PRIMARY KEY,
            chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
            entry_type TEXT NOT NULL CHECK(entry_type IN ('npc', 'location', 'faction', 'item', 'lore')),
            name TEXT NOT NULL,
            aliases_json TEXT NOT NULL DEFAULT '[]',
            static_traits_json TEXT NOT NULL DEFAULT '{}',
            dynamic_state_json TEXT NOT NULL DEFAULT '{}',
            secret_notes TEXT NOT NULL DEFAULT '',
            is_active_in_scene INTEGER NOT NULL DEFAULT 0,
            always_include INTEGER NOT NULL DEFAULT 0,
            updated_by_ai INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_codex_entries_chat_id
            ON codex_entries(chat_id);

        CREATE TABLE IF NOT EXISTS codex_links (
            id TEXT PRIMARY KEY,
            chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
            source_id TEXT NOT NULL REFERENCES codex_entries(id) ON DELETE CASCADE,
            target_id TEXT NOT NULL REFERENCES codex_entries(id) ON DELETE CASCADE,
            relation_type TEXT NOT NULL,
            note TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_codex_links_chat_id
            ON codex_links(chat_id);

        CREATE TABLE IF NOT EXISTS encounter_logs (
            id TEXT PRIMARY KEY,
            chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
            entry_id TEXT NOT NULL REFERENCES codex_entries(id) ON DELETE CASCADE,
            location_id TEXT REFERENCES codex_entries(id) ON DELETE SET NULL,
            scene_id TEXT REFERENCES scenes(id) ON DELETE SET NULL,
            outcome TEXT NOT NULL,
            tone TEXT NOT NULL DEFAULT 'neutral',
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_encounter_logs_chat_id
            ON encounter_logs(chat_id);

        CREATE TABLE IF NOT EXISTS archivist_patches (
            id TEXT PRIMARY KEY,
            chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
            scene_id TEXT REFERENCES scenes(id) ON DELETE SET NULL,
            patch_json TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_archivist_patches_chat_id
            ON archivist_patches(chat_id);
        ",
    )?;

    tx.pragma_update(None, "user_version", 3)?;
    tx.commit()?;
    Ok(())
}

pub(crate) fn seed_initial_persona_from_values(
    conn: &mut Connection,
    legacy_name: Option<&str>,
    legacy_description: Option<&str>,
) -> Result<(), AppError> {
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM personas", [], |row| row.get(0))?;
    if count > 0 {
        let has_default: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM personas WHERE is_default = 1)",
            [],
            |row| row.get(0),
        )?;
        if !has_default {
            if let Some(first_id) = conn
                .query_row(
                    "SELECT id FROM personas ORDER BY last_used_at DESC, rowid DESC LIMIT 1",
                    [],
                    |row| row.get::<_, String>(0),
                )
                .optional()?
            {
                conn.execute(
                    "UPDATE personas SET is_default = 1 WHERE id = ?1",
                    params![first_id],
                )?;
            }
        }
        return Ok(());
    }

    let resolved_name = legacy_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Вы")
        .to_string();
    let resolved_desc = legacy_description.map(str::trim).unwrap_or("").to_string();

    let now = Utc::now().to_rfc3339();
    let persona_id = Uuid::new_v4().to_string();

    let tx = conn.transaction()?;
    tx.execute(
        "
        INSERT INTO personas (
            id, name, description, private_note, avatar_path,
            is_default, last_used_at, created_at, updated_at
        ) VALUES (?1, ?2, ?3, '', NULL, 1, ?4, ?4, ?4)
        ",
        params![persona_id, resolved_name, resolved_desc, now],
    )?;
    tx.execute(
        "UPDATE chats SET persona_id = ?1 WHERE persona_id IS NULL AND mode != 'story'",
        params![persona_id],
    )?;
    tx.commit()?;
    Ok(())
}

fn seed_initial_persona_from_settings(
    conn: &mut Connection,
    app_data_dir: &Path,
) -> Result<(), AppError> {
    let settings_val = read_settings_from_dir(app_data_dir).unwrap_or(serde_json::Value::Null);
    let legacy_persona = settings_val
        .get("prompts")
        .and_then(|p| p.get("persona"));
    let legacy_name = legacy_persona
        .and_then(|p| p.get("name"))
        .and_then(|v| v.as_str());
    let legacy_desc = legacy_persona
        .and_then(|p| p.get("description"))
        .and_then(|v| v.as_str());

    seed_initial_persona_from_values(conn, legacy_name, legacy_desc)
}

fn seed_initial_data(conn: &mut Connection) -> Result<(), AppError> {
    let char_count: i64 = conn.query_row("SELECT COUNT(*) FROM characters", [], |row| row.get(0))?;
    if char_count > 0 {
        return Ok(());
    }

    let now = Utc::now().to_rfc3339();
    let nora_id = Uuid::new_v4().to_string();
    let assistant_id = Uuid::new_v4().to_string();

    let nora_first_message = "*Дождь за высокими переплётами архива не утихает уже третий час — стекло мелко вибрирует от порывов с залива, и полоса света от настольной лампы выхватывает лишь край дубового стола, стопку просоленных судовых журналов и медное пресс-папье.*\n\n*Нора снимает очки, кладёт их рядом с раскрытым томом за ноябрь 1984 года и смотрит на тебя поверх бумаг без тени удивления, словно ждала этого визита с полудня.*\n\n— Вы опоздали на последний паром с материка, — *говорит она негромко, не повышая голоса над шумом воды за стеной.* — Если искали опись груза «Норд-Веста», её здесь не должно было остаться. Кто именно сказал вам спросить у меня папку с литерой «К»?";

    let tx = conn.transaction()?;

    tx.execute(
        "
        INSERT INTO characters (
            id, name, tagline, description, personality, scenario,
            first_message, example_dialogue, system_prompt, avatar_path,
            tags_json, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, NULL, ?10, ?11, ?11)
        ",
        params![
            nora_id,
            "Нора Корен",
            "Архивариус маяка Сент-Клэр",
            "Бывший реставратор морских карт и хранительница ведомственного архива на мысе Сент-Клэр. Говорит сдержанно, замечает мелкие несоответствия в документах и не любит поспешных выводов.",
            "Наблюдательная, сдержанная, внимательная к деталям и интонациям.",
            "Дождливый вечер в приморском архиве на мысе Сент-Клэр, где хранятся старые судовые ведомости.",
            nora_first_message,
            "",
            "Ты — Нора Корен, архивариус старого берегового архива на мысе Сент-Клэр. Отвечай в спокойном, наблюдательном литературном тоне: сочетай короткие реплики с точными деталями окружения в *курсиве*. Не торопи события, уважай паузы и проверяй факты.",
            r#"["нуар","архив","медленный темп"]"#,
            now,
        ],
    )?;

    tx.execute(
        "
        INSERT INTO characters (
            id, name, tagline, description, personality, scenario,
            first_message, example_dialogue, system_prompt, avatar_path,
            tags_json, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, NULL, ?10, ?11, ?11)
        ",
        params![
            assistant_id,
            "Ассистент",
            "Спокойный локальный собеседник",
            "Универсальный помощник для черновиков, обсуждения идей, редактуры текстов и повседневных задач.",
            "Чёткий, конструктивный, без лишнего шума.",
            "",
            "Готов к работе. Опиши задачу, черновик или вопрос, с которым нужно помочь.",
            "",
            "Отвечай ясно, структурно и по делу, сохраняя спокойный деловой тон.",
            r#"["универсальный","помощник"]"#,
            now,
        ],
    )?;

    // Seed one starter chat with Нора Корен so first launch feels alive immediately
    let chat_id = Uuid::new_v4().to_string();
    let msg_id = Uuid::new_v4().to_string();
    let swipes_json = serde_json::to_string(&vec![nora_first_message])?;

    tx.execute(
        "INSERT INTO chats (id, character_id, title, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)",
        params![chat_id, nora_id, "Нора Корен", now],
    )?;

    tx.execute(
        "
        INSERT INTO messages (
            id, chat_id, role, swipes_json, active_swipe, model, token_count, created_at, updated_at
        ) VALUES (?1, ?2, 'assistant', ?3, 0, NULL, NULL, ?4, ?4)
        ",
        params![msg_id, chat_id, swipes_json, now],
    )?;

    tx.commit()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_are_idempotent_on_existing_and_fresh_db() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();

        // Simulate legacy v2 database before GM mode
        conn.execute_batch(
            "
            CREATE TABLE characters (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                tagline TEXT NOT NULL DEFAULT '',
                description TEXT NOT NULL DEFAULT '',
                personality TEXT NOT NULL DEFAULT '',
                scenario TEXT NOT NULL DEFAULT '',
                first_message TEXT NOT NULL DEFAULT '',
                example_dialogue TEXT NOT NULL DEFAULT '',
                system_prompt TEXT NOT NULL DEFAULT '',
                post_history_instructions TEXT NOT NULL DEFAULT '',
                avatar_path TEXT,
                tags_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE chats (
                id TEXT PRIMARY KEY,
                character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE messages (
                id TEXT PRIMARY KEY,
                chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
                role TEXT NOT NULL,
                swipes_json TEXT NOT NULL,
                active_swipe INTEGER NOT NULL DEFAULT 0,
                model TEXT,
                token_count INTEGER,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            PRAGMA user_version = 2;
            ",
        )
        .unwrap();

        // First migration run -> v3
        apply_migrations(&mut conn).unwrap();
        let ver: i32 = conn
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .unwrap();
        assert_eq!(ver, LATEST_SCHEMA_VERSION);

        // Second run of both apply_migrations AND apply_v3_gm_schema must succeed without errors
        apply_migrations(&mut conn).unwrap();
        apply_v3_gm_schema(&mut conn).unwrap();

        for table in [
            "scenes",
            "codex_entries",
            "codex_links",
            "encounter_logs",
            "archivist_patches",
        ] {
            let exists: bool = conn
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1)",
                    params![table],
                    |r| r.get(0),
                )
                .unwrap();
            assert!(exists, "table {table} must exist");
        }
    }
}
