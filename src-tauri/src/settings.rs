//! Where the app keeps its own data, and the settings in it.

use std::path::{Path, PathBuf};
use std::{fs, io};

use serde::Deserialize;
use tauri::{AppHandle, Manager};

/// The file in the data folder that holds the settings.
pub const FILE_NAME: &str = "settings.json";

/// The only version of the file there is. Another one is refused, not guessed at.
const VERSION: u32 = 1;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Settings {
    v: u32,
    /// The folder to sort.
    pub source: PathBuf,
}

#[derive(Debug, PartialEq)]
pub enum SettingsError {
    Missing,
    /// The file is there but can't be used, for this reason.
    Refused(String),
}

/// Reads and checks the settings in the app's data folder.
pub fn read(data_dir: &Path) -> Result<Settings, SettingsError> {
    let text = fs::read(data_dir.join(FILE_NAME)).map_err(|error| match error.kind() {
        io::ErrorKind::NotFound => SettingsError::Missing,
        _ => SettingsError::Refused(error.to_string()),
    })?;
    let settings: Settings =
        serde_json::from_slice(&text).map_err(|error| SettingsError::Refused(error.to_string()))?;
    if settings.v != VERSION {
        return Err(SettingsError::Refused(format!(
            "version {} is not one this app knows",
            settings.v
        )));
    }
    if !settings.source.is_absolute() {
        return Err(SettingsError::Refused(
            "`source` has to be a full path".into(),
        ));
    }
    Ok(settings)
}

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

#[cfg(test)]
mod tests {
    use super::*;

    /// An absolute path on the system that runs the test.
    const FOLDER: &str = if cfg!(windows) {
        "C:/Users/a/Downloads"
    } else {
        "/home/a/Downloads"
    };

    fn read_text(text: &str) -> Result<Settings, SettingsError> {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join(FILE_NAME), text).unwrap();
        read(dir.path())
    }

    fn reason(text: &str) -> String {
        match read_text(text) {
            Err(SettingsError::Refused(reason)) => reason,
            other => panic!("{text} gave {other:?}"),
        }
    }

    #[test]
    fn reads_the_folder_to_sort() {
        let settings = read_text(&format!(r#"{{"v":1,"source":"{FOLDER}"}}"#)).unwrap();

        assert_eq!(settings.source, Path::new(FOLDER));
    }

    #[test]
    fn tells_missing_settings_from_broken_ones() {
        let dir = tempfile::tempdir().unwrap();

        assert_eq!(read(dir.path()).unwrap_err(), SettingsError::Missing);
        assert!(reason("{").contains("line 1"));
    }

    #[test]
    fn refuses_a_version_it_does_not_know() {
        let reason = reason(&format!(r#"{{"v":2,"source":"{FOLDER}"}}"#));

        assert!(reason.contains("version 2"), "{reason}");
    }

    #[test]
    fn refuses_a_field_it_does_not_know() {
        let reason = reason(&format!(r#"{{"v":1,"source":"{FOLDER}","sauce":1}}"#));

        assert!(reason.contains("sauce"), "{reason}");
    }

    #[test]
    fn refuses_a_folder_that_depends_on_where_the_app_was_started() {
        let reason = reason(r#"{"v":1,"source":"Downloads"}"#);

        assert!(reason.contains("full path"), "{reason}");
    }
}
