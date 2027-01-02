import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, stat, utimes, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, type TestContext, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { type App, startApp } from "./driver.ts";

const WINDOWS = process.platform === "win32";

let app: App;
before(async () => {
  app = await startApp();
  // Without settings. From here on the window also hears the keys.
  await shows("Choose a folder to sort");
});
after(() => app?.stop());

/** Makes a folder with these files in it, the first one changed last. */
async function prepare(t: TestContext, files: Record<string, string>): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "file-organizer-source-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  let changed = Date.UTC(2026, 11, 30, 12);
  for (const [name, text] of Object.entries(files)) {
    await writeFile(join(folder, name), text);
    await utimes(join(folder, name), changed / 1000, changed / 1000);
    changed -= 24 * 60 * 60 * 1000;
  }
  return folder;
}

const settingsFile = () => join(app.dataDir, "settings.json");

/** Points the app at a folder, and waits until it shows the first card or a message. */
async function open(folder: string, title: string) {
  await writeFile(settingsFile(), JSON.stringify({ v: 1, source: folder }));
  await app.press("F5");
  await shows(title);
}

/** Waits until the card or the message on screen has this title. */
const shows = (title: string) =>
  app.waitFor(
    `"${title}" on screen`,
    `return document.querySelector("h1")?.textContent === ${JSON.stringify(title)} || null;`,
  );

const textOf = (selector: string) =>
  app.run<string | null>(`return document.querySelector("${selector}")?.textContent ?? null;`);

test("walks through a prepared folder and back", async (t) => {
  const folder = await prepare(t, {
    "notes.md": "# Notes",
    "photo.png": "not really an image",
    "scan0001.pdf": "x".repeat(4200),
    "older.png": "",
    ".hidden": "",
    "film.crdownload": "",
  });
  await mkdir(join(folder, "Taxes"));
  const entries = await readdir(folder);
  await open(folder, "photo.png");
  assert.equal(await textOf(".counter"), "1 of 4");

  await app.press("ArrowRight");
  await shows("older.png");
  await app.press(" ");
  await shows("scan0001.pdf");
  assert.equal(await textOf(".counter"), "3 of 4");
  await app.press(" ");
  await shows("notes.md");
  await app.press("ArrowRight");
  await shows("That was the last file");
  assert.equal(await textOf("p"), "4 files remain in the folder.");

  for (const name of ["notes.md", "scan0001.pdf", "older.png", "photo.png"]) {
    await app.press("ArrowLeft");
    await shows(name);
  }
  assert.deepEqual(await readdir(folder), entries);
});

test("starts over from the end", async (t) => {
  await open(await prepare(t, { "a.txt": "", "b.txt": "" }), "a.txt");
  await app.press(" ");
  await shows("b.txt");
  await app.press(" ");
  await shows("That was the last file");

  await app.run(`document.querySelector("button").click();`);

  await shows("a.txt");
});

test("shows type, size and dates", async (t) => {
  const folder = await prepare(t, { "scan0001.pdf": "x".repeat(4200) });
  const { mtimeMs, birthtimeMs } = await stat(join(folder, "scan0001.pdf"));
  await open(folder, "scan0001.pdf");

  const [facts, expected] = await app.run<[string[][], string[][]]>(
    `const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
     return [
       [...document.querySelectorAll("dl > div")].map((fact) =>
         [...fact.children].map((part) => part.textContent)),
       [
         ["Type", "PDF document"],
         ["Size", (4.2).toLocaleString() + " kB"],
         ["Modified", date.format(new Date(${mtimeMs}))],
         ["Created", date.format(new Date(${birthtimeMs}))],
       ],
     ];`,
  );

  assert.deepEqual(facts, expected);
});

test("moves one file on for a key that is held", async (t) => {
  await open(await prepare(t, { "a.txt": "", "b.txt": "", "c.txt": "" }), "a.txt");

  await app.run(
    `for (const repeat of [false, true, true]) {
       window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", repeat }));
     }`,
  );

  await shows("b.txt");
  assert.equal(await textOf(".counter"), "2 of 3");
});

test("shows a new file after F5, and not before", async (t) => {
  const folder = await prepare(t, { "b.txt": "", "c.txt": "" });
  await open(folder, "b.txt");

  await writeFile(join(folder, "a.png"), "");
  assert.equal(await textOf(".counter"), "1 of 2");
  await app.press("F5");

  await shows("a.png");
  assert.equal(await textOf(".counter"), "1 of 3");
});

test("says so when the folder holds nothing to sort", async (t) => {
  await open(await prepare(t, {}), "There are no files to sort in this folder");
});

test("says where the settings belong, and what is wrong with them", async () => {
  await rm(settingsFile(), { force: true });
  await app.press("F5");
  await shows("Choose a folder to sort");
  assert.equal(await textOf(".path"), settingsFile());

  await writeFile(settingsFile(), "{");
  await app.press("F5");
  await shows("The settings can't be used");
});

test("says which folder it can't read", async () => {
  const gone = join(app.dataDir, "gone");
  await open(gone, "The folder can't be read");
  assert.equal(await textOf(".path"), gone);
});

test("lists 10,000 files", async (t) => {
  const folder = await prepare(t, {});
  const numbers = Array.from({ length: 10_000 }, (_, i) => String(i).padStart(4, "0"));
  for (let i = 0; i < numbers.length; i += 500) {
    await Promise.all(
      numbers.slice(i, i + 500).map((n) => writeFile(join(folder, `${n}.txt`), "")),
    );
  }
  await writeFile(settingsFile(), JSON.stringify({ v: 1, source: folder }));
  await app.press("F5");

  await app.waitFor(
    "the first of 10,000 files",
    `return document.querySelector(".counter")?.textContent
       === "1 of " + (10000).toLocaleString() || null;`,
  );
});

