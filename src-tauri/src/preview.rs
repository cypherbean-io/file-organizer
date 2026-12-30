//! Hands file contents to the window, at `preview://localhost/<file ID>/all`
//! (`http://preview.localhost/` on Windows).

use tauri::http::{Response, StatusCode, header};

/// The app's own page. The web engine lets no other page read a preview.
const APP_ORIGIN: &str = if cfg!(dev) {
    "http://localhost:5173"
} else if cfg!(windows) {
    "http://tauri.localhost"
} else {
    "tauri://localhost"
};

/// Stands in for a listed file until the app reads a folder.
const SAMPLE_ID: &str = "1";
const SAMPLE: &[u8] = include_bytes!("../sample/sample.png");

/// Answers a request from the window. The contents go out as plain bytes, so the web engine never
/// opens them as a page.
pub fn respond(path: &str) -> Response<&'static [u8]> {
    let (status, body) = match path.strip_prefix('/').and_then(|p| p.split_once('/')) {
        Some((SAMPLE_ID, "all")) => (StatusCode::OK, SAMPLE),
        _ => (StatusCode::NOT_FOUND, &[][..]),
    };
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "application/octet-stream")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, APP_ORIGIN)
        .body(body)
        .expect("every header above is valid")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sends_a_known_file_as_bytes_that_cannot_open_as_a_page() {
        let response = respond("/1/all");

        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(*response.body(), SAMPLE);
        assert_eq!(
            response.headers()[header::CONTENT_TYPE],
            "application/octet-stream"
        );
        assert_eq!(
            response.headers()[header::X_CONTENT_TYPE_OPTIONS],
            "nosniff"
        );
    }

    #[test]
    fn refuses_an_id_it_never_handed_out() {
        for path in [
            "/2/all",
            "/1",
            "/1/other",
            "/",
            "",
            "/../1/all",
            "/1/all/../../x",
        ] {
            let response = respond(path);

            assert_eq!(response.status(), StatusCode::NOT_FOUND, "{path}");
            assert!(response.body().is_empty(), "{path}");
        }
    }
}
