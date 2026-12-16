use std::fs;
use std::io::{Cursor, Read};
use std::path::PathBuf;

use base64::engine::general_purpose::{STANDARD, STANDARD_NO_PAD};
use base64::Engine;
use chrono::Utc;
use flate2::read::ZlibDecoder;
use rusqlite::params;
use serde::{Deserialize, Deserializer};
use tauri::State;
use uuid::Uuid;

use crate::error::AppError;
use crate::models::Character;
use crate::state::AppState;

const PNG_SIGNATURE: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];

/// Accepts binary payloads either as a Base64 string (compact, fast on mobile WebView IPC)
/// or as a raw byte array (`Vec<u8>`) for full backwards compatibility.
#[derive(Debug, Clone)]
pub struct BinaryPayload(pub Vec<u8>);

impl<'de> Deserialize<'de> for BinaryPayload {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: Deserializer<'de>,
    {
        #[derive(Deserialize)]
        #[serde(untagged)]
        enum RawPayload {
            Base64(String),
            Bytes(Vec<u8>),
        }

        match RawPayload::deserialize(deserializer)? {
            RawPayload::Bytes(bytes) => Ok(BinaryPayload(bytes)),
            RawPayload::Base64(b64) => {
                let trimmed = b64.trim();
                let payload = trimmed
                    .split_once(";base64,")
                    .map(|(_, rest)| rest)
                    .unwrap_or(trimmed);
                let decoded = STANDARD
                    .decode(payload)
                    .map_err(serde::de::Error::custom)?;
                Ok(BinaryPayload(decoded))
            }
        }
    }
}

