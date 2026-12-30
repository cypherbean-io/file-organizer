// No console window behind the app on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod preview;
mod settings;

use tauri::WebviewWindowBuilder;

fn main() {
    tauri::Builder::default()
        .register_uri_scheme_protocol("preview", |_, request| {
            preview::respond(request.uri().path())
        })
        .setup(|app| {
            // Created here and not from tauri.conf.json alone, because only Rust can choose the
            // folder where the web engine keeps its data.
            WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .data_directory(settings::data_dir(app.handle())?)
                .on_web_resource_request(|_, response| preview::confine(response))
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the app could not start");
}
