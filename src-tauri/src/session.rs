//! Lists the folder to sort, and hands out an ID for every file in it.

use std::ffi::{OsStr, OsString};
use std::fs::{self, DirEntry, Metadata};
use std::io;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;

/// What the app remembers while it runs.
#[derive(Default)]
pub struct Session {
    last_id: AtomicU64,
}

/// One file as the window gets to see it.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ListedFile {
    /// Never used for another file while the app runs.
    id: u64,
    /// For display only. A name that isn't valid text shows replacement characters.
    name: String,
    kind: Kind,
    size: u64,
    /// Milliseconds since 1970, like `created`, which some drives don't record.
    modified: i64,
    created: Option<i64>,
}

/// The type of a file, judged by its extension. Files come up in the order of this list.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    Image,
    Pdf,
    Text,
    Document,
    Audio,
    Video,
    Archive,
    App,
    Other,
}

impl Kind {
    fn of(name: &OsStr) -> Self {
        match extension(name).as_str() {
            "jpg" | "jpeg" | "png" | "gif" | "webp" | "heic" | "heif" | "avif" | "bmp" | "tif"
            | "tiff" | "svg" | "ico" | "psd" | "dng" | "cr2" | "cr3" | "nef" | "arw" | "raf"
            | "orf" | "rw2" => Self::Image,
            "pdf" => Self::Pdf,
            "txt" | "text" | "md" | "markdown" | "log" | "csv" | "tsv" | "json" | "jsonl"
            | "xml" | "yaml" | "yml" | "toml" | "ini" | "cfg" | "conf" | "html" | "htm" | "css"
            | "js" | "mjs" | "cjs" | "jsx" | "ts" | "tsx" | "py" | "rb" | "rs" | "go" | "java"
            | "kt" | "swift" | "c" | "h" | "cc" | "cpp" | "hpp" | "cs" | "php" | "lua" | "pl"
            | "r" | "sql" | "sh" | "bash" | "zsh" | "ps1" | "bat" | "cmd" | "tex" | "diff"
            | "patch" => Self::Text,
            "doc" | "docx" | "odt" | "rtf" | "pages" | "xls" | "xlsx" | "ods" | "numbers"
            | "ppt" | "pptx" | "odp" | "key" | "epub" | "mobi" => Self::Document,
            "mp3" | "m4a" | "aac" | "wav" | "flac" | "ogg" | "oga" | "opus" | "wma" | "aif"
            | "aiff" | "mid" | "midi" => Self::Audio,
            "mp4" | "m4v" | "mov" | "avi" | "mkv" | "webm" | "wmv" | "flv" | "mpg" | "mpeg"
            | "3gp" | "ogv" => Self::Video,
            "zip" | "7z" | "rar" | "tar" | "gz" | "tgz" | "bz2" | "tbz2" | "xz" | "txz" | "zst"
            | "iso" => Self::Archive,
            "exe" | "msi" | "msix" | "appx" | "dmg" | "pkg" | "deb" | "rpm" | "appimage"
            | "flatpak" | "flatpakref" | "snap" | "apk" | "jar" => Self::App,
            _ => Self::Other,
        }
    }
}

/// A file as the system describes it.
struct Found {
    name: OsString,
    kind: Kind,
    size: u64,
    modified: SystemTime,
    created: Option<SystemTime>,
}

impl Session {
    /// Lists the files directly in `folder`, grouped by type and newest first.
    ///
    /// An entry the system can't describe fails the whole listing. Otherwise the app would show part
    /// of a folder as if it were all of it.
    pub fn list(&self, folder: &Path) -> io::Result<Vec<ListedFile>> {
        let mut found = Vec::new();
        for entry in fs::read_dir(folder)? {
            found.extend(inspect(&entry?)?);
        }
        found.sort_by(|a, b| {
            a.kind
                .cmp(&b.kind)
                .then_with(|| b.modified.cmp(&a.modified))
                .then_with(|| a.name.cmp(&b.name))
        });
        Ok(found.into_iter().map(|file| self.hand_out(&file)).collect())
    }

    fn hand_out(&self, file: &Found) -> ListedFile {
        ListedFile {
            id: self.last_id.fetch_add(1, Ordering::Relaxed) + 1,
            name: file.name.to_string_lossy().into_owned(),
            kind: file.kind,
            size: file.size,
            modified: millis(file.modified),
            created: file.created.map(millis),
        }
    }
}

