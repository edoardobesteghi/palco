(() => {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  // Chromium rounds SVG hit tests in local user units. Keep sub-metre seats many units apart.
  const UNITS_PER_METRE = 100;
  const units = (metres) => metres * UNITS_PER_METRE;
  const mapIds = new WeakMap();
  let nextId = 0;

  function add(parent, name, attributes = {}, text) {
    const node = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  function box(object) {
    return {
      x: units(object.x - object.width / 2),
      y: units(object.y - object.depth / 2),
      width: units(object.width),
      height: units(object.depth),
    };
  }

  function drawVenueMap(svg, model, selection, onSelect) {
    if (!mapIds.has(svg)) mapIds.set(svg, "venue-map-" + (++nextId));
    const id = mapIds.get(svg);
    const previousFocus = svg.contains(document.activeElement)
      ? document.activeElement.dataset.key
      : null;
    const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
    const venueName = model.name || "Sala";
    const mapWidth = units(model.width);
    const mapHeight = units(model.depth);
    const glyph = Math.min(mapWidth, mapHeight) / 36;
    const gutter = 2.2 * glyph;
    const gridSize = units(Math.max(1, Math.round(model.width / 20)));
    const rowYs = [...new Set(model.rows.map((row) => (row.a.y + row.b.y) / 2))].sort((a, b) => a - b);
    const rowSteps = rowYs.slice(1).map((y, i) => y - rowYs[i]).filter((gap) => gap > .25).sort((a, b) =>
      a - b
    );
    const typicalRowGap = rowSteps.length
      ? units(rowSteps[Math.floor((rowSteps.length - 1) / 2)])
      : glyph * 1.65;
    const targets = new Map();
    const rowTargets = [];
    let selectedKey = null;

    svg.replaceChildren();
    svg.setAttribute(
      "viewBox",
      [-gutter, -gutter / 2, mapWidth + gutter * 2, mapHeight + gutter].join(" "),
    );
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", "Mappa interattiva di " + venueName);
    svg.classList.add("vm-root");
    add(svg, "title", {}, "Seleziona un posto o una posizione nel parterre");
    add(
      svg,
      "desc",
      {},
      "Usa le frecce per esplorare i posti e Invio per sceglierne uno. Nel parterre le frecce spostano la posizione.",
    );
    const defs = add(svg, "defs");
    add(
      defs,
      "style",
      {},
      [
        ".vm-root .vm-seat,.vm-root .vm-pit{cursor:pointer;outline:none}",
        ".vm-root .vm-seat .vm-chair{fill:#4a4956;stroke:#777482;stroke-width:.065}",
        ".vm-root .vm-seat .vm-back{fill:none;stroke:#343340;stroke-width:.10}",
        ".vm-root .vm-seat:hover .vm-chair,.vm-root .vm-seat:focus-visible .vm-chair{fill:#a3a1af;stroke:#d7d4e4}",
        ".vm-root .vm-seat[aria-pressed=true] .vm-chair{fill:#ddfb6a;stroke:#edffa0}",
        ".vm-root .vm-seat[aria-pressed=true] .vm-back{stroke:#94ac42}",
        ".vm-root .vm-ring{fill:none;stroke:transparent;stroke-width:.11}",
        ".vm-root .vm-seat:focus-visible .vm-ring,.vm-root .vm-pit:focus-visible .vm-pit-border{stroke:#f5f2ff}",
        ".vm-root .vm-pit:hover .vm-pit-border{stroke:#b0a7c7}",
        ".vm-root text{font-family:inherit;pointer-events:none;user-select:none}",
      ].join("\n"),
    );
    const grid = add(defs, "pattern", {
      id: id + "-grid",
      patternUnits: "userSpaceOnUse",
      width: gridSize,
      height: gridSize,
    });
    add(grid, "circle", {
      cx: gridSize / 2,
      cy: gridSize / 2,
      r: glyph * .042,
      fill: "#918caa",
      opacity: .34,
    });
    const hatch = add(defs, "pattern", {
      id: id + "-hatch",
      patternUnits: "userSpaceOnUse",
      width: glyph * .63,
      height: glyph * .63,
      patternTransform: "rotate(35)",
    });
    add(hatch, "line", {
      x1: 0,
      x2: 0,
      y1: 0,
      y2: glyph * .63,
      stroke: "#a09ab9",
      "stroke-width": glyph * .065,
      opacity: .30,
    });

    if (model.planImage && /^(data:image\/(png|jpeg|webp);base64,|blob:)/i.test(model.planImage)) {
      add(svg, "image", {
        x: 0,
        y: 0,
        width: mapWidth,
        height: mapHeight,
        href: model.planImage,
        preserveAspectRatio: "none",
        opacity: .28,
        "pointer-events": "none",
      });
    }
    add(svg, "rect", {
      x: -gutter,
      y: -gutter / 2,
      width: mapWidth + 2 * gutter,
      height: mapHeight + gutter,
      fill: "url(#" + id + "-grid)",
      "pointer-events": "none",
    });

    const stage = box(model.stage);
    const band = Math.max(units(.02), Math.min(glyph * .30, stage.height * .12));
    add(svg, "rect", {
      ...stage,
      rx: glyph * .42,
      fill: "#272631",
      stroke: "#797483",
      "stroke-width": glyph * .074,
    });
    add(svg, "rect", { ...stage, rx: glyph * .42, fill: "url(#" + id + "-hatch)" });
    add(svg, "path", {
      d: "M " + (stage.x + glyph * .45) + " " + (stage.y + stage.height - band / 2) + " h " +
        Math.max(0, stage.width - glyph * .9),
      stroke: "#a8a2ba",
      "stroke-width": band,
      "stroke-linecap": "round",
    });
    const stageLabelSize = Math.min(glyph * .80, stage.width * .13);
    const stageLabelY = stage.height < stageLabelSize * 1.7
      ? stage.y + stage.height + stageLabelSize
      : units(model.stage.y);
    add(svg, "text", {
      x: units(model.stage.x),
      y: stageLabelY,
      "dominant-baseline": "middle",
      "text-anchor": "middle",
      fill: "#e2deec",
      "letter-spacing": ".16em",
      "font-weight": 700,
      "font-size": stageLabelSize,
    }, model.kind === "cinema" ? "SCHERMO" : "PALCO");

    if (model.pit) {
      const area = box(model.pit);
      const pit = add(svg, "g", {
        class: "vm-pit",
        role: "button",
        tabindex: 0,
        "data-key": "pit",
        "aria-label": "Parterre in piedi. Invio per il centro, frecce per spostarti.",
        "aria-pressed": String(Boolean(selection?.standing)),
      });
      targets.set("pit", pit);
      add(pit, "rect", {
        ...area,
        rx: glyph * .42,
        fill: "#24232b",
        "fill-opacity": .66,
        stroke: "#676274",
        "stroke-width": glyph * .064,
        "stroke-dasharray": glyph * .24 + " " + glyph * .28,
        class: "vm-pit-border",
      });
      add(pit, "text", {
        x: units(model.pit.x),
        y: area.y + Math.min(area.height * .50, glyph * .73),
        "dominant-baseline": "central",
        "text-anchor": "middle",
        fill: "#a39eae",
        "font-size": Math.min(glyph * .64, area.height * .38, area.width * .085),
        "font-weight": 600,
        "letter-spacing": ".10em",
      }, "PARTERRE");
      function choose(x, y) {
        onSelect({
          x: clamp(x, area.x, area.x + area.width) / UNITS_PER_METRE,
          y: clamp(y, area.y, area.y + area.height) / UNITS_PER_METRE,
          standing: true,
          elevation: 0,
          rowLabel: null,
          number: null,
        });
      }
      pit.addEventListener("click", (event) => {
        const transform = svg.getScreenCTM();
        if (!transform || !event.detail) return choose(units(model.pit.x), units(model.pit.y));
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
        choose(point.x, point.y);
      });
      pit.addEventListener("keydown", (event) => {
        const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const delta = steps[event.key];
        if (!delta && event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        const pos = selection?.standing ? selection : model.pit;
        choose(units(pos.x + (delta?.[0] || 0) * .5), units(pos.y + (delta?.[1] || 0) * .5));
      });
      if (selection?.standing) {
        const marker = add(pit, "g", {
          transform: "translate(" + units(selection.x) + " " + units(selection.y) + ")",
          "pointer-events": "none",
        });
        add(marker, "circle", {
          r: glyph * .65,
          fill: "#dafa71",
          "fill-opacity": .14,
          stroke: "#dafa71",
          "stroke-width": glyph * .06,
        });
        add(marker, "circle", { r: glyph * .23, fill: "#e2ff86" });
      }
    }

    model.rows.forEach((row, rowIndex) => {
      const count = row.count;
      if (!Number.isInteger(count) || count < 1) return;
      const dx = row.b.x - row.a.x;
      const dy = row.b.y - row.a.y;
      const length = Math.hypot(dx, dy);
      const ux = length ? dx / length : 1, uy = length ? dy / length : 0;
      const pitch = count > 1 ? units(length / (count - 1)) : glyph * 1.35;
      const width = Math.max(units(.025), Math.min(pitch * .78, typicalRowGap * .89, glyph * 1.27));
      const height = width * .84;
      const group = add(svg, "g", { "aria-label": "Fila " + row.label, role: "group" });
      const positions = [];
      rowTargets[rowIndex] = positions;
      for (const end of [-1, 1]) {
        const anchor = end < 0 ? row.a : row.b, offset = (pitch * .5 + glyph * .44) * end;
        add(group, "text", {
          x: units(anchor.x) + ux * offset,
          y: units(anchor.y) + uy * offset,
          "dominant-baseline": "central",
          "text-anchor": "middle",
          fill: "#a29cab",
          "font-size": glyph * .69,
          "font-weight": 500,
        }, row.label);
      }
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? .5 : i / (count - 1);
        const x = row.a.x + dx * t;
        const y = row.a.y + dy * t;
        const number = i + 1;
        const seat = {
          x,
          y,
          elevation: row.elevation || 0,
          standing: false,
          rowLabel: row.label,
          number,
        };
        const key = rowIndex + "-" + i;
        const picked = Boolean(
          selection && !selection.standing && selection.number === number &&
            selection.rowLabel === row.label,
        );
        const g = add(group, "g", {
          class: "vm-seat",
          role: "button",
          tabindex: -1,
          "data-key": key,
          "aria-label": "Fila " + row.label + ", posto " + number,
          "aria-pressed": String(picked),
          transform: "translate(" + units(x) + " " + units(y) + ") rotate(" + (Math.atan2(dy, dx) * 180 / Math.PI) +
            ")",
        });
        targets.set(key, g);
        positions.push({ key, seat });
        if (picked) selectedKey = key;
        add(g, "rect", {
          x: -pitch * .50,
          y: -typicalRowGap * .50,
          width: pitch,
          height: typicalRowGap,
          fill: "transparent",
          "pointer-events": "all",
        });
        const shape = add(g, "g", {
          transform: "scale(" + width + " " + height + ")",
          "pointer-events": "none",
        });
        add(shape, "rect", { class: "vm-ring", x: -.60, y: -.62, width: 1.20, height: 1.24, rx: .24 });
        add(shape, "rect", { class: "vm-chair", x: -.48, y: -.45, width: .96, height: .90, rx: .16 });
        add(shape, "path", {
          class: "vm-back",
          d: "M -.38 .20 Q 0 .30 .38 .20",
          "stroke-linecap": "round",
        });
        g.addEventListener("click", () => onSelect(seat));
      }
    });

    const first = rowTargets.find((row) => row?.length)?.[0]?.key;
    let activeKey = previousFocus && targets.has(previousFocus) && previousFocus !== "pit"
      ? previousFocus
      : selectedKey || first;
    targets.get(activeKey)?.setAttribute("tabindex", "0");
    if (previousFocus && targets.has(previousFocus)) {
      targets.get(previousFocus).focus({ preventScroll: true });
    }

    // One keyboard tab stop for the seating grid. Vertical navigation follows the nearest seat in the adjacent row.
    svg.onkeydown = (event) => {
      const key = event.target.closest?.(".vm-seat")?.dataset.key;
      if (!key) return;
      const [r, i] = key.split("-").map(Number);
      let next;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onSelect(rowTargets[r][i].seat);
        return;
      } else if (event.key === "ArrowLeft") next = rowTargets[r][i - 1];
      else if (event.key === "ArrowRight") next = rowTargets[r][i + 1];
      else if (event.key === "Home") next = rowTargets[r][0];
      else if (event.key === "End") next = rowTargets[r][rowTargets[r].length - 1];
      else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        const peers = rowTargets[r + (event.key === "ArrowUp" ? -1 : 1)];
        const { x, y } = rowTargets[r][i].seat;
        if (peers?.length) {
          const distance = (item) => Math.hypot(item.seat.x - x, item.seat.y - y);
          next = peers.reduce((closest, candidate) =>
            distance(candidate) < distance(closest) ? candidate : closest
          );
        }
      } else return;
      event.preventDefault();
      if (!next) return;
      targets.get(activeKey)?.setAttribute("tabindex", "-1");
      activeKey = next.key;
      const target = targets.get(activeKey);
      target.setAttribute("tabindex", "0");
      target.focus({ preventScroll: true });
    };
  }

  window.drawVenueMap = drawVenueMap;
})();
