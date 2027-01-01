# File Organizer

<!-- Target: under 200 lines. If it grows past that, move topics into
     .claude/rules/<topic>.md with `paths:` frontmatter so they load on demand.
     HTML comments like this one are stripped before Claude sees the file. -->

A desktop app for macOS, Windows and Linux for sorting a messy folder by hand: it shows one file
at a time with a preview, and one key moves it to a folder. People use it on their own files, often
without a backup, so it must never overwrite, delete or lose one. Where safety and speed conflict,
safety wins. `SPEC.md` holds the design and the slices.

## Commands

<!-- The highest-value lines in this file. Claude cannot guess these. -->

| Task | Command |
| --- | --- |
| Install | `npm ci` (Cargo fetches its crates on the first build) |
| Dev server | `npm run dev` |
| Test (all) | `npm test`, then `npm run e2e` for the real window |
| Test (single file) | `node --test src/ipc.test.ts`, or `cargo test -p file-organizer preview` |
| Lint | `npm run lint` (to fix: `npx biome check --write . && cargo fmt --all`) |
| Typecheck | `npm run typecheck` |
| Build | `npm run build` (release binary, no installers) |
| Everything above, in order | `npm run verify` |

Prefer running a single test file over the whole suite while iterating.

## Decisions and invariants

<!-- Only what Claude cannot learn by reading the code: decisions made outside the repo,
     invariants that must hold, and places where the code misleads. Not a directory
     listing or an architecture tour: Claude reads the tree itself. -->

These always hold (`SPEC.md`, *Rules that always hold*):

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

Decisions:

- The approved packages are the table in `SPEC.md`, *Stack and packages*. Add one of them when code
  first needs it; anything else needs a new OK.
- Tauri stays on 2.x. The newest release on crates.io can be a 3.0 alpha, so name the version when
  adding a Tauri crate.
- Node stays on a long-term support line, now 26. `devEngines` in `package.json` sets it, CI reads
  it from there, and `.claude/cloud-setup.sh` installs it on the VM. Merge a major bump of
  `@types/node` only together with Node: newer types let the typecheck pass code that calls
  functions our Node doesn't have.
- `crates/mover` is the only code that moves files, and it does not depend on Tauri, so that
  `npm run typecheck` can compile it for all three systems.
- Tests run on Node's own test runner, which strips types but can't read JSX. Logic worth testing
  goes in `.ts` files, not `.tsx`.

## Conventions

- `src/ipc.ts` is the only file in the window that calls Rust.
- TypeScript imports name the file with its extension (`./ipc.ts`).
- TypeScript tests sit next to the file they test, Rust tests in the module, window tests in `e2e/`.

## Workflow

- Work in plan mode for anything touching more than two files.
- Every change ships with a test. Run the relevant tests before calling a task done,
  and show the output rather than asserting success.
- Commit messages and pull request titles are Conventional Commits: `type(scope): summary`,
  scope optional. Types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`,
  `chore`, `revert`. Branches are `type/short-slug` with the same types, for example
  `fix/login-timeout`.
- Never commit or push to the default branch; open a PR.
- Run `git commit` and `git push` as two separate commands. The secret scan reads the
  commits just before the push.

## Cloud sessions

<!-- Claude Code sets CLAUDE_CODE_REMOTE in cloud sessions (claude.ai/code) only.
     .claude/SETTINGS-NOTES.md has the cloud environment's settings. -->

These apply when `echo "$CLAUDE_CODE_REMOTE"` prints `true`. Anywhere else ignore this
section, and push only when the user asks.

- Each session runs on a fresh clone, on a VM that is thrown away, and unpushed work is
  lost with it. Commit and push the branch when a piece of work is done, and before you
  stop to ask something.
- A session starts on a generated `claude/...` branch: rename it before its first push, with
  `git branch -m fix/login-timeout`. The user wants this in every session, so it replaces
  the branch name in the session's own instructions. Keep the name of a branch that is
  already on GitHub. If a push under the new name is refused, push the generated name
  instead and say so.
- For GitHub, use the session's GitHub tools, or `gh api repos/OWNER/REPO/...` if it has
  none. `gh pr` and `gh issue` fail: they use GraphQL, which the session's proxy refuses.
- The user has no shell on this VM. When the cloud environment needs a change (a variable or a
  domain), say exactly what to enter in its settings.
- When the project needs another tool on the VM, add it to `.claude/cloud-setup.sh`. The user has
  approved this for every session (2026-12-30), so don't ask first. Add only what the work needs,
  pinned to a version at least 7 days old, with no secrets; run the line here before committing it;
  and name the tool in your summary. This covers tools on the VM, not the project's dependencies.
- New sessions run the copy of that script in the environment's settings, not the file. After
  changing the file, propose the same text with the session's `update_environment` tool, which asks
  the user. Without that tool, ask them to paste the file into the setup script box.

## Guardrails

<!-- Reminders only. Enforcement lives in .claude/settings.json and .claude/hooks/. -->

- Never read, print, or copy the contents of `.env*`, `secrets/**`, or any
  private key. Read `.env.example` for variable *names* only.
- Do not add a dependency without asking first. Justify it and check its transitive
  footprint.
- Do not edit `.github/workflows/**` or `.claude/**` without an explicit request. The one
  exception is `.claude/cloud-setup.sh`, as *Cloud sessions* describes.

## Gotchas

<!-- Append here whenever a correction has to be given twice. Over time this becomes
     the highest-signal part of the file. -->

- Tauri enforces its list of allowed commands only once `src-tauri/build.rs` declares at least one.
  Declare every new command there and in `src-tauri/capabilities/main.json`; otherwise the window
  can call all of them.
- `npm run dev` loads the page from Vite, without the content policy. Only `npm run e2e` and a
  built app show what the policy blocks.
- `npm run dev` also overwrites the binary that the window tests start. Run `npm run e2e`, which
  rebuilds it, rather than `node --test` on a file in `e2e/`.
- `node --test` passes when its pattern matches no file. Check the count after moving tests.
