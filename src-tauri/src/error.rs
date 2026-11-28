use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("Ошибка базы данных: {0}")]
    Db(#[from] rusqlite::Error),

    #[error("Ошибка файловой системы: {0}")]
    Io(#[from] std::io::Error),

    #[error("Ошибка сериализации JSON: {0}")]
    Json(#[from] serde_json::Error),

    #[error("Ошибка Tauri: {0}")]
    Tauri(#[from] tauri::Error),

    #[error("Запись не найдена: {0}")]
    NotFound(String),

    #[error("Некорректные данные: {0}")]
    Validation(String),

    #[error("Внутренняя ошибка блокировки состояния БД")]
    LockPoisoned,

    #[error("Ошибка сети или HTTP: {0}")]
    Http(#[from] reqwest::Error),

    #[error("{0}")]
    Network(String),

    #[error("Ошибка декодирования PNG-карточки: {0}")]
    CardParse(String),
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SerializedError {
    code: &'static str,
    message: String,
}

impl AppError {
    fn code(&self) -> &'static str {
        match self {
            AppError::Db(_) => "DB_ERROR",
            AppError::Io(_) => "IO_ERROR",
            AppError::Json(_) => "JSON_ERROR",
            AppError::Tauri(_) => "TAURI_ERROR",
            AppError::NotFound(_) => "NOT_FOUND",
            AppError::Validation(_) => "VALIDATION_ERROR",
            AppError::LockPoisoned => "LOCK_POISONED",
            AppError::Http(_) => "HTTP_ERROR",
            AppError::Network(_) => "NETWORK_ERROR",
            AppError::CardParse(_) => "CARD_PARSE_ERROR",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        let payload = SerializedError {
            code: self.code(),
            message: self.to_string(),
        };
        payload.serialize(serializer)
    }
}
