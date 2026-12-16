use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::State;

use crate::error::AppError;
use crate::state::AppState;

const TTS_CACHE_DIR_NAME: &str = "tts_cache";
const TTS_CACHE_MAX_BYTES: u64 = 100 * 1024 * 1024; // 100 MB
const TTS_CACHE_TARGET_BYTES: u64 = 80 * 1024 * 1024; // prune down to 80 MB
const TTS_HTTP_TIMEOUT_SECS: u64 = 60;
const TTS_VOICES_TIMEOUT_SECS: u64 = 5;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TtsSynthesizeResult {
    pub data_url: String,
    pub cached: bool,
    pub bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TtsCacheStats {
    pub file_count: u64,
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TtsVoiceOption {
    pub id: String,
    pub name: String,
    pub lang: String,
    pub local: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TtsLocalServerStatus {
    pub running: bool,
    pub reachable: bool,
    pub managed: bool,
    pub pid: Option<u32>,
    pub message: String,
}

#[derive(Serialize)]
struct OpenAiSpeechRequest<'a> {
    model: &'a str,
    input: &'a str,
    voice: &'a str,
    response_format: &'a str,
    speed: f32,
}

fn tts_cache_dir(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join(TTS_CACHE_DIR_NAME)
}

#[cfg(target_os = "android")]
fn is_loopback_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    lower.contains("://localhost")
        || lower.contains("://127.0.0.1")
        || lower.contains("://[::1]")
}

fn format_tts_network_error(err: &reqwest::Error, url: &str) -> String {
    if err.is_timeout() {
        return format!(
            "Таймаут TTS-запроса к {url}. Сервер отвечает слишком долго или недоступен."
        );
    }

    if err.is_connect() {
        #[cfg(target_os = "android")]
        if is_loopback_url(url) {
            return "Не удалось подключиться к localhost на смартфоне. Для локального TTS-сервера на ПК (Kokoro / AllTalk / Piper) укажите Wi-Fi IP компьютера (например, http://192.168.1.10:8880/v1) или пробросьте порт через adb reverse.".to_string();
        }
        return format!(
            "Не удалось подключиться к TTS-серверу ({url}). Проверьте адрес, доступность сервера и сеть."
        );
    }

    format!("Ошибка сети при обращении к TTS-серверу ({url}): {err}")
}

fn normalize_base_url(base_url: &str) -> Result<String, AppError> {
    let trimmed = base_url.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "Не указан Base URL для TTS API.".to_string(),
        ));
    }
    let lower = trimmed.to_ascii_lowercase();
    if !lower.starts_with("http://") && !lower.starts_with("https://") {
        return Err(AppError::Validation(
            "Base URL для TTS должен начинаться с http:// или https://.".to_string(),
        ));
    }
    Ok(trimmed.to_string())
}

fn build_speech_url(base_url: &str) -> Result<String, AppError> {
    let normalized = normalize_base_url(base_url)?;
    if normalized.to_ascii_lowercase().ends_with("/audio/speech") {
        Ok(normalized)
    } else {
        Ok(format!("{normalized}/audio/speech"))
    }
}

fn build_voices_url(base_url: &str) -> Result<String, AppError> {
    let normalized = normalize_base_url(base_url)?;
    let lower = normalized.to_ascii_lowercase();
    if let Some(prefix) = lower.strip_suffix("/audio/speech") {
        let orig_prefix = &normalized[..prefix.len()];
        Ok(format!("{orig_prefix}/audio/voices"))
    } else if lower.ends_with("/audio/voices") {
        Ok(normalized)
    } else {
        Ok(format!("{normalized}/audio/voices"))
    }
}

fn normalize_audio_format(format: &str) -> &'static str {
    match format.trim().to_ascii_lowercase().as_str() {
        "opus" => "opus",
        "wav" => "wav",
        "flac" => "flac",
        "aac" => "aac",
        _ => "mp3",
    }
}

