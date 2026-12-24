use std::fs;
use std::path::{Path, PathBuf};

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use uuid::Uuid;

use crate::commands::settings::read_settings_from_dir;
use crate::commands::story::build_prosemirror_doc_from_segments;
use crate::error::AppError;
use crate::models::{GmConfig, StoryConfig, WorldState};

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

    // Seed one starter GM campaign mockup
    let gm_chat_id = Uuid::new_v4().to_string();
    let gm_scene_id = Uuid::new_v4().to_string();
    let gm_msg_id = Uuid::new_v4().to_string();
    let gm_loc_id = Uuid::new_v4().to_string();
    let gm_npc_id = Uuid::new_v4().to_string();

    let gm_opening = "*Над бухтой Белль-Харбора висит густой солёный туман — фонари на сваях расплываются янтарными пятнами, а старый маяк даёт короткий, усталый проблеск раз в полминуты. У самого края досок покачивается буксир «Сольвейг» с заглушённым двигателем.*\n\n*К стойке причала подходит женщина в промасленном плаще и ставит рядом с тобой медный фонарь. На её левом запястье тускло поблёскивает латунный жетон портовой стражи.*\n\n— Поздний рейс отменили ещё в шесть, — *негромко произносит капитан Марта, вглядываясь в темноту за молом.* — Если ищешь человека, который оставил записку в камере хранения, он сошёл на берег полчаса назад и пошёл к старой таможне. Что будешь делать?";

    let gm_config = GmConfig {
        system_prompt: "Ты — ведущий мрачной приморской детективной кампании «Туман над Белль-Харбором». Веди сцены атмосферно, реагируй на действия игрока и предлагай чёткие зацепки без спешки. Держи тон сдержанного нуара.".to_string(),
        opening_prompt: gm_opening.to_string(),
        ..GmConfig::default()
    };
    let gm_config_json = serde_json::to_string(&gm_config)?;

    let gm_world_state = WorldState {
        current_location_id: Some(gm_loc_id.clone()),
        current_location_name: "Северный пирс".to_string(),
        time_of_day: "Поздний вечер".to_string(),
        date_label: "14 ноября, вторник".to_string(),
        protagonist_status: "Лёгкое переохлаждение, сухой запас спичек".to_string(),
        inventory: vec![
            "Сломанный билет на паром".to_string(),
            "Записка с печатью таможни".to_string(),
        ],
        active_quests: vec![
            "Найти отправителя записки у старой таможни".to_string(),
        ],
    };
    let gm_world_state_json = serde_json::to_string(&gm_world_state)?;
    let gm_swipes_json = serde_json::to_string(&vec![gm_opening])?;

    tx.execute(
        "
        INSERT INTO chats (
            id, character_id, persona_id, title, mode, gm_config_json,
            world_state_json, gm_scratchpad, created_at, updated_at
        ) VALUES (?1, NULL, NULL, ?2, 'gm', ?3, ?4, ?5, ?6, ?6)
        ",
        params![
            gm_chat_id,
            "Туман над Белль-Харбором",
            gm_config_json,
            gm_world_state_json,
            "Проверить, почему «Сольвейг» стоит с заглушённым двигателем.",
            now
        ],
    )?;

    tx.execute(
        "
        INSERT INTO codex_entries (
            id, chat_id, entry_type, name, aliases_json, static_traits_json,
            dynamic_state_json, secret_notes, is_active_in_scene, always_include,
            updated_by_ai, created_at, updated_at
        ) VALUES (?1, ?2, 'location', ?3, ?4, ?5, ?6, '', 1, 0, 0, ?7, ?7)
        ",
        params![
            gm_loc_id,
            gm_chat_id,
            "Северный пирс",
            r#"["пирс","причал"]"#,
            r#"{"atmosphere":"Сырой ветер, туман, скрип канатов, янтарные фонари."}"#,
            r#"{"currentStatus":"Паромы отменены, дежурит капитан Марта."}"#,
            now
        ],
    )?;

    tx.execute(
        "
        INSERT INTO codex_entries (
            id, chat_id, entry_type, name, aliases_json, static_traits_json,
            dynamic_state_json, secret_notes, is_active_in_scene, always_include,
            updated_by_ai, created_at, updated_at
        ) VALUES (?1, ?2, 'npc', ?3, ?4, ?5, ?6, ?7, 1, 0, 0, ?8, ?8)
        ",
        params![
            gm_npc_id,
            gm_chat_id,
            "Капитан Марта",
            r#"["Марта","капитан"]"#,
            r#"{"role":"Дежурная портовой стражи","distinctiveFeatures":"Промасленный плащ, медный фонарь, латунный жетон.","voiceAndManner":"Говорит коротко и тихо, не любит лишних вопросов."}"#,
            r#"{"location":"Северный пирс","relationshipTone":"neutral","condition":"Настороженная, но готова помочь"}"#,
            "Знает, кто заплатил за ночную стоянку «Сольвейга».",
            now
        ],
    )?;

    tx.execute(
        "
        INSERT INTO scenes (
            id, chat_id, order_index, title, location_id, context_mode,
            summary, is_closed, created_at, updated_at
        ) VALUES (?1, ?2, 1, ?3, ?4, 'full', '', 0, ?5, ?5)
        ",
        params![gm_scene_id, gm_chat_id, "Ночной причал", gm_loc_id, now],
    )?;

    tx.execute(
        "
        INSERT INTO messages (
            id, chat_id, role, swipes_json, active_swipe, model, token_count,
            scene_id, context_flag, ooc_ttl, created_at, updated_at
        ) VALUES (?1, ?2, 'assistant', ?3, 0, NULL, NULL, ?4, 'normal', NULL, ?5, ?5)
        ",
        params![gm_msg_id, gm_chat_id, gm_swipes_json, gm_scene_id, now],
    )?;

    // Seed one starter Story mockup (detached from player personas)
    let story_chat_id = Uuid::new_v4().to_string();
    let story_scene_id = Uuid::new_v4().to_string();
    let story_opening = "К полуночи вокзал пустел так быстро, будто его накрывало водой. Под сводами дебаркадера ещё пахло влажной медью, свежим озоном и остывшим кофе из ночного буфета.\n\nИлья поправил ремень кофра и сверил время по настенным часам: стрелки замерли на без четверти девять, хотя внизу, на перроне, уже бесшумно подплывали матовые вагоны «Стеклянного экспресса». В окнах не было видно ни одного силуэта — только тонкая полоска тёплого света вдоль пола и редкие искры отражений от дождя.";

    let story_config = StoryConfig {
        synopsis: "Камерная повесть о ночном поезде, который останавливается только для тех, кто потерял одну конкретную вещь и готов вернуть её дорогой ценой.".to_string(),
        style_passport: "Сдержанная кинематографичная проза. Точные предметные детали, мягкий ритм фраз, без пафоса и лишних прилагательных.".to_string(),
        style_sample: "Фонарь на столбе мигнул дважды, словно проверяя, не ушёл ли пассажир, и снова утонул в мороси.".to_string(),
        default_pov_entry_id: None,
        default_person: "third".to_string(),
        default_tense: "past".to_string(),
        last_archived_message_id: None,
    };
    let story_config_json = serde_json::to_string(&story_config)?;
    let story_doc_json = build_prosemirror_doc_from_segments(&[(story_opening.to_string(), None)]);

    tx.execute(
        "
        INSERT INTO chats (
            id, character_id, persona_id, title, mode, story_config_json,
            world_state_json, created_at, updated_at
        ) VALUES (?1, NULL, NULL, ?2, 'story', ?3, '{}', ?4, ?4)
        ",
        params![story_chat_id, "Стеклянный экспресс", story_config_json, now],
    )?;

    tx.execute(
        "
        INSERT INTO scenes (
            id, chat_id, order_index, title, location_id, context_mode,
            summary, is_closed, pov_mode, pov_entry_id, narrative_person,
            narrative_tense, document_json, document_text, created_at, updated_at
        ) VALUES (?1, ?2, 1, ?3, NULL, 'full', '', 0, NULL, NULL, NULL, NULL, ?4, ?5, ?6, ?6)
        ",
        params![
            story_scene_id,
            story_chat_id,
            "Платформа девять без четверти",
            story_doc_json,
            story_opening,
            now
        ],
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

    #[test]
    fn seed_initial_data_creates_dialog_gm_and_story_mockups() {
        let mut conn = init_db_in_memory().unwrap();
        seed_initial_data(&mut conn).unwrap();
        // Calling a second time must be a no-op
        seed_initial_data(&mut conn).unwrap();

        let total_chats: i64 = conn
            .query_row("SELECT COUNT(*) FROM chats", [], |r| r.get(0))
            .unwrap();
        assert_eq!(total_chats, 3);

        for mode in ["standard", "gm", "story"] {
            let count: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM chats WHERE mode = ?1",
                    params![mode],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(count, 1, "expected 1 seeded chat for mode {mode}");
        }

        let gm_codex_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM codex_entries", [], |r| r.get(0))
            .unwrap();
        assert_eq!(gm_codex_count, 2);

        let story_doc_len: i64 = conn
            .query_row(
                "SELECT LENGTH(s.document_text) FROM scenes s JOIN chats c ON c.id = s.chat_id WHERE c.mode = 'story'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert!(story_doc_len > 0);
    }
}
