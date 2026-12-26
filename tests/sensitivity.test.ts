import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults, rank, validate, type Cell } from "../src/recommendation.ts";
import { adjust, snapshot, type Limit } from "../src/selection.ts";
import { at, caps, needed, study, weightTrials } from "../src/sensitivity.ts";

let seed = 11;
const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const maybe = (v: number) => (next(12) ? v : null);
const cells: Cell[] = Array.from({ length: 80 }, (_, i) => ({
  area: "大安區",
  p: { id: "p" + i, name: "p" + i, xy: [i, 0], ll: [i, 1], kind: "pin" },
  seconds: maybe(600 + next(3000)),
  metro: maybe(next(14000) / 10),
  park: next(9) ? next(11000) / 10 : Infinity,
  library: maybe(next(1500)),
  metrics: [next(101), next(101), next(101), maybe(next(101)), next(101)],
}));
const prices = Object.fromEntries(
  cells.slice(0, 60).map((c) => [c.p.id, 18000 + 100 * next(120)]),
);
const needs = {
  ...defaults,
  budget: 26000,
  minutes: 40,
  metro: 900,
  park: 700,
  library: 0,
};
const build = (n = needs) => snapshot("k", "w", "l", n, prices, cells);
const fits = (n: typeof needs) =>
  rank(cells, n, prices).filter((r) => r.score !== null);

test("caps are the largest values the form accepts", () => {
  for (const [key, cap] of Object.entries(caps)) {
    assert.equal(validate({ ...needs, [key]: cap }), "");
    assert.notEqual(validate({ ...needs, [key]: cap + 1 }), "");
  }
});
for (const [name, n] of Object.entries({
  usual: needs,
  strict: { ...needs, under: true, exclusive: true },
  open: { ...needs, metro: 0, park: 0, budget: 0 },
  priced: { ...needs, weights: [40, 20, 10, 20, 10, 0] },
}))
  test("thresholds match trying each limit: " + name, () => {
    const base = build(n);
    const now = fits(n);
    assert(now.length > 0);
    for (const s of study(base)) {
      const tried = [...s.stops, s.stops[0] - 1, s.stops.at(-1)! + 1].filter(
        (v) => v > 0 && v <= caps[s.key],
      );
      for (const v of tried) {
        const real = fits({ ...n, [s.key]: v });
        assert.equal(s.needs.filter((x) => x <= v).length, real.length);
        assert.equal(at(base, s.key, v).count, real.length);
        assert.equal(at(base, s.key, v).top?.p.id, real[0]?.p.id);
      }
      if (s.current) {
        assert.equal(
          fits({ ...n, [s.key]: caps[s.key] }).length - now.length,
          s.blocked,
        );
        if (s.next) {
          assert(fits({ ...n, [s.key]: s.next }).length > now.length);
          assert.equal(fits({ ...n, [s.key]: s.next - 1 }).length, now.length);
        }
      } else assert.deepEqual([s.blocked, s.next], [0, null]);
      // The first choice stays in at its own limit and drops out below it.
      if (s.leader) {
        const has = (v: number) =>
          fits({ ...n, [s.key]: v }).some((r) => r.p.id === now[0].p.id);
        assert(has(s.leader));
        if (s.leader > 1) assert(!has(s.leader - 1));
      }
      if (s.next) assert.doesNotThrow(() => adjust(n, s.key as Limit, s.next!));
    }
  });
test("conditions that cannot be tried say why", () => {
  const none = study(
    snapshot("k", "w", "l", { ...defaults, metro: 500 }, {}, cells),
  );
  const by = Object.fromEntries(none.map((s) => [s.key, s]));
  assert.equal(by.minutes.issue, "未設定通勤條件");
  assert.equal(by.budget.issue, "尚未填報價");
  assert.equal(by.metro.issue, "");
  assert.deepEqual(by.minutes.stops, []);
  const nobody = snapshot("k", "w", "l", { ...needs, metro: 1 }, prices, cells);
  assert(study(nobody).every((s) => s.leader === null));
  assert.deepEqual(weightTrials(nobody), []);
  const row = build().rows.find((r) => r.park === Infinity)!;
  assert.equal(needed(row, "park", needs), null);
});
test("preference trials rank again with five points moved", () => {
  const n = { ...needs, weights: [0, 45, 20, 15, 20, 0] };
  const base = build(n);
  const trials = weightTrials(base);
  assert.equal(trials.length, 8);
  for (const t of trials) {
    const target = n.weights[t.axis] + t.step,
      rest = 100 - n.weights[t.axis];
    const weights = n.weights.map((w, i) =>
      i === t.axis ? target : (w * (100 - target)) / rest,
    );
    assert(Math.abs(weights.reduce((a, b) => a + b) - 100) < 1e-9);
    assert.equal(fits({ ...n, weights })[0].p.id, t.first.p.id);
    assert.equal(t.same, t.first.p.id === base.rows[0].p.id);
  }
  assert.deepEqual(
    weightTrials(build({ ...n, weights: [0, 0, 100, 0, 0, 0] })),
    [],
  );
});
