import assert from "node:assert/strict";
import { afterEach, before, test } from "node:test";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { type ListedFile, listFiles } from "./ipc.ts";

// Tauri's own stand-in for the web engine, which Node doesn't have.
before(() => {
  Object.assign(globalThis, { window: globalThis });
});
afterEach(() => clearMocks());

/** Lets Rust answer `list_files` this way. */
function answer(reply: () => unknown) {
  mockIPC((command) => (command === "list_files" ? reply() : assert.fail(`asked for ${command}`)));
}

test("hands on the files that Rust lists", async () => {
  const file: ListedFile = {
    id: 1,
    name: "a.png",
    kind: "image",
    size: 3,
    modified: 1_798_595_640_123,
    created: null,
  };
  answer(() => [file]);

  assert.deepEqual(await listFiles(), { files: [file] });
});

test("hands on why there are no files", async () => {
  const problem = { kind: "badFolder", path: "/gone", reason: "not found" };
  answer(() => Promise.reject(problem));

  assert.deepEqual(await listFiles(), { problem });
});

test("turns a failure of the call itself into a problem to show", async () => {
  answer(() => Promise.reject("list_files not allowed"));

  assert.deepEqual(await listFiles(), {
    problem: { kind: "failed", reason: "list_files not allowed" },
  });
});
