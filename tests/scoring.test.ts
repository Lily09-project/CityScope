import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  compare,
  priceScore,
  presets,
  prepare,
  distance,
  project,
  unproject,
  district,
} from "../src/model.ts";
import type { XY, Data } from "../src/model.ts";
const data: Data = JSON.parse(readFileSync("public/taipei.json", "utf8"));
const { points, inspect } = prepare(data);
test("known scoring example and sensitivity", () => {
  const rows = [
    [50, 80, 80, 25, 50],
    [50, 40, 80, 85, 50],
  ];
  for (const [weights, expected] of [
    [presets.均衡, [57, 57]],
    [presets.通勤, [65.5, 53.5]],
    [presets.綠地, [44.75, 65.75]],
    [
      [30, 25, 10, 25, 10],
      [54.25, 59.25],
    ],
  ]) {
    const { totals, contributions } = compare(rows, weights);
    totals.forEach((x, i) => assert.ok(Math.abs(x! - expected[i]) < 1e-6));
    assert.equal(
      contributions[0].reduce((n, x) => n + x),
      totals[0],
    );
  }
});
test("price and coverage cutoffs", () => {
  assert.equal(priceScore(-1, 1), null);
  assert.equal(priceScore(0, 0), null);
  assert.ok(Math.abs(priceScore(20000, 20000)! - 50) < 1e-6);
  const rows = [
    [0, 50, null],
    [100, 50, 60],
  ];
  assert.equal(compare(rows, [0, 0, 0]).valid, false);
  assert.equal(compare(rows, [40, 39, 21]).valid, false);
  assert.deepEqual(compare(rows, [40, 40, 20]).totals, [25, 75]);
});
test("published layer coverage and 100 deterministic indexed queries vs full scan", () => {
  assert.equal(Object.keys(data.areas).length, 12);
  assert.equal(Object.keys(data.housing.byArea).length, 12);
  assert.equal(district(data, project([121.535843, 25.0333])), "大安區");
  const timings = [];
  for (let i = 0; i < 100; i++) {
    const p = points[(i * 23) % points.length];
    const xy: XY = [p.xy[0] + 135, p.xy[1] - 71];
    const start = performance.now();
    const result = inspect({ ...p, xy });
    timings.push(performance.now() - start);
    assert.ok(distance(project(unproject(xy)), xy) < 0.01);
    let n = 0;
    for (const [x, y, count] of data.food)
      if (distance(xy, [x, y]) <= 500) n += count;
    assert.equal(n, result.estimate);
    assert(result.low <= n && n <= result.high);
    for (const [j, kind] of ["metro", "bike", "parks"].entries()) {
      const closest = Math.min(
        ...points.filter((q) => q.kind === kind).map((q) => distance(q.xy, xy)),
      );
      const s = result.stations[j];
      assert.equal(s.d, closest <= s.max ? closest : Infinity);
    }
  }
  console.log("查詢 P95 (ms)", timings.sort((a, b) => a - b)[94]);
});
test("500 metre inclusion and missing edge coverage", () => {
  const p = points.find((p) => p.name === "大安森林公園")!;
  const [x, y] = p.xy;
  const { inspect } = prepare({
    ...data,
    food: [
      [x + 499.9, y, 1],
      [x + 500, y, 1],
      [x + 500.1, y, 1],
    ],
  });
  assert.equal(inspect(p).estimate, 2);
  assert.equal(inspect({ ...p, xy: data.city[0][0] }).values[3], null);
});
