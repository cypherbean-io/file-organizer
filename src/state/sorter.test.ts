import assert from "node:assert/strict";
import { test } from "node:test";
import { walk } from "./sorter.ts";

test("goes through the files one at a time, and back", () => {
  assert.equal(walk(0, "next", 3), 1);
  assert.equal(walk(1, "next", 3), 2);
  assert.equal(walk(2, "previous", 3), 1);
});

test("stays on the first file when going back from it", () => {
  assert.equal(walk(0, "previous", 3), 0);
});

test("ends behind the last file, from where it can go back", () => {
  assert.equal(walk(2, "next", 3), 3);
  assert.equal(walk(3, "next", 3), 3);
  assert.equal(walk(3, "previous", 3), 2);
});

test("has nowhere to go in an empty folder", () => {
  assert.equal(walk(0, "next", 0), 0);
  assert.equal(walk(0, "previous", 0), 0);
});
