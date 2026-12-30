import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { after, before, test } from "node:test";
import { type App, startApp } from "./driver.ts";

let app: App;
before(async () => {
  app = await startApp();
});
after(() => app?.stop());

test("draws the sample image and the sample PDF under the content policy", async () => {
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

  const pdf = await app.waitFor<{
    problem?: string;
    size: number[];
    colors: number[][];
    ink: number;
  }>(
    "the sample PDF",
    `const problem = document.querySelector("[role=alert]")?.textContent;
     if (problem) return { problem };
     const canvas = document.querySelector("canvas");
     if (!canvas) return null;
     const context = canvas.getContext("2d");
     const color = (x, y) => [...context.getImageData(x, y, 1, 1).data].slice(0, 3);
     const line = context.getImageData(0, 200, canvas.width, 40).data;
     return {
       size: [canvas.width, canvas.height],
       colors: [color(80, 50), color(240, 50), color(80, 150), color(240, 150)],
       ink: line.filter((value, i) => i % 4 === 0 && value < 100).length,
     };`,
  );

  assert.equal(pdf.problem, undefined);
  assert.deepEqual(pdf.size, [320, 240]);
  assert.deepEqual(pdf.colors, [
    [204, 51, 51],
    [51, 153, 102],
    [51, 102, 204],
    [204, 153, 51],
  ]);
  // The line of text under the rectangles, in a font that comes with the app and not with the PDF.
  assert.ok(pdf.ink > 200, `only ${pdf.ink} dark pixels where the text belongs`);
});

test("runs under a content policy that refuses eval", async () => {
  // In a timer, because on Windows the driver lifts this part of the policy for the script it runs,
  // though not for what the page does afterwards.
  const outcome = await app.run<string>(
    `return new Promise((done) => setTimeout(() => {
       try { done("ran: " + eval("1 + 1")); } catch (error) { done(error.name); }
     }));`,
  );
  assert.equal(outcome, "EvalError");
});

test("gives the PDF worker a policy of its own, without any address to report to", async () => {
  // Tauri sends the policy with HTML files only, and a worker doesn't take over its page's policy.
  const worker = (await readdir("dist/assets")).find((name) => name.startsWith("pdf.worker"));
  assert.ok(worker, "the build holds no PDF worker");

  const policy = await app.run<string | null>(
    `return fetch("/assets/${worker}").then((r) => r.headers.get("content-security-policy"));`,
  );
  assert.equal(policy, "default-src 'none'; script-src 'self'");
});

test("keeps its data in the folder the test chose", async () => {
  assert.notDeepEqual(await readdir(app.dataDir), []);
});
