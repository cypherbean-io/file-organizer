# File Organizer 1.0

A desktop app for macOS, Windows and Linux for sorting a messy folder by hand. It shows the
loose files in one folder one at a time, with a large preview of their contents. Press a
folder's key and the file moves there. The app never overwrites or deletes a file, and every
move can be undone for 30 days. It is open source under the MIT license and downloaded from
GitHub Releases.

Decided in an interview on 2026-12-30. The app's ID is `io.cypherbean.file-organizer`. It must
not change after the first release, because each system stores settings and folder permissions
under it.

## 1. Problem

Folders such as Downloads and Desktop fill up with files whose names don't say what they are:
`scan0001.pdf`, `IMG_2201.png`, `invoice (3).pdf`. Sorting them means opening each file, closing
it, and dragging it to a folder in another window. It is slow enough that it rarely gets done.

Scripts that do it faster have a trap: the ordinary rename call on macOS and Linux silently
replaces a file that already has the name, and the old file is gone.

The people who download this app will use it on their own files, often without a backup. Losing
one of those files is the worst thing it could do, so where safety and speed conflict, safety
wins.

## 2. Scope

### In

1. Sorting one source folder by hand, one file at a time, with a large preview.
2. Up to 30 destination folders, always listed on screen, each with its own number or letter
   key. They are picked in the system's folder dialog and remembered between runs.
3. Pressing a key, or clicking the folder, moves the file at once and shows the next one. Space
   skips a file.
4. Files come up grouped by type, newest first within a type.
5. Previews of JPEG, PNG, GIF, WebP, PDF, plain text, code and Markdown. Every other file shows
   an icon for its type, its name, size and dates.
6. Undo: Z takes back the latest move, and a history list takes back any move from the last 30
   days, also after a restart. A Clear button erases the history.
7. A taken name never replaces anything: a different file is numbered, and an exact duplicate
   pauses and asks.
8. Renaming a file while sorting it, as an optional step.
9. An ordinary "To delete" folder, offered during setup, for files you don't want.
10. Moves to another drive: copied, checked, and only then removed from the old place, in the
    background.
11. Files stored only online (OneDrive, iCloud, Dropbox) are labelled, and downloaded only when
    you ask.
12. No network use. When a build is more than 90 days old, the app says so and offers a button
    that opens the download page in the browser.
13. macOS 15 or later, Windows 11 (x64), and Linux x64 with WebKitGTK 4.1 and glibc 2.39 or later
    (Ubuntu 24.04, Debian 13, Fedora 40). Windows 10 may work but is not tested.
14. Tests on all three systems for every pull request, and installers built from a version tag as
    a draft release. The first releases are unsigned previews with checksums.

### Out

- Rules, automation, watched folders, and sending several files at once.
- Deleting files, and the system Trash or Recycle Bin.
- Moving subfolders (including macOS app bundles), links and special files. They are left alone
  and counted, like hidden files and unfinished downloads.
- Previews of video, audio, HEIC, camera RAW, Office files and archives. HTML and SVG show as
  text. Markdown is not formatted and code is not colored.
- Opening a file in its usual app from the sort screen.
- Naming patterns, changing a file's extension, and renaming without moving.
- Several destination lists, type-to-find, browsing a folder tree, and creating a subfolder while
  sorting.
- Update checks, automatic updates, telemetry and crash reports.
- Code signing and app stores. Signing is a later project of its own.
- Build provenance attestation: it needs `id-token: write`, which `.claude/rules/ci.md` allows
  only for cloud roles.
- Flatpak, ARM builds for Windows and Linux, translations, and redo.

## 3. Design

### Rules that always hold

`/kickoff` copies these into *Decisions and invariants* in `CLAUDE.md`.

1. The app never replaces or changes a file that was already at the destination. It takes every
   final name with a system call that fails if the name exists.
2. The app removes a user's file in one place only: the original, after its copy on another drive
   has been compared byte for byte.
3. Every move is recorded on disk before it starts.
4. The window never sends a path. It sends IDs that Rust handed out, and short text such as a key,
   a label or a new file name, which Rust checks.
5. The Rust process never interprets file contents. It reads them only to copy, compare or
   download a file, or to hand the bytes to the window. The window interprets them, and cannot
   touch files.
6. The app's own code makes no network requests.

"The window" is the web page that draws the app, running in the system's web engine: WKWebView on
macOS, WebView2 on Windows, WebKitGTK on Linux.

### Stack and packages

Tauri 2 with Rust, TypeScript and React. This package list was approved on 2026-12-30. Anything
else needs a new OK.

| Package | Used for |
| --- | --- |
| `tauri` | The window, and messages between it and Rust |
| `tauri-plugin-dialog` | The system's folder and question dialogs, called from Rust only |
| `serde`, `serde_json` | Messages, settings and history |
| `rustix` (macOS, Linux) | Renaming without replacing, extended attributes |
| `windows-sys` (Windows) | The same through the Windows API |
| `react`, `react-dom` | The screens |
| `@tauri-apps/api` | Calling Rust from the window |
| `pdfjs-dist`, 6.2.108 or later | Drawing PDFs |
| Build only: `tauri-build`, `@tauri-apps/cli`, `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, `@types/node` | Building and type checking |
| Build only: `@biomejs/biome` | Checking and formatting TypeScript |
| Test only: `tempfile`, `tauri-driver` | Temporary folders, driving the real window |

That is 27 npm packages, 5 of them in the app, and 210 to 240 Rust crates depending on the system,
nearly all from Tauri itself. `rustix`, `windows-sys` (Microsoft's) and `tempfile` are each
published by one person. They are accepted because each is at least five years old and was
downloaded more than 300 million times in the last 90 days, and the standard library can't do
their job. npm download counts could not be checked from the session that wrote this.

### Files

```
Cargo.toml, Cargo.lock      workspace at the root, where session-start.sh looks for the lockfile
.cargo/config.toml, .npmrc  dependency cooldown
crates/mover/src/           the only code that moves files; knows nothing about Tauri
                            rename.rs, copy.rs, properties.rs, names.rs, journal.rs
