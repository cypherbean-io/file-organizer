fn main() {
    // Tauri enforces its command list only once at least one command is declared here, so declare
    // each new one in COMMANDS as well as in capabilities/main.json. With an empty list, the window
    // could call every command.
    const COMMANDS: &[&str] = &["list_files"];

    let manifest = tauri_build::AppManifest::new().commands(COMMANDS);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("the Tauri build step failed");
}
