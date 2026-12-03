const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeCanvas() {
  const transforms = [];
  const roomFaces = [], chairBacks = [];
  const wallColors = new Set(['#10101b', '#12111d', '#151222', '#191627', '#141221']);
  let vertices = [];
  const canvas = { width: 800, height: 390, clientWidth: 800, clientHeight: 390 };
  const gradient = () => ({ addColorStop() {} });
  const commands = {
    canvas,
    beginPath() {
      vertices = [];
    },
    moveTo(x, y) {
      vertices.push([x, y]);
    },
    lineTo(x, y) {
      vertices.push([x, y]);
    },
    fill() {
      if (wallColors.has(this.fillStyle)) roomFaces.push(vertices);
      if (this.fillStyle === '#332838' || this.fillStyle === '#462d41') chairBacks.push(vertices);
    },
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    transform(...matrix) {
      transforms.push(matrix);
    },
  };
  const drawing = new Proxy(commands, { get: (target, key) => target[key] ?? (() => {}) });
  canvas.getContext = () => drawing;
  return { canvas, transforms, roomFaces, chairBacks };
}

const browser = { window: {}, document: { createElement: () => makeCanvas().canvas } };
const source = fs.readFileSync(path.join(__dirname, '../dist/perspective.js'), 'utf8');
vm.runInNewContext(source, browser);

const stage = { x: 10, y: 3, width: 9, depth: 4, height: 1.15 };
function screenFrom(seat, overrides = {}, look = {}, renderTarget = makeCanvas()) {
  const model = { width: 25, depth: 24, rows: [], kind: 'concert', stage, ...overrides };
  const { canvas, transforms } = renderTarget;
  transforms.length = 0;
  browser.window.drawVenueView(canvas, model, { elevation: 0, ...seat }, { look });
  assert.ok(transforms.length >= 2 && transforms.flat().every(Number.isFinite));
  const topLeft = transforms[0].slice(4);
  const last = transforms.at(-1);
  const stripWidth = 1024 / transforms.length;
  const topRight = [last[4] + stripWidth * last[0], last[5] + stripWidth * last[1]];
  const midY = topLeft[1] + transforms[0][3] * 440 / 2;
  return { span: topRight[0] - topLeft[0], tilt: topRight[1] - topLeft[1], topLeft, midY };
}

test('closer seats enlarge the stage without changing the lens', () => {
  const front = screenFrom({ x: 10, y: 8 });
  const back = screenFrom({ x: 10, y: 21 });
  assert.ok(front.span > back.span * 2);
});

test('the sides of a venue see opposite projected inclinations', () => {
  const left = screenFrom({ x: 2, y: 16 });
  const right = screenFrom({ x: 18, y: 16 });
  assert.ok(left.tilt * right.tilt < 0);
  assert.ok(Math.abs(left.span - right.span) < 1e-8);
});

test('translation preserves perspective and changed eye height changes it', () => {
  const seat = { x: 10, y: 13 };
  const original = screenFrom(seat);
  const shifted = screenFrom({ x: 14, y: 15 }, { stage: { ...stage, x: 14, y: 5 } });
  assert.ok(Math.abs(original.span - shifted.span) < 1e-8);
  assert.deepEqual(original.topLeft, shifted.topLeft);
  assert.notDeepEqual(original, screenFrom({ ...seat, standing: true }));
  assert.notDeepEqual(original, screenFrom({ ...seat, elevation: 1 }));
});

test('the cinema camera follows the height and back-plane position of the screen', () => {
  const seat = { x: stage.x, y: 17 };
  const expectedY = 390 * 0.51;
  for (const screenBottom of [0, 3.5, 7]) {
    const projected = screenFrom(seat, {
      kind: 'cinema',
      stage: { ...stage, depth: 8, screenBottom, screenHeight: 3.2 },
    });
    // The projected midpoint of the two edges differs slightly from the true perspective centre.
    assert.ok(Math.abs(projected.midY - expectedY) < 3);
  }
});

