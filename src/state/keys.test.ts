import assert from "node:assert/strict";
import { test } from "node:test";
import { actionFor } from "./keys.ts";

const plain = { ctrlKey: false, metaKey: false, altKey: false };

test("walks with the arrow keys and Space, and reads the folder again with F5", () => {
  assert.equal(actionFor({ ...plain, key: "ArrowRight" }), "next");
  assert.equal(actionFor({ ...plain, key: " " }), "next");
  assert.equal(actionFor({ ...plain, key: "ArrowLeft" }), "previous");
  assert.equal(actionFor({ ...plain, key: "F5" }), "reload");
});

test("leaves every other key alone", () => {
  for (const key of ["a", "1", "Enter", "Tab", "ArrowUp", "Escape", "constructor"]) {
    assert.equal(actionFor({ ...plain, key }), undefined, key);
  }
});

test("ignores a key pressed together with Ctrl, Cmd or Alt", () => {
  for (const modifier of ["ctrlKey", "metaKey", "altKey"]) {
    assert.equal(actionFor({ ...plain, [modifier]: true, key: "ArrowRight" }), undefined, modifier);
  }
});