/// Describes one entry of a folder, or returns nothing if the app leaves it alone.
fn inspect(entry: &DirEntry) -> io::Result<Option<Found>> {
    // About the entry itself, never about what a link leads to.
    let metadata = match entry.metadata() {
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        metadata => metadata?,
    };
    let name = entry.file_name();
    if !metadata.is_file() || is_hidden(&name, &metadata) || is_unfinished_download(&name) {
        return Ok(None);
    }
    Ok(Some(Found {
        kind: Kind::of(&name),
        size: metadata.len(),
        modified: metadata.modified()?,
        created: metadata.created().ok(),
        name,
    }))
}

fn is_hidden(name: &OsStr, metadata: &Metadata) -> bool {
    name.as_encoded_bytes().starts_with(b".") || has_hidden_flag(metadata)
}

#[cfg(windows)]
fn has_hidden_flag(metadata: &Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_HIDDEN: u32 = 0x2;
    metadata.file_attributes() & FILE_ATTRIBUTE_HIDDEN != 0
}

#[cfg(target_os = "macos")]
fn has_hidden_flag(metadata: &Metadata) -> bool {
    use std::os::macos::fs::MetadataExt;
    const UF_HIDDEN: u32 = 0x8000;
    metadata.st_flags() & UF_HIDDEN != 0
}

/// Linux has no such flag.
#[cfg(not(any(windows, target_os = "macos")))]
fn has_hidden_flag(_: &Metadata) -> bool {
    false
}

fn is_unfinished_download(name: &OsStr) -> bool {
    matches!(
        extension(name).as_str(),
        "crdownload" | "part" | "partial" | "download" | "opdownload"
    )
}