fn detect_audio_mime(bytes: &[u8], content_type: Option<&str>, format: &str) -> &'static str {
    // 1. Inspect magic bytes first — most reliable across Chromium WebView2 and Android WebView
    if bytes.len() >= 4 {
        if &bytes[..4] == b"OggS" {
            return "audio/ogg";
        }
        if &bytes[..4] == b"RIFF" && bytes.len() >= 12 && &bytes[8..12] == b"WAVE" {
            return "audio/wav";
        }
        if &bytes[..4] == b"fLaC" {
            return "audio/flac";
        }
        if &bytes[..3] == b"ID3" || (bytes[0] == 0xFF && (bytes[1] & 0xE0) == 0xE0) {
            return "audio/mpeg";
        }
    }

    // 2. Fallback to Content-Type header if it's an audio MIME
    if let Some(ct) = content_type {
        let clean = ct.split(';').next().unwrap_or("").trim().to_ascii_lowercase();
        match clean.as_str() {
            "audio/mpeg" | "audio/mp3" => return "audio/mpeg",
            "audio/ogg" | "audio/opus" => return "audio/ogg",
            "audio/wav" | "audio/wave" | "audio/x-wav" => return "audio/wav",
            "audio/flac" => return "audio/flac",
            "audio/aac" | "audio/mp4" => return "audio/aac",
            _ => {}
        }
    }

    // 3. Fallback to requested format
    match format {
        "opus" => "audio/ogg",
        "wav" => "audio/wav",
        "flac" => "audio/flac",
        "aac" => "audio/aac",
        _ => "audio/mpeg",
    }
}

fn compute_cache_key(
    url: &str,
    model: &str,
    voice: &str,
    format: &str,
    speed: f32,
    text: &str,
) -> String {
    let mut hasher = Sha256::new();
    hasher.update(url.as_bytes());
    hasher.update([0u8]);
    hasher.update(model.as_bytes());
    hasher.update([0u8]);
    hasher.update(voice.as_bytes());
    hasher.update([0u8]);
    hasher.update(format.as_bytes());
    hasher.update([0u8]);
    hasher.update(format!("{speed:.2}").as_bytes());
    hasher.update([0u8]);
    hasher.update(text.as_bytes());
    let digest = hasher.finalize();
    let mut hex = String::with_capacity(digest.len() * 2);
    for b in digest {
        hex.push_str(&format!("{b:02x}"));
    }
    hex
}

fn get_cache_stats_in_dir(dir: &Path) -> Result<TtsCacheStats, AppError> {
    if !dir.is_dir() {
        return Ok(TtsCacheStats {
            file_count: 0,
            total_bytes: 0,
        });
    }

    let mut file_count = 0u64;
    let mut total_bytes = 0u64;
    for entry in fs::read_dir(dir)?.flatten() {
        let path = entry.path();
        if path.is_file() {
            if let Ok(meta) = entry.metadata() {
                file_count += 1;
                total_bytes = total_bytes.saturating_add(meta.len());
            }
        }
    }
    Ok(TtsCacheStats {
        file_count,
        total_bytes,
    })
}

fn prune_cache_if_needed(dir: &Path, max_bytes: u64, target_bytes: u64) {
    if !dir.is_dir() {
        return;
    }

    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };

    let mut files: Vec<(PathBuf, u64, SystemTime)> = Vec::new();
    let mut total = 0u64;

    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        if let Ok(meta) = entry.metadata() {
            let len = meta.len();
            let modified = meta.modified().unwrap_or(SystemTime::UNIX_EPOCH);
            total = total.saturating_add(len);
            files.push((path, len, modified));
        }
    }

    if total <= max_bytes {
        return;
    }

    // Oldest files first
    files.sort_by_key(|(_, _, modified)| *modified);
    for (path, len, _) in files {
        if total <= target_bytes {
            break;
        }
        if fs::remove_file(&path).is_ok() {
            total = total.saturating_sub(len);
        }
    }
}

fn write_cache_file(dir: &Path, cache_path: &Path, bytes: &[u8]) {
    if fs::create_dir_all(dir).is_err() {
        return;
    }
    let tmp_path = cache_path.with_extension("tmp");
    if fs::write(&tmp_path, bytes).is_ok() {
        if fs::rename(&tmp_path, cache_path).is_err() {
            let _ = fs::remove_file(&tmp_path);
        } else {
            prune_cache_if_needed(dir, TTS_CACHE_MAX_BYTES, TTS_CACHE_TARGET_BYTES);
        }
    }
}

