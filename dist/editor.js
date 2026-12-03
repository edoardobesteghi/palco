/* Operator editor. The plan uses metres with its origin at the upper left. */
(() => {
  "use strict";

  function inside(p, w, h) {
    return Number.isFinite(p.x) && Number.isFinite(p.y) &&
      p.x >= -1e-7 && p.x <= w + 1e-7 && p.y >= -1e-7 && p.y <= h + 1e-7;
  }

  function boxFits(box, w, h) {
    return box.width > 0 && box.depth > 0 &&
      inside({ x: box.x - box.width / 2, y: box.y - box.depth / 2 }, w, h) &&
      inside({ x: box.x + box.width / 2, y: box.y + box.depth / 2 }, w, h);
  }

  function nextLabel(used) {
    for (let i = 1;; i++) {
      let n = i, s = "";
      while (n > 0) {
        n--;
        s = String.fromCharCode(65 + n % 26) + s;
        n = Math.floor(n / 26);
      }
      if (!used.has(s)) return s;
    }
  }

  function rescale(draft, factor) {
    if (!Number.isFinite(factor) || factor <= 0) throw new Error("Scala non valida.");
    draft.width *= factor;
    draft.depth *= factor;
    for (const row of draft.rows) {
      for (const point of [row.a, row.b]) {
        point.x *= factor;
        point.y *= factor;
      }
    }
    for (const rect of [draft.stage, draft.pit].filter(Boolean)) {
      for (const key of ["x", "y", "width", "depth"]) rect[key] *= factor;
    }
  }

  function copyRows(draft, row, count, spacing, rise) {
    const dx = row.b.x - row.a.x, dy = row.b.y - row.a.y, length = Math.hypot(dx, dy);
    if (
      !length || !Number.isInteger(count) || count < 1 || count > 100 || !(spacing > 0) || !(rise >= 0)
    ) {
      throw new Error("Controlla numero, distanza e dislivello delle copie.");
    }
    if (row.elevation + count * rise > 100) {
      throw new Error(
        "La quota delle nuove file supera 100 m. Riduci il dislivello o il numero di copie.",
      );
    }
    // Move perpendicular to the row, toward the bottom (or right for vertical rows).
    const flip = dx < 0 || (dx === 0 && dy > 0) ? -1 : 1;
    const nx = -dy / length * flip, ny = dx / length * flip;
    const used = new Set(draft.rows.map((item) => item.label)), result = [];
    for (let i = 1; i <= count; i++) {
      const offset = (p) => ({ x: p.x + i * spacing * nx, y: p.y + i * spacing * ny });
      const a = offset(row.a), b = offset(row.b);
      if (!inside(a, draft.width, draft.depth) || !inside(b, draft.width, draft.depth)) {
        throw new Error("Le copie escono dalla pianta. Riduci il numero o la distanza.");
      }
      const label = nextLabel(used);
      used.add(label);
      result.push({ label, a, b, count: row.count, elevation: row.elevation + i * rise });
    }
    return result;
  }

  const css = `
.ve-dialog{color-scheme:dark;box-sizing:border-box;width:min(1040px,96vw);max-width:96vw;height:min(780px,94dvh);max-height:94dvh;margin:auto;padding:0;color:#f5f4fb;background:#14141e;border:1px solid #444453;border-radius:20px;box-shadow:0 30px 100px #000b;font:15px/1.45 system-ui,sans-serif}
.ve-dialog::backdrop{background:#07070ddc}
.ve-dialog *{box-sizing:border-box}
.ve-shell{height:100%;display:flex;flex-direction:column}
.ve-top,.ve-bottom{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 20px;flex-shrink:0}
.ve-top{border-bottom:1px solid #373740}
.ve-top h2{font-size:21px;letter-spacing:-.03em;margin:0;color:#f7f7fc}
.ve-dialog button,.ve-upload{font:inherit;font-weight:600;cursor:pointer;background:#272732;border:1px solid #414150;color:#f2f1f8;padding:8px 12px;border-radius:9px;min-height:39px}
.ve-dialog button:disabled{opacity:.42;cursor:default}
.ve-dialog button:hover:not(:disabled),.ve-upload:hover{border-color:#9897ae}
.ve-dialog :focus-visible{outline:2px solid #d7fa58;outline-offset:3px}
.ve-dialog .ve-save{background:#d7fa58;border-color:#d7fa58;color:#1a2006}
.ve-main{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(290px,.85fr);flex:1;min-height:0}
.ve-plan{display:flex;flex-direction:column;min-height:0;min-width:0;background:#101018;border-right:1px solid #383841;padding:14px;gap:9px}
.ve-plan svg{width:100%;flex:1;min-height:160px;touch-action:manipulation;cursor:crosshair;background:#0d0e15;border:1px solid #30313d;border-radius:10px}
.ve-plan p,.ve-help{font-size:13px;color:#b9b8cb;margin:2px 0}
.ve-plan .ve-instruction{color:#d7fa58;min-height:20px}
.ve-controls{overflow:auto;padding:14px 18px 22px}
.ve-tabs{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:16px}
.ve-tabs button{font-size:13px;min-height:34px;padding:6px 10px}
.ve-tabs button[aria-pressed=true]{color:#e1ff80;background:#383f23;border-color:#788949}
.ve-dialog h3{margin:12px 0 7px;font-size:16px;color:#f5f4fb}
.ve-controls label{display:flex;flex-direction:column;gap:4px;color:#cac9d6;font-size:13px;margin:6px 0}
.ve-controls input,.ve-controls select{width:100%;min-width:0;font:inherit;color:#f3f2fa;background:#1d1d28;border:1px solid #42424f;border-radius:7px;padding:8px}
.ve-dialog input[type=file]{font-size:12px}
.ve-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(78px,1fr));gap:7px}
.ve-actions{display:flex;gap:7px;flex-wrap:wrap;margin:8px 0}
.ve-bottom{border-top:1px solid #373740}
.ve-bottom .ve-help{flex:1}
.ve-dialog [hidden]{display:none!important}
@media(max-width:700px){.ve-dialog{height:96dvh;max-height:96dvh;width:97vw;max-width:97vw}.ve-main{display:flex;flex-direction:column;overflow:auto;min-height:0}.ve-plan{flex-shrink:0;height:32dvh;min-height:175px;padding:8px 12px;border-right:0;border-bottom:1px solid #383841;gap:3px}.ve-plan svg{min-height:90px}.ve-plan .ve-key{display:none}.ve-controls{overflow:visible;padding:10px 12px}.ve-tabs{margin-bottom:5px}.ve-top,.ve-bottom{padding:9px 12px}.ve-top h2{font-size:18px}.ve-bottom .ve-help{font-size:12px}.ve-dialog button{min-height:36px}.ve-fields{grid-template-columns:repeat(auto-fit,minmax(76px,1fr))}}
`;
  const num = (id, label, value, min, max, step = "any") =>
    `<label>${label}<input data-id="${id}" type="number" step="${step}" min="${min}" max="${max}" value="${value}" required></label>`;

  function openVenueEditor(model, onSave) {
    if (document.querySelector(".ve-dialog")) return;
    const draft = structuredClone(model);
    const dialog = document.createElement("dialog");
    dialog.className = "ve-dialog";
    dialog.setAttribute("aria-labelledby", "ve-heading");
    dialog.innerHTML = `<style>${css}</style><div class="ve-shell">
      <div class="ve-top"><h2 id="ve-heading">Modifica sala</h2><button type="button" data-do="close" aria-label="Chiudi editor">Chiudi</button></div>
      <div class="ve-main"><section class="ve-plan" aria-label="Pianta della sala">
        <svg data-id="svg" tabindex="0" role="application" aria-label="Pianta interattiva. Usa le frecce per muovere il cursore e Invio per segnare un punto."></svg>
        <p data-id="instruction" class="ve-instruction" aria-live="polite"></p><p class="ve-key">Sulla pianta puoi usare anche frecce e Invio. Maiuscole + freccia sposta di un metro.</p>
      </section><div class="ve-controls">
        <div class="ve-tabs" aria-label="Strumenti"><button data-tab="plan">Pianta</button><button data-tab="rows">File e posti</button><button data-tab="stage">Palco</button><button data-tab="pit">Parterre</button></div>
        <section data-panel="plan"><h3>Pianta della sala</h3>
          <label>Nome sala<input data-id="name" maxlength="60" required></label>
          <label>Tipo di vista<select data-id="kind"><option value="concert">Concerto</option><option value="cinema">Cinema</option></select></label>
          <label>Nuova pianta · PDF, PNG, JPG o WebP<input data-id="file" type="file" accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"></label>
          <p class="ve-help">Una nuova pianta sostituisce la sala nella bozza. Per i PDF usiamo la prima pagina. Orienta il palco verso il bordo superiore della pianta.</p>
          <h3>Scala della pianta</h3><div class="ve-fields">${
      num("distance", "Distanza nota (m)", 10, .05, 10000)
    }</div>
          <div class="ve-actions"><button data-do="calibrate">Segna due punti</button></div><p data-id="scale" class="ve-help"></p>
        </section>
        <section data-panel="rows" hidden><h3>File e posti</h3><label>Fila<select data-id="row"></select></label>
          <div class="ve-fields">${num("count", "Posti", 12, 1, 500, 1)}${
      num("elevation", "Quota fila (m)", 0, 0, 100)
    }</div>
          <div class="ve-actions"><button data-do="rowDraw">Disegna nuova fila</button><button data-do="rowEdit">Aggiorna fila</button><button data-do="rowRemove">Elimina fila</button></div>
          <h3>Duplica la fila selezionata</h3><div class="ve-fields">${
      num("copies", "Copie", 1, 1, 100, 1)
    }${num("spacing", "Distanza (m)", 1, .1, 100)}${num("rise", "Dislivello (m)", .15, 0, 10)}</div>
          <div class="ve-actions"><button data-do="rowCopy">Duplica</button></div>
        </section>
        <section data-panel="stage" hidden><h3 data-id="stageTitle">Palco</h3>
          <div class="ve-fields">${num("sw", "Larghezza (m)", 8, .1, 10000)}${
      num("sd", "Profondità (m)", 3, .1, 10000)
    }${num("sh", "Altezza (m)", 1, 0, 100)}</div>
          <div class="ve-actions"><button data-do="placeStage">Segna il centro</button><button data-do="sizeStage">Applica dimensioni</button></div>
          <p class="ve-help">La larghezza corre da sinistra a destra sulla pianta.</p></section>
        <section data-panel="pit" hidden><h3>Parterre in piedi</h3><p class="ve-help">Segna due angoli opposti per definire la zona esplorabile.</p>
          <div class="ve-actions"><button data-do="drawPit">Disegna area</button><button data-do="removePit">Rimuovi area</button></div></section>
      </div></div><div class="ve-bottom"><p data-id="status" role="status" class="ve-help"></p><button class="ve-save" data-do="save">Applica alla sala</button></div></div>`;
    document.body.append(dialog);
    const $ = (id) => dialog.querySelector(`[data-id="${id}"]`);
    const svg = $("svg"), ns = "http://www.w3.org/2000/svg";
    let tab = "plan", mode = "", first = null, selected = 0, calibrated = true, busy = false;
    let cursor = { x: draft.width / 2, y: draft.depth / 2 }, keyboardActive = false;
    const status = (text) => {
      $("status").textContent = text;
    };
    const number = (id) => {
      const field = $(id);
      if (!field.checkValidity()) {
        field.reportValidity();
        throw new Error("Controlla i valori indicati.");
      }
      return field.valueAsNumber;
    };
    const valid = (fn) => {
      try {
        fn();
      } catch (error) {
        status(error.message);
      }
    };
    const title = () => draft.kind === "cinema" ? "Schermo" : "Palco";
    const fmt = (n) => Number(n.toFixed(2)).toLocaleString("it-IT");
    function action(name, disabled) {
      dialog.querySelector(`[data-do="${name}"]`).disabled = disabled;
    }
    function writeStageSize() {
      const defaults = {
        width: Math.min(8, draft.width / 3),
        depth: Math.min(3, draft.depth / 5),
        height: 1.2,
      };
      const stage = draft.stage || defaults;
      for (const [id, key] of [["sw", "width"], ["sd", "depth"], ["sh", "height"]]) {
        $(id).value = Number(stage[key].toFixed(3));
      }
    }
    function updateRowFields() {
      const row = draft.rows[selected];
      $("count").value = row?.count ?? 12;
      $("elevation").value = row ? Number(row.elevation.toFixed(3)) : 0;
    }
    function rowsMenu() {
      $("row").replaceChildren();
      if (!draft.rows.length) $("row").add(new Option("Nessuna fila", ""));
      draft.rows.forEach((v, i) => $("row").add(new Option("Fila " + v.label, i)));
      if (draft.rows.length) $("row").value = selected;
      $("row").disabled = !draft.rows.length;
      for (const op of ["rowEdit", "rowRemove", "rowCopy"]) action(op, !draft.rows.length);
      updateRowFields();
    }
    function svgEl(tag, attrs, txt) {
      const el = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
      if (txt !== undefined) el.textContent = txt;
      svg.append(el);
      return el;
    }
    function render() {
      svg.setAttribute("viewBox", `0 0 ${draft.width} ${draft.depth}`);
      svg.replaceChildren();
      const unit = Math.min(draft.width, draft.depth) / 100;
      svgEl("rect", { x: 0, y: 0, width: draft.width, height: draft.depth, fill: "#1d1d2b" });
      if (draft.planImage) {
        svgEl("image", {
          x: 0,
          y: 0,
          width: draft.width,
          height: draft.depth,
          href: draft.planImage,
          preserveAspectRatio: "none",
          opacity: .68,
        });
      } else {
        const step = Math.pow(10, Math.floor(Math.log10(Math.max(draft.width, draft.depth) / 10)));
        const points = [];
        for (let x = 0; x <= draft.width; x += step) points.push(`M${x},0v${draft.depth}`);
        for (let y = 0; y <= draft.depth; y += step) points.push(`M0,${y}h${draft.width}`);
        svgEl("path", { d: points.join(" "), stroke: "#2d2e40", "stroke-width": unit * .13 });
      }
      function box(rect, fill, stroke, label) {
        if (!rect) return;
        svgEl("rect", {
          x: rect.x - rect.width / 2,
          y: rect.y - rect.depth / 2,
          width: rect.width,
          height: rect.depth,
          fill,
          "fill-opacity": .7,
          stroke,
          "stroke-width": unit * .3,
        });
        svgEl("text", {
          x: rect.x,
          y: rect.y,
          fill: stroke,
          "font-size": Math.min(2.5 * unit, rect.depth * .6),
          "font-family": "system-ui",
          "font-weight": 700,
          "text-anchor": "middle",
          "dominant-baseline": "middle",
        }, label);
      }
      box(draft.pit, "#403762", "#d3b3fa", "Parterre");
      box(draft.stage, "#3d422c", "#e2fb89", title());
      draft.rows.forEach((r, index) => {
        const path = [];
        for (let i = 0; i < r.count; i++) {
          const t = r.count === 1 ? .5 : i / (r.count - 1);
          const x = r.a.x + (r.b.x - r.a.x) * t, y = r.a.y + (r.b.y - r.a.y) * t;
          path.push(`M${x},${y}l0.00001,0`);
        }
        const distance = Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y);
        svgEl("path", {
          d: path.join(" "),
          stroke: tab === "rows" && index === selected ? "#e1fa72" : "#d4c8ee",
          "stroke-width": Math.min(1.7 * unit, distance / Math.max(1, r.count - 1) * .72),
          "stroke-linecap": "round",
          fill: "none",
        });
      });
      if (first) {
        svgEl("circle", {
          cx: first.x,
          cy: first.y,
          r: unit,
          fill: "#ffce95",
          stroke: "#171822",
          "stroke-width": unit * .28,
        });
      }
      if (keyboardActive) {
        svgEl("circle", {
          cx: cursor.x,
          cy: cursor.y,
          r: unit * 1.6,
          fill: "none",
          stroke: "#fff",
          "stroke-width": unit * .29,
        });
      }
      const instructions = {
        calibrate: first
          ? "Segna il secondo punto della distanza nota."
          : "Segna il primo punto della distanza nota.",
        rowDraw: first ? "Segna l’ultimo posto della fila." : "Segna il primo posto della nuova fila.",
        placeStage: "Seleziona il centro del palco o dello schermo.",
        drawPit: first ? "Segna l’angolo opposto del parterre." : "Segna il primo angolo del parterre.",
      };
      $("instruction").textContent = instructions[mode] ||
        "Seleziona uno strumento per modificare la pianta.";
      $("scale").textContent = calibrated
        ? `Dimensioni della pianta: ${fmt(draft.width)} × ${fmt(draft.depth)} m.`
        : "Indica una distanza nota per impostare la scala.";
      $("stageTitle").textContent = title();
      dialog.querySelector('[data-tab="stage"]').textContent = title();
      action("removePit", !draft.pit);
      action("sizeStage", !draft.stage);
    }
    function changeTab(next) {
      tab = next;
      mode = "";
      first = null;
      dialog.querySelectorAll("[data-panel]").forEach((el) => {
        el.hidden = el.dataset.panel !== next;
      });
      dialog.querySelectorAll("[data-tab]").forEach((el) =>
        el.setAttribute("aria-pressed", String(el.dataset.tab === next))
      );
      render();
    }
    function start(next) {
      if (!calibrated && next !== "calibrate") throw new Error("Imposta prima la scala della pianta.");
      mode = next;
      first = null;
      status("");
      render();
    }
    function setStage(point) {
      const rect = {
        x: point.x,
        y: point.y,
        width: number("sw"),
        depth: number("sd"),
        height: number("sh"),
      };
      if (!boxFits(rect, draft.width, draft.depth)) {
        throw new Error("Il palco esce dalla pianta. Sposta il centro o riduci le dimensioni.");
      }
      draft.stage = rect;
    }
    function point(p) {
      if (!inside(p, draft.width, draft.depth)) return;
      if (!mode) return;
      if (mode === "placeStage") setStage(p);
      else if (!first) {
        first = p;
        render();
        return;
      } else {
        const dist = Math.hypot(first.x - p.x, first.y - p.y);
        if (dist <= Math.min(draft.width, draft.depth) * .001) {
          throw new Error("Segna due punti distinti.");
        }
        if (mode === "calibrate") {
          const factor = number("distance") / dist;
          if (
            Math.min(draft.width, draft.depth) * factor < .5 ||
            Math.max(draft.width, draft.depth) * factor > 10000
          ) throw new Error("La scala ottenuta non è plausibile. Ricontrolla i punti e la distanza.");
          rescale(draft, factor);
          cursor = { x: draft.width / 2, y: draft.depth / 2 };
          calibrated = true;
          writeStageSize();
        } else if (mode === "rowDraw") {
          if (draft.rows.length >= 500) throw new Error("Hai raggiunto il limite di 500 file.");
          const label = nextLabel(new Set(draft.rows.map((row) => row.label)));
          draft.rows.push({
            label,
            a: first,
            b: p,
            count: number("count"),
            elevation: number("elevation"),
          });
          selected = draft.rows.length - 1;
          rowsMenu();
        } else if (mode === "drawPit") {
          if (Math.abs(p.x - first.x) < .1 || Math.abs(p.y - first.y) < .1) {
            throw new Error("Seleziona un’area larga e profonda almeno 10 cm.");
          }
          draft.pit = {
            x: (p.x + first.x) / 2,
            y: (p.y + first.y) / 2,
            width: Math.abs(p.x - first.x),
            depth: Math.abs(p.y - first.y),
          };
        }
      }
      status("Modifica registrata nella bozza.");
      mode = "";
      first = null;
      render();
    }
    function hit(event) {
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const pixel = svg.createSVGPoint();
      pixel.x = event.clientX;
      pixel.y = event.clientY;
      const p = pixel.matrixTransform(ctm.inverse());
      keyboardActive = false;
      valid(() => point({ x: p.x, y: p.y }));
    }
    svg.addEventListener("click", hit);
    svg.addEventListener("keydown", (event) => {
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", " "].includes(event.key)) return;
      event.preventDefault();
      keyboardActive = true;
      if (event.key === "Enter" || event.key === " ") {
        valid(() => point({ ...cursor }));
        return;
      }
      const delta = event.shiftKey
        ? 1
        : Math.max(.05, Math.min(.25, Math.min(draft.width, draft.depth) / 100));
      const [x, y] =
        { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
      cursor = {
        x: Math.min(draft.width, Math.max(0, cursor.x + x * delta)),
        y: Math.min(draft.depth, Math.max(0, cursor.y + y * delta)),
      };
      render();
    });
    function close() {
      dialog.close();
    }
    const actions = {
      close,
      calibrate: () => {
        number("distance");
        start("calibrate");
      },
      rowDraw: () => {
        number("count");
        number("elevation");
        start("rowDraw");
      },
      rowEdit: () => {
        const count = number("count"), elevation = number("elevation");
        Object.assign(draft.rows[selected], { count, elevation });
        render();
        status("Fila aggiornata.");
      },
      rowRemove: () => {
        draft.rows.splice(selected, 1);
        selected = Math.max(0, Math.min(selected, draft.rows.length - 1));
        rowsMenu();
        render();
        status("Fila eliminata.");
      },
      rowCopy: () => {
        const n = number("copies");
        if (draft.rows.length + n > 500) throw new Error("Limite di 500 file per sala.");
        const newRows = copyRows(draft, draft.rows[selected], n, number("spacing"), number("rise"));
        draft.rows.push(...newRows);
        selected = draft.rows.length - 1;
        rowsMenu();
        render();
        status(`Aggiunte ${n} file.`);
      },
      placeStage: () => {
        number("sw");
        number("sd");
        number("sh");
        start("placeStage");
      },
      sizeStage: () => {
        setStage(draft.stage);
        render();
        status("Dimensioni aggiornate.");
      },
      drawPit: () => start("drawPit"),
      removePit: () => {
        draft.pit = null;
        render();
        status("Parterre rimosso.");
      },
      save: () => {
        if (busy) throw new Error("Attendi il caricamento della pianta.");
        if (!calibrated) {
          changeTab("plan");
          throw new Error("Imposta la scala prima di applicare la sala.");
        }
        if (mode) throw new Error("Completa il disegno sulla pianta o cambia strumento per annullarlo.");
        if (!draft.stage) {
          changeTab("stage");
          throw new Error("Posiziona il palco o lo schermo.");
        }
        if (!draft.rows.length && !draft.pit) {
          changeTab("rows");
          throw new Error("Aggiungi almeno una fila o un parterre.");
        }
        const name = $("name").value.trim();
        if (!name) {
          changeTab("plan");
          $("name").focus();
          throw new Error("Inserisci il nome della sala.");
        }
        draft.name = name;
        onSave(draft);
        close();
      },
    };
    dialog.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.tab) {
        status("");
        changeTab(button.dataset.tab);
      } else if (button.dataset.do) valid(actions[button.dataset.do]);
    });
    $("row").addEventListener("change", () => {
      selected = Number($("row").value);
      mode = "";
      first = null;
      updateRowFields();
      render();
    });
    $("kind").addEventListener("change", () => {
      draft.kind = $("kind").value;
      render();
    });
    $("file").addEventListener("change", async () => {
      const file = $("file").files[0];
      if (!file) return;
      const input = $("file");
      try {
        const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
        if (
          (!isPdf && !["image/png", "image/jpeg", "image/webp"].includes(file.type)) ||
          file.size > 16 * 1024 * 1024
        ) {
          throw new Error("Scegli un PDF, PNG, JPG o WebP fino a 16 MB.");
        }
        busy = true;
        input.disabled = true;
        action("save", true);
        status("Caricamento della pianta…");
        if (isPdf && typeof window.renderPlanPdf !== "function") {
          throw new Error("Lettore PDF non disponibile. Carica una PNG o una JPG.");
        }
        const image = new Image();
        const url = isPdf ? await window.renderPlanPdf(file) : URL.createObjectURL(file);
        try {
          image.src = url;
          await image.decode();
        } finally {
          if (!isPdf) URL.revokeObjectURL(url);
        }
        if (!dialog.isConnected) return;
        if (!image.naturalWidth || !image.naturalHeight) throw new Error("Immagine non leggibile.");
        const scale = Math.min(1, 1500 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const g = canvas.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.drawImage(image, 0, 0, canvas.width, canvas.height);
        draft.planImage = canvas.toDataURL("image/jpeg", .83);
        draft.width = 30;
        draft.depth = 30 * canvas.height / canvas.width;
        draft.rows = [];
        draft.stage = null;
        draft.pit = null;
        selected = 0;
        calibrated = false;
        cursor = { x: draft.width / 2, y: draft.depth / 2 };
        rowsMenu();
        writeStageSize();
        changeTab("plan");
        status("Nuova pianta pronta. Inserisci una distanza nota e segna i due punti.");
      } catch (error) {
        status(error.message || "Impossibile leggere l’immagine.");
      } finally {
        busy = false;
        input.disabled = false;
        input.value = "";
        action("save", false);
      }
    });
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    $("name").value = draft.name || "Nuova sala";
    $("kind").value = draft.kind;
    rowsMenu();
    writeStageSize();
    changeTab("plan");
    status("Le modifiche vengono applicate alla conferma.");
    dialog.showModal();
  }
  if (typeof window !== "undefined") window.openVenueEditor = openVenueEditor;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { inside, boxFits, nextLabel, rescale, copyRows };
  }
})();
