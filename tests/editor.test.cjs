const assert = require("node:assert/strict");
const test = require("node:test");
const { inside, boxFits, nextLabel, rescale, copyRows } = require("../dist/editor.js");

function venue() {
  return {
    width: 20,
    depth: 30,
    rows: [{ label: "A", a: { x: 2, y: 7 }, b: { x: 18, y: 7 }, count: 10, elevation: 1 }],
    stage: { x: 10, y: 3, width: 12, depth: 4, height: 1.4 },
    pit: { x: 10, y: 10, width: 8, depth: 4 },
  };
}

test("two-point calibration rescales all plan coordinates and preserves vertical dimensions", () => {
  const d = venue();
  rescale(d, 18 / Math.hypot(3, 4));
  assert.equal(d.width, 72);
  assert.equal(d.depth, 108);
  assert.equal(d.rows[0].a.x, 7.2);
  assert.equal(d.rows[0].elevation, 1);
  assert.equal(d.rows[0].count, 10);
  assert.equal(d.stage.height, 1.4);
  assert.equal(d.pit.width, 28.8);
  assert.throws(() => rescale(d, NaN));
});

test("copies rise and progress towards the back even when row endpoints are reversed", () => {
  const d = venue(), row = d.rows[0];
  const reversed = { ...row, a: row.b, b: row.a };
  const rows = copyRows(d, reversed, 2, 1.25, .2);
  assert.deepEqual(rows.map((r) => [r.label, r.a.y, r.elevation]), [["B", 8.25, 1.2], ["C", 9.5, 1.4]]);
  assert.equal(d.rows.length, 1);
  assert.throws(() => copyRows(d, row, 2, 16, .2));
  assert.throws(() => copyRows(d, { ...row, elevation: 99 }, 2, 1, 1), /100 m/);
  assert.equal(d.rows.length, 1);
});

test("boxes and endpoints must fit within the footprint and row names wrap after Z", () => {
  assert.ok(inside({ x: 0, y: 0 }, 10, 10));
  assert.ok(boxFits({ x: 1, y: 1, width: 2, depth: 2 }, 10, 10));
  assert.equal(boxFits({ x: 0, y: 1, width: 2, depth: 2 }, 10, 10), false);
  assert.equal(nextLabel(new Set("ABCDEFGHIJKLMNOPQRSTUVWXYZ")), "AA");
});