src-tauri/                  build.rs, capabilities/main.json
src-tauri/src/              session.rs (lists the folder, hands out file IDs), preview.rs,
                            policy.rs (keeps the window inside the app), online.rs, settings.rs,
                            commands.rs, main.rs
src/                        ipc.ts (the only file that calls Rust), screens/, preview/, and
                            state/ (sorter.ts and keys.ts: pure functions)
e2e/                        a small WebDriver client and the walkthrough test
.github/workflows/          ci.yml, release.yml
docs/release-checklist.md
```

The mover is its own crate so that a Linux session can compile-check its macOS and Windows code
with `cargo check --target`, before CI runs.

### For `/kickoff`

- The skeleton is a window that shows one sample image, fetched from Rust through the preview
  address and under the content policy described below, and a test that drives that window.
- Cooldown: `global-min-publish-age = "7 days"` under `[registry]` in `.cargo/config.toml`, and
  `min-release-age=7` plus `ignore-scripts=true` in `.npmrc`. Older tools ignore these settings
  without saying so: pin Rust 1.100 or later in `rust-toolchain.toml`, and require npm 11.10 or
  later.
- List `aarch64-apple-darwin` and `x86_64-pc-windows-msvc` under `targets` in
  `rust-toolchain.toml`. Rust then installs them by itself.
- Add `npm` and `cargo` to `.github/dependabot.yml`, both with the same 7 days.
- Scripts: `typecheck` (TypeScript, Rust, and the mover for all three systems), `lint` (Biome,
  rustfmt, Clippy), `test` (`node --test` and `cargo test`), `build`, `e2e` (the real window, on a
  virtual display when there is none), and `verify` (all of them in that order).
- Debug builds, and only those, read `FILE_ORGANIZER_DATA_DIR`, so tests never touch a person's
  real settings.
- The cloud environment's setup script needs these lines on top of `.claude/cloud-setup.sh`,
  before its `wait`:

  ```bash
  ( npm install -g npm@11 || warn npm ) &
  ( apt-get update && apt-get install -y --no-install-recommends libwebkit2gtk-4.1-dev \
      librsvg2-dev webkit2gtk-driver xvfb xauth dbus-x11 || warn tauri-libraries ) &
  ( cargo install tauri-driver --version 2.2.0 --locked --root /usr/local || warn tauri-driver ) &
  ```

### What the window can ask for

These commands, and nothing else:

| Command | Input | Result |
| --- | --- | --- |
| `load` | none | Folders and keys to display, version, build date, notices |
| `pick_source`, `pick_destination` | none | Rust opens the system dialog; the new folder, or cancelled |
| `add_to_delete_folder` | none | Creates or reuses `To delete` in the source folder |
| `set_destination` | destination ID, key, label | The updated list |
| `remove_destination` | destination ID | The updated list |
| `list_files` | none | File IDs with display name, type, size, dates, stored online; counts left out |
| `send_file` | file ID, destination ID, new name (optional), keep both (optional) | An outcome |
| `undo` | move ID or latest, even if changed (optional) | An outcome |
| `cancel_copy` | move ID | An outcome |
| `preview_shown`, `retry_preview` | file ID | Clears the crash marker (see *Previews*) |
| `list_history` | none | The entries |
| `clear_history` | none | Rust asks in a system dialog, then erases |
| `download_file` | file ID | An outcome |
| `open_download_page`, `snooze_reminder` | none | Nothing |

- Outcomes are one shared type: moved (with final name, whether it was numbered, and any lost
  properties), copying, identical file exists, changed, gone, destination missing, in use, not
  allowed, drive full, bad name, or failed with the system's error code.
- `capabilities/main.json` lists the commands one by one. Tauri applies that list only if
  `build.rs` declares the commands as well. Without that, the window may call every command.
- The window gets no other permission. Progress of a copy or download reaches it through the
  channel its own command opened.

### The sort screen

- The preview fills most of the window, with the file's name, type, size and dates under it.
- The destinations are always listed beside it with their keys. Clicking one does the same as
  pressing its key.
- After each move a line says where the file went, under what name, and that Z undoes it.
- A counter shows how far along you are, and how many subfolders, links, hidden files and
  unfinished downloads were left alone.
- At the end the app says how many files were sorted and how many remain, and offers to start over
  or pick another folder.

### Listing a folder

- Reads the folder once, not its subfolders, off the main thread. Only regular files are listed.
- Left out and counted: subfolders, links, special files, hidden files (a leading dot or the
  system's hidden flag), and unfinished downloads (`.crdownload`, `.part`, `.partial`,
  `.download`, `.opdownload`).
- Order, judged by the extension: images, PDFs, text, documents, audio, video, archives, apps and
  installers, the rest. Newest first within each, then by name.
- Each file gets an ID that is never reused while the app runs. Rust keeps the real name in the
  system's own form, so a name that isn't valid text still works.
- The window gets a display name in which control characters and characters that change the
  writing direction appear as codes, such as `[U+202E]`. Otherwise `invoice[U+202E]fdp.exe` would
  look like `invoiceexe.pdf`.
- New files don't appear by themselves. F5 reads the folder again.
- If the folder is gone or can't be read, the app says why and offers to pick another.

### Sending a file

1. Look up both IDs. A missing destination is reported, never created, and its key shows as
   unavailable.
2. Check that the file is still the one shown: a regular file, not a link, with the size and
   modified time its card had. If not, nothing moves and the card reloads.
3. Choose the final name (see *When the name is taken*).
4. Write a `started` record and flush it to disk. If that fails, nothing moves.
5. Rename without replacing: [`renameat_with`](https://docs.rs/rustix/latest/rustix/fs/fn.renameat_with.html)
   with `NOREPLACE` on macOS and Linux, and
   [`MoveFileExW`](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-movefileexw)
   on Windows, without the flags that allow replacing or copying. Long Windows paths use the
   `\\?\` form.
6. If the name was taken in the meantime, go back to step 3. If the system says the destination is
   on another drive, copy instead.
7. Write a `done` record and show the next card.

Some network and removable drives cannot rename without replacing. There, the app writes a
`reserved` record, creates an empty file under the final name with a call that fails if the name
exists, checks that this file is still empty, and renames over it. The only file this can replace
is the empty one it just made.

On Windows a virus scanner often holds a new file for a moment. The app retries for up to a
second, then reports that another program has the file open.

### When the name is taken

- The drive decides whether a name is taken, not a text comparison, so `Invoice.pdf` and
  `invoice.pdf` clash exactly where the drive says they do.
- Files of equal size are compared byte for byte. A folder with that name counts as different. So
  does a file stored online, because comparing would download it.
- **Identical:** nothing moves. The card says so and offers three ways on: the same key again
  keeps both, another key, such as the one for "To delete", sends this one there, and Space leaves
  it.
- **Different:** the file is saved as `invoice (2).pdf`, then `(3)`, up to `(999)`. `backup.tar.gz`
  becomes `backup (2).tar.gz`. A name that would get too long is shortened before the number.

### Renaming

- R opens the name for editing. The extension is shown but fixed. Enter keeps the new name for
  this file, Esc drops it. Nothing changes on disk until the file is sent.
- Rust refuses an empty name, `.` and `..`, `/`, `\`, control characters, and names over 255
  bytes. On Windows it also refuses `< > : " | ? *`, a trailing dot or space, and device names
  such as `CON`.
