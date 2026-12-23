import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  type Data,
  type Place,
  type XY,
  prepare,
  district,
  kinds,
  validateData,
  unproject,
} from "../src/model.ts";
import { combine, circle, type NewTaipei } from "../src/twin.ts";
import { partition } from "../src/tiles.ts";
const tp: Data = JSON.parse(readFileSync("public/taipei.json", "utf8"));
const nt: NewTaipei = JSON.parse(readFileSync("public/newtaipei.json", "utf8"));
const { index, files } = await partition(tp);
const merged = combine(index, nt);
const file = (url: Parameters<typeof fetch>[0]) =>
  files.get(String(url).split("/").pop()!.replace(".json", ""))!;
const db = prepare(merged, async (url) => new Response(file(url)));
const radii = [300, 500, 1000];
function boundary([x, y]: XY, rings: XY[][]) {
  let min = Infinity;
  for (const ring of rings)
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = ring[i - 1],
        [u, v] = ring[i],
        dx = u - a,
        dy = v - b;
      const t = ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1);
      const d =
        t <= 0
          ? Math.hypot(x - a, y - b)
          : t >= 1
            ? Math.hypot(x - u, y - v)
            : Math.abs((x - a) * dy - (y - b) * dx) / Math.hypot(dx, dy);
      min = Math.min(min, d);
    }
  return min;
}
function check(p: Place) {
  const detail = db.inspect(p),
    circles = radii.map((r) => circle(db, p, r));
  const area = district(merged, p.xy);
  const edge = boundary(p.xy, tp.city),
    regional = boundary(p.xy, nt.unionCity);
  assert.equal(
    detail.foodStatus,
    !area || nt.areas[area] ? "unavailable" : edge < 504 ? "partial" : "ready",
  );
  for (const [i, k] of kinds.entries()) {
    const counts = [0, 0, 0];
    let id: string | undefined,
      d = Infinity;
    const max = [1500, 800, 1200][i];
    for (const q of db.points) {
      if (q.kind !== k) continue;
      const dist = Math.hypot(p.xy[0] - q.xy[0], p.xy[1] - q.xy[1]);
      if (dist <= max && (dist < d || (dist === d && q.id < id!))) {
        id = q.id;
        d = dist;
      }
      for (let j = 0; j < 3; j++) if (dist <= radii[j]) counts[j]++;
    }
    const s = detail.stations[i];
    assert.equal(s.nearest?.id, id);
    assert.equal(s.d, d);
    const limit = Math.min(max, d) + 4;
    assert.equal(
      s.partial,
      !area || (i === 1 ? regional < limit : !!nt.areas[area] || edge < limit),
    );
    assert.deepEqual(
      circles.map((c) => c.counts[i]),
      counts,
    );
  }
  const meals = radii.map(() => [0, 0, 0]);
  for (const [x, y, n] of tp.food) {
    const a = Math.abs(x - p.xy[0]),
      b = Math.abs(y - p.xy[1]);
    const distances = [
      (a + 25) ** 2 + (b + 25) ** 2,
      a * a + b * b,
      Math.max(a - 25, 0) ** 2 + Math.max(b - 25, 0) ** 2,
    ];
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 3; i++)
        if (distances[k] <= radii[i] ** 2) meals[i][k] += n;
  }
  assert.deepEqual(
    circles.map((c) => [c.low, c.estimate, c.high]),
    meals,
  );
  assert.equal(
    detail.values[3],
    detail.foodStatus === "ready" ? Math.min(100, meals[1][1] * 5) : null,
  );
}
const pin = (xy: XY): Place => ({
  id: "private",
  name: "pin",
  kind: "pin",
  xy,
  ll: unproject(xy),
});
test("seed 241111 • tiled queries against full scan • 100 + 1,000 points, districts and river", async () => {
  await db.tiles!.load(db.tiles!.all);
  let seed = 241111;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (const size of [100, 1000]) {
    for (let i = 0; i < size; i++) {
      const p = db.points[Math.floor(random() * db.points.length)];
      check(
        i % 2
          ? p
          : pin([
              p.xy[0] + random() * 500 - 250,
              p.xy[1] + random() * 500 - 250,
            ]),
      );
    }
    console.log(size, "full-scan matches", tp.revision, nt.revision);
  }
  for (const area of ["板橋區", "永和區"])
    check(db.points.find((p) => district(merged, p.xy) === area)!);
  for (const name of ["中正橋", "河濱"])
    check(db.points.find((p) => p.name.includes(name))!);
  check(pin(tp.areas["大安區"][0][0]));
  check(pin(tp.city[0][0]));
  check(pin([250000, 2700000]));
});
test("±0.1 m circles, lexical ties, repeated stations", () => {
  const center = pin([300000, 2777000]);
  for (const r of radii) {
    const local = prepare({
      ...tp,
      food: [-0.1, 0, 0.1].map((offset) => [300000 + r + offset, 2777000, 1]),
    });
    const centerQuery = local.meals(center.xy, r);
    assert.equal(centerQuery.estimate, 2);
  }
  const [name, x, y] = tp.places.bike[0];
  const duplicate = combine(tp, {
    ...nt,
    places: {
      ...nt.places,
      bike: [...nt.places.bike, [name, x, y], ["!", x, y]],
    },
    stats: {
      ...nt.stats,
      bike: [nt.places.bike.length + 2, 0, nt.places.bike.length + 2],
    },
  });
  const other = prepare(duplicate);
  const hits = other.points.filter(
    (p) =>
      p.kind === "bike" && p.ll[0] === x && p.ll[1] === y && p.name === name,
  );
  assert.equal(hits.length, 1);
  assert.equal(other.inspect(hits[0]).stations[1].nearest?.name, "!");
});
test("digest mismatch, timeout, concurrent duplicates, retry and cache", async () => {
  const bad = structuredClone(index);
  delete bad.foodManifest.tiles[Object.keys(bad.foodManifest.tiles)[0]];
  assert.throws(() => validateData(bad));
  await assert.rejects(partition({ ...tp, food: [...tp.food, tp.food[0]] }));
  let calls = 0;
  const app = prepare(merged, async (url) => {
    calls++;
    if (calls === 1) throw new DOMException("Timeout", "TimeoutError");
    if (calls === 2)
      return new Response(file(url).replace(tp.revision!, "stale"));
    return new Response(file(url));
  });
  const t = app.tiles!;
  const p = app.points.find((p) => p.name === "大安森林公園")!;
  const [id, ...others] = t.ids(p.xy, 536);
  assert.ok(id);
  assert.equal(app.inspect(p).foodStatus, "loading");
  for (let i = 0; i < 2; i++) {
    await Promise.all([t.load([id, id]), t.load([id])]);
    assert.equal(app.inspect(p).foodStatus, "failed");
    assert.equal(app.inspect(p).values[3], null);
  }
  await t.load([id, ...others]);
  await t.load([id]);
  assert.equal(calls, 3 + others.length);
  assert.equal(app.inspect(p).foodStatus, "ready");
});
