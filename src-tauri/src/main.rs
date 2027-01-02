// No console window behind the app on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod policy;
mod session;
mod settings;

use tauri::WebviewWindowBuilder;
use tauri::webview::PermissionResponse;

fn main() {
    tauri::Builder::default()
        .manage(session::Session::default())
        .invoke_handler(tauri::generate_handler![commands::list_files])
        .setup(|app| {
            // Created here and not from tauri.conf.json alone, because only Rust can choose the
            // folder where the web engine keeps its data.
            WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .data_directory(settings::data_dir(app.handle())?)
                .on_navigation(policy::stays_in_app)
                // The window can't touch files, and needs no camera, location or the like.
                .on_download(|_, _| false)
                .on_permission_request(|_, _| PermissionResponse::Deny)
                .additional_browser_args(policy::BROWSER_ARGS)
                .on_web_resource_request(|_, response| policy::confine(response))
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the app could not start");
}