- A new name that is taken follows the same rules as any other. Undo brings the old name back.

### Moving to another drive

1. Write a `copying` record with the temporary name `.file-organizer-<move ID>.partial`, then
   create that file in the destination folder with a call that fails if it exists.
2. Copy the data and the properties on a worker thread, reporting progress. macOS uses `fcopyfile`
   for the properties. Windows uses
   [`CopyFileExW`](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-copyfileexw),
   which carries a file's extra data streams along. Linux copies extended attributes one by one.
3. Flush the copy to disk.
4. Compare copy and original byte for byte, and check that the original did not change meanwhile.
5. Write a `copied` record. From here on a crash finishes the move instead of dropping it.
6. Give the copy its final name, without replacing, as when sending a file. Flush that too.
7. Check once more that the original is unchanged, remove it, and write `done`.

If anything fails or is cancelled before the copy has its final name, the partial copy is removed
and the original stays as it was. That covers a full drive, an unplugged drive, a file that
changed, and a name the drive doesn't allow. A partial copy on a drive that is gone is removed at
a later start.

If the original can't be removed at the end, for example from a write-protected card, both files
stay and the app says so.

Dates, permissions, Finder tags and the "downloaded from the internet" mark are kept where the
drive can hold them. If it can't, the move still happens, and the message and the history say what
was lost.

Copies run one at a time in the background while you keep sorting. A strip shows progress and a
Cancel button. Undoing a move that is still copying cancels it. Closing the window during a copy
asks whether to wait or cancel.

### Undo and history

- The record is `history.jsonl` in the app's local data folder (not the roaming one on Windows):
  one JSON object per line, added at the end.

  ```json
  {"v":1,"move":"1798595640123-1","at":1798595640123,"event":"started",
   "from":{"folder":"/home/a/Downloads","name":"scan0001.pdf"},
   "to":{"folder":"/home/a/Taxes","name":"electric bill.pdf"},
   "size":182044,"modified":1796256000000}
  ```

  Times are milliseconds since 1970. A path that isn't valid text is stored as hexadecimal bytes.
  Events are `started`, `reserved`, `copying`, `copied`, `done` and `failed`.
- Undo is a new move in the other direction through the same code, so every rule above applies. It
  names the move it takes back. If the old name has been taken since, the file comes back numbered
  and the app says so.
- Pressing Z again takes back the move before that. A file that comes back to the current folder
  is shown again at once.
- If the file's size or modified time changed after it was sorted, the app says so and asks before
  moving it back. Drives store times with different precision, so `done` keeps the values read
  back from the destination. If the file or its old folder is gone, or a drive isn't connected,
  the app explains.
- Entries older than 30 days are dropped at start and once a day, by writing a new file and
  swapping it in. Unfinished moves stay. Clear erases every finished entry.
- An unreadable line is skipped, and the app says so. A half-written last line is ignored: the app
  does nothing on the strength of a record until it is safely on disk.
- Only one copy of the app can run, held by a file lock. A second one says so and closes.

### After a crash

At start the app looks at each move without an end record:

| Last record | What it finds | What it does |
| --- | --- | --- |
| `started` or `reserved` | The original | Marks the move as not made, and removes the reserved file if it is still empty |
| `started` or `reserved` | No original, and the same file at its new place | Marks the move as done |
| `copying` | The original | Removes the partial copy, marks the move as not made |
| `copied` | The copy, under either name | Finishes steps 6 and 7, comparing again before the original goes |
| Any | A drive that isn't connected | Keeps the record and tries again at the next start |
| Any | Anything else | Touches nothing, says what it found, and closes the record |

It then says what happened, for example "1 move was interrupted. invoice.pdf is still in
Downloads."

### Previews

- `preview://localhost/<file ID>/start` (`http://preview.localhost/` on Windows) returns the first
  256 KB of a listed file, and `/all` returns the whole file, up to 100 MB. Both are sent as
  `application/octet-stream` with `nosniff`, to the app's own page only. Rust reads into memory and
  closes the file, so nothing is held open while the app waits for a key.
- The window picks how to draw a file from its extension and its first bytes. When the two
  disagree, it shows no preview and says why, for example "Named .pdf, but it isn't a PDF".
- **Images:** the size in pixels is read from the header first, then the image is shown from a
  `blob:` address.