#[tauri::command]
pub async fn tts_synthesize_http(
    state: State<'_, AppState>,
    text: String,
    base_url: String,
    api_key: String,
    model: String,
    voice: String,
    speed: f32,
    format: String,
) -> Result<TtsSynthesizeResult, AppError> {
    let clean_text = text.trim();
    if clean_text.is_empty() {
        return Err(AppError::Validation(
            "Пустой текст для синтеза речи.".to_string(),
        ));
    }

    let url = build_speech_url(&base_url)?;
    let clean_model = if model.trim().is_empty() {
        "tts-1"
    } else {
        model.trim()
    };
    let clean_voice = if voice.trim().is_empty() {
        "alloy"
    } else {
        voice.trim()
    };
    let clean_format = normalize_audio_format(&format);
    let clamped_speed = if speed.is_finite() {
        speed.clamp(0.25, 4.0)
    } else {
        1.0
    };

    let cache_dir = tts_cache_dir(&state.app_data_dir);
    let cache_key = compute_cache_key(
        &url,
        clean_model,
        clean_voice,
        clean_format,
        clamped_speed,
        clean_text,
    );
    let cache_path = cache_dir.join(format!("{cache_key}.{clean_format}"));

    if let Ok(cached_bytes) = fs::read(&cache_path) {
        if !cached_bytes.is_empty() {
            let mime = detect_audio_mime(&cached_bytes, None, clean_format);
            let encoded = BASE64_STANDARD.encode(&cached_bytes);
            return Ok(TtsSynthesizeResult {
                data_url: format!("data:{mime};base64,{encoded}"),
                cached: true,
                bytes: cached_bytes.len() as u64,
            });
        }
    }

    let body = OpenAiSpeechRequest {
        model: clean_model,
        input: clean_text,
        voice: clean_voice,
        response_format: clean_format,
        speed: clamped_speed,
    };

    let mut req = state
        .http_client
        .post(&url)
        .timeout(Duration::from_secs(TTS_HTTP_TIMEOUT_SECS))
        .header("Content-Type", "application/json")
        .json(&body);

    let trimmed_key = api_key.trim();
    if !trimmed_key.is_empty() {
        req = req.bearer_auth(trimmed_key);
    }

    let resp = req
        .send()
        .await
        .map_err(|err| AppError::Network(format_tts_network_error(&err, &url)))?;

    let status = resp.status();
    let content_type = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());

    if !status.is_success() {
        let err_text = resp.text().await.unwrap_or_default();
        let snippet: String = err_text.trim().chars().take(280).collect();
        let detail = if snippet.is_empty() {
            format!("Ошибка TTS API (HTTP {}).", status.as_u16())
        } else {
            format!("Ошибка TTS API (HTTP {}): {}", status.as_u16(), snippet)
        };
        return Err(AppError::Network(detail));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|err| AppError::Network(format_tts_network_error(&err, &url)))?;

    if bytes.is_empty() {
        return Err(AppError::Network(
            "TTS-сервер вернул пустой аудиофайл.".to_string(),
        ));
    }

    write_cache_file(&cache_dir, &cache_path, &bytes);

    let mime = detect_audio_mime(&bytes, content_type.as_deref(), clean_format);
    let encoded = BASE64_STANDARD.encode(&bytes);
    Ok(TtsSynthesizeResult {
        data_url: format!("data:{mime};base64,{encoded}"),
        cached: false,
        bytes: bytes.len() as u64,
    })
}

fn parse_http_voices_json(val: &serde_json::Value) -> Vec<TtsVoiceOption> {
    let arr_opt = val
        .get("voices")
        .and_then(|v| v.as_array())
        .or_else(|| val.get("data").and_then(|v| v.as_array()))
        .or_else(|| val.as_array());

    let Some(arr) = arr_opt else {
        return Vec::new();
    };

    let mut result = Vec::new();
    for item in arr {
        if let Some(s) = item.as_str() {
            let trimmed = s.trim();
            if !trimmed.is_empty() {
                result.push(TtsVoiceOption {
                    id: trimmed.to_string(),
                    name: trimmed.to_string(),
                    lang: String::new(),
                    local: false,
                });
            }
        } else if let Some(obj) = item.as_object() {
            let id = obj
                .get("id")
                .or_else(|| obj.get("voice_id"))
                .or_else(|| obj.get("name"))
                .and_then(|v| v.as_str())
                .map(|s| s.trim())
                .unwrap_or("");
            if id.is_empty() {
                continue;
            }
            let name = obj
                .get("name")
                .and_then(|v| v.as_str())
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .unwrap_or(id);
            let lang = obj
                .get("lang")
                .or_else(|| obj.get("language"))
                .and_then(|v| v.as_str())
                .map(|s| s.trim())
                .unwrap_or("");
            result.push(TtsVoiceOption {
                id: id.to_string(),
                name: name.to_string(),
                lang: lang.to_string(),
                local: false,
            });
        }
    }
    result
}

