import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildWalk } from "../src/walk.ts";
import {
  planner,
  assess,
  rankPair,
  suggestLimits,
  monthlyTrip,
  type Result,
  type Goal,
} from "../src/commuting.ts";
import { transitStops as stops } from "../src/transit.ts";
function sample(seconds: number, estimated = false): Result {
  return {
    seconds,
    estimated,
    start: [0, 0],
    end: [0, 0],
    paths: [],
    legs: [],
  };
}
const required: Goal = {
  point: stops[0],
  time: 0,
  limit: 45,
  weekly: 5,
  required: true,
};
test("four origins and three destinations retain only valid shared trips", () => {
  const b = assess(
    [
      [sample(2580), sample(1200), sample(50)],
      [sample(2700), sample(1200), "missing"],
      [sample(2701), sample(1200), sample(100)],
      [sample(30, true), sample(1200), sample(100)],
    ],
    [
      required,
      { ...required, weekly: 2 },
      { ...required, required: false, weekly: 1 },
    ],
  );
  assert.deepEqual(
    b.rows.map((r) => r.status),
    ["符合", "符合", "超時", "待確認"],
  );
  assert.equal(b.covered, 7);
  assert.equal(b.total, 8);
  assert.equal(b.ranking[0].seconds, 255 * 60);
  assert.equal(
    assess([[sample(30)], [sample(30)]], [{ ...required, weekly: 0 }]).ranking
      .length,
    0,
  );
  assert.deepEqual(
    assess([[sample(30)], [sample(30)]], [required]).ranking.map(
      (r) => r.seconds,
    ),
    [150, 150],
  );
  assert.equal(
    assess([[sample(30)], ["missing"]], [required]).ranking.length,
    0,
  );
});
test("grid and route agree for four thresholds and modes", async () => {
  const buf = (s: string) =>
    new Uint8Array(readFileSync("public/walk." + s)).buffer;
  const graph = await buildWalk(buf("json"), buf("bin")),
    make = planner(graph);
  for (const mode of ["walk", "both", "bus", "metro"] as const) {
    const from = mode === "bus" ? 10 : 0;
    const tree = make(stops[from], 0, mode);
    const grid = tree.grid();
    assert(grid.length > 100);
    let prior = 0;
    for (const limit of [900, 1800, 2700, 3600]) {
      const cells = grid.filter((c) => c.seconds <= limit);
      assert(cells.length >= prior);
      prior = cells.length;
      const near = grid
        .slice()
        .sort(
          (a, b) => Math.abs(a.seconds - limit) - Math.abs(b.seconds - limit),
        )
        .slice(0, 10);
      for (const c of near) {
        const r = tree.route({ ...stops[0], ll: c.ll }, c.via);
        assert(typeof r !== "string");
        assert.equal(r.seconds, c.seconds);
        assert.equal(
          r.legs.reduce((s, l) => s + l.seconds, 0),
          c.seconds,
        );
      }
    }
  }
  const run = make(stops[0], 0, "both").route(stops[5]);
  assert(typeof run !== "string" && run.seconds === 2047);
  const bus = make(stops[10], 0, "bus").route(stops[12]);
  assert(typeof bus !== "string" && bus.estimated);
});

test("suggestions round up, retain existing limits and skip unreliable routes", () => {
  const limits: [Goal, Goal] = [required, { ...required, limit: 30 }];
  const m = [
    [sample(2701), sample(1100)],
    [sample(2761), sample(1300)],
    [sample(1, true), sample(1)],
    ["missing", sample(5)],
  ];
  assert.deepEqual(suggestLimits(m, limits)?.limits, [46, 30]);
  assert.equal(
    suggestLimits([[sample(360 * 60 + 1), sample(60)]], limits),
    undefined,
  );
  assert.equal(limits[0].limit, 45);
});
test("fairness changes order without admitting over-limit candidates", () => {
  const m = [
    [sample(60), sample(900)],
    [sample(1200), sample(1200)],
    [sample(3000), sample(3000)],
  ];
  assert.deepEqual(
    rankPair(m, [required, required]).map((x) => x.i),
    [0, 1],
  );
  assert.deepEqual(
    rankPair(m, [required, required], true).map((x) => x.i),
    [1, 0],
  );
});
test("zero cost is distinct from an empty or invalid fare", () => {
  const m = [sample(600), sample(300)];
  assert.deepEqual(monthlyTrip(m, 20, ["0", "0"]), {
    seconds: 36000,
    amount: 0,
  });
  for (const s of ["", "-3", "1.2"])
    assert.equal(monthlyTrip(m, 20, [s, "0"])?.amount, null);
  assert.equal(monthlyTrip(["missing", sample(2)], 20, ["1", "2"]), null);
});