- **PDF:** the `legacy` build of PDF.js, because the standard build uses JavaScript that older
  system web engines lack. Pages are drawn to a canvas and nothing else: no form, annotation or
  text layer, and no PDF.js viewer. `useWasm` and `enableXfa` are off. Its character maps, fonts
  and JavaScript image decoders ship with the app. The first page shows at once, the rest as you
  scroll. A PDF with a password says so.
- **Text:** the first 256 KB, read as UTF-8, UTF-16 with a byte order mark, or Windows-1252, and
  set as plain text, never as HTML.
- Limits: 50 MB and 100 megapixels for images, 100 MB for PDFs. Larger files say "Too large to
  preview".
- The next 3 previews load ahead when the file is under 20 MB.
- If a preview crashes the web engine, the same file would crash it again at every start. So Rust
  writes a small marker with the file's size and modified time before it hands over the bytes, and
  removes it when the window reports that the preview is on screen. A marker found at start turns
  the preview off for that file and offers "Try again".

The content policy. `blob:`, the two `preview` addresses and `worker-src` are in it only once a
slice needs them:

```
default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:;
connect-src 'self' ipc: http://ipc.localhost preview: http://preview.localhost;
worker-src 'self'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'
```

`connect-src` needs `'self'`, the files that ship with the app, because PDF.js requests its fonts
and character maps from there. Tauri sends this policy with HTML files only, and a worker doesn't
take over the policy of its page. So Rust gives every other file of the app one of its own,
`default-src 'none'; script-src 'self'`. Without it, the worker that reads the PDF could make web
requests and use `eval`. PDF.js loads another font without an error when one of its own is
blocked, so the app reports that itself.

### Files stored online