#[derive(Debug, Default, Deserialize)]
struct CardV1Fields {
    #[serde(default)]
    name: String,
    #[serde(default)]
    description: String,
    #[serde(default)]
    personality: String,
    #[serde(default)]
    scenario: String,
    #[serde(default)]
    first_mes: String,
    #[serde(default)]
    mes_example: String,
    #[serde(default)]
    system_prompt: String,
    #[serde(default)]
    post_history_instructions: String,
    #[serde(default)]
    creator_notes: String,
    #[serde(default)]
    tagline: String,
    #[serde(default)]
    tags: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct CardEnvelope {
    spec: Option<String>,
    data: Option<CardV1Fields>,
    #[serde(flatten)]
    root: CardV1Fields,
}

fn is_png_bytes(file_name: &str, bytes: &[u8]) -> bool {
    bytes.starts_with(&PNG_SIGNATURE) || file_name.to_lowercase().ends_with(".png")
}

fn normalize_newlines(s: String) -> String {
    s.replace("\r\n", "\n")
}

fn decode_zlib(compressed: &[u8]) -> Result<Vec<u8>, AppError> {
    let mut decoder = ZlibDecoder::new(Cursor::new(compressed));
    let mut out = Vec::new();
    decoder
        .read_to_end(&mut out)
        .map_err(|e| AppError::CardParse(format!("Ошибка zlib-распаковки текстового чанка: {e}")))?;
    Ok(out)
}

fn parse_text_chunk(data: &[u8]) -> Option<(String, String)> {
    let null_pos = data.iter().position(|&b| b == 0)?;
    let keyword = String::from_utf8_lossy(&data[..null_pos]).into_owned();
    let text = String::from_utf8_lossy(&data[null_pos + 1..]).into_owned();
    Some((keyword, text))
}

fn parse_ztxt_chunk(data: &[u8]) -> Result<Option<(String, String)>, AppError> {
    let Some(null_pos) = data.iter().position(|&b| b == 0) else {
        return Ok(None);
    };
    let keyword = String::from_utf8_lossy(&data[..null_pos]).into_owned();
    let rest = &data[null_pos + 1..];
    if rest.is_empty() {
        return Ok(None);
    }
    let compression_method = rest[0];
    if compression_method != 0 {
        return Err(AppError::CardParse(format!(
            "Неподдерживаемый метод сжатия zTXt ({compression_method}) для ключа {keyword}"
        )));
    }
    let decompressed = decode_zlib(&rest[1..])?;
    let text = String::from_utf8_lossy(&decompressed).into_owned();
    Ok(Some((keyword, text)))
}

fn parse_itxt_chunk(data: &[u8]) -> Result<Option<(String, String)>, AppError> {
    let Some(kw_end) = data.iter().position(|&b| b == 0) else {
        return Ok(None);
    };
    let keyword = String::from_utf8_lossy(&data[..kw_end]).into_owned();
    let rest = &data[kw_end + 1..];
    if rest.len() < 2 {
        return Ok(None);
    }

    let compression_flag = rest[0];
    let compression_method = rest[1];
    let after_flags = &rest[2..];

    let Some(lang_end) = after_flags.iter().position(|&b| b == 0) else {
        return Ok(None);
    };
    let after_lang = &after_flags[lang_end + 1..];

    let Some(trans_end) = after_lang.iter().position(|&b| b == 0) else {
        return Ok(None);
    };
    let text_bytes = &after_lang[trans_end + 1..];

    let text = if compression_flag == 1 {
        if compression_method != 0 {
            return Err(AppError::CardParse(format!(
                "Неподдерживаемый метод сжатия iTXt ({compression_method}) для ключа {keyword}"
            )));
        }
        let decompressed = decode_zlib(text_bytes)?;
        String::from_utf8_lossy(&decompressed).into_owned()
    } else {
        String::from_utf8_lossy(text_bytes).into_owned()
    };

    Ok(Some((keyword, text)))
}

fn decode_base64_utf8(raw: &str) -> Result<String, AppError> {
    let mut cleaned: String = raw.chars().filter(|c| !c.is_whitespace()).collect();
    if cleaned.is_empty() {
        return Err(AppError::CardParse(
            "Текстовый чанк карточки пуст".to_string(),
        ));
    }

    // Pad with '=' to a multiple of 4 if unpadded Base64 was written
    let rem = cleaned.len() % 4;
    if rem != 0 {
        cleaned.extend(std::iter::repeat_n('=', 4 - rem));
    }

    let decoded = STANDARD
        .decode(&cleaned)
        .or_else(|_| STANDARD_NO_PAD.decode(cleaned.trim_end_matches('=')))
        .map_err(|e| AppError::CardParse(format!("Некорректный Base64 в чанке карточки: {e}")))?;

    String::from_utf8(decoded)
        .map_err(|e| AppError::CardParse(format!("Чанк карточки не является валидным UTF-8: {e}")))
}

fn extract_chara_json_from_png(bytes: &[u8]) -> Result<String, AppError> {
    if !bytes.starts_with(&PNG_SIGNATURE) {
        return Err(AppError::CardParse(
            "Файл не имеет корректной 8-байтовой сигнатуры PNG".to_string(),
        ));
    }

    let mut offset = PNG_SIGNATURE.len();
    let mut found_chunk_types: Vec<String> = Vec::new();
    let mut found_text_keys: Vec<String> = Vec::new();
    let mut ccv3_raw: Option<String> = None;
    let mut chara_raw: Option<String> = None;

    while offset + 8 <= bytes.len() {
        let len_bytes: [u8; 4] = bytes[offset..offset + 4]
            .try_into()
            .map_err(|_| AppError::CardParse("Повреждённый заголовок чанка PNG".to_string()))?;
        let length = u32::from_be_bytes(len_bytes) as usize;

        let chunk_type: [u8; 4] = bytes[offset + 4..offset + 8]
            .try_into()
            .map_err(|_| AppError::CardParse("Повреждённый тип чанка PNG".to_string()))?;
        let type_name = String::from_utf8_lossy(&chunk_type).into_owned();
        found_chunk_types.push(type_name.clone());

        let data_start = offset + 8;
        let data_end = data_start
            .checked_add(length)
            .ok_or_else(|| AppError::CardParse("Переполнение длины чанка PNG".to_string()))?;

        if data_end > bytes.len() {
            return Err(AppError::CardParse(format!(
                "Неожиданный конец PNG внутри чанка {type_name}"
            )));
        }

        let data = &bytes[data_start..data_end];

        match &chunk_type {
            b"tEXt" => {
                if let Some((kw, txt)) = parse_text_chunk(data) {
                    found_text_keys.push(format!("tEXt:{kw}"));
                    if kw.eq_ignore_ascii_case("ccv3") {
                        ccv3_raw = Some(txt);
                    } else if kw.eq_ignore_ascii_case("chara") {
                        chara_raw = Some(txt);
                    }
                }
            }
            b"zTXt" => {
                if let Some((kw, txt)) = parse_ztxt_chunk(data)? {
                    found_text_keys.push(format!("zTXt:{kw}"));
                    if kw.eq_ignore_ascii_case("ccv3") {
                        ccv3_raw = Some(txt);
                    } else if kw.eq_ignore_ascii_case("chara") {
                        chara_raw = Some(txt);
                    }
                }
            }
            b"iTXt" => {
                if let Some((kw, txt)) = parse_itxt_chunk(data)? {
                    found_text_keys.push(format!("iTXt:{kw}"));
                    if kw.eq_ignore_ascii_case("ccv3") {
                        ccv3_raw = Some(txt);
                    } else if kw.eq_ignore_ascii_case("chara") {
                        chara_raw = Some(txt);
                    }
                }
            }
            b"IEND" => {
                break;
            }
            _ => {}
        }

        // Skip 4-byte CRC after chunk payload
        offset = match data_end.checked_add(4) {
            Some(next) if next <= bytes.len() => next,
            _ => break,
        };
    }

    if let Some(raw) = ccv3_raw.or(chara_raw) {
        return decode_base64_utf8(&raw);
    }

    let chunks_summary = if found_chunk_types.is_empty() {
        "нет".to_string()
    } else {
        found_chunk_types.join(", ")
    };
    let keys_summary = if found_text_keys.is_empty() {
        "нет".to_string()
    } else {
        found_text_keys.join(", ")
    };

    eprintln!(
        "[cards] Не найден чанк 'ccv3' или 'chara'. Чанки: [{chunks_summary}]; текстовые ключи: [{keys_summary}]"
    );

    Err(AppError::CardParse(format!(
        "В PNG-файле не найден чанк 'ccv3' или 'chara'. Найденные чанки: [{chunks_summary}]; текстовые ключи: [{keys_summary}]"
    )))
}

fn parse_card_fields(json_str: &str) -> Result<CardV1Fields, AppError> {
    let envelope: CardEnvelope = serde_json::from_str(json_str)
        .map_err(|e| AppError::CardParse(format!("Некорректный JSON карточки: {e}")))?;

    let is_v2_or_v3 = envelope
        .spec
        .as_deref()
        .map(|s| s.contains("chara_card_v2") || s.contains("chara_card_v3"))
        .unwrap_or(false)
        || envelope.data.is_some();

    let mut fields = if is_v2_or_v3 {
        envelope.data.unwrap_or(envelope.root)
    } else {
        envelope.root
    };

    fields.name = normalize_newlines(fields.name);
    fields.tagline = normalize_newlines(fields.tagline);
    fields.description = normalize_newlines(fields.description);
    fields.personality = normalize_newlines(fields.personality);
    fields.scenario = normalize_newlines(fields.scenario);
    fields.first_mes = normalize_newlines(fields.first_mes);
    fields.mes_example = normalize_newlines(fields.mes_example);
    fields.system_prompt = normalize_newlines(fields.system_prompt);
    fields.post_history_instructions = normalize_newlines(fields.post_history_instructions);
    fields.creator_notes = normalize_newlines(fields.creator_notes);

    if fields.name.trim().is_empty() {
        return Err(AppError::CardParse(
            "В карточке отсутствует имя персонажа (name)".to_string(),
        ));
    }

    Ok(fields)
}

#[tauri::command]
pub fn import_character_card(
    state: State<'_, AppState>,
    file_name: String,
    file_bytes: BinaryPayload,
) -> Result<Character, AppError> {
    let file_bytes = file_bytes.0;
    let is_png = is_png_bytes(&file_name, &file_bytes);

    let json_str = if is_png {
        extract_chara_json_from_png(&file_bytes)?
    } else {
        String::from_utf8(file_bytes.clone()).map_err(|e| {
            AppError::CardParse(format!("JSON-файл не является валидным UTF-8: {e}"))
        })?
    };

    let fields = parse_card_fields(&json_str)?;
    let character_id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    let avatar_path = if is_png {
        let avatars_dir = state.app_data_dir.join("avatars");
        fs::create_dir_all(&avatars_dir)?;
        let rel_path = format!("avatars/{character_id}.png");
        let full_path = state.app_data_dir.join(&rel_path);
        fs::write(&full_path, &file_bytes)?;
        Some(rel_path)
    } else {
        None
    };

    let tagline = if !fields.tagline.trim().is_empty() {
        fields.tagline.trim().to_string()
    } else {
        fields
            .creator_notes
            .lines()
            .next()
            .unwrap_or("")
            .trim()
            .chars()
            .take(80)
            .collect()
    };

    let character = Character {
        id: character_id,
        name: fields.name.trim().to_string(),
        tagline,
        description: fields.description,
        personality: fields.personality,
        scenario: fields.scenario,
        first_message: fields.first_mes,
        example_dialogue: fields.mes_example,
        system_prompt: fields.system_prompt,
        post_history_instructions: fields.post_history_instructions,
        avatar_path,
        tags: fields.tags,
        created_at: now.clone(),
        updated_at: now,
    };

    let tags_json = serde_json::to_string(&character.tags)?;
    let conn = state.lock_db()?;

    conn.execute(
        "
        INSERT INTO characters (
            id, name, tagline, description, personality, scenario,
            first_message, example_dialogue, system_prompt, post_history_instructions,
            avatar_path, tags_json, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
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
pub fn get_avatar_data_url(
    state: State<'_, AppState>,
    avatar_path: String,
) -> Result<String, AppError> {
    let rel = PathBuf::from(&avatar_path);
    if rel.is_absolute()
        || rel
            .components()
            .any(|c| matches!(c, std::path::Component::ParentDir))
    {
        return Err(AppError::Validation("Недопустимый путь к аватару".to_string()));
    }

    let full_path = state.app_data_dir.join(&rel);
    if !full_path.exists() {
        return Err(AppError::NotFound(format!("Аватар не найден: {avatar_path}")));
    }

    let bytes = fs::read(&full_path)?;
    let ext = full_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_lowercase();

    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        _ => "image/png",
    };

    let encoded = STANDARD.encode(&bytes);
    Ok(format!("data:{mime};base64,{encoded}"))
}

fn detect_avatar_extension(file_name: &str, bytes: &[u8]) -> Result<&'static str, AppError> {
    if bytes.starts_with(&PNG_SIGNATURE) {
        return Ok("png");
    }
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Ok("jpg");
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Ok("webp");
    }

    let lower = file_name.to_lowercase();
    if lower.ends_with(".png") {
        Ok("png")
    } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        Ok("jpg")
    } else if lower.ends_with(".webp") {
        Ok("webp")
    } else {
        Err(AppError::Validation(
            "Поддерживаются только изображения PNG, JPG и WEBP".to_string(),
        ))
    }
}

