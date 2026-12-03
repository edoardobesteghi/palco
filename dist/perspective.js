/* A stage in metres, seen through a fixed-angle lens. Plan y runs towards the back of the room. */
(() => {
  'use strict';

  const states = new WeakMap();
  const textures = new Map();
  const near = 0.18;
  const tau = Math.PI * 2;
  const radians = Math.PI / 180;
  const maxLookYaw = 85 * radians, maxLookPitch = 50 * radians, maxPitch = 85 * radians;
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const point = (x, y, z) => ({ x, y, z });

  function screenGeometry(stage, cinema) {
    const height = cinema ? (stage.screenHeight ?? stage.width * 0.39) : stage.width * 0.43;
    const bottom = cinema
      ? (stage.screenBottom ?? stage.height + 0.26)
      : stage.height + height * 0.19;
    return {
      y: stage.y - stage.depth / 2 + 0.15,
      bottom,
      top: bottom + height * (cinema ? 1 : 0.86),
      height,
    };
  }

  function cameraFor(model, seat, look) {
    const { stage } = model;
    const cinema = model.kind === 'cinema';
    const screen = screenGeometry(stage, cinema);
    const eye = seat.elevation + (seat.standing ? 1.65 : 1.18);
    const dx = stage.x - seat.x, dy = seat.y - (cinema ? screen.y : stage.y);
    // Spectators turn towards the stage, keeping a slight preference for the direction of their seats.
    const facing = Math.atan2(dx, dy);
    const yaw = facing - 0.19 * Math.sin(facing);
    const forward = Math.max(0.35, dx * Math.sin(yaw) + dy * Math.cos(yaw));
    const targetHeight = cinema
      ? (screen.bottom + screen.top) / 2
      : stage.height + Math.min(stage.width * 0.21, 3.8);
    const pitch = Math.atan2(targetHeight - eye, forward);
    const basePitch = cinema ? pitch : clamp(pitch, -0.5, 0.55);
    const headYaw = Number.isFinite(look?.yaw) ? clamp(look.yaw, -maxLookYaw, maxLookYaw) : 0;
    const headPitch = Number.isFinite(look?.pitch)
      ? clamp(look.pitch, -maxLookPitch, maxLookPitch)
      : 0;
    return {
      x: seat.x,
      y: seat.y,
      z: eye,
      yaw: yaw + headYaw,
      pitch: clamp(basePitch + headPitch, -maxPitch, maxPitch),
    };
  }

  function makeLens(camera, width, height) {
    const sy = Math.sin(camera.yaw), cy = Math.cos(camera.yaw);
    const sp = Math.sin(camera.pitch), cp = Math.cos(camera.pitch);
    const focal = Math.min(width * 0.94, height * 1.48);
    function transform(p) {
      const dx = p.x - camera.x, dy = camera.y - p.y, dz = p.z - camera.z;
      const forward = dx * sy + dy * cy;
      return { x: dx * cy - dy * sy, y: dz * cp - forward * sp, z: forward * cp + dz * sp };
    }
    const project = (p) => ({
      x: width / 2 + focal * p.x / p.z,
      y: height * 0.51 - focal * p.y / p.z,
    });
    function projectPoint(p) {
      const v = transform(p);
      return v.z >= near ? { ...project(v), depth: v.z } : null;
    }
    function clipped(points, closed) {
      const vertices = points.map(transform);
      const output = [];
      let prev = vertices[closed ? vertices.length - 1 : 0];
      for (const curr of vertices) {
        if ((prev.z >= near) !== (curr.z >= near)) {
          const t = (near - prev.z) / (curr.z - prev.z);
          output.push(project({ x: mix(prev.x, curr.x, t), y: mix(prev.y, curr.y, t), z: near }));
        }
        if (curr.z >= near) output.push(project(curr));
        prev = curr;
      }
      return output;
    }
    function visibleDepth(p, radius) {
      // Cull the bounding sphere before projecting the individual seat or person.
      const v = transform(p), far = v.z + radius;
      if (
        far < near || Math.abs(v.x) > far * (width / 2) / focal + radius ||
        Math.abs(v.y) > far * (height * .51) / focal + radius
      ) return null;
      return v.z;
    }
    return { focal, projectPoint, clipped, visibleDepth };
  }

  function projectedDrawing(ctx, lens) {
    function trace(points, closed) {
      const p = lens.clipped(points, closed);
      if (p.length < (closed ? 3 : 2)) return false;
      ctx.beginPath();
      ctx.moveTo(p[0].x, p[0].y);
      for (let i = 1; i < p.length; i++) ctx.lineTo(p[i].x, p[i].y);
      if (closed) ctx.closePath();
      return true;
    }
    function face(points, color) {
      if (!trace(points, true)) return;
      ctx.fillStyle = color;
      ctx.fill();
    }
    function line(a, b, color, weight = 1) {
      if (!trace([a, b], false)) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.stroke();
    }
    function glow(x, y, r, center, edge = 'rgba(0,0,0,0)') {
      if (r <= 0 || !Number.isFinite(r)) return;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, center);
      g.addColorStop(1, edge);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    return { face, line, glow };
  }

  function screenTexture(kind) {
    if (textures.has(kind)) return textures.get(kind);
    const img = document.createElement('canvas');
    const w = 1024, h = 440;
    img.width = w;
    img.height = h;
    const c = img.getContext('2d');
    const cinema = kind === 'cinema';
    const sky = c.createLinearGradient(0, 0, 0, h);
    (cinema ? ['#122b3e', '#597d8d', '#fce0ac'] : ['#16144c', '#6543bd', '#f39bd5'])
      .forEach((v, i) => sky.addColorStop(i / 2, v));
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const sunX = cinema ? w * .69 : w * .52, sunY = cinema ? h * .44 : h * .48;
    const halo = c.createRadialGradient(sunX, sunY, 5, sunX, sunY, h * .81);
    halo.addColorStop(0, cinema ? '#ffe9b5b5' : '#e2a8ffae');
    halo.addColorStop(1, '#aa77ee00');
    c.fillStyle = halo;
    c.fillRect(0, 0, w, h);
    c.fillStyle = cinema ? '#ffe6ad' : '#f1cbff';
    c.beginPath();
    c.arc(sunX, sunY, h * (cinema ? .115 : .145), 0, tau);
    c.fill();
    const ridges = cinema
      ? ['#75909b', '#526f80', '#314e64', '#172d42']
      : ['#7f60ad', '#573978', '#332753', '#171c36'];
    for (let i = 0; i < ridges.length; i++) {
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w + 8; x += 4) {
        const t = x / w, shift = i * 1.77;
        const jagged = Math.abs(Math.sin(t * 21 + shift)) * 0.047 +
          Math.sin(t * 49 + 2 * shift) * 0.012 + Math.cos(t * 87 + shift) * 0.006;
        const y = h *
          (.47 + i * .095 + .095 * Math.sin(t * 6.4 + shift) + .051 * Math.cos(t * 13.8 + shift) -
            jagged);
        c.lineTo(x, y);
      }
      c.lineTo(w, h);
      c.closePath();
      c.fillStyle = ridges[i];
      c.fill();
    }
    if (!cinema) {
      c.lineWidth = 1;
      for (let i = 0; i < 28; i++) {
        c.beginPath();
        for (let x = 0; x <= w; x += 4) {
          const t = x / w;
          const y = h *
            (.57 + i * .022 + .08 * Math.sin(t * 9 + i * .08) + .035 * Math.sin(t * 25 - i * .11));
          if (!x) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.strokeStyle = 'rgba(192,139,255,' + (.34 - i * .007) + ')';
        c.stroke();
      }
      for (let i = 0; i < 80; i++) {
        const x = (i * 673 + 57) % w, y = (i * i * 31 + 17) % Math.floor(h * .38);
        c.fillStyle = i % 4 ? '#dcd0ff63' : '#f5d9ffa0';
        c.fillRect(x, y, 1.3, 1.3);
      }
    }
    textures.set(kind, img);
    return img;
  }

  // Map a texture to vertical slices of the screen; narrow slices retain oblique perspectives.
  function display(ctx, lens, img, left, right, y, bottom, top) {
    const n = 36, sw = img.width / n;
    for (let i = 0; i < n; i++) {
      const x0 = mix(left, right, i / n), x1 = mix(left, right, (i + 1) / n);
      const a = lens.projectPoint(point(x0, y, top)), b = lens.projectPoint(point(x1, y, top));
      const d = lens.projectPoint(point(x0, y, bottom));
      if (!a || !b || !d) continue;
      ctx.save();
      ctx.transform(
        (b.x - a.x) / sw,
        (b.y - a.y) / sw,
        (d.x - a.x) / img.height,
        (d.y - a.y) / img.height,
        a.x,
        a.y,
      );
      // Cover one display pixel of overlap to keep tilted strips free from dark seams.
      const overlap = Math.min(sw / 4, sw / Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)));
      ctx.drawImage(
        img,
        i * sw,
        0,
        sw,
        img.height,
        0,
        0,
        i === n - 1 ? sw : sw + overlap,
        img.height,
      );
      ctx.restore();
    }
  }

  function drawRoom(model, paint) {
    const { line, face } = paint;
    const { width, depth, stage } = model;
    const left = -0.3, right = width + 0.3;
    const front = -Math.max(1.5, depth * 0.06), back = depth + 0.5;
    const highestRow = model.rows.reduce((max, row) => Math.max(max, row.elevation), 0);
    const screen = screenGeometry(stage, model.kind === 'cinema');
    const ceiling = Math.max(
      7,
      highestRow + 3.2,
      screen.top + 1,
      stage.height + stage.width * 0.57 + 1,
    );
    const horizontal = (z) => [
      point(left, front, z),
      point(right, front, z),
      point(right, back, z),
      point(left, back, z),
    ];
    const endWall = (y) => [
      point(left, y, 0),
      point(right, y, 0),
      point(right, y, ceiling),
      point(left, y, ceiling),
    ];
    face(horizontal(0), '#10101b');
    face(horizontal(ceiling), '#12111d');
    face(endWall(front), '#151222');
    face(endWall(back), '#191627');
    const pitchX = Math.max(3.2, width / 30), pitchY = Math.max(2.8, depth / 40);
    for (const side of [left, right]) {
      face([
        point(side, front, 0),
        point(side, back, 0),
        point(side, back, ceiling),
        point(side, front, ceiling),
      ], '#141221');
      line(point(side, front, 0.16), point(side, back, 0.16), '#2c2636', 1.5);
      for (let y = front + 1; y < back; y += pitchY) {
        line(point(side, y, 0), point(side, y, ceiling), '#272232', 1.2);
        line(point(side, y, ceiling * .48), point(side, y, ceiling * .66), '#70506c', 1.3);
      }
    }
    for (let y = front; y < back; y += pitchY * 1.35) {
      line(point(left, y, ceiling), point(right, y, ceiling), '#28213a', 1);
      line(point(left, y + .14, ceiling - .12), point(right, y + .14, ceiling - .12), '#1a1725', 2);
      line(point(left, y, 0), point(right, y, 0), '#20202b', 0.8);
    }
    for (let x = left + 1.3; x < right; x += pitchX) {
      line(point(x, front, ceiling), point(x, back, ceiling), '#252030', 1);
      line(point(x, back, .15), point(x, back, ceiling), '#332b3e', 1.2);
    }
  }

  function musician(lens, ctx, x, y, z, height, variant) {
    const foot = lens.projectPoint(point(x, y, z)),
      head = lens.projectPoint(point(x, y, z + height));
    if (!foot || !head) return;
    const h = Math.abs(foot.y - head.y);
    if (h < 3 || h > ctx.canvas.clientHeight * .9) return;
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.scale(h, h);
    const color = '#121120';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, .085, .064, .082, -.12, 0, tau);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const chain = (width, coords) => {
      ctx.lineWidth = width;
      ctx.beginPath();
      coords.forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b));
      ctx.stroke();
    };
    chain(.15, [[0, .23], [-.016, .53]]);
    chain(.07, [[-.025, .55], [-.080, .79], [-.12, .98]]);
    chain(.069, [[.018, .55], [.067, .78], [.10, .98]]);
    chain(.054, [[.044, .23], [.10, .39], [variant ? .23 : .035, variant ? .27 : .16]]);
    chain(.059, [[-.035, .24], [-.17, .43], [-.065, .51]]);
    if (variant) {
      ctx.fillStyle = '#242438';
      ctx.beginPath();
      ctx.ellipse(.03, .46, .106, .145, .63, 0, tau);
      ctx.fill();
      ctx.strokeStyle = '#30213e';
      chain(.025, [[.06, .43], [.34, .26]]);
    }
    ctx.restore();
  }

  function drawStage(model, paint, lens, ctx) {
    const s = model.stage, cinema = model.kind === 'cinema', { face, line, glow } = paint;
    const width = s.width, front = s.y + s.depth / 2, back = s.y - s.depth / 2;
    const left = s.x - width / 2, right = s.x + width / 2, z = s.height;
    const deckPoint = (x, y) => point(x, y, z);
    const { bottom: screenBase, top: screenTop, y: displayY, height } = screenGeometry(s, cinema);
    const margin = width * (cinema ? .035 : .16);
    const roof = Math.max(screenTop + .35, z + height * 1.31);
    function panel(l, r, yy, lo, hi, color) {
      face([point(l, yy, lo), point(r, yy, lo), point(r, yy, hi), point(l, yy, hi)], color);
    }
    panel(left - width * .03, right + width * .03, back - .08, z, roof, '#101020');
    face([
      deckPoint(left, back),
      deckPoint(right, back),
      deckPoint(right, front),
      deckPoint(left, front),
    ], cinema ? '#28232c' : '#353049');
    panel(left, right, front, .015, z, cinema ? '#19151c' : '#171424');
    line(deckPoint(left, front), deckPoint(right, front), cinema ? '#595461' : '#9272bb', 1.3);
    const halo = lens.projectPoint(point(s.x, back, z + height * .72));
    if (halo) {
      glow(
        halo.x,
        halo.y,
        clamp(lens.focal * width * .85 / halo.depth, 12, ctx.canvas.clientWidth),
        cinema ? '#aabcc226' : '#a35bff36',
      );
    }

    panel(
      left + margin - .12,
      right - margin + .12,
      displayY - .05,
      screenBase - .12,
      screenTop + .12,
      '#080914',
    );
    display(
      ctx,
      lens,
      screenTexture(cinema ? 'cinema' : 'concert'),
      left + margin,
      right - margin,
      displayY,
      screenBase,
      screenTop,
    );
    if (cinema) return;

    for (const side of [-1, 1]) {
      const mid = s.x + side * width * .405;
      for (let j = 0; j < 3; j++) {
        const blade = mid + (j - 1) * width * .029;
        panel(
          blade - width * .006,
          blade + width * .006,
          displayY + .075,
          z + .35,
          screenTop - 0.1 - j * .07,
          ['#6854b3', '#ae72c5', '#6859a5'][j],
        );
      }
    }
    // A front truss and a back truss frame the raised stage.
    const rigY = mix(back, front, .72), rigWidth = width * 1.04;
    const lo = s.x - rigWidth / 2, hi = s.x + rigWidth / 2, chord = clamp(width * .018, .14, .40);
    for (const x of [lo, hi]) {
      for (const offset of [-chord / 2, chord / 2]) {
        line(point(x + offset, rigY, z), point(x + offset, rigY, roof), '#585264', 1.35);
      }
      for (let j = 0; j < 11; j++) {
        line(
          point(x - chord / 2, rigY, mix(z, roof, j / 11)),
          point(x + chord / 2, rigY, mix(z, roof, (j + 1) / 11)),
          '#48424e',
          .9,
        );
      }
    }
    for (const yy of [rigY, back + .12]) {
      line(point(lo, yy, roof), point(hi, yy, roof), '#51465d', 1.6);
      line(point(lo, yy, roof - chord), point(hi, yy, roof - chord), '#362c49', 1.5);
      for (let i = 0; i < 20; i++) {
        line(
          point(mix(lo, hi, i / 20), yy, roof),
          point(mix(lo, hi, (i + 1) / 20), yy, roof - chord),
          '#4d4056',
          .8,
        );
      }
    }

    // Tapered translucent cones soften into the haze instead of obscuring the architecture.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const lamps = [];
    for (let i = 0; i < 10; i++) {
      const t = (i + .55) / 10;
      const x = mix(lo, hi, t), yy = i % 2 ? rigY : back + .3;
      const targetX = x + Math.sin(i * 1.91 + .8) * width * .30;
      const targetY = front + s.depth * (.25 + (i % 3) * .52);
      const emitter = point(x, yy, roof - chord - .10);
      const p = lens.projectPoint(emitter);
      if (!p) continue;
      const color = i % 3 === 0 ? '101,146,255' : i % 3 === 1 ? '192,132,255' : '235,144,234';
      for (let layer = 0; layer < 5; layer++) {
        const spread = width * (.125 - layer * .018);
        face([
          emitter,
          point(targetX - spread, targetY, .06),
          point(targetX + spread, targetY, .06),
        ], 'rgba(' + color + ',' + (.023 + layer * .003) + ')');
      }
      lamps.push({ p, color });
    }
    for (const { p, color } of lamps) {
      const size = clamp(.24 * lens.focal / p.depth, 1.5, 18);
      glow(p.x, p.y, size * 5.4, 'rgba(' + color + ',.68)');
      glow(p.x, p.y, size * 1.6, 'rgba(250,237,255,.97)');
      ctx.fillStyle = '#fbf1fc';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, size * .48, size * .28, 0, 0, tau);
      ctx.fill();
    }
    ctx.restore();
    for (const side of [-1, 1]) {
      const x = s.x + side * width * .475, sw = clamp(width * .039, .24, .8);
      for (let i = 0; i < 6; i++) {
        const top = roof - chord - .24 - i * height * .079, yy = rigY + .08 + i * .02;
        panel(x - sw / 2, x + sw / 2, yy, top - height * .069, top, '#11101b');
        line(point(x - sw / 2, yy, top), point(x + sw / 2, yy, top), '#53445c', .85);
      }
    }
    const drumY = mix(back, front, .36), drumX = s.x - width * .09;
    for (
      const [relX, relZ, radius] of [[0, .5, .49], [-.46, .92, .21], [.32, .93, .24], [
        -.55,
        1.24,
        .23,
      ], [.52, 1.29, .26]]
    ) {
      const p = lens.projectPoint(point(drumX + relX, drumY, z + relZ));
      if (!p) continue;
      const r = radius * lens.focal / p.depth;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, relZ > 1 ? r * .16 : r, 0, 0, tau);
      ctx.fillStyle = relZ > 1 ? '#856882' : '#272132';
      ctx.fill();
      ctx.strokeStyle = '#897280';
      ctx.lineWidth = .8;
      ctx.stroke();
    }
    for (const [i, t] of [.24, .53, .74].entries()) {
      musician(
        lens,
        ctx,
        mix(left, right, t),
        mix(back, front, .74 + (i === 1 ? .10 : 0)),
        z,
        1.67 + (i % 2) * .08,
        i !== 1,
      );
    }
    for (let i = 0; i < 12; i++) {
      const lamp = lens.projectPoint(point(mix(left, right, (i + .5) / 12), front - .09, z + .045));
      if (lamp) glow(lamp.x, lamp.y, clamp(lens.focal * .10 / lamp.depth, 1.2, 6), '#e3acffd0');
    }
  }

  const backProfile = [
    [-.215, .34],
    [.215, .34],
    [.235, .75],
    [.222, .845],
    [.178, .89],
    [.09, .91],
    [-.09, .91],
    [-.178, .89],
    [-.222, .845],
    [-.235, .75],
  ];

  function drawChair(chair, camera, cinema, lens, paint) {
    const { x, y, z, axes, depth } = chair;
    const { ux, uy, nx, ny } = axes;
    // Side is measured along the row. Positive back points away from the stage.
    const vertex = (side, back, up) =>
      point(x + side * ux + back * nx, y + side * uy + back * ny, z + up);
    const rear = (camera.x - x) * nx + (camera.y - y) * ny >= .18;
    const material = cinema ? '#462d41' : '#332838';
    const onBack = (side, up) => vertex(side, .13 + .11 * up + (rear ? .035 : -.035), up);
    const silhouette = backProfile.map(([side, up]) => onBack(side, up));
    if (.46 * lens.focal / Math.max(near, depth) < 8) {
      paint.face(silhouette, material);
      return;
    }
    const cushion = [
      vertex(-.215, -.24, .425),
      vertex(.215, -.24, .425),
      vertex(.215, .155, .45),
      vertex(-.215, .155, .45),
    ];
    // The cushion is in front of the backrest when seen from the stage.
    const drawCushion = () => paint.face(cushion, cinema ? '#614154' : '#49364c');
    paint.face([
      vertex(-.065, .03, .02),
      vertex(.065, .03, .02),
      vertex(.065, .03, .43),
      vertex(-.065, .03, .43),
    ], '#26242b');
    if (rear) drawCushion();
    paint.face(silhouette, material);
    const edge = (camera.x - x) * ux + (camera.y - y) * uy >= 0 ? 1 : -1;
    const outer = (side, up) => vertex(side, .13 + .11 * up + (rear ? -.035 : .035), up);
    paint.face([
      onBack(edge * .215, .34),
      onBack(edge * .235, .75),
      onBack(edge * .222, .845),
      outer(edge * .222, .845),
      outer(edge * .235, .75),
      outer(edge * .215, .34),
    ], cinema ? '#322433' : '#28202c');
    paint.face([
      onBack(-.222, .845),
      onBack(-.178, .89),
      onBack(-.09, .91),
      onBack(.09, .91),
      onBack(.178, .89),
      onBack(.222, .845),
      outer(.222, .845),
      outer(.178, .89),
      outer(.09, .91),
      outer(-.09, .91),
      outer(-.178, .89),
      outer(-.222, .845),
    ], cinema ? '#7a5768' : '#624a66');
    if (!rear) drawCushion();
  }

  function drawPerson(ctx, lens, person) {
    const { head, foot, headHeight, depth } = person;
    const dx = foot.x - head.x, dy = foot.y - head.y;
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(-Math.atan2(dx, dy));
    ctx.scale(lens.focal / depth, Math.hypot(dx, dy) / headHeight);
    ctx.beginPath();
    ctx.ellipse(0, 0, .088, .112, .02, 0, tau);
    ctx.fillStyle = '#11111b';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-.055, .084);
    ctx.quadraticCurveTo(-.23, .12, -.23, .25);
    ctx.lineTo(-.19, .76);
    ctx.lineTo(-.145, headHeight);
    ctx.lineTo(-.045, headHeight);
    ctx.lineTo(0, .88);
    ctx.lineTo(.055, headHeight);
    ctx.lineTo(.15, headHeight);
    ctx.lineTo(.19, .75);
    ctx.lineTo(.225, .25);
    ctx.quadraticCurveTo(.23, .13, .052, .086);
    ctx.fill();
    ctx.strokeStyle = '#5e496c';
    ctx.lineWidth = .009;
    ctx.beginPath();
    ctx.ellipse(0, 0, .089, .111, -.1, 3.54, 5.52);
    ctx.stroke();
    ctx.restore();
  }

  function occupants(model, camera, lens, paint, ctx) {
    const entries = [];
    for (const row of model.rows) {
      const dx = row.b.x - row.a.x, dy = row.b.y - row.a.y;
      const length = Math.hypot(dx, dy);
      const ux = length ? dx / length : 1, uy = length ? dy / length : 0;
      const away = (row.a.x - model.stage.x) * (-uy) + (row.a.y - model.stage.y) * ux;
      const sign = away < 0 ? -1 : 1;
      const axes = { ux, uy, nx: -uy * sign, ny: ux * sign };
      for (let index = 0; index < row.count; index++) {
        const t = row.count === 1 ? .5 : index / (row.count - 1);
        const x = mix(row.a.x, row.b.x, t), y = mix(row.a.y, row.b.y, t);
        if (
          Math.abs(x - camera.x) < .04 && Math.abs(y - camera.y) < .04 &&
          Math.abs(row.elevation + 1.18 - camera.z) < .1
        ) continue;
        const depth = lens.visibleDepth(point(x, y, row.elevation + .46), .62);
        if (depth !== null) entries.push({ x, y, z: row.elevation, axes, depth });
      }
    }
    // Silhouettes illustrate scale only; omit spectators close to the camera in the standing area.
    if (model.kind !== 'cinema' && model.pit) {
      const p = model.pit;
      const maxPeople = Math.min(105, Math.floor(p.width * p.depth / 1.35));
      for (let i = 1; i <= maxPeople; i++) {
        const x = p.x + (((i * .61803398875) % 1) - .5) * p.width;
        const y = p.y + (((i * .7548776662) % 1) - .5) * p.depth;
        const height = 1.42 + .20 * ((i * .41421356) % 1);
        if (
          lens.visibleDepth(point(x, y, height / 2), height / 2 + .24) === null ||
          Math.hypot(x - camera.x, y - camera.y) < 2.65
        ) continue;
        const head = lens.projectPoint(point(x, y, height)),
          foot = lens.projectPoint(point(x, y, 0));
        if (head && foot) entries.push({ head, foot, headHeight: height, depth: head.depth });
      }
    }
    entries.sort((a, b) => b.depth - a.depth);
    for (const item of entries) {
      if (item.head) drawPerson(ctx, lens, item);
      else drawChair(item, camera, model.kind === 'cinema', lens, paint);
    }
  }

  function render(canvas, model, camera) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = clamp(window.devicePixelRatio || 1, 1, 2);
    const sizeX = Math.round(width * ratio), sizeY = Math.round(height * ratio);
    if (canvas.width !== sizeX) canvas.width = sizeX;
    if (canvas.height !== sizeY) canvas.height = sizeY;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#090911');
    bg.addColorStop(.55, '#1b152d');
    bg.addColorStop(1, '#0e0e17');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    const lens = makeLens(camera, width, height), paint = projectedDrawing(ctx, lens);
    drawRoom(model, paint);
    drawStage(model, paint, lens, ctx);
    occupants(model, camera, lens, paint, ctx);
    const vignette = ctx.createRadialGradient(
      width * .5,
      height * .46,
      width * .19,
      width * .5,
      height * .5,
      Math.hypot(width * .55, height * .5),
    );
    vignette.addColorStop(0, '#00000000');
    vignette.addColorStop(.69, '#08081214');
    vignette.addColorStop(1, '#05050e83');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  function drawVenueView(canvas, model, seat, options = {}) {
    if (!seat || !model?.stage) return;
    const destination = cameraFor(model, seat, options.look), previous = states.get(canvas);
    if (previous?.frame) cancelAnimationFrame(previous.frame);
    const state = { camera: destination, frame: null };
    states.set(canvas, state);
    if (
      !options.animate || !previous ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      render(canvas, model, destination);
      return;
    }
    const start = performance.now(), from = previous.camera;
    const yawDelta = Math.atan2(
      Math.sin(destination.yaw - from.yaw),
      Math.cos(destination.yaw - from.yaw),
    );
    function next(now) {
      const t = clamp((now - start) / 430, 0, 1), e = t * t * (3 - 2 * t);
      const cam = {};
      for (const key of ['x', 'y', 'z', 'pitch']) cam[key] = mix(from[key], destination[key], e);
      cam.yaw = from.yaw + yawDelta * e;
      state.camera = cam;
      render(canvas, model, cam);
      state.frame = t < 1 ? requestAnimationFrame(next) : null;
    }
    state.camera = from;
    state.frame = requestAnimationFrame(next);
  }
  window.drawVenueView = drawVenueView;
})();