- Recognized without opening the file: by
  [`SF_DATALESS`](https://developer.apple.com/documentation/technotes/tn3150-getting-ready-for-data-less-files)
  on macOS, and by the
  [recall and offline attributes](https://learn.microsoft.com/en-us/windows/win32/fileio/file-attribute-constants)
  on Windows. Linux has no common marker, so files there are treated as ordinary.
- The card says "Stored online, 4.2 MB. Press Enter to download." Until then the file has no
  preview, is not loaded ahead, and cannot be sent.
- Enter makes Rust read the file, and the system then fetches it. The app itself makes no request.
  Esc stops waiting.
- When the source folder is in a known synced place (iCloud Drive and `Library/CloudStorage` on
  macOS, the OneDrive folders on Windows, `Dropbox` in the home folder), a note says that files you
  move out also disappear from your other devices and from people you share the folder with.

### Keys

| Key | Does |
| --- | --- |
| 1 to 9, letters | Send to that destination |
| Space, → | Next file, leaving this one where it is |
| ← | Previous file |
| ↑, ↓, Page Up, Page Down | Scroll the preview |
| Z | Undo the latest move |
| R | Rename |
| Enter | Download a file stored online |
| F5 | Read the folder again |

- Digits go by the physical key, so they work on layouts where digits need Shift, such as French.
  Letters go by the typed character, or by the physical key on layouts without Latin letters.
- A held key counts once. A key pressed before the current card is on screen does nothing. So
  holding or hammering a key cannot send a file you never saw.
- Keys pressed together with Ctrl, Cmd or Alt are ignored, except Ctrl+Z and Cmd+Z, which also
  undo.

### Setup, look and access

- First start: pick the folder to sort, then the destinations. Each gets the next free key, digits
  first, and the folder's own name. Both can be changed. A button adds "To delete" on D.
- Refused: a destination that is the source folder, the same folder twice (also under another
  path), and a key already in use or in the table above. A destination inside the source folder is
  fine.
- Settings are `settings.json` in the same data folder, written to a new file and swapped in. An
  unreadable file is kept as `settings.json.broken`, and the app starts at setup and says so.
- When macOS blocks a folder, the message names the place to allow it: System Settings, Privacy &
  Security, Files and Folders. The system's own prompt says why the app asks.
- The app follows the system's light or dark mode, works fully by keyboard, and announces each move
  to screen readers.

### Reminder for old builds

- The build date is stamped in at build time. After 90 days a banner says how old the version is,
  that newer ones may fix security problems, and offers "Open download page" and "Remind me in 30
  days".
- Rust opens one fixed address, `https://github.com/cypherbean-io/file-organizer/releases`, with
  `ShellExecuteW`, `/usr/bin/open` or `xdg-open`. The window cannot supply another.
- If the clock is earlier than the build date, nothing shows.

### Builds

`ci.yml` runs for every pull request and for `main`, following `.claude/rules/ci.md`:

| Runner | Runs |
| --- | --- |
| `ubuntu-24.04` | `verify`, `npm audit`, `cargo audit`, `zizmor` |
| `macos-15` | Rust tests, including the second-drive tests, the build, and a check that it opens its window |
| `windows-2025` | The same, plus the window tests |

- Each attaches its installer as a test build that is kept for 7 days, so you can try a change
  before merging it.
- The Windows window tests need an Edge driver of the same version as WebView2, or
  [the tests hang](https://v2.tauri.app/develop/tests/webdriver/manual-setup/). The one in GitHub's
  image matches Edge, which can be a version ahead, so CI downloads the right one from Microsoft and
  checks its signature. The driver talks to the app through a debugging port. GitHub's runner works
  as administrator, where [WebView2 opens that port only for a machine-wide policy or the app's own
  code](https://learn.microsoft.com/microsoft-edge/webview2/concepts/security), so CI sets the
  policy. The app itself never asks for a debugging port.
- `release.yml` runs when you push a `v*` tag, and stops if the tag and the app's version differ.
  It builds a universal `.dmg` for macOS, a per-user installer for Windows, and a `.deb` and an
  `.AppImage` for Linux, writes `SHA256SUMS.txt`, and creates a draft pre-release that you publish.
  Only the job that creates the draft gets `contents: write`.
- The macOS app is [signed ad hoc](https://v2.tauri.app/distribute/sign/macos/), without a paid
  certificate, because Apple silicon Macs need some signature on every downloaded app.
- A small script collects the licenses of everything the app ships into `THIRD-PARTY-NOTICES.txt`,
  which opens from the About screen.

### Alternatives rejected

| Chosen | Rejected | Why |
| --- | --- | --- |
| Sorting by hand | Rules, approving a list, automation | You see every file before it moves |
| Moving at once, with undo | Marking now and applying later; a short delay | Marks go stale when files change, and a crash can lose them |
| "To delete" folder | System Trash | Windows can erase what it can't recycle, and the [`trash` crate](https://docs.rs/trash) has been unmaintained since 2026-12-13 |
| Moving on when a drive can't hold tags | Refusing the move | The contents are safe either way, and the app says what was lost |
| No "Open" button | Opening a file in its usual app | The other app could keep the file locked, and a downloaded file may not be safe to open |
| No network, with a reminder | Update checks, automatic updates | A web request and its library; a signing key to guard forever |
| macOS 15 as the oldest | macOS 14 | [GitHub no longer offers it](https://github.blog/changelog/2026-10-01-github-actions-macos-14-runner-image-retirement) for testing |
| Tauri | Electron | [Node's rename overwrites](https://nodejs.org/docs/latest/api/fs.html#fsrenameoldpath-newpath-callback) an existing file, and downloads are far larger |
| Tauri | Native Rust UI, Flutter | A bundled C++ PDF library; plugins for safe moves, and not installed in cloud sessions |
| The window draws previews | Decoders in Rust, system thumbnails | Risky file formats would be read by the process that can move files |
| Lines of JSON | SQLite | Appending and flushing is all it needs, without a C library |
| Comparing bytes | Checksums | Both files are at hand, so a hash adds a package and nothing else |
| Own code to open the download page | `tauri-plugin-opener` | More than 20 extra crates on Linux to open one fixed address |
| Node's test runner | Vitest | 33 fewer packages, and it runs TypeScript as it is |
| Biome | ESLint and Prettier | 1 package instead of 96 |

### Already proven, and not yet

Tried on 2026-12-30 in a cloud session (Ubuntu 24.04, WebKitGTK 2.52, Tauri 2.13.1, PDF.js 6.5.438)
with a throwaway app:

- It builds in about 75 seconds, and `tauri-driver` can drive its real window, keys included.
- Under the policy above, an image and a PDF are drawn, and a remote request, `eval`, showing a
  preview as a page, and a command missing from the capability file are all refused.
- A PDF with a script and a web link in it was drawn as a picture. Nothing ran.
- `renameat_with` refused a taken name and reported another drive. `std::fs::rename` replaced the
  existing file.
- The macOS and Windows calls named here compile from Linux.
- No crate that makes web requests is in the dependency tree on any of the three systems.

Not proven, so the slice named here settles it before anything is built on it:

- The preview address, the policy and PDF.js in WebView2, and in WKWebView on macOS 15 (S1).
- Driving the real window on Windows in CI (S1).
- Which removable and network drives can't rename without replacing on macOS (S10).
- Whether a page can send data out through WebRTC in spite of the policy, on all three systems
  (S18).

## 4. Security & privacy

### Data

- **Read:** names, sizes and dates in the source folder, the contents of files being previewed or
  copied, and a file at the destination when its name clashes.
- **Stored:** `settings.json` (folder paths and keys), `history.jsonl` (file names and paths for 30
  days), and the preview marker (a size and a time). All are in the user's own data folder. On
  macOS and Linux the folder is mode 0700 and the files 0600.
- **Sent:** nothing.
- **Logged:** nothing. There is no log file. "Copy error details" gives the app version, system,
  operation and system error code, and never a name or path.

### Where trust changes hands

1. **File to window.** Anyone who can get a file into Downloads controls its name and contents.
2. **Window to Rust.** A flaw in the web engine or in PDF.js could let an attacker take over the
   window, so Rust treats everything it sends as hostile.
3. **Rust to disk.** Rust acts only on files it listed, folders the user picked in the system's
   dialog, and moves in its own history.
4. **Data folder to Rust.** Settings and history are checked strictly when read. An unknown version
   or field value is refused, not guessed at.

### Threats and defenses

| Threat | Defense |
| --- | --- |
| A previewed file runs a script ([2026](https://github.com/advisories/GHSA-hq66-cqwq-w95j) and [2024](https://github.com/advisories/GHSA-wgrm-67xf-hhpq) PDF.js holes) | PDFs are only drawn to a canvas, PDF.js is 6.2.108 or later, the policy allows no outside script and no `eval`, and HTML and SVG show as text |
| A preview opens as a page | `octet-stream`, `nosniff`, `frame-src 'none'`, and navigation limited to the app's own address |
| A preview reports back to its sender | No remote address in the policy, no web client in the app, and on Windows the web engine looks up no names |
| The window saves a file, or asks for the camera | Rust refuses every download and permission request |
| A window taken over moves files | It can only send listed files to chosen folders. It can't name a path or replace a file, erasing the history takes a click in a system dialog, and each move can be undone |
| A new name leaves the folder (`../../.bashrc`) | Rust refuses separators and special names |
| A name lies about its type | Direction-changing and control characters show as codes |
| A huge or broken file crashes the window | Size and pixel limits, and the preview marker |
| A link leads to a private file | Links are left out, and files are opened without following links |
| A file is swapped after you saw it | Size and modified time are checked before the move |
| A file loses its "downloaded from the internet" mark, and the system stops warning about it | The mark is copied; if the drive can't hold it, the app says so |
| A harmful package update | 7-day cooldown, lockfiles, no install scripts, audits in CI |
| A tampered download | `SHA256SUMS.txt` on the release page, until builds are signed |

### Accepted for now

- Builds are unsigned. macOS makes people
  [approve the app](https://support.apple.com/en-us/102445) in System Settings and may ask for
  folder access again after each update.
  [Smart App Control](https://support.microsoft.com/en-us/windows/security/threat-malware-protection/smart-app-control-frequently-asked-questions)
  on some Windows 11 PCs blocks unsigned apps with no exception. The README says so.
- If the web engine itself is taken over, the attacker can read the files in the source folder and
  could send them out from the engine's own process.
- WebView2 is a Windows component that updates itself, and the installer fetches it if it is
  missing. That traffic is Microsoft's, not the app's. The README says so.
- On Windows a script in the window can swap the app's page for an error page, by going to an address
  that Rust can't parse. Tauri doesn't ask the app about those. Nothing is sent, and a restart brings
  the app back.
- On Linux the content policy did not stop WebAssembly in our test. `useWasm: false` keeps PDF.js
  from using it.
- Desktop and Documents synced through iCloud are not recognized as synced folders.
- Comparing a copy catches copying errors and files that change midway. It can't catch a faulty
  drive that answers from its cache.
- On macOS, CI checks only that the app opens a window. What the window shows, the approval at the
  first launch and the newest macOS are checked by hand, from the release checklist.

## 5. Test plan

- **Rust tests** run on all three systems with real files in temporary folders.
- **Logic tests** cover the sorter, the keys and the header checks as pure functions.
- **Window tests** drive the real app on Linux and Windows.
- Three things may be replaced in a test: the clock, the answer to a system dialog, and a system
  call that has to fail on demand.
- **Second drives:** `/dev/shm` on Linux; disk images (APFS and exFAT) on macOS; virtual disks (NTFS
  and exFAT) on Windows.
- **By hand:** `docs/release-checklist.md` on your Mac, Windows PC and Linux desktop before each
  release.

**Engines** (S1)

- draws the sample image and the sample PDF under the content policy

**Listing** (S2)

- lists only regular files directly in the folder
- groups files by type, newest first
- lists 10,000 files without freezing the window
- refuses remote requests, `eval`, and commands not on the list

**Honest names** (S3)

- shows direction-changing and control characters as codes
- counts the subfolders, links, hidden files and unfinished downloads it left out
- explains when the folder is gone or the system blocks it
- follows the system's light and dark mode

**Sending** (S4)

- moves a file and keeps its contents, dates and permissions
- never replaces a file, including one created just before the move
- moves nothing when the file changed or vanished after it was shown
- reports a missing destination and never creates it
- moves a file whose name isn't valid text (Linux)
- a held key sends one file
- a key pressed before the card is on screen sends nothing
- a key pressed with Ctrl, Cmd or Alt sends nothing

**Every keyboard and system** (S5)

- digit keys work on a French layout, and letter keys on a Cyrillic one
- reports a file in use after waiting out a short lock (Windows)
- moves a file whose path is longer than 260 characters (Windows)
- announces each move to screen readers
- copied error details contain no names or paths

**Undo** (S6)

- records a move before making it, and moves nothing when the record can't be written
- restores the folder and the name, and shows the file again
- never replaces a file that has taken the old name
- works after a restart
- asks first when the file changed since
- explains when the file, its old folder or its drive is gone
- a second copy of the app closes
- only the owner can read the data folder (macOS, Linux)

**Crash recovery** (S7)

- killed at every step, no file is lost, doubled or changed
- a half-written last line is ignored, and an unreadable line is skipped and reported
- a move on a drive that isn't connected waits for the next start
- an unexpected find is reported and nothing is touched
- the start notice says what happened to each file

**Other drives** (S8)

- copies, compares, then removes the original, and keeps dates and permissions
- keeps the original when the drive is full or unplugged
- keeps the original when it changes during the copy
- keeps both and says so when the original can't be removed
- never replaces a file that takes the final name during the copy
- undo brings a file back from another drive

**Interrupted copies** (S9)

- killed at every step of a copy, no file is lost, doubled or changed
- removes a partial copy once its drive is back

**Tags and simpler drives** (S10)

- keeps tags, extra streams and the downloaded mark
- says which properties the drive could not hold
- never replaces a file on a drive that can't rename without replacing
- moves nothing and says so when the drive doesn't allow the name

**Setup** (S11)

- starts from nothing and can sort without editing a file by hand
- refuses the source folder, and the same folder twice, also under another path
- works by keyboard alone, and by clicking

**Changing the list** (S12)

- refuses a used key and a reserved key
- creates "To delete" only when asked, and reuses an existing one
- keeps an unreadable settings file and says so

**Taken names** (S13)

- numbers a different file with the same name
- pauses for an identical file, and each of the three answers works
- treats `Invoice.pdf` and `invoice.pdf` as the drive does
- numbers `backup.tar.gz` before both extensions, and shortens a name that gets too long

**Long copies** (S14)

- sorting goes on during a copy
- cancelling a copy, or undoing its move, keeps the original and removes the partial copy
- closing the window during a copy asks first

**Images** (S15)

- draws each image type, and turns photos the right way up
- says why there is no preview: unsupported, damaged, wrong type
- refuses an ID that isn't in the current list, and more than 100 MB
- can't be opened as a page or in a frame

**Breaking files** (S16)

- refuses an image over 50 MB or 100 megapixels without drawing it
- turns off the preview of a file that crashed the window, until asked to try again

**Text** (S17)

- shows HTML, SVG and Markdown as text, and nothing in them runs
- reads UTF-8, UTF-16 and Windows-1252, and treats binary data as not text
- scrolls with the arrow and page keys

**PDFs** (S18)

- draws a PDF with scripts and links, and nothing in it runs
- draws later pages on scrolling
- says so when a PDF is damaged, too large or has a password

**Loading ahead** (S19)

- the next preview is ready before the key is pressed
- large files are not loaded ahead

**Renaming** (S20)

- renames while sending, and undo restores the old name
- refuses separators, `..`, control characters, and on Windows reserved names and characters
- destination keys type letters while the name is being edited

**History** (S21)

- undoes an entry from the middle of the list
- drops entries after 30 days, but never an unfinished move
- Clear erases every finished entry, and only after the system dialog

**Online files** (S22)

- never opens a file stored online until asked
- never downloads an online file to compare it
- downloads on Enter, and explains when offline
- shows the synced folder note only in a synced folder

**Old builds** (S23)

- reminds after 90 days, stays quiet for 30 when asked, and ignores a wrong clock
- opens only the one fixed address
- the dependency tree holds no web client

**Releases** (S24)

- stops when the tag and the app's version differ
- the checksums match the installers
- every shipped package is in the license notices

## 6. Verification

Three steps, in this order. All of them pass, or the version isn't done.

**1. `npm run verify` on Linux.** It runs the type checks, lint, tests and build, and then the
walkthrough: the real app sorts a prepared folder while a test presses the keys.

| In the folder | The test | Expected |
| --- | --- | --- |
| `photo.png` | Presses 2 | Preview shown, now in Photos |
| `logo.png`, same bytes as `Photos/logo.png` | Presses 2, then D | App pauses; now in To delete |
| `invoice.pdf`, different from `Taxes/invoice.pdf` | Presses 1 | Now `Taxes/invoice (2).pdf`; the old one is unchanged |
| `scan0001.pdf` | Presses R, types `electric bill`, Enter, 1 | Now `Taxes/electric bill.pdf` |
| `notes.md` | Presses 3 | Text shown; copied to another drive, compared, removed here |
| `hostile.pdf`, with a script and a link | Presses Space | Drawn as a picture, nothing ran, still here |
| `invoice[U+202E]fdp.exe` | Presses Space | The code is visible in the name, still here |
| A subfolder, a link, a hidden file, `film.crdownload` | Nothing | Not listed, but counted |

Then it presses Z for every move and finds each file back where it started. It sends a large file to
the other drive, kills the app halfway, starts it again, and reads the notice. Last, it lists every
file on both drives with its checksum and compares that with the list taken before the first key:
the two are the same.

**2. The checks on the pull request.** Green on macOS, Windows and Linux for the same commit, which
includes the walkthrough on Windows.

**3. The installers.** Push a `v*` tag, install the draft release on your Mac, Windows PC and Linux
desktop, and go through `docs/release-checklist.md` on each.

## 7. Slices

S1 to S14 are the first milestone, safe moving: names and icons only, but moves, clashes and undo
are solid. S15 to S19 add previews. S20 to S25 finish the release.

Run `/kickoff` first. Until S11, folders and keys come from a `settings.json` written by hand.

A slice's own session can only show what a Linux machine shows. What needs macOS, Windows or your
own machines is checked on its pull request, before you merge.

- [x] **S1: Test on all three systems** — every pull request runs the checks on macOS, Windows
  and Linux, drives the window on Linux and Windows, and attaches a test build for each. The
  sample window also draws a PDF page, to prove the preview design in all three web engines.
  - Depends on: none
  - Tests: "draws the sample image and the sample PDF under the content policy"; `zizmor` is clean
  - Done when: this slice's pull request is green on all three, and both samples show in the test
    builds on your Mac and your Windows PC

- [x] **S2: Look through a folder** — the app reads `settings.json` and shows the source folder's
  files one at a time with type, size and dates. Arrow keys and Space walk through them. Nothing
  moves yet. This replaces the sample window.
  - Depends on: S1
  - Tests: "lists only regular files directly in the folder", "refuses remote requests, `eval`, and
    commands not on the list", and the rest of *Listing*
  - Done when: the window test walks through a prepared folder and back

- [ ] **S3: Show honest names, and what was left out** — names can't hide their real extension, and
  the app counts what it leaves alone and explains a folder it can't read.
  - Depends on: S2
  - Tests: "shows direction-changing and control characters as codes", and the rest of
    *Honest names*
  - Done when: the window test shows the code in a misleading name, and the right counts

- [ ] **S4: Send a file with one key** — pressing a destination's key moves the shown file there,
  on the same drive. If the name is taken, the app says so and nothing moves.
  - Depends on: S3
  - Tests: "never replaces a file, including one created just before the move", "moves nothing when
    the file changed or vanished after it was shown", "a held key sends one file", and the rest of
    *Sending*
  - Done when: the window test sends a file, and the Rust tests pass on all three systems

- [ ] **S5: Send on every keyboard and system** — keys work on other layouts, Windows locks and
  long paths are handled, and results reach screen readers and bug reports.
  - Depends on: S4
  - Tests: "digit keys work on a French layout, and letter keys on a Cyrillic one", and the rest of
    *Every keyboard and system*
  - Done when: those tests pass, the Windows ones in CI

- [ ] **S6: Undo the latest move** — every move is recorded before it starts, and Z takes back the
  latest one, also after a restart.
  - Depends on: S4
  - Tests: "records a move before making it, and moves nothing when the record can't be written",
    "never replaces a file that has taken the old name", and the rest of *Undo*
  - Done when: the window test sends a file, restarts the app, presses Z, and finds the file back

- [ ] **S7: Recover from a crash** — a move cut short is settled at the next start, and the app
  says what happened.
  - Depends on: S6
  - Tests: "killed at every step, no file is lost, doubled or changed", "an unexpected find is
    reported and nothing is touched", and the rest of *Crash recovery*
  - Done when: the test kills the app at each step of a move, and each restart leaves one good file

- [ ] **S8: Move to another drive** — the app copies the file, compares it, and only then removes
  the original. The card waits while it copies.
  - Depends on: S7
  - Tests: "keeps the original when the drive is full or unplugged", "keeps the original when it
    changes during the copy", and the rest of *Other drives*
  - Done when: those tests pass on real second drives on all three systems

- [ ] **S9: Recover an interrupted copy** — after a crash the next start finishes a checked copy
  and removes an unchecked one.
  - Depends on: S8
  - Tests: "killed at every step of a copy, no file is lost, doubled or changed", and the rest of
    *Interrupted copies*
  - Done when: the test kills the app at each step of a copy, and each restart leaves one good file

- [ ] **S10: Keep tags, and support simpler drives** — a copy carries tags, extra streams and the
  downloaded mark, says what a drive can't hold, and works on drives that can't rename without
  replacing.
  - Depends on: S9
  - Tests: "keeps tags, extra streams and the downloaded mark", "never replaces a file on a drive
    that can't rename without replacing", and the rest of *Tags and simpler drives*
  - Done when: the tests pass, including on exFAT on macOS and Windows

- [ ] **S11: Choose folders in the app** — a setup screen picks the folder to sort and the
  destinations, gives each a key, and remembers them.
  - Depends on: S4
  - Tests: "starts from nothing and can sort without editing a file by hand", and the rest of
    *Setup*
  - Done when: you can install a test build on your own machine, set it up and sort a folder

- [ ] **S12: Change the list, and add "To delete"** — keys and labels can be changed, folders
  removed, and a "To delete" folder added.
  - Depends on: S11
  - Tests: "refuses a used key and a reserved key", and the rest of *Changing the list*
  - Done when: the window test changes a key, adds "To delete" and sends a file there

- [ ] **S13: Handle a taken name** — a different file is numbered, and an identical one pauses and
  asks.
  - Depends on: S6, S11
  - Tests: "numbers a different file with the same name", "pauses for an identical file, and each of
    the three answers works", and the rest of *Taken names*
  - Done when: the window test covers a numbered file and each answer to a duplicate

- [ ] **S14: Keep sorting during a long copy** — copies run in the background with progress and a
  Cancel button.
  - Depends on: S9, S13
  - Tests: "sorting goes on during a copy", "cancelling a copy, or undoing its move, keeps the
    original and removes the partial copy", and the rest of *Long copies*
  - Done when: the window test sorts three files while a large copy runs, then cancels it

- [ ] **S15: Preview images** — the card shows JPEG, PNG, GIF and WebP, and says why when it can't.
  - Depends on: S4
  - Tests: "refuses an ID that isn't in the current list, and more than 100 MB", "can't be opened as
    a page or in a frame", and the rest of *Images*
  - Done when: the window tests pass, and photos show in the test build on your Mac

- [ ] **S16: Survive files that break the preview** — oversized images are refused, and a file that
  crashed the window is not previewed again by itself.
  - Depends on: S6, S15
  - Tests: "turns off the preview of a file that crashed the window, until asked to try again", and
    the rest of *Breaking files*
  - Done when: the window test starts with a crash marker, sees no preview, and gets it back with
    "Try again"

- [ ] **S17: Preview text and code** — the card shows the start of text, code, Markdown, HTML and
  SVG files as plain text.
  - Depends on: S15
  - Tests: "shows HTML, SVG and Markdown as text, and nothing in them runs", and the rest of *Text*
  - Done when: the window test shows an HTML file with a script as text, and the script did not run

- [ ] **S18: Preview PDFs** — the card draws PDF pages and nothing else in the file.
  - Depends on: S16
  - Tests: "draws a PDF with scripts and links, and nothing in it runs", and the rest of *PDFs*
  - Done when: the window tests pass on Linux and Windows, and PDFs show in the test build on your
    Mac

- [ ] **S19: Load the next previews ahead** — the next three previews are ready before you need
  them.
  - Depends on: S17, S18
  - Tests: "the next preview is ready before the key is pressed", "large files are not loaded ahead"
  - Done when: those tests pass, and you can sort 200 photos in the test build without waiting for
    a preview

- [ ] **S20: Rename while sorting** — R edits the name, and the file arrives under the new one.
  - Depends on: S13
  - Tests: "refuses separators, `..`, control characters, and on Windows reserved names and
    characters", and the rest of *Renaming*
  - Done when: the window test renames, sends and undoes a file

- [ ] **S21: History list** — a screen lists the moves of the last 30 days, undoes any of them, and
  can erase them all.
  - Depends on: S7, S11
  - Tests: "undoes an entry from the middle of the list", "drops entries after 30 days, but never an
    unfinished move", and the rest of *History*
  - Done when: the window test undoes an older move from the list

- [ ] **S22: Files stored online** — they are labelled and never opened until you press Enter, and
  a synced source folder shows a note.
  - Depends on: S13, S19
  - Tests: "never opens a file stored online until asked", "never downloads an online file to
    compare it", and the rest of *Online files*
  - Done when: the tests pass, and you have tried it on a real OneDrive or iCloud folder

- [ ] **S23: Remind when the build is old** — after 90 days a banner offers the download page, and
  an About screen shows the version, build date and privacy note.
  - Depends on: S11
  - Tests: "reminds after 90 days, stays quiet for 30 when asked, and ignores a wrong clock", "opens
    only the one fixed address", and the rest of *Old builds*
  - Done when: a build stamped 91 days ago shows the banner, and the button opens the page

- [ ] **S24: Release builds** — a version tag produces installers and checksums as a draft release.
  The README explains installing an unsigned app, and the release checklist and license notices are
  written.
  - Depends on: S23
  - Tests: "stops when the tag and the app's version differ", "the checksums match the installers",
    "every shipped package is in the license notices"; `zizmor` is clean on `release.yml`
  - Done when: a preview tag you push after merging creates the draft release

- [ ] **S25: The full walkthrough** — one test does everything in *Verification* step 1, on Linux
  and Windows.
  - Depends on: S1 to S24
  - Tests: every row of the table in *Verification*, the undo, the crash, and the comparison of the
    two lists
  - Done when: all three steps of *Verification* pass

- [ ] **Final: Verify the spec is fully implemented** — every item in this spec is
  checked against the code, with evidence, and the results recorded below.
  - Depends on: every numbered slice
  - Tests: the full suite, and the Verification procedure end to end
  - Done when: the Verification report shows nothing missing or different