/// The extension in lower case, or nothing if the name has none.
fn extension(name: &OsStr) -> String {
    Path::new(name)
        .extension()
        .map(|extension| extension.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

fn millis(time: SystemTime) -> i64 {
    let since = |duration: Duration| i64::try_from(duration.as_millis()).unwrap_or(i64::MAX);
    match time.duration_since(UNIX_EPOCH) {
        Ok(after) => since(after),
        Err(before) => -since(before.duration()),
    }
}

#[cfg(test)]
mod tests {
    use std::fs::File;

    use tempfile::{TempDir, tempdir};

    use super::*;

    /// Creates an empty file, last changed this many days after 1970.
    fn put(folder: &TempDir, name: impl AsRef<Path>, day: u64) {
        let time = UNIX_EPOCH + Duration::from_secs(day * 24 * 60 * 60);
        let file = File::create(folder.path().join(name)).unwrap();
        file.set_modified(time).unwrap();
    }

    fn list(folder: &TempDir) -> Vec<ListedFile> {
        Session::default().list(folder.path()).unwrap()
    }

    fn names(files: &[ListedFile]) -> Vec<&str> {
        files.iter().map(|file| file.name.as_str()).collect()
    }

    #[test]
    fn describes_a_file() {
        let folder = tempdir().unwrap();
        fs::write(folder.path().join("Invoice.PDF"), "12345").unwrap();
        let file = File::options()
            .write(true)
            .open(folder.path().join("Invoice.PDF"))
            .unwrap();
        file.set_modified(UNIX_EPOCH + Duration::from_millis(1_798_595_640_123))
            .unwrap();

        let files = list(&folder);

        assert_eq!(names(&files), ["Invoice.PDF"]);
        assert_eq!(files[0].kind, Kind::Pdf);
        assert_eq!(files[0].size, 5);
        // Some drives round the time, but all those the tests run on keep the second.
        assert_eq!(files[0].modified / 1000, 1_798_595_640);
    }

    #[test]
    fn lists_only_regular_files_directly_in_the_folder() {
        let folder = tempdir().unwrap();
        put(&folder, "keep.txt", 1);
        put(&folder, ".hidden.txt", 1);
        fs::create_dir(folder.path().join("sub.txt")).unwrap();
        fs::write(folder.path().join("sub.txt/inside.txt"), "").unwrap();
        link(
            &folder.path().join("keep.txt"),
            &folder.path().join("link.txt"),
        );
        link(
            &folder.path().join("nowhere"),
            &folder.path().join("dead.txt"),
        );

        assert_eq!(names(&list(&folder)), ["keep.txt"]);
    }

    fn link(to: &Path, at: &Path) {
        #[cfg(unix)]
        std::os::unix::fs::symlink(to, at).unwrap();
        #[cfg(windows)]
        std::os::windows::fs::symlink_file(to, at).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn leaves_out_special_files() {
        let folder = tempdir().unwrap();
        let _socket =
            std::os::unix::net::UnixListener::bind(folder.path().join("socket.txt")).unwrap();

        assert!(list(&folder).is_empty());
    }

    /// With the tool people use for it, and not through the call that the app itself makes.
    #[cfg(any(windows, target_os = "macos"))]
    #[test]
    fn leaves_out_a_file_the_system_hides() {
        let folder = tempdir().unwrap();
        put(&folder, "shown.txt", 1);
        put(&folder, "secret.txt", 1);
        let (program, flag) = if cfg!(windows) {
            ("attrib", "+h")
        } else {
            ("chflags", "hidden")
        };
        let status = std::process::Command::new(program)
            .arg(flag)
            .arg(folder.path().join("secret.txt"))
            .status()
            .unwrap();
        assert!(status.success());

        assert_eq!(names(&list(&folder)), ["shown.txt"]);
    }

    #[test]
    fn leaves_out_unfinished_downloads() {
        let folder = tempdir().unwrap();
        for name in [
            "a.pdf.crdownload",
            "b.zip.part",
            "c.partial",
            "d.download",
            "e.OPDownload",
        ] {
            put(&folder, name, 1);
        }
        put(&folder, "part.txt", 1);

        assert_eq!(names(&list(&folder)), ["part.txt"]);
    }

    #[test]
    fn groups_files_by_type_newest_first() {
        let folder = tempdir().unwrap();
        for (name, day) in [
            ("unknown", 30),
            ("setup.exe", 30),
            ("backup.tar.gz", 30),
            ("film.mkv", 30),
            ("song.mp3", 30),
            ("letter.docx", 30),
            ("main.rs", 30),
            ("old.md", 1),
            ("scan.pdf", 30),
            ("b.png", 2),
            ("a.webp", 2),
            ("new.JPG", 3),
            ("oldest.gif", 1),
        ] {
            put(&folder, name, day);
        }

        assert_eq!(
            names(&list(&folder)),
            [
                "new.JPG",
                "a.webp",
                "b.png",
                "oldest.gif",
                "scan.pdf",
                "main.rs",
                "old.md",
                "letter.docx",
                "song.mp3",
                "film.mkv",
                "backup.tar.gz",
                "setup.exe",
                "unknown",
            ]
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn lists_a_file_whose_name_is_not_valid_text() {
        use std::os::unix::ffi::OsStrExt;
        let folder = tempdir().unwrap();
        put(&folder, OsStr::from_bytes(b"caf\xe9.png"), 1);

        let files = list(&folder);

        assert_eq!(names(&files), ["caf\u{fffd}.png"]);
        assert_eq!(files[0].kind, Kind::Image);
    }

    #[test]
    fn never_uses_an_id_twice() {
        let folder = tempdir().unwrap();
        put(&folder, "a.txt", 1);
        put(&folder, "b.txt", 1);
        let session = Session::default();

        let mut ids = Vec::new();
        for _ in 0..2 {
            ids.extend(session.list(folder.path()).unwrap().iter().map(|f| f.id));
        }

        assert_eq!(ids.len(), 4);
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), 4);
    }

    // Windows describes a file while it lists the folder, so there the app doesn't notice.
    #[cfg(unix)]
    #[test]
    fn skips_a_file_that_vanishes_while_listing() {
        let folder = tempdir().unwrap();
        put(&folder, "gone.txt", 1);
        let entry = fs::read_dir(folder.path())
            .unwrap()
            .next()
            .unwrap()
            .unwrap();
        fs::remove_file(entry.path()).unwrap();

        assert!(inspect(&entry).unwrap().is_none());
    }

    #[test]
    fn reports_a_folder_that_is_gone() {
        let folder = tempdir().unwrap();

        let error = Session::default()
            .list(&folder.path().join("gone"))
            .unwrap_err();

        assert_eq!(error.kind(), io::ErrorKind::NotFound);
    }

    #[test]
    fn tells_times_before_1970() {
        assert_eq!(millis(UNIX_EPOCH - Duration::from_millis(1500)), -1500);
        assert_eq!(millis(UNIX_EPOCH + Duration::from_millis(1500)), 1500);
    }
}
