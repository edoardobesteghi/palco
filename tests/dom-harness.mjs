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
export function makeHarness(html = read("index.html")) {
  const storage = new Map();
  const localStorage = {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  };
  return { storage, openPage: () => openPage(html, localStorage) };
}

function openPage(html, localStorage) {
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
  const objectURLs = new WeakMap();
  class TestUrl extends URL {
    static createObjectURL(file) {
      return objectURLs.get(file);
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
    location: new URL("../dist/index.html", import.meta.url),
    Uint8Array,
    ResizeObserver: class {
      observe() {}
    },
    matchMedia: () => ({ matches: true }),
  });
  context.window = context;
  Object.defineProperty(document, "baseURI", { configurable: true, value: context.location.href });
  for (const script of document.querySelectorAll("script:not([type='application/json'])")) {
    const source = script.getAttribute("src");
    vm.runInContext(source ? read(source) : script.textContent, context, {
      filename: source || "Palco.html",
      importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
    });
  }
  const get = (selector) => assertItem(document.querySelector(selector), selector);
  function fire(selector, type, fields = {}) {
    const event = Object.assign(new Event(type, { bubbles: true }), fields);
    get(selector).dispatchEvent(event);
  }
  return {
    get,
    fire,
    document,
    async chooseFile(selector, file) {
      if (file.type.startsWith("image/")) {
        const bytes = Buffer.from(await file.arrayBuffer());
        objectURLs.set(file, `data:${file.type};base64,${bytes.toString("base64")}`);
      }
      get(selector).files = [file];
      fire(selector, "change");
    },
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
