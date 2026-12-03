const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeCanvas() {
  const transforms = [];
  const canvas = { width: 800, height: 390, clientWidth: 800, clientHeight: 390 };
  const gradient = () => ({ addColorStop() {} });
  const commands = {
    canvas,
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    transform(...matrix) {
      transforms.push(matrix);
    },
  };
  const drawing = new Proxy(commands, { get: (target, key) => target[key] ?? (() => {}) });
  canvas.getContext = () => drawing;
  return { canvas, transforms };
}

const browser = { window: {}, document: { createElement: () => makeCanvas().canvas } };
const source = fs.readFileSync(path.join(__dirname, '../dist/perspective.js'), 'utf8');
vm.runInNewContext(source, browser);

const stage = { x: 10, y: 3, width: 9, depth: 4, height: 1.15 };
function screenFrom(seat, overrides = {}) {
  const model = { width: 25, depth: 24, rows: [], kind: 'concert', stage, ...overrides };
  const { canvas, transforms } = makeCanvas();
  browser.window.drawVenueView(canvas, model, { elevation: 0, ...seat });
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
