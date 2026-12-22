import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import {
  compare,
  ranking,
  sensitivity,
  validateData,
  prepare,
  project,
  distance,
  type Data,
  district,
} from "../src/model.ts";
const data: Data = JSON.parse(readFileSync("public/taipei.json", "utf8"));
test("malformed snapshots stop before rendering", () => {
  validateData(data);
  for (const patch of [
    { sha256: {} },
    { model: "demo" },
    { food: [] },
    { checked: "bad" },
  ])
    assert.throws(() => validateData({ ...data, ...patch }));
});
test("rank gaps reconcile across all four places", () => {
  const rows = [
      [30, 70],
      [55, 45],
      [70, 32],
      [10, 60],
    ],
    weights = [50, 50];
  const c = compare(rows, weights);
  const ranks = ranking(c);
  assert.equal(ranks[0].i, 2);
  for (const { i, gap } of ranks) assert.equal(gap, 51 - c.totals[i]!);
  assert.deepEqual(
    compare(rows.slice(0, 2), weights).totals,
    c.totals.slice(0, 2),
  );
  assert.ok(sensitivity(rows, weights).length);
  assert.deepEqual(sensitivity(rows, weights), sensitivity(rows, weights));
  assert.equal(compare([], weights).valid, false);
});
test("projection origin and independent district sample", () => {
  assert.ok(distance(project([121, 0]), [250000, 0]) < 0.001);
  const { points, inspect } = prepare(data);
  for (const area of ["大安區", "中山區", "文山區"]) {
    const sample = points
      .filter((p) => district(data, p.xy) === area)
      .slice(0, 10);
    assert.equal(sample.length, 10);
    for (const p of sample) {
      const r = inspect(p);
      assert.equal(Math.min(...r.stations.map((s) => s.d)), 0);
      assert.ok(r.low <= r.estimate && r.estimate <= r.high);
    }
  }
});
