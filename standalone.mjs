// Run node standalone.mjs to rebuild Palco.html at the project root.
import { readdir, readFile, writeFile } from "node:fs/promises";

const dist = new URL("./dist/", import.meta.url);
const pdf = new URL("vendor/pdfjs/", dist);
const output = new URL("./Palco.html", import.meta.url);
let html = await readFile(new URL("index.html", dist), "utf8");

function attr(tag, name) {
  return tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']+)["']`, "i"))?.[1];
}
for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
  if (attr(tag, "rel") !== "stylesheet") continue;
  const css = await readFile(new URL(attr(tag, "href"), dist), "utf8");
  html = html.replace(tag, () => `<style>\n${css}\n</style>`);
}

const scripts = [];
for (const [tag] of html.matchAll(/<script\b[^>]*>\s*<\/script\s*>/gi)) {
  const filename = attr(tag, "src");
  if (!filename) continue;
  const source = await readFile(new URL(filename, dist), "utf8");
  html = html.replace(tag, "");
  const escaped = source.replace(/<(\/?script)\b/gi, "\\x3c$1");
  scripts.push(`<script>\n${escaped}\n</script>`);
}

// Standard fonts, character maps and image decoders can be requested while a PDF is rendering.
// The standalone reader supplies their bytes directly, without hitting the local filesystem.
const embedded = {};
const licenses = {};
async function addPdfFile(path) {
  const bytes = await readFile(new URL(path, pdf));
  if (/(^|\/)LICENSE/.test(path)) licenses[path] = bytes.toString("utf8");
  else embedded[path] = bytes.toString("base64");
}
for (const name of ["pdf.min.mjs", "pdf.worker.min.mjs", "LICENSE"]) await addPdfFile(name);
for (const folder of ["cmaps", "standard_fonts", "wasm"]) {
  for (const name of (await readdir(new URL(folder + "/", pdf))).sort()) {
    if (name.startsWith("LICENSE") || /\.(bcmap|pfb|ttf|wasm)$/.test(name)) {
      await addPdfFile(`${folder}/${name}`);
    }
  }
}
const json = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");
const plans = await readFile(new URL("../Piante-Palco.zip", dist));
await writeFile(new URL("Piante-Palco.zip", dist), plans);
const inline = [
  `<script id="pdf-embedded" type="application/json">${json(embedded)}</script>`,
  `<script id="pdf-licenses" type="application/json">${json(licenses)}</script>`,
  `<script>window.palcoPlanPackUrl = "data:application/zip;base64,${plans.toString("base64")}";</script>`,
  ...scripts,
].join("\n");

await writeFile(output, html.replace("</body>", () => inline + "\n</body>"));