pub(crate) fn cleanup_orphan_avatar_if_unused(
    app_data_dir: &std::path::Path,
    conn: &rusqlite::Connection,
    rel_path: &str,
    exclude_character_id: Option<&str>,
) {
    let trimmed = rel_path.trim();
    if !trimmed.starts_with("avatars/") {
        return;
    }
    let prev_rel = PathBuf::from(trimmed);
    let is_safe = !prev_rel.is_absolute()
        && !prev_rel
            .components()
            .any(|c| matches!(c, std::path::Component::ParentDir));
    if !is_safe {
        return;
    }

    let char_refs: i64 = if let Some(cid) = exclude_character_id {
        conn.query_row(
            "SELECT COUNT(*) FROM characters WHERE avatar_path = ?1 AND id != ?2",
            params![trimmed, cid],
            |row| row.get(0),
        )
        .unwrap_or(1)
    } else {
        conn.query_row(
            "SELECT COUNT(*) FROM characters WHERE avatar_path = ?1",
            params![trimmed],
            |row| row.get(0),
        )
        .unwrap_or(1)
    };
    let codex_refs: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM codex_entries WHERE avatar_path = ?1",
            params![trimmed],
            |row| row.get(0),
        )
        .unwrap_or(1);
    let persona_refs: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM personas WHERE avatar_path = ?1",
            params![trimmed],
            |row| row.get(0),
        )
        .unwrap_or(1);

    if char_refs == 0 && codex_refs == 0 && persona_refs == 0 {
        let _ = fs::remove_file(app_data_dir.join(prev_rel));
    }
}

