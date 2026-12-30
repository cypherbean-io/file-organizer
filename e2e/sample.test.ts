import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { after, before, test } from "node:test";
import { type App, startApp } from "./driver.ts";

let app: App;
before(async () => {
  app = await startApp();
});
after(() => app?.stop());

test("draws the sample image that Rust hands out", async () => {
  const image = await app.waitFor<{ address: string; size: number[]; colors: number[][] }>(
    "the sample image",
    `const image = document.querySelector("img");
     if (!image?.complete || !image.naturalWidth) return null;
     const canvas = document.createElement("canvas");
     canvas.width = image.naturalWidth;
     canvas.height = image.naturalHeight;
     const context = canvas.getContext("2d");
     context.drawImage(image, 0, 0);
     const color = (x, y) => [...context.getImageData(x, y, 1, 1).data].slice(0, 3);
     return {
       address: image.src,
       size: [image.naturalWidth, image.naturalHeight],
       colors: [color(80, 50), color(240, 50), color(80, 150), color(240, 150)],
     };`,
  );

  assert.match(image.address, /^blob:/);
  assert.deepEqual(image.size, [320, 200]);
  assert.deepEqual(image.colors, [
    [200, 40, 40],
    [40, 160, 70],
    [40, 80, 200],
    [240, 200, 60],
  ]);
});

test("runs under a content policy that refuses eval", async () => {
  const outcome = await app.run<string>(
    `try { return "ran: " + eval("1 + 1"); } catch (error) { return error.name; }`,
  );
  assert.equal(outcome, "EvalError");
});

test("keeps its data in the folder the test chose", async () => {
  assert.notDeepEqual(await readdir(app.dataDir), []);
});