const toRadians = (degrees) => degrees * Math.PI / 180;
const nearPixel = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} vs ${b}`);

test('looking around rotates a fixed eye in concert seats, in a pit or in a cinema', () => {
  const centreX = 400, centreY = 390 * 0.51, focal = 390 * 1.48;
  for (const [kind, standing] of [['concert', false], ['concert', true], ['cinema', false]]) {
    // At this height the default camera is level, so we can recover a 3D ray from its pixel.
    const targetHeight = kind === 'cinema'
      ? stage.height + 0.26 + stage.width * 0.39 / 2
      : stage.height + stage.width * 0.21;
    const seat = {
      x: stage.x,
      y: 17,
      elevation: targetHeight - (standing ? 1.65 : 1.18),
      standing,
    };
    const target = makeCanvas();
    const draw = (look) => screenFrom(seat, { kind }, look, target);
    const centred = draw({});
    const [u, v] = centred.topLeft;
    const x = (u - centreX) / focal, y = (centreY - v) / focal;
    for (const [yaw, pitch] of [[.25, 0], [-.25, 0], [0, .2], [0, -.2], [.14, -.12]]) {
      const fx = x * Math.cos(yaw) - Math.sin(yaw);
      const depth = x * Math.sin(yaw) + Math.cos(yaw);
      const fy = y * Math.cos(pitch) - depth * Math.sin(pitch);
      const fz = depth * Math.cos(pitch) + y * Math.sin(pitch);
      const [observedX, observedY] = draw({ yaw, pitch }).topLeft;
      nearPixel(observedX, centreX + focal * fx / fz);
      nearPixel(observedY, centreY - focal * fy / fz);
    }
    const right = draw({ yaw: .25 }), up = draw({ pitch: .2 });
    assert.ok(right.topLeft[0] < u && up.topLeft[1] > v);
    assert.deepEqual(draw({ yaw: 0, pitch: 0 }), centred);
    assert.deepEqual(draw({ yaw: NaN, pitch: Infinity }), centred);
  }
});

test('head offsets stop at their angular limits', () => {
  const seat = { x: 10, y: 15, elevation: 1 };
  for (const sign of [-1, 1]) {
    const look = (yaw, pitch) =>
      screenFrom(seat, {}, { yaw: toRadians(yaw), pitch: toRadians(pitch) });
    assert.deepEqual(look(85 * sign, 0), look(110 * sign, 0));
    assert.deepEqual(look(0, 50 * sign), look(0, 95 * sign));
  }
  // With a high screen the base pitch is already steep. The total pitch reaches its own cap.
  const tall = { kind: 'cinema', stage: { ...stage, screenBottom: 25, screenHeight: 3 } };
  assert.deepEqual(
    screenFrom(seat, tall, { pitch: toRadians(40) }),
    screenFrom(seat, tall, { pitch: toRadians(50) }),
  );
});

function covers(polygon, x, y) {
  // A convex projected wall contains a point if it lies on the same side of each edge.
  const cross = polygon.map(([ax, ay], i) => {
    const [bx, by] = polygon[(i + 1) % polygon.length];
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  });
  return cross.every((v) => v >= -1e-5) || cross.every((v) => v <= 1e-5);
}

test('the room covers the viewport when the stage is out of frame', () => {
  for (const kind of ['concert', 'cinema']) {
    const model = { kind, stage, width: 25, depth: 24, rows: [] };
    for (const yaw of [-85, 85]) {
      for (const pitch of [-50, 50]) {
        const { canvas, roomFaces } = makeCanvas();
        const look = { yaw: toRadians(yaw), pitch: toRadians(pitch) };
        // At the left side in the back row, turning can also uncover the back wall.
        const seat = { x: 1.9, y: 23.6, elevation: 2.5 };
        browser.window.drawVenueView(canvas, model, seat, { look });
        for (const [x, y] of [[1, 1], [799, 1], [1, 389], [799, 389], [400, 195]]) {
          assert.ok(
            roomFaces.some((face) => covers(face, x, y)),
            `${kind} ${yaw}/${pitch} at ${x},${y}`,
          );
        }
      }
    }
  }
});

test('the backrest stays on its row plane when a spectator turns', () => {
  const seat = { x: 10, y: 17, elevation: 0 };
  const row = { a: { x: 10.4, y: 14.8 }, b: { x: 11.2, y: 15.4 }, count: 1, elevation: .1 };
  const model = { kind: 'concert', stage, width: 25, depth: 24, rows: [row] };
  // The row direction is (0.8, 0.6). Its backrest faces away from the stage along (-0.6, 0.8).
  const back = .13 + .11 * .34 + .035;
  const px = 10.8 + .8 * -.215 - .6 * back;
  const py = 15.1 + .6 * -.215 + .8 * back;
  const pz = .1 + .34;
  const base = Math.atan2(stage.height + stage.width * .21 - 1.18, seat.y - stage.y);
  for (const [yaw, pitch] of [[0, 0], [.5, -.35], [-.2, -.65]]) {
    const { canvas, chairBacks } = makeCanvas();
    browser.window.drawVenueView(canvas, model, seat, { look: { yaw, pitch } });
    assert.equal(chairBacks.length, 1);
    const dx = px - seat.x, dy = seat.y - py, dz = pz - 1.18;
    const cx = dx * Math.cos(yaw) - dy * Math.sin(yaw),
      forward = dx * Math.sin(yaw) + dy * Math.cos(yaw);
    const cv = dz * Math.cos(base + pitch) - forward * Math.sin(base + pitch);
    const depth = forward * Math.cos(base + pitch) + dz * Math.sin(base + pitch);
    nearPixel(chairBacks[0][0][0], 400 + 390 * 1.48 * cx / depth);
    nearPixel(chairBacks[0][0][1], 390 * .51 - 390 * 1.48 * cv / depth);
  }
});

test('looking down never paints the chair occupied by the camera', () => {
  const seat = { x: 10, y: 17, elevation: .2 };
  const row = { a: { x: 9, y: 17 }, b: { x: 11, y: 17 }, count: 1, elevation: .2 };
  for (const kind of ['concert', 'cinema']) {
    const { canvas, chairBacks } = makeCanvas();
    browser.window.drawVenueView(canvas, { kind, stage, width: 25, depth: 24, rows: [row] }, seat, {
      look: { yaw: 1, pitch: -.85 },
    });
    assert.equal(chairBacks.length, 0);
  }
});
