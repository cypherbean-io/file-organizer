//! Hands file contents to the window, at `preview://localhost/<file ID>/all`
//! (`http://preview.localhost/` on Windows).

use tauri::http::{HeaderValue, Response, StatusCode, header};

/// The app's own page. The web engine lets no other page read a preview.
const APP_ORIGIN: &str = if cfg!(dev) {
    "http://localhost:5173"
} else if cfg!(windows) {
    "http://tauri.localhost"
} else {
    "tauri://localhost"
};

/// Stand in for listed files until the app reads a folder.
const SAMPLE_IMAGE: &[u8] = include_bytes!("../sample/sample.png");
const SAMPLE_PDF: &[u8] = include_bytes!("../sample/sample.pdf");

/// For whatever the app ships that is not its page. It matters for the PDF worker, which reads
/// files from strangers and must not be able to report back to them.
const POLICY: HeaderValue = HeaderValue::from_static("default-src 'none'; script-src 'self'");

/// Answers a request from the window. The contents go out as plain bytes, so the web engine never
/// opens them as a page.
pub fn respond(path: &str) -> Response<&'static [u8]> {
    let (status, body) = match path.strip_prefix('/').and_then(|p| p.split_once('/')) {
        Some(("1", "all")) => (StatusCode::OK, SAMPLE_IMAGE),
        Some(("2", "all")) => (StatusCode::OK, SAMPLE_PDF),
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

/// Gives one of the app's own files a content policy if it has none. Tauri sends the policy from
/// tauri.conf.json with HTML files only, and a worker doesn't take over the policy of its page.
pub fn confine<T>(response: &mut Response<T>) {
    response
        .headers_mut()
        .entry(header::CONTENT_SECURITY_POLICY)
        .or_insert(POLICY);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sends_a_known_file_as_bytes_that_cannot_open_as_a_page() {
        for (path, start) in [("/1/all", &b"\x89PNG"[..]), ("/2/all", &b"%PDF"[..])] {
            let response = respond(path);

            assert_eq!(response.status(), StatusCode::OK, "{path}");
            assert!(response.body().starts_with(start), "{path}");
            assert_eq!(
                response.headers()[header::CONTENT_TYPE],
                "application/octet-stream",
                "{path}"
            );
            assert_eq!(
                response.headers()[header::X_CONTENT_TYPE_OPTIONS],
                "nosniff",
                "{path}"
            );
        }
    }

    #[test]
    fn refuses_an_id_it_never_handed_out() {
        for path in [
            "/3/all",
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

    #[test]
    fn gives_a_file_without_a_policy_one_that_allows_no_requests() {
        let mut response = Response::new(());

        confine(&mut response);

        assert_eq!(
            response.headers()[header::CONTENT_SECURITY_POLICY],
            "default-src 'none'; script-src 'self'"
        );
    }

    #[test]
    fn leaves_the_policy_of_the_page_alone() {
        let mut response = Response::builder()
            .header(header::CONTENT_SECURITY_POLICY, "default-src 'none'")
            .body(())
            .unwrap();

        confine(&mut response);

        let policies = response
            .headers()
            .get_all(header::CONTENT_SECURITY_POLICY)
            .iter()
            .collect::<Vec<_>>();
        assert_eq!(policies, ["default-src 'none'"]);
    }
}
