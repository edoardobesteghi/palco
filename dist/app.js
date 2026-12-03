(() => {
  "use strict";
  const { demo, validate, at, initial, metrics } = PalcoModel;
  const byId = (id) => document.getElementById(id);
  const number = new Intl.NumberFormat("it-IT", {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
  const storageKey = "palco.sala.v1.";
  const models = { concert: demo("concert"), cinema: demo("cinema") };
  const custom = new Set();
  for (const kind of Object.keys(models)) {
    try {
      const data = localStorage.getItem(storageKey + kind);
      if (data) {
        const saved = validate(JSON.parse(data));
        if (saved.kind === kind) {
          models[kind] = saved;
          custom.add(kind);
        }
      }
    } catch { /* A missing or unreadable local save leaves the demo usable. */ }
  }
  let kind = "concert", model = models[kind], selected = initial(model);
  const selectedByKind = {};
  const map = byId("map"), scene = byId("scene"), panel = byId("view-panel");
  map.addEventListener("click", (event) => {
    if (!event.detail || !event.target.closest(".vm-seat, .vm-pit")) return;
    if (window.matchMedia("(max-width: 680px)").matches) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panel.scrollIntoView({ block: "start", behavior: reduceMotion ? "instant" : "smooth" });
    }
  });
  const notify = (msg) => {
    byId("status").textContent = msg;
  };
  function neighbors() {
    if (selected.standing) {
      const p = model.pit;
      return [-1, 1].map((step) => {
        const x = Math.min(
          p.x + p.width / 2,
          Math.max(p.x - p.width / 2, selected.x + step * Math.min(1, p.width / 4)),
        );
        return Math.abs(x - selected.x) < 1e-6 ? null : { ...selected, x };
      });
    }
    const index = model.rows.findIndex((row) => row.label === selected.rowLabel);
    const row = model.rows[index], n = selected.number;
    return [
      n > 1 ? at(row, n - 1) : index > 0 ? at(model.rows[index - 1], model.rows[index - 1].count) : null,
      n < row.count
        ? at(row, n + 1)
        : index + 1 < model.rows.length
        ? at(model.rows[index + 1], 1)
        : null,
    ];
  }
  function repaint(animate = false) {
    drawVenueMap(map, model, selected, choose);
    drawVenueView(scene, model, selected, { animate });
    const label = selected.standing
      ? "Parterre"
      : ("Fila " + selected.rowLabel + " · Posto " + selected.number);
    byId("view-code").textContent = selected.standing
      ? "PIT"
      : selected.rowLabel + String(selected.number).padStart(2, "0");
    byId("seat-name").textContent = label;
    scene.setAttribute("aria-label", "Vista indicativa da " + label + " in " + model.name);
    byId("venue-name").textContent = model.name;
    const n = model.rows.reduce((total, row) => total + row.count, 0);
    byId("venue-details").textContent =
      (custom.has(kind) ? "Configurazione personale" : "Sala dimostrativa") + " · " + n + " posti" +
      (model.pit ? " + parterre" : "");
    byId("pit-key").hidden = !model.pit;
    const { distance, angle } = metrics(model, selected);
    byId("distance-label").textContent = kind === "cinema"
      ? "Distanza dallo schermo"
      : "Distanza dal palco";
    byId("distance").textContent = number.format(distance) + " m";
    byId("distance").title = "Distanza orizzontale dal centro del palco o dello schermo";
    byId("angle").textContent = Math.round(angle) + "°";
    byId("angle").title = "Scostamento dall’asse centrale: 0° corrisponde a una posizione frontale";
    byId("posture").textContent = selected.standing ? "In piedi" : "Seduto";
    Object.keys(models).forEach((key) => byId(key).setAttribute("aria-pressed", String(key === kind)));
    const [prev, next] = neighbors();
    byId("previous").disabled = !prev;
    byId("next").disabled = !next;
  }
  function choose(seat) {
    selected = seat;
    selectedByKind[kind] = seat;
    repaint(true);
  }
  function switchTo(key) {
    if (key === kind) return;
    kind = key;
    model = models[key];
    selected = selectedByKind[key] || initial(model);
    notify("");
    repaint();
  }
  for (const key of Object.keys(models)) byId(key).addEventListener("click", () => switchTo(key));
  ["previous", "next"].forEach((id, index) =>
    byId(id).addEventListener("click", () => {
      const seat = neighbors()[index];
      if (seat) choose(seat);
    })
  );
  function save(m) {
    validate(m);
    kind = m.kind;
    models[kind] = model = m;
    custom.add(kind);
    selected = initial(m);
    selectedByKind[kind] = selected;
    try {
      localStorage.setItem(storageKey + kind, JSON.stringify(m));
      notify("Sala salvata in questo browser.");
    } catch {
      notify("Sala applicata a questa sessione. Usa Esporta sala per conservarla.");
    }
    repaint();
  }
  byId("edit").addEventListener("click", () => openVenueEditor(model, save));
  const menu = document.querySelector(".menu");
  document.addEventListener("click", (event) => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  byId("export").addEventListener("click", () => {
    menu.open = false;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ version: 1, venue: model }, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = (model.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "sala") + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
  const input = byId("project-file");
  byId("import").addEventListener("click", () => {
    menu.open = false;
    input.click();
  });
  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    try {
      if (file.size > 15_000_000) throw new Error("Il file supera il limite di 15 MB.");
      const project = JSON.parse(await file.text());
      if (project.version !== 1 || !project.venue) {
        throw new Error("Scegli una sala esportata da Palco.");
      }
      save(project.venue);
    } catch (error) {
      notify(error instanceof SyntaxError ? "JSON non valido." : error.message);
    }
  });
  function fullState() {
    const active = !!document.fullscreenElement || panel.classList.contains("expanded");
    byId("full").setAttribute("aria-label", active ? "Esci da schermo intero" : "Schermo intero");
    byId("full").title = byId("full").getAttribute("aria-label");
    requestAnimationFrame(() => drawVenueView(scene, model, selected));
  }
  byId("full").addEventListener("click", async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (panel.classList.contains("expanded")) panel.classList.remove("expanded");
    else if (panel.requestFullscreen) {
      try {
        await panel.requestFullscreen();
      } catch {
        panel.classList.add("expanded");
      }
    } else panel.classList.add("expanded");
    fullState();
  });
  document.addEventListener("fullscreenchange", fullState);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      menu.open = false;
      panel.classList.remove("expanded");
      fullState();
    }
  });
  new ResizeObserver(() => drawVenueView(scene, model, selected)).observe(scene);
  repaint();
})();
