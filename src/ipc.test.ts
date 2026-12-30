import assert from "node:assert/strict";
import { before, test } from "node:test";
import { mockConvertFileSrc } from "@tauri-apps/api/mocks";
import { previewAddress } from "./ipc.ts";

// Tauri's own stand-in for the web engine, which Node doesn't have.
before(() => {
  Object.assign(globalThis, { window: globalThis });
});

test("asks for a preview at the address Windows uses", () => {
  mockConvertFileSrc("windows");
  assert.equal(previewAddress("1"), "http://preview.localhost/1/all");
});

test("asks for a preview at the address macOS and Linux use", () => {
  for (const system of ["macos", "linux"]) {
    mockConvertFileSrc(system);
    assert.equal(previewAddress("1"), "preview://localhost/1/all");
  }
});
