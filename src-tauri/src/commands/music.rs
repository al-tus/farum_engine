use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

const AUDIO_EXTENSIONS: [&str; 6] = ["mp3", "wav", "ogg", "flac", "m4a", "opus"];
const MAX_SCAN_DEPTH: usize = 16;

fn is_supported_audio_file(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| AUDIO_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

fn collect_audio_files(
    dir: &Path,
    depth: usize,
    visited: &mut HashSet<PathBuf>,
    tracks: &mut Vec<String>,
) -> Result<(), String> {
    if depth > MAX_SCAN_DEPTH {
        return Ok(());
    }

    if let Ok(canonical) = fs::canonicalize(dir) {
        if !visited.insert(canonical) {
            return Ok(());
        }
    }

    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(err) => {
            if depth == 0 {
                return Err(format!("Не удалось прочитать папку: {}", err));
            }
            return Ok(());
        }
    };

    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(file_type) = entry.file_type() else {
            continue;
        };

        if file_type.is_dir() {
            let _ = collect_audio_files(&path, depth + 1, visited, tracks);
        } else if file_type.is_file() && is_supported_audio_file(&path) {
            if let Some(path_str) = path.to_str() {
                tracks.push(path_str.to_string());
            }
        }
    }

    Ok(())
}

fn scan_directory_tracks(root: &Path) -> Result<Vec<String>, String> {
    if !root.exists() {
        return Err("Выбранная папка с музыкой не найдена".to_string());
    }
    if !root.is_dir() {
        return Err("Указанный путь не является папкой".to_string());
    }

    let mut visited = HashSet::new();
    let mut tracks = Vec::new();
    collect_audio_files(root, 0, &mut visited, &mut tracks)?;
    tracks.sort_by_key(|a| a.to_ascii_lowercase());
    Ok(tracks)
}

#[tauri::command]
pub fn scan_music_folder(app: AppHandle, folder_path: String) -> Result<Vec<String>, String> {
    let trimmed = folder_path.trim();
    if trimmed.is_empty() {
        return Err("Путь к папке с музыкой не указан".to_string());
    }

    let root = PathBuf::from(trimmed);
    let tracks = scan_directory_tracks(&root)?;

    if let Err(err) = app.asset_protocol_scope().allow_directory(&root, true) {
        eprintln!(
            "Failed to allow asset protocol directory {:?}: {}",
            root, err
        );
    }

    Ok(tracks)
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    #[test]
    fn scans_supported_audio_files_case_insensitively() {
        let temp_root = std::env::temp_dir().join(format!("fatum-music-test-{}", Uuid::new_v4()));
        let nested = temp_root.join("ambient");
        fs::create_dir_all(&nested).unwrap();

        fs::write(temp_root.join("TrackA.MP3"), b"mp3").unwrap();
        fs::write(temp_root.join("cover.jpg"), b"img").unwrap();
        fs::write(nested.join("theme.FlAc"), b"flac").unwrap();
        fs::write(nested.join("loop.opus"), b"opus").unwrap();
        fs::write(nested.join("notes.txt"), b"txt").unwrap();

        let tracks = scan_directory_tracks(&temp_root).unwrap();
        assert_eq!(tracks.len(), 3);
        assert!(tracks.iter().any(|p| p.ends_with("TrackA.MP3")));
        assert!(tracks.iter().any(|p| p.ends_with("theme.FlAc")));
        assert!(tracks.iter().any(|p| p.ends_with("loop.opus")));

        let _ = fs::remove_dir_all(&temp_root);
    }

    #[test]
    fn returns_error_for_missing_folder() {
        let missing = std::env::temp_dir().join(format!("fatum-missing-{}", Uuid::new_v4()));
        let err = scan_directory_tracks(&missing).unwrap_err();
        assert!(err.contains("не найдена"));
    }
}
