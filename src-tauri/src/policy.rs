//! Keeps the window inside the app, together with the content policy in tauri.conf.json.

use tauri::Url;
use tauri::http::{HeaderValue, Response, header};

/// Where the app's own page comes from.
const APP_ORIGIN: &str = if cfg!(dev) {
    "http://localhost:5173"
} else if cfg!(windows) {
    "http://tauri.localhost"
} else {
    "tauri://localhost"
};

/// For whatever the app ships that is not its page. A worker needs it most: it doesn't take over
/// the policy of its page.
const POLICY: HeaderValue = HeaderValue::from_static("default-src 'none'; script-src 'self'");

/// For the web engine on Windows, which then finds no address but the app's own. Other systems ignore
/// it.
///
/// Tauri doesn't ask `stays_in_app` about an address that Rust can't parse, and lets the window go
/// there. One with a broken `xn--` label in its name is such an address, and Chromium accepts it.
/// The window then shows an error page instead of the app, but nobody receives anything.
/// A proxy would look up names by itself, so it is off. `localhost` is for `npm run dev`. The first
/// argument is what Tauri passes when an app names none.
pub const BROWSER_ARGS: &str = concat!(
    "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection",
    " --no-proxy-server",
    r#" --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE tauri.localhost, EXCLUDE ipc.localhost, EXCLUDE localhost""#,
);

/// Whether the window may go to this address. The content policy doesn't cover that, so without
/// this check a page could report to its sender by opening a web address.
pub fn stays_in_app(address: &Url) -> bool {
    is_within(APP_ORIGIN, address)
}

/// Compares the parts one by one. `Url::origin` can't do it, because to that method no two
/// `tauri:` addresses have the same origin.
fn is_within(origin: &str, address: &Url) -> bool {
    Url::parse(origin).is_ok_and(|origin| {
        origin.scheme() == address.scheme()
            && origin.host() == address.host()
            && origin.port() == address.port()
    })
}

/// Gives one of the app's own files a content policy if it has none. Tauri sends the policy from
/// tauri.conf.json with HTML files only.
pub fn confine<T>(response: &mut Response<T>) {
    response
        .headers_mut()
        .entry(header::CONTENT_SECURITY_POLICY)
        .or_insert(POLICY);
}

#[cfg(test)]
mod tests {
    use super::*;

    /// On macOS and Linux, on Windows, and with `npm run dev`.
    const ORIGINS: [&str; 3] = [
        "tauri://localhost",
        "http://tauri.localhost",
        "http://localhost:5173",
    ];

    #[test]
    fn lets_the_window_stay_on_the_apps_own_page() {
        for origin in ORIGINS {
            for path in ["", "/", "/index.html", "/#part"] {
                let address = Url::parse(&format!("{origin}{path}")).unwrap();

                assert!(is_within(origin, &address), "{address}");
            }
        }
    }

    #[test]
    fn refuses_to_take_the_window_to_any_other_address() {
        for origin in ORIGINS {
            for address in [
                "https://example.com/",
                "http://localhost/",
                "http://localhost:8080/",
                "https://localhost:5173/",
                "https://tauri.localhost/",
                "http://tauri.localhost:8080/",
                "http://tauri.localhost.example.com/",
                "http://tauri.localhost@example.com/",
                "tauri://localhost.example.com/",
                "tauri://example.com/",
                "ipc://localhost/",
                "file:///etc/passwd",
                "data:text/html,hello",
                "blob:tauri://localhost/1",
                "about:blank",
                "javascript:alert(1)",
            ] {
                let address = Url::parse(address).unwrap();

                assert!(!is_within(origin, &address), "{address} from {origin}");
            }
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
