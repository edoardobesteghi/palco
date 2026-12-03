// Run separately from the dependency-free unit tests. Install these test-only packages
// with npm install --prefix /tmp/palco-qa linkedom@0.18.15 @napi-rs/canvas@0.1.100,
// then run NODE_PATH=/tmp/palco-qa/node_modules node tests/smoke-dom.mjs from palco/.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const { parseHTML } = await import(pathToFileURL(require.resolve("linkedom/worker")));
const { createCanvas, Image, DOMMatrix, DOMPoint } = require("@napi-rs/canvas");
const read = (file) => readFileSync(new URL("../dist/" + file, import.meta.url), "utf8");
const portablePath = process.argv[2];
const html = portablePath ? readFileSync(portablePath, "utf8") : read("index.html");
const storage = new Map();
const localStorage = {
  getItem: (key) => storage.get(key),
  setItem: (key, value) => storage.set(key, value),
};

function openPage() {
  const { document, Event } = parseHTML(html);
  const scene = document.getElementById("scene");
  let scrollTarget;
  document.getElementById("view-panel").scrollIntoView = ({ block }) => {
    scrollTarget = block;
  };
  const frame = createCanvas(520, 340);
  frame.clientWidth = 520;
  frame.clientHeight = 340;
  scene.clientWidth = frame.clientWidth;
  scene.clientHeight = frame.clientHeight;
  scene.getContext = (type) => frame.getContext(type);
  const create = document.createElement.bind(document);
  document.createElement = (tag) => {
    if (tag === "canvas") return createCanvas(1, 1);
    const el = create(tag);
    if (tag === "dialog") {
      el.showModal = () => {
        el.open = true;
      };
      el.close = () => {
        el.open = false;
        el.dispatchEvent(new Event("close"));
      };
    }
    return el;
  };
  const input = Object.getPrototypeOf(create("input"));
  Object.defineProperty(input, "valueAsNumber", {
    configurable: true,
    get() {
      return Number(this.value);
    },
  });
  input.checkValidity = function () {
    const n = this.valueAsNumber;
    return this.value.length > 0 && Number.isFinite(n) && n >= Number(this.getAttribute("min")) &&
      n <= Number(this.getAttribute("max"));
  };
  input.reportValidity = input.checkValidity;
  const select = Object.getPrototypeOf(create("select"));
  Object.defineProperty(select, "value", {
    configurable: true,
    get() {
      return this.querySelector("option[selected]")?.value || "";
    },
    set(value) {
      for (const option of this.querySelectorAll("option")) {
        option.toggleAttribute("selected", option.value === String(value));
      }
    },
  });
  select.add = select.append;
  function Option(label, value) {
    const el = create("option");
    el.value = String(value);
    el.textContent = label;
    return el;
  }
  const svg = Object.getPrototypeOf(document.getElementById("map"));
  svg.getScreenCTM = () => new DOMMatrix();
  svg.createSVGPoint = () => new DOMPoint();
  class TestUrl extends URL {
    static createObjectURL(file) {
      return file.dataUrl;
    }
    static revokeObjectURL() {}
  }
  const context = vm.createContext({
    document,
    localStorage,
    Option,
    Image,
    DOMPoint,
    URL: TestUrl,
    structuredClone,
    ResizeObserver: class {
      observe() {}
    },
    matchMedia: () => ({ matches: true }),
  });
  context.window = context;
  Object.defineProperty(document, "baseURI", { configurable: true, value: "https://palco.test/" });
  for (const script of document.querySelectorAll("script:not([type='application/json'])")) {
    const source = script.getAttribute("src");
    vm.runInContext(source ? read(source) : script.textContent, context, { filename: source || "Palco.html" });
  }
  const get = (selector) => assertItem(document.querySelector(selector), selector);
  function fire(selector, type, fields = {}) {
    const event = Object.assign(new Event(type, { bubbles: true }), fields);
    get(selector).dispatchEvent(event);
  }
  return {
    get,
    fire,
    lastScroll: () => scrollTarget,
    click: (selector) => fire(selector, "click"),
    text: (selector) => get(selector).textContent,
    frameHash: () => createHash("sha256").update(frame.data()).digest("hex"),
  };
}
function assertItem(element, selector) {
  assert.ok(element, selector);
  return element;
}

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
page.get(field("file")).files = [{
  name: "pianta.png",
  type: "image/png",
  dataUrl: fixture.toDataURL(),
  size: fixture.toBuffer("image/png").length,
}];
page.fire(field("file"), "change");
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
