// Draws a PDF as a picture. The worker reads the file, and this side only paints a canvas: no
// form, annotation or text layer, so nothing in the file can be clicked or run.

import { getDocument, PDFWorker } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerAddress from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

/** The fonts that a PDF may name without containing them. They ship with the app. */
const FONTS_FOLDER = "/node_modules/pdfjs-dist/standard_fonts/";
const FONTS = import.meta.glob<string>("/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}", {
  eager: true,
  import: "default",
  query: "?url",
});

export async function drawFirstPage(bytes: ArrayBuffer): Promise<HTMLCanvasElement> {
  // Started here and not by PDF.js, which reads the file in the window when its worker is refused.
  const port = new Worker(workerAddress, { type: "module" });
  const worker = PDFWorker.create({ port });
  try {
    return await new Promise((done, fail) => {
      port.addEventListener("error", () => fail(new Error("The PDF worker did not start.")));
      draw(bytes, worker, fail).then(done, fail);
    });
  } finally {
    worker.destroy();
    port.terminate();
  }
}

async function draw(
  bytes: ArrayBuffer,
  worker: PDFWorker,
  onMissingFont: (error: unknown) => void,
): Promise<HTMLCanvasElement> {
  const pdf = await getDocument({
    data: bytes,
    worker,
    BinaryDataFactory: class {
      // PDF.js carries on with some other font when this fails, so report it as well.
      fetch({ filename }: { filename: string }): Promise<Uint8Array> {
        const font = readFont(filename);
        font.catch(onMissingFont);
        return font;
      }
    },
    enableXfa: false,
    useSystemFonts: false,
    useWasm: false,
    // The worker's policy lets it request nothing, so it asks this side for a font.
    useWorkerFetch: false,
  }).promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1 });
  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvas, viewport }).promise;
  return canvas;
}

async function readFont(filename: string): Promise<Uint8Array> {
  const address = FONTS[`${FONTS_FOLDER}${filename}`];
  if (!address) {
    throw new Error(`The app has no font file ${filename}.`);
  }
  const response = await fetch(address);
  if (!response.ok) {
    throw new Error(`The font file ${filename} could not be read (${response.status}).`);
  }
  return new Uint8Array(await response.arrayBuffer());
}
