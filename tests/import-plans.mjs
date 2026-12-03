// NODE_PATH=/tmp/palco-qa/node_modules node tests/import-plans.mjs plan.png [plan.jpg plan.pdf ...]
// Uses the same two test-only packages as smoke-dom.mjs. Emits a JSON report to stdout.
// For images with a documented scale, add --pixels-per-meter=64 (or the known value).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, extname } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { parseArgs } from "node:util";
import { makeHarness } from "./dom-harness.mjs";

const { loadImage, createCanvas, DOMMatrix, ImageData, Path2D } = createRequire(import.meta.url)(
  "@napi-rs/canvas",
);
const types = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const field = (name) => `[data-id="${name}"]`;

async function dimensions(bytes, type) {
  if (type !== "application/pdf") {
    const image = await loadImage(bytes);
    return { width: image.width, height: image.height, thumbnail: thumbnail(image) };
  }
  const pdfjs = await import("../dist/vendor/pdfjs/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc =
    new URL("../dist/vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
  const task = pdfjs.getDocument({ data: Uint8Array.from(bytes), isEvalSupported: false });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const { width, height } = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(1, 384 / Math.max(width, height)) });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvas, viewport, background: "#ffffff" }).promise;
    return { width, height, pages: pdf.numPages, thumbnail: thumbnail(canvas) };
  } finally {
    await task.destroy();
  }
}

function thumbnail(image) {
  const canvas = createCanvas(48, 48);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
}

async function testPlan(bytes, name, type, pixelsPerMeter) {
  const { openPage, storage } = makeHarness();
  let page = openPage();
  globalThis.document = page.document; // Used by the vendored PDF module in Node's main realm.
  const input = await dimensions(bytes, type);
  page.click("#edit");
  const action = (id) => page.click(`[data-do="${id}"]`);
  const tab = (id) => page.click(`[data-tab="${id}"]`);
  const set = (id, value) => {
    page.get(field(id)).value = String(value);
  };
  const mark = (x, y) => page.fire(field("svg"), "click", { clientX: x, clientY: y });
  const upload = field("file");
  await page.chooseFile(upload, new File([bytes], name, { type }));
  const deadline = Date.now() + 30000;
  while (page.get(upload).disabled && Date.now() < deadline) await pause(15);
  assert.match(
    page.text(field("status")),
    /Nuova pianta pronta/,
    "Importazione: " + page.text(field("status")),
  );
  assert.equal(page.get(field("row")).disabled, true, "La pianta importata deve partire senza file");

  const previewURL = page.get(field("svg") + " image").getAttribute("href");
  const preview = await loadImage(Buffer.from(previewURL.split(",")[1], "base64"));
  const longest = Math.max(input.width, input.height);
  const pdfScale = type === "application/pdf" ? Math.min(3, 2400 / longest) : 1;
  const originalWidth = Math.ceil(input.width * pdfScale),
    originalHeight = Math.ceil(input.height * pdfScale);
  const scale = Math.min(1, 1500 / Math.max(originalWidth, originalHeight));
  assert.deepEqual([preview.width, preview.height], [
    Math.round(originalWidth * scale),
    Math.round(originalHeight * scale),
  ], "Dimensioni raster e proporzioni");
  const actual = thumbnail(preview);
  const sum = actual.reduce((total, val, i) => total + Math.abs(val - input.thumbnail[i]), 0);
  const meanPixelError = sum / actual.length;
  assert.ok(
    meanPixelError < 15,
    `La miniatura importata differisce dall’originale (${meanPixelError.toFixed(2)}/255)`,
  );
  action("save");
  assert.match(page.text(field("status")), /Imposta la scala/);
  set("name", "Sala test");
  const width = pixelsPerMeter ? input.width / pixelsPerMeter : 40;
  const depth = width * preview.height / preview.width;
  set("distance", width / 2);
  action("calibrate");
  mark(3, 0);
  mark(18, 0);
  tab("stage");
  set("sw", width * .2);
  set("sd", depth * .1);
  set("sh", 1);
  action("placeStage");
  mark(width / 2, depth * .15);
  tab("rows");
  set("count", 5);
  set("elevation", .45);
  action("rowDraw");
  mark(width * .1, depth * .75);
  mark(width * .8, depth * .75);
  action("save");
  assert.equal(page.text("#venue-name"), "Sala test");
  assert.match(page.text("#venue-details"), /5 posti/);
  const saved = JSON.parse(storage.get("palco.sala.v1.concert"));
  assert.ok(Math.abs(saved.width - width) < 1e-6);
  assert.ok(Math.abs(saved.depth - depth) < 1e-6);
  assert.deepEqual(saved.rows, [{
    label: "A",
    a: { x: width * .1, y: depth * .75 },
    b: { x: width * .8, y: depth * .75 },
    count: 5,
    elevation: .45,
  }]);
  assert.deepEqual(saved.stage, {
    x: width / 2,
    y: depth * .15,
    width: width * .2,
    depth: depth * .1,
    height: 1,
  });
  assert.equal(saved.planImage, previewURL);
  const frame = page.frameHash();
  page = openPage();
  assert.equal(page.text("#venue-name"), "Sala test");
  assert.equal(page.get("#map image").getAttribute("href"), previewURL);
  assert.equal(page.frameHash(), frame);
  page.click("#next");
  assert.equal(page.text("#seat-name"), "Fila A · Posto 4");
  assert.notEqual(page.frameHash(), frame);
  return {
    input: [input.width, input.height],
    unit: input.pages ? "pt" : "px",
    ...(input.pages && { pages: input.pages }),
    rasterPx: [preview.width, preview.height],
    testGeometry: {
      ...(pixelsPerMeter && { pixelsPerMeter }),
      calibratedMeters: [Number(saved.width.toFixed(4)), Number(saved.depth.toFixed(4))],
      insertedSeats: 5,
    },
    meanThumbnailError: Number(meanPixelError.toFixed(2)),
    frameSha256: frame,
  };
}

const { values, positionals: paths } = parseArgs({
  options: { "pixels-per-meter": { type: "string" } },
  allowPositionals: true,
});
const pixelsPerMeter = values["pixels-per-meter"] === undefined
  ? undefined
  : Number(values["pixels-per-meter"]);
if (pixelsPerMeter !== undefined && !(Number.isFinite(pixelsPerMeter) && pixelsPerMeter > 0)) {
  throw Error("La scala deve essere un numero positivo.");
}
if (!paths.length) throw Error("Indica almeno un percorso PNG, JPG o PDF.");
// PDF.js writes progress diagnostics with console.log. Keep them out of the JSON result.
console.log = console.error;
Object.assign(globalThis, {
  DOMMatrix,
  ImageData,
  Path2D,
  requestAnimationFrame: setImmediate,
  cancelAnimationFrame: clearImmediate,
});
const results = [];
for (const path of paths) {
  const record = { file: basename(path) };
  try {
    const type = types[extname(path).toLowerCase()];
    assert.ok(type, "Formato supportato: PNG, JPG o PDF");
    if (type === "application/pdf" && pixelsPerMeter) {
      throw Error("--pixels-per-meter si applica ai raster.");
    }
    const bytes = await readFile(path);
    record.sha256 = sha256(bytes);
    record.bytes = bytes.length;
    Object.assign(record, await testPlan(bytes, record.file, type, pixelsPerMeter), { ok: true });
  } catch (error) {
    record.ok = false;
    record.error = error.message;
    process.exitCode = 1;
  }
  results.push(record);
}
process.stdout.write(JSON.stringify(results, null, 2) + "\n");