fn save_avatar_internal(
    state: &AppState,
    file_name: &str,
    file_bytes: &[u8],
    target_id: String,
    previous_avatar_path: Option<String>,
) -> Result<String, AppError> {
    if file_bytes.is_empty() {
        return Err(AppError::Validation("Выбран пустой файл изображения".to_string()));
    }

    let ext = detect_avatar_extension(file_name, file_bytes)?;

    let avatars_dir = state.app_data_dir.join("avatars");
    fs::create_dir_all(&avatars_dir)?;

    let ts = Utc::now().timestamp_millis();
    let rel_path = format!("avatars/{target_id}-{ts}.{ext}");
    let full_path = state.app_data_dir.join(&rel_path);
    fs::write(&full_path, file_bytes)?;

    if let Some(prev) = previous_avatar_path {
        let trimmed_prev = prev.trim();
        if trimmed_prev.starts_with("avatars/") && trimmed_prev != rel_path {
            let conn = state.lock_db()?;
            cleanup_orphan_avatar_if_unused(
                &state.app_data_dir,
                &conn,
                trimmed_prev,
                Some(&target_id),
            );
        }
    }

    Ok(rel_path)
}

#[tauri::command]
pub fn save_character_avatar(
    state: State<'_, AppState>,
    file_name: String,
    file_bytes: BinaryPayload,
    character_id: Option<String>,
    previous_avatar_path: Option<String>,
) -> Result<String, AppError> {
    let target_id = character_id
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    save_avatar_internal(
        &state,
        &file_name,
        &file_bytes.0,
        target_id,
        previous_avatar_path,
    )
}

