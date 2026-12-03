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
  const radians = Math.PI / 180;
  let look = { yaw: 0, pitch: 0 }, viewFrame = null, drag = null;
  function drawScene(animate = false) {
    drawVenueView(scene, model, selected, { animate, look });
  }
  function scheduleView() {
    if (viewFrame !== null) return;
    viewFrame = requestAnimationFrame(() => {
      viewFrame = null;
      drawScene();
    });
  }
  function setLook(yaw, pitch) {
    yaw = Math.max(-85 * radians, Math.min(85 * radians, yaw));
    pitch = Math.max(-50 * radians, Math.min(50 * radians, pitch));
    if (look.yaw === yaw && look.pitch === pitch) return;
    look = { yaw, pitch };
    scheduleView();
  }
  const directions = {
    ArrowLeft: ["look-left", -1, 0],
    ArrowRight: ["look-right", 1, 0],
    ArrowUp: ["look-up", 0, 1],
    ArrowDown: ["look-down", 0, -1],
  };
  function turn([, x, y]) {
    setLook(look.yaw + x * 10 * radians, look.pitch + y * 10 * radians);
  }
  for (const direction of Object.values(directions)) {
    byId(direction[0]).addEventListener("click", () => turn(direction));
  }
  byId("look-reset").addEventListener("click", () => setLook(0, 0));
  scene.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Home") setLook(0, 0);
    else if (Object.hasOwn(directions, event.key)) turn(directions[event.key]);
    else return;
    event.preventDefault();
  });
  function endDrag(pointerId) {
    if (!drag || drag.id !== pointerId) return;
    drag = null;
    scene.classList.remove("is-dragging");
    if (scene.hasPointerCapture(pointerId)) scene.releasePointerCapture(pointerId);
  }
  scene.addEventListener("pointerdown", (event) => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    scene.focus({ preventScroll: true });
    scene.setPointerCapture(event.pointerId);
    scene.classList.add("is-dragging");
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  scene.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const scale = 1 / Math.max(1, scene.clientHeight);
    setLook(look.yaw + (drag.x - event.clientX) * scale, look.pitch + (event.clientY - drag.y) * scale);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    scene.addEventListener(type, (event) => endDrag(event.pointerId));
  }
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
    if (drag) endDrag(drag.id);
    if (viewFrame !== null) cancelAnimationFrame(viewFrame);
    viewFrame = null;
    look = { yaw: 0, pitch: 0 };
    drawVenueMap(map, model, selected, choose);
    drawScene(animate);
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
    if (
      seat.x === selected.x && seat.y === selected.y && seat.standing === selected.standing &&
      seat.number === selected.number && seat.rowLabel === selected.rowLabel
    ) return;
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
    scheduleView();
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
  new ResizeObserver(scheduleView).observe(scene);
  repaint();
})();