#[tauri::command]
pub async fn tts_list_http_voices(
    state: State<'_, AppState>,
    base_url: String,
    api_key: String,
) -> Result<Vec<TtsVoiceOption>, AppError> {
    let Ok(url) = build_voices_url(&base_url) else {
        return Ok(Vec::new());
    };

    let mut req = state
        .http_client
        .get(&url)
        .timeout(Duration::from_secs(TTS_VOICES_TIMEOUT_SECS));

    let trimmed_key = api_key.trim();
    if !trimmed_key.is_empty() {
        req = req.bearer_auth(trimmed_key);
    }

    let Ok(resp) = req.send().await else {
        return Ok(Vec::new());
    };
    if !resp.status().is_success() {
        return Ok(Vec::new());
    }
    let Ok(text) = resp.text().await else {
        return Ok(Vec::new());
    };
    let Ok(val) = serde_json::from_str::<serde_json::Value>(&text) else {
        return Ok(Vec::new());
    };
    Ok(parse_http_voices_json(&val))
}

#[tauri::command]
pub fn tts_get_cache_stats(state: State<'_, AppState>) -> Result<TtsCacheStats, AppError> {
    get_cache_stats_in_dir(&tts_cache_dir(&state.app_data_dir))
}

#[tauri::command]
pub fn tts_clear_cache(state: State<'_, AppState>) -> Result<TtsCacheStats, AppError> {
    let dir = tts_cache_dir(&state.app_data_dir);
    if dir.is_dir() {
        for entry in fs::read_dir(&dir)?.flatten() {
            let path = entry.path();
            if path.is_file() {
                let _ = fs::remove_file(path);
            }
        }
    }
    get_cache_stats_in_dir(&dir)
}

#[cfg(any(not(target_os = "android"), test))]
fn extract_host_port(base_url: &str) -> Option<(String, u16)> {
    let trimmed = base_url.trim();
    let (scheme, rest) = if let Some(r) = trimmed.strip_prefix("http://") {
        ("http", r)
    } else if let Some(r) = trimmed.strip_prefix("https://") {
        ("https", r)
    } else {
        return None;
    };
    let authority = rest.split('/').next()?.trim();
    if authority.is_empty() {
        return None;
    }
    let default_port = if scheme == "https" { 443 } else { 80 };
    if let Some(bracket_rest) = authority.strip_prefix('[') {
        let end = bracket_rest.find(']')?;
        let host = bracket_rest[..end].to_string();
        let after = &bracket_rest[end + 1..];
        let port = if let Some(p) = after.strip_prefix(':') {
            p.parse::<u16>().ok()?
        } else {
            default_port
        };
        return Some((host, port));
    }
    if let Some((host, port_str)) = authority.rsplit_once(':') {
        if let Ok(port) = port_str.parse::<u16>() {
            return Some((host.to_string(), port));
        }
    }
    Some((authority.to_string(), default_port))
}

#[cfg(not(target_os = "android"))]
fn is_server_reachable(base_url: &str) -> bool {
    use std::net::{TcpStream, ToSocketAddrs};

    let Some((host, port)) = extract_host_port(base_url) else {
        return false;
    };
    let lookup_host = if host.eq_ignore_ascii_case("localhost") {
        "127.0.0.1".to_string()
    } else {
        host
    };
    let Ok(addrs) = (lookup_host.as_str(), port).to_socket_addrs() else {
        return false;
    };
    for addr in addrs {
        if TcpStream::connect_timeout(&addr, Duration::from_millis(350)).is_ok() {
            return true;
        }
    }
    false
}

#[cfg(not(target_os = "android"))]
fn kill_local_tts_process(proc: &mut crate::state::LocalTtsProcess) {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let _ = std::process::Command::new("taskkill")
            .args(["/PID", &proc.pid.to_string(), "/T", "/F"])
            .creation_flags(CREATE_NO_WINDOW)
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status();
    }
    let _ = proc.child.kill();
    let _ = proc.child.wait();
}

