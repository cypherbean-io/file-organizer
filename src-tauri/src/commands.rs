//! What the window can ask for. Each command is also declared in build.rs and in
//! capabilities/main.json.

use std::path::Path;

use serde::Serialize;
use tauri::{AppHandle, State};

use crate::session::{ListedFile, Session};
use crate::settings::{self, SettingsError};

/// Why there are no files to show. `path` is for display only.
#[derive(Debug, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ListProblem {
    NoSettings { path: String },
    BadSettings { path: String, reason: String },
    BadFolder { path: String, reason: String },
}

/// Reads the folder to sort. Marked async, because Tauri runs other commands on the main thread,
/// where a large folder or a slow drive would freeze the window.
#[tauri::command(async)]
pub fn list_files(
    app: AppHandle,
    session: State<'_, Session>,
) -> Result<Vec<ListedFile>, ListProblem> {
    let data_dir = settings::data_dir(&app).map_err(|error| ListProblem::BadSettings {
        path: settings::FILE_NAME.into(),
        reason: error.to_string(),
    })?;
    list(&data_dir, &session)
}

fn list(data_dir: &Path, session: &Session) -> Result<Vec<ListedFile>, ListProblem> {
    let settings = settings::read(data_dir).map_err(|error| {
        let path = display(&data_dir.join(settings::FILE_NAME));
        match error {
            SettingsError::Missing => ListProblem::NoSettings { path },
            SettingsError::Refused(reason) => ListProblem::BadSettings { path, reason },
        }
    })?;
    session
        .list(&settings.source)
        .map_err(|error| ListProblem::BadFolder {
            path: display(&settings.source),
            reason: error.to_string(),
        })
}

fn display(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

#[cfg(test)]
mod tests {
    use std::fs;

    use serde_json::{Value, json};
    use tempfile::tempdir;

    use super::*;

    /// What the window receives.
    fn answer(data_dir: &Path) -> Value {
        match list(data_dir, &Session::default()) {
            Ok(files) => json!({ "files": files }),
            Err(problem) => json!({ "problem": problem }),
        }
    }

    #[test]
    fn lists_the_folder_from_the_settings() {
        let (data, source) = (tempdir().unwrap(), tempdir().unwrap());
        fs::write(source.path().join("a.png"), "123").unwrap();
        let settings = json!({ "v": 1, "source": source.path() });
        fs::write(data.path().join("settings.json"), settings.to_string()).unwrap();

        let file = &answer(data.path())["files"][0];

        assert_eq!(file["name"], "a.png");
        assert_eq!(file["kind"], "image");
        assert_eq!(file["size"], 3);
        assert!(file["id"].is_u64());
        assert!(file["modified"].is_i64());
    }

    #[test]
    fn says_where_missing_settings_belong() {
        let data = tempdir().unwrap();

        let path = data.path().join("settings.json");
        assert_eq!(
            answer(data.path()),
            json!({ "problem": { "kind": "noSettings", "path": path } })
        );
    }

    #[test]
    fn says_why_it_refuses_the_settings() {
        let data = tempdir().unwrap();
        fs::write(data.path().join("settings.json"), r#"{"v":1}"#).unwrap();

        let problem = &answer(data.path())["problem"];

        assert_eq!(problem["kind"], "badSettings");
        assert!(problem["reason"].as_str().unwrap().contains("source"));
    }

    #[test]
    fn says_which_folder_it_cannot_read() {
        let data = tempdir().unwrap();
        let gone = data.path().join("gone");
        let settings = json!({ "v": 1, "source": gone });
        fs::write(data.path().join("settings.json"), settings.to_string()).unwrap();

        let problem = &answer(data.path())["problem"];

        assert_eq!(problem["kind"], "badFolder");
        assert_eq!(problem["path"], json!(gone));
        assert_ne!(problem["reason"], "");
    }
}
