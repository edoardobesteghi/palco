// Run separately from the dependency-free unit tests. Install these test-only packages
// with npm install --prefix /tmp/palco-qa linkedom@0.18.15 @napi-rs/canvas@0.1.100,
// then run NODE_PATH=/tmp/palco-qa/node_modules node tests/smoke-dom.mjs from palco/.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { makeHarness } from "./dom-harness.mjs";

const { createCanvas } = createRequire(import.meta.url)("@napi-rs/canvas");
const html = process.argv[2] ? readFileSync(process.argv[2], "utf8") : undefined;
const { openPage, storage } = makeHarness(html);
let page = openPage();
assert.equal(page.text("#seat-name"), "Fila F · Posto 8");
const firstFrame = page.frameHash();
page.click('[aria-label="Fila A, posto 1"]');
assert.equal(page.text("#seat-name"), "Fila A · Posto 1");
assert.notEqual(page.frameHash(), firstFrame);
page.click("#next");
assert.equal(page.text("#seat-name"), "Fila A · Posto 2");
page.fire(".vm-pit", "click", { detail: 1, clientX: 4, clientY: 6 });
assert.equal(page.lastScroll(), "start");
assert.equal(page.text("#posture"), "In piedi");
assert.equal(page.text("#seat-name"), "Parterre");
const pitDistance = page.text("#distance");
page.fire(".vm-pit", "keydown", { key: "ArrowRight" });
assert.notEqual(page.text("#distance"), pitDistance);
const pitFrame = page.frameHash();
page.click("#cinema");
assert.equal(page.text("#venue-name"), "Cinema Iris");
assert.equal(page.text("#distance-label"), "Distanza dallo schermo");
assert.equal(page.get("#pit-key").hidden, true);
assert.notEqual(page.frameHash(), pitFrame);
page.click("#concert");
assert.equal(page.text("#seat-name"), "Parterre");
assert.equal(page.frameHash(), pitFrame);
page.click("#edit");
const field = (key) => '[data-id="' + key + '"]';
const tab = (key) => page.click('[data-tab="' + key + '"]');
const action = (key) => page.click('[data-do="' + key + '"]');
const put = (key, value) => {
  page.get(field(key)).value = String(value);
};
const mark = (x, y) => page.fire(field("svg"), "click", { clientX: x, clientY: y });
const fixture = createCanvas(60, 40);
const ink = fixture.getContext("2d");
ink.fillStyle = "#fff";
ink.fillRect(0, 0, 60, 40);
ink.strokeRect(4, 4, 52, 32);
await page.chooseFile(
  field("file"),
  new File([fixture.toBuffer("image/png")], "pianta.png", { type: "image/png" }),
);
for (let i = 0; i < 100 && page.get(field("file")).disabled; i++) {
  await new Promise((resolve) => setTimeout(resolve, 10));
}
assert.match(page.text(field("status")), /Nuova pianta pronta/);
action("save");
assert.match(page.text(field("status")), /Imposta la scala/);
put("name", "Sala collaudo");
put("distance", 14);
action("calibrate");
mark(2, 2);
mark(12, 2);
assert.match(page.text(field("scale")), /42 × 28 m/);
tab("rows");
put("count", 9);
put("elevation", .4);
action("rowDraw");
mark(4, 19);
mark(32, 19);
put("copies", 2);
put("spacing", 1.5);
put("rise", .25);
action("rowCopy");
tab("stage");
put("sw", 12);
put("sd", 4);
put("sh", 1.1);
action("placeStage");
mark(19, 5);
tab("pit");
action("drawPit");
mark(8, 10);
mark(30, 16);
action("save");
assert.equal(page.text("#venue-name"), "Sala collaudo");
assert.match(page.text("#venue-details"), /27 posti \+ parterre/);
const saved = JSON.parse(storage.get("palco.sala.v1.concert"));
assert.equal(saved.rows.length, 3);
assert.deepEqual(saved.rows.map((row) => row.elevation), [.4, .65, .9]);
assert.deepEqual(saved.rows[2].b, { x: 32, y: 22 });
assert.deepEqual(saved.stage, { x: 19, y: 5, width: 12, depth: 4, height: 1.1 });
assert.deepEqual(saved.pit, { x: 19, y: 13, width: 22, depth: 6 });
assert.match(saved.planImage, /^data:image\/jpeg;base64,/);
page = openPage();
assert.equal(page.text("#venue-name"), "Sala collaudo");
assert.equal(page.text("#seat-name"), "Fila B · Posto 5");
page.click("#edit");
put("name", "Annullata");
action("close");
assert.equal(page.text("#venue-name"), "Sala collaudo");
page.click("#cinema");
assert.equal(page.text("#venue-name"), "Cinema Iris");
console.log(
  "OK · selezione, render, parterre, modalità, importazione PNG, calibrazione, file, palco, parterre personalizzato, salvataggio, ricarica e annullamento",
);
