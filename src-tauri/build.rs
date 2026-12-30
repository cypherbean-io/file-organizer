fn main() {
    // The window may call no commands yet. Tauri enforces its command list only once at least one
    // command is declared here, so declare each new one in COMMANDS as well as in
    // capabilities/main.json. Without that, the window could call every command.
    const COMMANDS: &[&str] = &[];

    let manifest = tauri_build::AppManifest::new().commands(COMMANDS);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("the Tauri build step failed");
}