#[cfg(not(target_os = "android"))]
fn refresh_managed_process_slot(
    slot: &mut Option<crate::state::LocalTtsProcess>,
) -> Option<u32> {
    if let Some(proc) = slot.as_mut() {
        match proc.child.try_wait() {
            Ok(Some(_)) | Err(_) => {
                *slot = None;
                None
            }
            Ok(None) => Some(proc.pid),
        }
    } else {
        None
    }
}

#[cfg(not(target_os = "android"))]
fn resolve_launch_script_path(raw: &str) -> Result<PathBuf, AppError> {
    let trimmed = raw.trim().trim_matches('"');
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "Укажите путь к скрипту запуска локального TTS-сервера (например, start.bat)."
                .to_string(),
        ));
    }
    let candidate = PathBuf::from(trimmed);
    if candidate.is_file() {
        return Ok(candidate);
    }
    if candidate.is_dir() {
        #[cfg(target_os = "windows")]
        let default_names = ["start.bat", "start.cmd", "run.bat"];
        #[cfg(not(target_os = "windows"))]
        let default_names = ["start.sh", "run.sh"];

        for name in default_names {
            let nested = candidate.join(name);
            if nested.is_file() {
                return Ok(nested);
            }
        }
    }
    Err(AppError::Validation(format!(
        "Файл запуска TTS-сервера не найден: {trimmed}"
    )))
}

#[cfg(not(target_os = "android"))]
pub fn stop_local_tts_on_exit(app_handle: &tauri::AppHandle) {
    use tauri::Manager;
    if let Some(state) = app_handle.try_state::<AppState>() {
        if let Ok(mut guard) = state.local_tts_process.lock() {
            if let Some(mut proc) = guard.take() {
                kill_local_tts_process(&mut proc);
            }
        }
    }
}

#[cfg(target_os = "android")]
pub fn stop_local_tts_on_exit(_app_handle: &tauri::AppHandle) {}

#[tauri::command]
pub async fn tts_get_local_server_status(
    base_url: String,
    state: State<'_, AppState>,
) -> Result<TtsLocalServerStatus, AppError> {
    #[cfg(target_os = "android")]
    {
        let _ = (base_url, state);
        return Ok(TtsLocalServerStatus {
            running: false,
            reachable: false,
            managed: false,
            pid: None,
            message: "Автозапуск локального TTS-сервера доступен только на ПК.".to_string(),
        });
    }

    #[cfg(not(target_os = "android"))]
    {
        let managed_pid = {
            let mut guard = state
                .local_tts_process
                .lock()
                .map_err(|_| AppError::LockPoisoned)?;
            refresh_managed_process_slot(&mut guard)
        };

        let url_clone = base_url.clone();
        let reachable =
            tokio::task::spawn_blocking(move || is_server_reachable(&url_clone))
                .await
                .unwrap_or(false);

        let running = reachable || managed_pid.is_some();
        let message = if reachable && managed_pid.is_some() {
            "Сервер запущен Fatum и готов к работе".to_string()
        } else if reachable {
            "Сервер уже запущен и отвечает".to_string()
        } else if managed_pid.is_some() {
            "Сервер запускается (загрузка модели)…".to_string()
        } else {
            "Сервер не запущен".to_string()
        };

        Ok(TtsLocalServerStatus {
            running,
            reachable,
            managed: managed_pid.is_some(),
            pid: managed_pid,
            message,
        })
    }
}

