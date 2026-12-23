import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { circle, combine, type NewTaipei } from "../src/twin.ts";
import {
  prepare,
  district,
  distance,
  project,
  type Data,
  kinds,
} from "../src/model.ts";

const taipei: Data = JSON.parse(readFileSync("public/taipei.json", "utf8"));
const nt: NewTaipei = JSON.parse(readFileSync("public/newtaipei.json", "utf8"));
const merged = combine(taipei, nt);
const index = prepare(merged);
test("41 districts, municipal islands, duplicate exits and coverage gaps", () => {
  assert.equal(Object.keys(merged.areas).length, 41);
  for (const [lng, lat, area] of [
    [121.46, 25.014, "板橋區"],
    [121.514, 25.007, "永和區"],
    [121.535843, 25.0333, "大安區"],
    [121.74, 25.13, undefined],
  ] as const) {
    assert.equal(district(merged, project([lng, lat])), area);
  }
  assert.throws(() => combine(taipei, { ...nt, areas: {} }));
  const nt2 = structuredClone(nt);
  nt2.places.metro[0] = taipei.places.metro[1];
  const data = combine(taipei, nt2);
  assert.equal(
    data.places.metro.filter(([n]) => n === taipei.places.metro[1][0]).length,
    1,
  );
  for (const area of ["板橋區", "永和區"]) {
    const place = index.points.find(
      (p) => p.kind === "bike" && district(merged, p.xy) === area,
    )!;
    const r = index.inspect(place);
    assert.equal(r.isNew, true);
    assert.deepEqual(r.values, [null, 100, null, null]);
  }
});
test("three radii vs complete scan including municipal borders", () => {
  const bank = index.points.filter(
    (p) => p.kind === "bike" && index.inspect(p).edge < 500,
  );
  assert.ok(
    bank.some((p) => index.inspect(p).isNew) &&
      bank.some((p) => !index.inspect(p).isNew),
  );
  const timings = [];
  for (const p of [
    ...bank.slice(0, 4),
    ...bank.slice(-4),
    ...Array.from(
      { length: 100 },
      (_, i) => index.points[(i * 133) % index.points.length],
    ),
  ]) {
    const start = performance.now();
    const result = index.inspect(p);
    const radii = [300, 500, 1000];
    const counts = radii.map((r) => circle(index, p, r));
    timings.push(performance.now() - start);
    for (const [i, k] of kinds.entries()) {
      const ds = index.points
        .filter((q) => q.kind === k)
        .map((q) => distance(q.xy, p.xy));
      const min = Math.min(...ds);
      assert.equal(
        result.stations[i].d,
        min <= result.stations[i].max ? min : Infinity,
      );
      radii.forEach((r, j) =>
        assert.equal(counts[j].counts[i], ds.filter((x) => x <= r).length),
      );
    }
    radii.forEach((r, j) => {
      let n = 0,
        lo = 0,
        hi = 0;
      for (const [x, y, num] of merged.food) {
        const dx = Math.abs(x - p.xy[0]),
          dy = Math.abs(y - p.xy[1]);
        if (dx ** 2 + dy ** 2 <= r ** 2) n += num;
        if ((dx + 25) ** 2 + (dy + 25) ** 2 <= r ** 2) lo += num;
        if (Math.max(dx - 25, 0) ** 2 + Math.max(dy - 25, 0) ** 2 <= r ** 2)
          hi += num;
      }
      assert.deepEqual(
        [counts[j].estimate, counts[j].low, counts[j].high],
        [n, lo, hi],
      );
    });
  }
  console.log(
    "雙北查詢 P95 ms",
    timings.sort((a, b) => a - b)[Math.ceil(0.95 * timings.length) - 1],
  );
});
