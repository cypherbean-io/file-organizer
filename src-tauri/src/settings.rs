//! Where the app keeps its own data.

use std::path::PathBuf;

use tauri::{AppHandle, Manager};

/// The folder for everything the app stores, the web engine's data included.
///
/// Debug builds, and only those, take it from `FILE_ORGANIZER_DATA_DIR`, so that tests never touch
/// a person's real settings.
pub fn data_dir(app: &AppHandle) -> tauri::Result<PathBuf> {
    #[cfg(debug_assertions)]
    if let Some(dir) = std::env::var_os("FILE_ORGANIZER_DATA_DIR") {
        return Ok(dir.into());
    }
    app.path().app_local_data_dir()
}