#[tauri::command]
pub async fn tts_start_local_server(
    command_path: String,
    base_url: String,
    state: State<'_, AppState>,
) -> Result<TtsLocalServerStatus, AppError> {
    #[cfg(target_os = "android")]
    {
        let _ = (command_path, base_url, state);
        return Err(AppError::Validation(
            "Автозапуск локального TTS-сервера доступен только на ПК.".to_string(),
        ));
    }

    #[cfg(not(target_os = "android"))]
    {
        // 1. Check existing managed process & port reachability first to avoid duplicates
        let existing_pid = {
            let mut guard = state
                .local_tts_process
                .lock()
                .map_err(|_| AppError::LockPoisoned)?;
            refresh_managed_process_slot(&mut guard)
        };

        let url_for_check = base_url.clone();
        let already_reachable =
            tokio::task::spawn_blocking(move || is_server_reachable(&url_for_check))
                .await
                .unwrap_or(false);

        if already_reachable {
            return Ok(TtsLocalServerStatus {
                running: true,
                reachable: true,
                managed: existing_pid.is_some(),
                pid: existing_pid,
                message: if existing_pid.is_some() {
                    "Сервер уже запущен и отвечает".to_string()
                } else {
                    "Сервер уже работает на этом адресе".to_string()
                },
            });
        }

        if let Some(pid) = existing_pid {
            return Ok(TtsLocalServerStatus {
                running: true,
                reachable: false,
                managed: true,
                pid: Some(pid),
                message: "Сервер уже запускается…".to_string(),
            });
        }

        // 2. Validate launch script / executable path
        let script_path = resolve_launch_script_path(&command_path)?;
        let parent_dir = script_path
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .map(Path::to_path_buf)
            .unwrap_or_else(|| PathBuf::from("."));
        let ext = script_path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();

        let mut cmd = {
            #[cfg(target_os = "windows")]
            {
                use std::os::windows::process::CommandExt;
                const CREATE_NO_WINDOW: u32 = 0x0800_0000;
                const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;

                let mut c = if ext == "bat" || ext == "cmd" {
                    let file_name = script_path
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("start.bat");
                    let mut cc = std::process::Command::new("cmd.exe");
                    cc.args(["/C", file_name]);
                    cc
                } else if ext == "ps1" {
                    let mut cc = std::process::Command::new("powershell.exe");
                    cc.args([
                        "-NoProfile",
                        "-ExecutionPolicy",
                        "Bypass",
                        "-File",
                        &script_path.to_string_lossy(),
                    ]);
                    cc
                } else {
                    std::process::Command::new(&script_path)
                };
                c.creation_flags(CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP);
                c
            }

            #[cfg(not(target_os = "windows"))]
            {
                if ext == "sh" {
                    let mut cc = std::process::Command::new("sh");
                    cc.arg(&script_path);
                    cc
                } else {
                    std::process::Command::new(&script_path)
                }
            }
        };

        cmd.current_dir(&parent_dir)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null());

        let mut child = cmd.spawn().map_err(|err| {
            AppError::Validation(format!(
                "Не удалось запустить {}: {err}",
                script_path.display()
            ))
        })?;
        let pid = child.id();

        // Give the launcher a brief moment to catch instant crashes (e.g. missing python/venv)
        tokio::time::sleep(Duration::from_millis(300)).await;
        if let Ok(Some(exit_status)) = child.try_wait() {
            let url_retry = base_url.clone();
            let reachable_now =
                tokio::task::spawn_blocking(move || is_server_reachable(&url_retry))
                    .await
                    .unwrap_or(false);
            if reachable_now {
                return Ok(TtsLocalServerStatus {
                    running: true,
                    reachable: true,
                    managed: false,
                    pid: None,
                    message: "Сервер запущен и отвечает".to_string(),
                });
            }
            return Err(AppError::Validation(format!(
                "Скрипт запуска завершился сразу ({exit_status}). Проверьте start.bat вручную."
            )));
        }

        {
            let mut guard = state
                .local_tts_process
                .lock()
                .map_err(|_| AppError::LockPoisoned)?;
            *guard = Some(crate::state::LocalTtsProcess { child, pid });
        }

        let url_after = base_url.clone();
        let reachable_after =
            tokio::task::spawn_blocking(move || is_server_reachable(&url_after))
                .await
                .unwrap_or(false);

        Ok(TtsLocalServerStatus {
            running: true,
            reachable: reachable_after,
            managed: true,
            pid: Some(pid),
            message: if reachable_after {
                "Сервер запущен и готов к работе".to_string()
            } else {
                "Сервер запускается (загрузка модели)…".to_string()
            },
        })
    }
}

