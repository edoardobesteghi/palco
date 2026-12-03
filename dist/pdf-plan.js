// PDF.js stays out of the viewer until the operator chooses a PDF.
(() => {
  const assets = new URL("vendor/pdfjs/", document.currentScript?.src || document.baseURI);
  const fileLimit = 25 * 1024 * 1024;
  const longestSide = 2400;
  let reader;

  function decode(encoded) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(encoded);
    return Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  }

  async function loadReader() {
    const embedded = document.getElementById("pdf-embedded");
    if (embedded) {
      const files = JSON.parse(embedded.textContent);
      const moduleUrl = (name) =>
        URL.createObjectURL(new Blob([decode(files[name])], { type: "text/javascript" }));
      const coreUrl = moduleUrl("pdf.min.mjs");
      try {
        const pdfjs = await import(coreUrl);
        // The worker can be created more than once, so keep its URL for this document's lifetime.
        pdfjs.GlobalWorkerOptions.workerSrc = moduleUrl("pdf.worker.min.mjs");
        const folders = { cMapUrl: "cmaps", standardFontDataUrl: "standard_fonts", wasmUrl: "wasm" };
        class EmbeddedBinaryData {
          async fetch({ kind, filename }) {
            const data = files[`${folders[kind]}/${filename}`];
            if (!data) throw new Error("Risorsa PDF non disponibile.");
            return decode(data);
          }
        }
        return { pdfjs, options: { BinaryDataFactory: EmbeddedBinaryData, useWorkerFetch: false } };
      } finally {
        URL.revokeObjectURL(coreUrl);
      }
    }

    const pdfjs = await import(new URL("pdf.min.mjs", assets).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", assets).href;
    return {
      pdfjs,
      options: {
        cMapUrl: new URL("cmaps/", assets).href,
        standardFontDataUrl: new URL("standard_fonts/", assets).href,
        wasmUrl: new URL("wasm/", assets).href,
        iccUrl: new URL("iccs/", assets).href,
      },
    };
  }

  window.renderPlanPdf = async function renderPlanPdf(file) {
    if (!file?.size) throw new Error("Il PDF è vuoto.");
    if (file.size > fileLimit) {
      throw new Error("Il PDF supera 25 MB. Esporta la sola pagina della pianta.");
    }

    let runtime;
    try {
      reader ??= loadReader();
      runtime = await reader;
    } catch {
      reader = undefined;
      if (location.protocol === "file:") {
        throw new Error(
          "Per importare un PDF apri la versione web, oppure esporta la prima pagina come immagine.",
        );
      }
      throw new Error("Impossibile caricare il lettore PDF. Riprova o importa la pianta come immagine.");
    }

    const loading = runtime.pdfjs.getDocument({
      ...runtime.options,
      data: new Uint8Array(await file.arrayBuffer()),
      isEvalSupported: false,
      enableXfa: false,
      canvasMaxAreaInBytes: 32 * 1024 * 1024,
    });

    const canvas = document.createElement("canvas");
    try {
      const pdf = await loading.promise;
      const page = await pdf.getPage(1);
      const original = page.getViewport({ scale: 1 });
      const extent = Math.max(original.width, original.height);
      if (!Number.isFinite(extent) || extent <= 0) throw new Error("Dimensioni non valide.");
      const viewport = page.getViewport({ scale: Math.min(3, longestSide / extent) });
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      await page.render({ canvas, viewport, background: "#ffffff" }).promise;
      const png = canvas.toDataURL("image/png");
      // Scans can exhaust local storage; keep the crisper PNG for typical line drawings.
      return png.length <= 2800000 ? png : canvas.toDataURL("image/jpeg", 0.84);
    } catch (error) {
      if (error?.name === "PasswordException") {
        throw new Error("Il PDF è protetto da password. Carica una copia sbloccata o un’immagine.");
      }
      console.warn("Palco PDF:", error?.message || error?.name);
      throw new Error(
        "Non riesco a leggere la prima pagina del PDF. Controlla il file o esportala come immagine.",
        { cause: error },
      );
    } finally {
      canvas.width = canvas.height = 0;
      await loading.destroy();
    }
  };
})();
