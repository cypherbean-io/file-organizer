import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

function major(range: string): string | undefined {
  return /\d+/.exec(range)?.[0];
}

// Newer types let the typecheck pass code that calls functions our Node doesn't have.
test("has the types of the Node version it runs on", async () => {
  const manifest = JSON.parse(await readFile(new URL("package.json", import.meta.url), "utf8"));
  const node = major(manifest.devEngines.runtime.version);

  assert.ok(node);
  assert.equal(major(manifest.devDependencies["@types/node"]), node);
});
