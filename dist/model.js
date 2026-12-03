/* Horizontal coordinates are metres from the upper-left corner; elevation is above the floor. */
(() => {
  "use strict";
  function demo(kind) {
    const concert = kind === "concert";
    const count = concert ? 16 : 14;
    const rows = Array.from({ length: concert ? 10 : 9 }, (_, index) => {
      const y = (concert ? 10 : 5.9) + index * 1.05;
      return {
        label: String.fromCharCode(65 + index),
        a: { x: 1.6, y },
        b: { x: 14.4, y },
        count,
        elevation: index * (concert ? 0.19 : 0.26),
      };
    });
    return {
      name: concert ? "Arena Lumen" : "Cinema Iris",
      kind,
      width: 16,
      depth: concert ? 20.8 : 15.6,
      stage: {
        x: 8,
        y: concert ? 2.45 : 1.35,
        width: concert ? 10.3 : 11.6,
        depth: concert ? 2.9 : 1,
        height: concert ? 1.05 : 0.7,
      },
      rows,
      pit: concert ? { x: 8, y: 6.7, width: 12.8, depth: 3.85 } : null,
    };
  }
  const inRange = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
  const coord = (p, model) =>
    p && inRange(p.x, -1e-6, model.width + 1e-6) && inRange(p.y, -1e-6, model.depth + 1e-6);
  function fits(box, m) {
    return box && inRange(box.width, .001, m.width + .000001) &&
      inRange(box.depth, .001, m.depth + .000001) &&
      coord({ x: box.x - box.width / 2, y: box.y - box.depth / 2 }, m) &&
      coord({ x: box.x + box.width / 2, y: box.y + box.depth / 2 }, m);
  }
  function validate(m) {
    const invalid = (msg) => {
      throw new Error(msg);
    };
    if (
      !m || typeof m.name !== "string" || !m.name.trim() || m.name.length > 100 ||
      !["concert", "cinema"].includes(m.kind)
    ) invalid("Nome o tipo di sala non valido.");
    if (
      !inRange(m.width, .1, 10000) || !inRange(m.depth, .1, 10000) || !fits(m.stage, m) ||
      !inRange(m.stage.height, 0, 100)
    ) invalid("Controlla dimensioni della sala, posizione e altezza del palco.");
    for (const key of ["screenHeight", "screenBottom"]) {
      if (m.stage[key] != null && !inRange(m.stage[key], 0, 100)) {
        invalid("Altezza dello schermo non valida.");
      }
    }
    if (m.pit != null && !fits(m.pit, m)) invalid("Il parterre deve rientrare nella sala.");
    if (!Array.isArray(m.rows) || m.rows.length > 500 || (!m.rows.length && !m.pit)) {
      invalid("Aggiungi almeno una fila o un parterre.");
    }
    const labels = new Set();
    let seats = 0;
    for (const row of m.rows) {
      if (
        !row || typeof row.label !== "string" || !row.label.trim() || row.label.length > 30 ||
        labels.has(row.label) ||
        !Number.isInteger(row.count) || !inRange(row.count, 1, 500) || !coord(row.a, m) ||
        !coord(row.b, m) ||
        !inRange(row.elevation, 0, 100) ||
        (row.count > 1 && Math.hypot(row.a.x - row.b.x, row.a.y - row.b.y) < .001)
      ) invalid("Controlla nomi, estremi, quote e numero di posti delle file.");
      labels.add(row.label);
      seats += row.count;
    }
    if (seats > 5000) invalid("Per questa anteprima scegli una sala con al massimo 5.000 posti.");
    if (
      m.planImage && (typeof m.planImage !== "string" || m.planImage.length > 13_000_000 ||
        !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(m.planImage))
    ) invalid("L’immagine della pianta non è valida.");
    return m;
  }
  function at(row, number) {
    const t = row.count === 1 ? .5 : (number - 1) / (row.count - 1);
    return {
      x: row.a.x + (row.b.x - row.a.x) * t,
      y: row.a.y + (row.b.y - row.a.y) * t,
      elevation: row.elevation,
      standing: false,
      rowLabel: row.label,
      number,
    };
  }
  function parseProject(text) {
    let project;
    try {
      project = JSON.parse(text);
    } catch {
      throw new Error("JSON non valido. Scegli un file creato con Esporta sala.");
    }
    if (project?.version !== 1 || !project.venue) {
      throw new Error("Scegli un progetto JSON creato con Esporta sala.");
    }
    return validate(project.venue);
  }
  function initial(m) {
    const row = m.rows.find((r) => r.label === "F") || m.rows[Math.floor(m.rows.length / 2)];
    return row
      ? at(row, Math.ceil(row.count / 2))
      : { x: m.pit.x, y: m.pit.y, elevation: 0, standing: true, rowLabel: null, number: null };
  }
  function metrics(m, s) {
    const dx = s.x - m.stage.x, dy = s.y - m.stage.y;
    return { distance: Math.hypot(dx, dy), angle: Math.atan2(Math.abs(dx), dy) * 180 / Math.PI };
  }
  globalThis.PalcoModel = { demo, validate, parseProject, at, initial, metrics };
})();
