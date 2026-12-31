import test from "node:test";
import assert from "node:assert/strict";
import { budget, judge, csv, restore } from "../src/board.ts";
test("same home across two plans, explicit zeros only", () => {
  const note = { rent: "12000", fare: "1000" };
  assert.deepEqual(budget(note, ["35000", "500", "8000", "0"]), {
    total: 21500,
    left: 13500,
  });
  assert.equal(budget(note, ["20000", "500", "8000", "0"])?.left, -1500);
  assert.equal(budget(note, ["35000", "500", "", "0"]), null);
});
test("combined constraints retain unknowns", () => {
  assert.equal(
    judge({ rent: "10000", trip: "25" }, 500, ["10000", "25", "500"]).reasons
      .length,
    3,
  );
  assert.equal(
    judge({ rent: "10001" }, null, ["10000", "25", "500"]).issues.length,
    3,
  );
});
test("restore rejects unknown ids, duplicates and invalid notes", () => {
  const load = (note: unknown, id = "a", count = 1) =>
    restore(
      JSON.stringify({ version: 1, homes: Array(count).fill({ id, note }) }),
      new Set(["a"]),
    );
  assert.equal(load({ light: "5" }).a.light, "5");
  for (const invalid of [
    { quiet: "6" },
    { visit: "bad" },
    { other: "private" },
    { memo: 3 },
  ])
    assert.throws(() => load(invalid));
  assert.throws(() => load({}, "custom"));
  assert.throws(() => load({}, "a", 2));
  assert(csv([["=1", 'a"b']]).includes('"\'=1","a""b"'));
});
import { edgeDistance, type XY } from "../src/model.ts";
test("indexed border distance matches all segments across block boundaries", () => {
  const rings: XY[][] = [
    [],
    [
      [0, 0],
      [0, 0],
    ],
    Array.from({ length: 517 }, (_, i) => [i * 20, Math.sin(i / 18) * 100]),
  ];
  for (let k = 0; k < 1000; k++) {
    const p: XY = [k * 11, 300 * Math.cos(k)];
    let best = Infinity;
    for (const ring of rings)
      for (let i = 1; i < ring.length; i++) {
        const [a, b] = ring[i - 1],
          dx = ring[i][0] - a,
          dy = ring[i][1] - b;
        const t = Math.min(
          1,
          Math.max(
            0,
            ((p[0] - a) * dx + (p[1] - b) * dy) / (dx * dx + dy * dy || 1),
          ),
        );
        best = Math.min(best, Math.hypot(p[0] - a - t * dx, p[1] - b - t * dy));
      }
    assert.equal(edgeDistance(p, rings), best);
  }
});
