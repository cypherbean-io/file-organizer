// A small WebDriver client that drives the app's real window through tauri-driver.

import { type ChildProcess, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const WINDOWS = process.platform === "win32";
const APP = resolve(`target/debug/file-organizer${WINDOWS ? ".exe" : ""}`);
const PATIENCE_MS = 20_000;
// The driver itself waits 60 seconds for the app's window, and only then says what went wrong.
const START_PATIENCE_MS = 90_000;

/** How WebDriver names the keys: https://www.w3.org/TR/webdriver2/#keyboard-actions */
const SPECIAL_KEYS = {
  " ": " ",
  ArrowLeft: "\uE012",
  ArrowRight: "\uE014",
  F5: "\uE035",
};

export type App = {
  /** The app's data folder, made for this run and removed by `stop`. */
  dataDir: string;
  /** Runs the body of a function in the window and returns its result. */
  run: <T>(script: string) => Promise<T>;
  /** Runs `script` until it returns something other than null. */
  waitFor: <T>(what: string, script: string) => Promise<T>;
  /** Presses and releases a key, named as in `KeyboardEvent.key`. */
  press: (key: keyof typeof SPECIAL_KEYS) => Promise<void>;
  screenshot: () => Promise<Buffer>;
  stop: () => Promise<void>;
};

export async function startApp(): Promise<App> {
  const dataDir = await mkdtemp(join(tmpdir(), "file-organizer-e2e-"));
  const [port, nativePort] = await Promise.all([freePort(), freePort()]);
  const driver = startDriver(port, nativePort, dataDir);

  const stop = async () => {
    stopDriver(driver);
    await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };

  const request = async <T>(
    method: string,
    path: string,
    body?: unknown,
    patience = PATIENCE_MS,
  ): Promise<T> => {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(patience),
    });
    const { value } = (await response.json()) as { value: T };
    if (!response.ok) {
      throw new Error(`${method} ${path} failed: ${JSON.stringify(value)}`);
    }
    return value;
  };

  try {
    await until("tauri-driver to answer", async () => {
      if (driver.exitCode !== null) {
        throw new Error(`tauri-driver ended with code ${driver.exitCode}`);
      }
      return request("GET", "/status").catch(() => null);
    });
    const capabilities = {
      alwaysMatch: {
        "tauri:options": {
          application: APP,
          // Windows only: the Edge driver otherwise moves the web engine's data to a folder of
          // its own, whatever the app asks for.
          webviewOptions: { userDataFolder: dataDir },
        },
      },
    };
    const { sessionId } = await request<{ sessionId: string }>(
      "POST",
      "/session",
      { capabilities },
      START_PATIENCE_MS,
    );
    const session = `/session/${sessionId}`;

    const run = <T>(script: string) =>
      request<T>("POST", `${session}/execute/sync`, { script, args: [] });

    return {
      dataDir,
      run,
      waitFor: <T>(what: string, script: string) => until(what, () => run<T | null>(script)),
      press: async (key) => {
        const value = SPECIAL_KEYS[key];
        const actions = [
          { type: "keyDown", value },
          { type: "keyUp", value },
        ];
        await request("POST", `${session}/actions`, {
          actions: [{ type: "key", id: "keyboard", actions }],
        });
      },
      screenshot: async () =>
        Buffer.from(await request<string>("GET", `${session}/screenshot`), "base64"),
      stop: async () => {
        await request("DELETE", session).finally(stop);
      },
    };
  } catch (error) {
    await stop();
    throw error;
  }
}

function startDriver(port: number, nativePort: number, dataDir: string): ChildProcess {
  const command = ["tauri-driver", "--port", `${port}`, "--native-port", `${nativePort}`];
  const { DISPLAY, WAYLAND_DISPLAY } = process.env;
  if (process.platform === "linux" && !DISPLAY && !WAYLAND_DISPLAY) {
    command.unshift("xvfb-run", "--auto-servernum");
  }
  const [program = "", ...args] = command;
  return spawn(program, args, {
    env: { ...process.env, FILE_ORGANIZER_DATA_DIR: dataDir },
    stdio: ["ignore", "ignore", "inherit"],
    // A process group of its own, so that stopDriver also reaches what it started.
    detached: !WINDOWS,
  });
}

function stopDriver(driver: ChildProcess) {
  if (driver.pid === undefined || driver.exitCode !== null) {
    return;
  }
  if (WINDOWS) {
    driver.kill();
  } else {
    process.kill(-driver.pid, "SIGTERM");
  }
}

async function until<T>(what: string, attempt: () => Promise<T | null>): Promise<T> {
  const deadline = Date.now() + PATIENCE_MS;
  while (Date.now() < deadline) {
    const result = await attempt();
    if (result !== null) {
      return result;
    }
    await sleep(50);
  }
  throw new Error(`Gave up waiting for ${what}`);
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() =>
        typeof address === "object" && address ? done(address.port) : fail(new Error("no port")),
      );
    });
  });
}