// Windows has no named pipes among its files. Where a command runs is the same on every system.
test("does not freeze the window while it reads", { skip: WINDOWS }, async (t) => {
  const folder = await prepare(t, { "a.txt": "" });
  // Reading a pipe takes until somebody writes to it, so here Rust is busy for as long as we like.
  await rm(settingsFile(), { force: true });
  await promisify(execFile)("mkfifo", [settingsFile()]);
  t.after(() => rm(settingsFile()));
  await app.press("F5");
  await shows("Reading the folder…");

  // The thread that draws the window also takes this call.
  const answer = await app.run<string>(
    `return window.__TAURI_INTERNALS__.invoke("no_such_command").then(() => "done", String);`,
  );
  assert.match(answer, /not allowed/);

  await writeFile(settingsFile(), JSON.stringify({ v: 1, source: folder }));
  await shows("a.txt");
});

/** Starts a web server on this machine. `asked` lists the paths that anybody asked it for. */
async function serve(t: TestContext): Promise<{ port: number; asked: string[] }> {
  const asked: string[] = [];
  const server = createServer((request, response) => {
    asked.push(request.url ?? "");
    response.end();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  await fetch(`http://127.0.0.1:${port}/from-the-test`);
  return { port, asked };
}

test("refuses remote requests", async (t) => {
  const { port, asked } = await serve(t);
  const address = `http://127.0.0.1:${port}`;

  const outcome = await app.run<string[]>(
    `const image = new Image();
     return Promise.all([
       fetch("${address}/fetch", { mode: "no-cors" }).then(() => "sent", () => "refused"),
       new Promise((done) => {
         image.onload = () => done("sent");
         image.onerror = () => done("refused");
         image.src = "${address}/image";
       }),
     ]);`,
  );
  assert.deepEqual(outcome, ["refused", "refused"]);

  // The content policy doesn't cover a new window or another page. In a timer, so that the driver
  // doesn't wait for another page.
  const page = await app.run<string>("return location.href;");
  await app.run(
    `setTimeout(() => { window.open("${address}/window"); location.href = "${address}/page"; });`,
  );
  await sleep(700);

  assert.equal(await app.run("return location.href;"), page);
  assert.deepEqual(asked, ["/from-the-test"]);
});

test("sends nothing to an address that Rust can't parse", async (t) => {
  const { port, asked } = await serve(t);
  // A window of its own. Tauri doesn't ask the app about such an address, so on Windows the window
  // does leave the page. It must not get further than an error.
  const other = await startApp();
  t.after(() => other.stop());
  await other.waitFor("the page", `return document.querySelector("h1") ? true : null;`);

  await other.run(
    `setTimeout(() => {
       window.open("http://xn--a.localhost:${port}/window");
       location.href = "http://xn--a.localhost:${port}/page";
     });`,
  );
  await sleep(700);

  t.diagnostic(`The window ended at ${await other.run("return location.href;")}`);
  assert.deepEqual(asked, ["/from-the-test"]);
});

test("refuses to save a file", async (t) => {
  const name = `file-organizer-test-${process.pid}.txt`;
  const saved = join(homedir(), "Downloads", name);
  t.after(() => rm(saved, { force: true }));

  await app.run(
    `const link = document.createElement("a");
     link.href = URL.createObjectURL(new Blob(["planted"]));
     link.download = "${name}";
     link.click();`,
  );
  await sleep(700);

  await assert.rejects(stat(saved), { code: "ENOENT" });
});

test("refuses what a page can ask permission for", async () => {
  const PERMISSION_DENIED = 1;
  const code = await app.run<number>(
    `return new Promise((done) => navigator.geolocation.getCurrentPosition(
       () => done(0),
       (error) => done(error.code),
     ));`,
  );
  assert.equal(code, PERMISSION_DENIED);
});

test("refuses eval", async () => {
  // In a timer, because on Windows the driver lifts this part of the policy for the script it runs,
  // though not for what the page does afterwards.
  const outcome = await app.run<string>(
    `return new Promise((done) => setTimeout(() => {
       try { done("ran: " + eval("1 + 1")); } catch (error) { done(error.name); }
     }));`,
  );
  assert.equal(outcome, "EvalError");
});

test("refuses commands that are not on the list", async () => {
  for (const command of ["send_file", "plugin:app|version", "plugin:window|close"]) {
    const refusal = await app.run<string>(
      `return window.__TAURI_INTERNALS__.invoke("${command}").then(() => "done", String);`,
    );
    // Without the list, Tauri would look for the command and say only that there is none.
    assert.match(refusal, /not allowed/, command);
  }
});

test("gives the app's own scripts a policy without any address to report to", async () => {
  // Tauri sends the policy with HTML files only, and a worker doesn't take over its page's policy.
  const policy = await app.run<string | null>(
    `return fetch(document.querySelector("script[src]").src)
       .then((r) => r.headers.get("content-security-policy"));`,
  );
  assert.equal(policy, "default-src 'none'; script-src 'self'");
});

test("keeps its data in the folder the test chose", async () => {
  const entries = await readdir(app.dataDir);
  assert.notDeepEqual(
    entries.filter((name) => name !== "settings.json"),
    [],
  );
});
