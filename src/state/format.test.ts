import assert from "node:assert/strict";
import { test } from "node:test";
import { formatSize, formatTime, typeName } from "./format.ts";

test("tells a size in the largest unit that fits", () => {
  for (const [bytes, text] of [
    [0, "0 bytes"],
    [1, "1 byte"],
    [999, "999 bytes"],
    [1000, "1 kB"],
    [182_044, "182 kB"],
    [999_949, "999.9 kB"],
    [999_950, "1 MB"],
    [4_200_000, "4.2 MB"],
    [7_340_000_000, "7.3 GB"],
    [12_000_000_000_000, "12 TB"],
    [5_000_000_000_000_000, "5,000 TB"],
  ] as const) {
    assert.equal(formatSize(bytes, "en-GB"), text);
  }
});

test("tells a date and a time", () => {
  assert.equal(formatTime(1_798_595_640_123, "en-GB", "UTC"), "30 Dec 2026, 01:54");
});

test("says so when a time is missing or impossible", () => {
  // Any program can give a file a time that JavaScript has no date for.
  assert.equal(formatTime(null), "Unknown");
  assert.equal(formatTime(Number.MAX_SAFE_INTEGER), "Unknown");
});

test("names the type of a file with its extension", () => {
  assert.equal(typeName("photo.png", "image"), "PNG image");
  assert.equal(typeName("backup.tar.gz", "archive"), "GZ archive");
  assert.equal(typeName("data.xyz", "other"), "XYZ file");
});

test("names only the type when there is no proper extension", () => {
  for (const name of ["README", "ends.", "see v2. final draft", "a.\u202Egnp"]) {
    assert.equal(typeName(name, "other"), "File", name);
  }
});
