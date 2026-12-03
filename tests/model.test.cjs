const assert = require("node:assert/strict");
const test = require("node:test");
require("../dist/model.js");

const { demo, validate, at, initial, metrics } = globalThis.PalcoModel;

test("both demos survive a JSON round trip and select a real numbered seat", () => {
  for (const kind of ["concert", "cinema"]) {
    const venue = validate(JSON.parse(JSON.stringify(demo(kind))));
    const row = venue.rows.find((row) => row.label === "F");
    const count = venue.rows.reduce((total, row) => total + row.count, 0);
    assert.equal(count, kind === "concert" ? 160 : 126);
    assert.equal(Boolean(venue.pit), kind === "concert");
    assert.deepEqual(initial(venue), at(row, Math.ceil(row.count / 2)));
    assert.equal(at(row, 1).x, row.a.x);
    assert.equal(at(row, row.count).x, row.b.x);
  }
});

test("standing-only and single-seat venues have stable starting viewpoints", () => {
  const standing = demo("concert");
  standing.rows = [];
  assert.deepEqual(initial(validate(standing)), {
    x: standing.pit.x,
    y: standing.pit.y,
    elevation: 0,
    rowLabel: null,
    number: null,
    standing: true,
  });

  const row = { label: "A", a: { x: 2, y: 1 }, b: { x: 6, y: 5 }, count: 1, elevation: 2 };
  assert.deepEqual(at(row, 1), {
    x: 4,
    y: 3,
    elevation: 2,
    standing: false,
    rowLabel: "A",
    number: 1,
  });
});

test("distance uses horizontal metres from stage centre and lateral angle is symmetric", () => {
  const venue = demo("concert");
  const { x, y } = venue.stage;
  assert.deepEqual(metrics(venue, { x, y: y + 10 }), { distance: 10, angle: 0 });
  const left = metrics(venue, { x: x - 3, y: y + 4 });
  assert.equal(left.distance, 5);
  assert.ok(Math.abs(left.angle - 36.86989765) < 1e-7);
  assert.deepEqual(left, metrics(venue, { x: x + 3, y: y + 4 }));
});

test("malformed imported geometry and unexpected image sources fail validation", () => {
  const corruptions = [
    (venue) => {
      venue.kind = "festival";
    },
    (venue) => {
      venue.stage.x = 0;
    },
    (venue) => {
      venue.stage.height = -1;
    },
    (venue) => {
      venue.pit = { x: 0, y: 0, width: 3, depth: 3 };
    },
    (venue) => {
      venue.rows[0].b.y = "12";
    },
    (venue) => {
      venue.rows[0].count = 2.5;
    },
    (venue) => {
      venue.rows[0].b = venue.rows[0].a;
    },
    (venue) => {
      venue.rows[1].label = venue.rows[0].label;
    },
    (venue) => {
      venue.rows = [];
      venue.pit = null;
    },
    (venue) => {
      venue.planImage = "https://example.test/plan.png";
    },
    (venue) => {
      venue.planImage = "data:image/svg+xml;base64,PHN2Zz4=";
    },
    (venue) => {
      venue.rows = Array.from(
        { length: 11 },
        (_, i) => ({ ...venue.rows[0], label: String(i), count: 500 }),
      );
    },
  ];
  for (const corrupt of corruptions) {
    const venue = demo("concert");
    corrupt(venue);
    assert.throws(() => validate(JSON.parse(JSON.stringify(venue))), Error);
  }
});