#[tauri::command]
pub fn save_codex_avatar(
    state: State<'_, AppState>,
    file_name: String,
    file_bytes: BinaryPayload,
    entry_id: Option<String>,
    previous_avatar_path: Option<String>,
) -> Result<String, AppError> {
    let base_id = entry_id
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let target_id = format!("codex-{base_id}");
    save_avatar_internal(
        &state,
        &file_name,
        &file_bytes.0,
        target_id,
        previous_avatar_path,
    )
}

#[tauri::command]
pub fn save_persona_avatar(
    state: State<'_, AppState>,
    file_name: String,
    file_bytes: BinaryPayload,
    persona_id: Option<String>,
    previous_avatar_path: Option<String>,
) -> Result<String, AppError> {
    let base_id = persona_id
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let target_id = format!("persona-{base_id}");
    save_avatar_internal(
        &state,
        &file_name,
        &file_bytes.0,
        target_id,
        previous_avatar_path,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::ZlibEncoder;
    use flate2::Compression;
    use std::io::Write;

    fn build_png_chunk(chunk_type: &[u8; 4], data: &[u8]) -> Vec<u8> {
        let mut out = Vec::with_capacity(12 + data.len());
        out.extend_from_slice(&(data.len() as u32).to_be_bytes());
        out.extend_from_slice(chunk_type);
        out.extend_from_slice(data);
        // Synthetic CRC (4 zero bytes — parser skips CRC safely)
        out.extend_from_slice(&[0, 0, 0, 0]);
        out
    }

    fn dummy_ihdr() -> Vec<u8> {
        let mut ihdr = Vec::with_capacity(13);
        ihdr.extend_from_slice(&1u32.to_be_bytes());
        ihdr.extend_from_slice(&1u32.to_be_bytes());
        ihdr.extend_from_slice(&[8, 6, 0, 0, 0]);
        ihdr
    }

    #[test]
    fn parses_v2_card_in_text_chunk_after_idat() {
        let card_json = r#"{
            "spec": "chara_card_v2",
            "spec_version": "2.0",
            "data": {
                "name": "Элис",
                "description": "Строка 1\r\nСтрока 2",
                "personality": "Спокойная",
                "scenario": "Сцена\r\nпродолжение",
                "first_mes": "Привет!\r\nКак дела?",
                "mes_example": "",
                "system_prompt": "Системный промпт",
                "tags": ["тест", "v2"]
            }
        }"#;
        let b64 = STANDARD.encode(card_json.as_bytes());
        // Simulate line-wrapped base64 without padding edge cases
        let wrapped_b64 = format!("{}\n{}", &b64[..16], &b64[16..]);

        let mut text_payload = Vec::new();
        text_payload.extend_from_slice(b"chara\0");
        text_payload.extend_from_slice(wrapped_b64.as_bytes());

        let mut png_bytes = Vec::new();
        png_bytes.extend_from_slice(&PNG_SIGNATURE);
        png_bytes.extend_from_slice(&build_png_chunk(b"IHDR", &dummy_ihdr()));
        png_bytes.extend_from_slice(&build_png_chunk(b"IDAT", &[0x78, 0x9c, 0x63, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01]));
        png_bytes.extend_from_slice(&build_png_chunk(b"tEXt", &text_payload));
        png_bytes.extend_from_slice(&build_png_chunk(b"IEND", &[]));

        let extracted = extract_chara_json_from_png(&png_bytes).expect("must extract chara after IDAT");
        let parsed = parse_card_fields(&extracted).expect("must parse v2 card json");

        assert_eq!(parsed.name, "Элис");
        assert_eq!(parsed.description, "Строка 1\nСтрока 2");
        assert_eq!(parsed.scenario, "Сцена\nпродолжение");
        assert_eq!(parsed.first_mes, "Привет!\nКак дела?");
        assert_eq!(parsed.tags, vec!["тест", "v2"]);
    }

    #[test]
    fn prefers_ccv3_compressed_itxt_over_chara_after_idat() {
        let v2_json = r#"{"spec":"chara_card_v2","data":{"name":"OldName"}}"#;
        let v3_json = r#"{"spec":"chara_card_v3","data":{"name":"NewV3Name","first_mes":"Hi\r\nThere"}}"#;

        let mut chara_payload = Vec::new();
        chara_payload.extend_from_slice(b"chara\0");
        chara_payload.extend_from_slice(STANDARD.encode(v2_json).as_bytes());

        let v3_b64 = STANDARD_NO_PAD.encode(v3_json);
        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(v3_b64.as_bytes()).unwrap();
        let compressed_v3 = encoder.finish().unwrap();

        let mut itxt_payload = Vec::new();
        itxt_payload.extend_from_slice(b"CCV3\0");
        itxt_payload.push(1); // compression_flag = 1
        itxt_payload.push(0); // compression_method = 0
        itxt_payload.extend_from_slice(b"\0\0"); // empty lang & translated keyword
        itxt_payload.extend_from_slice(&compressed_v3);

        let mut png_bytes = Vec::new();
        png_bytes.extend_from_slice(&PNG_SIGNATURE);
        png_bytes.extend_from_slice(&build_png_chunk(b"IHDR", &dummy_ihdr()));
        png_bytes.extend_from_slice(&build_png_chunk(b"IDAT", &[1, 2, 3, 4]));
        png_bytes.extend_from_slice(&build_png_chunk(b"tEXt", &chara_payload));
        png_bytes.extend_from_slice(&build_png_chunk(b"iTXt", &itxt_payload));
        png_bytes.extend_from_slice(&build_png_chunk(b"IEND", &[]));

        let extracted = extract_chara_json_from_png(&png_bytes).expect("must extract ccv3 iTXt");
        let parsed = parse_card_fields(&extracted).expect("must parse v3 json");
        assert_eq!(parsed.name, "NewV3Name");
        assert_eq!(parsed.first_mes, "Hi\nThere");
    }

    #[test]
    fn reports_chunks_and_keys_when_missing() {
        let mut text_payload = Vec::new();
        text_payload.extend_from_slice(b"Software\0NovelAI");

        let mut png_bytes = Vec::new();
        png_bytes.extend_from_slice(&PNG_SIGNATURE);
        png_bytes.extend_from_slice(&build_png_chunk(b"IHDR", &dummy_ihdr()));
        png_bytes.extend_from_slice(&build_png_chunk(b"IDAT", &[1, 2]));
        png_bytes.extend_from_slice(&build_png_chunk(b"tEXt", &text_payload));
        png_bytes.extend_from_slice(&build_png_chunk(b"IEND", &[]));

        let err = extract_chara_json_from_png(&png_bytes).unwrap_err();
        let msg = err.to_string();
        assert!(msg.contains("IHDR"));
        assert!(msg.contains("IDAT"));
        assert!(msg.contains("tEXt:Software"));
    }

    #[test]
    fn binary_payload_deserializes_base64_and_byte_arrays() {
        let from_b64: BinaryPayload =
            serde_json::from_str(&format!("\"{}\"", STANDARD.encode(b"fatum-png"))).unwrap();
        assert_eq!(from_b64.0, b"fatum-png");

        let from_arr: BinaryPayload = serde_json::from_str("[137, 80, 78, 71]").unwrap();
        assert_eq!(from_arr.0, vec![137, 80, 78, 71]);
    }
}