#[tauri::command]
pub async fn tts_stop_local_server(
    state: State<'_, AppState>,
) -> Result<TtsLocalServerStatus, AppError> {
    #[cfg(target_os = "android")]
    {
        let _ = state;
        return Ok(TtsLocalServerStatus {
            running: false,
            reachable: false,
            managed: false,
            pid: None,
            message: "Остановка локального сервера доступна только на ПК.".to_string(),
        });
    }

    #[cfg(not(target_os = "android"))]
    {
        let stopped = {
            let mut guard = state
                .local_tts_process
                .lock()
                .map_err(|_| AppError::LockPoisoned)?;
            guard.take()
        };

        if let Some(mut proc) = stopped {
            tokio::task::spawn_blocking(move || {
                kill_local_tts_process(&mut proc);
            })
            .await
            .ok();
            return Ok(TtsLocalServerStatus {
                running: false,
                reachable: false,
                managed: false,
                pid: None,
                message: "Локальный TTS-сервер остановлен".to_string(),
            });
        }

        Ok(TtsLocalServerStatus {
            running: false,
            reachable: false,
            managed: false,
            pid: None,
            message: "Управляемый сервер не запущен".to_string(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_speech_and_voices_urls() {
        assert_eq!(
            build_speech_url("https://api.openai.com/v1/").unwrap(),
            "https://api.openai.com/v1/audio/speech"
        );
        assert_eq!(
            build_speech_url("http://192.168.1.10:8880/v1/audio/speech").unwrap(),
            "http://192.168.1.10:8880/v1/audio/speech"
        );
        assert_eq!(
            build_voices_url("http://localhost:8880/v1/audio/speech").unwrap(),
            "http://localhost:8880/v1/audio/voices"
        );
        assert!(build_speech_url("ftp://example.com").is_err());
        assert!(build_speech_url("   ").is_err());
    }

    #[test]
    fn detects_audio_mime_from_magic_bytes() {
        assert_eq!(detect_audio_mime(b"OggS\x00\x02", None, "mp3"), "audio/ogg");
        assert_eq!(
            detect_audio_mime(b"RIFF\x24\x00\x00\x00WAVEfmt ", None, "mp3"),
            "audio/wav"
        );
        assert_eq!(
            detect_audio_mime(b"ID3\x03\x00\x00", None, "wav"),
            "audio/mpeg"
        );
        assert_eq!(
            detect_audio_mime(b"\x00\x01\x02\x03", Some("audio/ogg; codecs=opus"), "mp3"),
            "audio/ogg"
        );
        assert_eq!(
            detect_audio_mime(b"\x00\x01\x02\x03", None, "opus"),
            "audio/ogg"
        );
    }

    #[test]
    fn parses_http_voices_formats() {
        let v1 = serde_json::json!({ "voices": ["af_bella", "am_adam"] });
        let parsed1 = parse_http_voices_json(&v1);
        assert_eq!(parsed1.len(), 2);
        assert_eq!(parsed1[0].id, "af_bella");

        let v2 = serde_json::json!({
            "data": [{ "id": "ru_1", "name": "Svetlana", "lang": "ru-RU" }]
        });
        let parsed2 = parse_http_voices_json(&v2);
        assert_eq!(parsed2.len(), 1);
        assert_eq!(parsed2[0].name, "Svetlana");
        assert_eq!(parsed2[0].lang, "ru-RU");
    }

    #[test]
    fn cache_stats_and_pruning_work() {
        let temp_dir = std::env::temp_dir().join(format!("fatum_tts_test_{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&temp_dir).unwrap();

        fs::write(temp_dir.join("a.mp3"), vec![1u8; 60]).unwrap();
        std::thread::sleep(Duration::from_millis(20));
        fs::write(temp_dir.join("b.mp3"), vec![2u8; 60]).unwrap();

        let stats = get_cache_stats_in_dir(&temp_dir).unwrap();
        assert_eq!(stats.file_count, 2);
        assert_eq!(stats.total_bytes, 120);

        prune_cache_if_needed(&temp_dir, 100, 70);
        let after = get_cache_stats_in_dir(&temp_dir).unwrap();
        assert_eq!(after.file_count, 1);
        assert_eq!(after.total_bytes, 60);

        let _ = fs::remove_dir_all(&temp_dir);
    }

    #[test]
    fn extracts_host_and_port_for_local_tts_urls() {
        assert_eq!(
            extract_host_port("http://127.0.0.1:8880/v1"),
            Some(("127.0.0.1".to_string(), 8880))
        );
        assert_eq!(
            extract_host_port("http://localhost:8880/v1/audio/speech"),
            Some(("localhost".to_string(), 8880))
        );
        assert_eq!(
            extract_host_port("https://api.openai.com/v1"),
            Some(("api.openai.com".to_string(), 443))
        );
        assert_eq!(extract_host_port("not-a-url"), None);
    }
}
