use std::collections::HashMap;
use std::path::PathBuf;
#[cfg(not(target_os = "android"))]
use std::process::Child;
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use rusqlite::Connection;
use tokio_util::sync::CancellationToken;

use crate::error::AppError;
use crate::models::ModelCapabilities;

#[cfg(not(target_os = "android"))]
pub struct LocalTtsProcess {
    pub child: Child,
    pub pid: u32,
}

pub struct AppState {
    pub db: Mutex<Connection>,
    pub app_data_dir: PathBuf,
    pub db_path: PathBuf,
    pub active_streams: Mutex<HashMap<String, CancellationToken>>,
    pub model_capabilities: Mutex<HashMap<String, Vec<ModelCapabilities>>>,
    pub http_client: reqwest::Client,
    #[cfg(not(target_os = "android"))]
    pub local_tts_process: Mutex<Option<LocalTtsProcess>>,
}

impl AppState {
    pub fn new(conn: Connection, app_data_dir: PathBuf, db_path: PathBuf) -> Self {
        let http_client = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(15))
            .tcp_keepalive(Duration::from_secs(30))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());

        Self {
            db: Mutex::new(conn),
            app_data_dir,
            db_path,
            active_streams: Mutex::new(HashMap::new()),
            model_capabilities: Mutex::new(HashMap::new()),
            http_client,
            #[cfg(not(target_os = "android"))]
            local_tts_process: Mutex::new(None),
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
