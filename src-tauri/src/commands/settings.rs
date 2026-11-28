use std::fs;
use std::io::Write;
use std::path::Path;

use serde_json::Value;
use tauri::State;

use crate::error::AppError;
use crate::state::AppState;

pub fn read_settings_from_dir(app_data_dir: &Path) -> Result<Value, AppError> {
    let settings_path = app_data_dir.join("settings.json");
    if !settings_path.exists() {
        return Ok(Value::Null);
    }

    let raw = fs::read_to_string(&settings_path)?;
    if raw.trim().is_empty() {
        return Ok(Value::Null);
    }

    let parsed: Value = serde_json::from_str(&raw)?;
    Ok(parsed)
}

#[tauri::command]
pub fn load_settings(state: State<'_, AppState>) -> Result<Value, AppError> {
    read_settings_from_dir(&state.app_data_dir)
}

#[tauri::command]
pub fn save_settings(state: State<'_, AppState>, settings: Value) -> Result<(), AppError> {
    fs::create_dir_all(&state.app_data_dir)?;

    let target_path = state.app_data_dir.join("settings.json");
    let temp_path = state.app_data_dir.join("settings.json.tmp");
    let serialized = serde_json::to_string_pretty(&settings)?;

    {
        let mut file = fs::File::create(&temp_path)?;
        file.write_all(serialized.as_bytes())?;
        file.sync_all()?;
    }

    fs::rename(&temp_path, &target_path)?;
    Ok(())
}
