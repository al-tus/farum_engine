use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use rusqlite::Connection;
use tokio_util::sync::CancellationToken;

use crate::error::AppError;
use crate::models::ModelCapabilities;

pub struct AppState {
    pub db: Mutex<Connection>,
    pub app_data_dir: PathBuf,
    pub db_path: PathBuf,
    pub active_streams: Mutex<HashMap<String, CancellationToken>>,
    pub model_capabilities: Mutex<HashMap<String, Vec<ModelCapabilities>>>,
    pub http_client: reqwest::Client,
}

impl AppState {
    pub fn new(conn: Connection, app_data_dir: PathBuf, db_path: PathBuf) -> Self {
        Self {
            db: Mutex::new(conn),
            app_data_dir,
            db_path,
            active_streams: Mutex::new(HashMap::new()),
            model_capabilities: Mutex::new(HashMap::new()),
            http_client: reqwest::Client::new(),
        }
    }

    pub fn lock_db(&self) -> Result<MutexGuard<'_, Connection>, AppError> {
        self.db.lock().map_err(|_| AppError::LockPoisoned)
    }

    pub fn lock_streams(
        &self,
    ) -> Result<MutexGuard<'_, HashMap<String, CancellationToken>>, AppError> {
        self.active_streams
            .lock()
            .map_err(|_| AppError::LockPoisoned)
    }
}
