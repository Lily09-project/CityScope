import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildWalk } from "../src/walk.ts";
import { project, distance, type XY } from "../src/model.ts";

const raw = (ext: string) =>
  Uint8Array.from(readFileSync("public/walk." + ext)).buffer;
const info = raw("json"),
  bin = raw("bin");
const graph = await buildWalk(info, bin);
const names = [
  "板橋站出口1",
  "龍山寺站出口1",
  "西門站出口1",
  "台北車站M4",
  "忠孝新生站出口2",
  "頂溪站出口1",
  "古亭站出口1",
  "東門站出口1",
  "大安森林公園站出口1",
  "中正紀念堂站出口1",
];
const exits = names.map((n) => graph.places.find((x) => x.name === n)!.ll);
test("Walk: reject corrupt graph and mixed releases", async () => {
  await assert.rejects(buildWalk(info.slice(1), bin), /版本/);
  await assert.rejects(buildWalk(info, bin.slice(1)), /損壞/);
  assert.equal(graph.from([0, 0]), null);
  assert.equal(graph.from([121.5333698, 25.033641]), null);
  assert.equal(graph.from([121.531829, 25.042784]), null);
  assert.deepEqual(graph.multi([]).grid(), []);
  assert(graph.places.length > 100);
});
test("Walk: 20 street paths, traces, river crossings, stairs and opposite platforms", () => {
  const expected = [
    4627, 6792, 1161, 3361, 1204, 3277, 1442, 2291, 3752, 990, 1766, 3356, 1150,
    849, 604, 7063, 1696, 3300, 6054, 1482,
  ];
  for (const [i, ll] of exits.entries()) {
    const tree = graph.from(ll)!;
    assert.equal(tree.route(ll)!.seconds, 0);
    for (const step of [1, 3]) {
      const target = exits[(i + step) % exits.length];
      const r = tree.route(target)!;
      assert.equal(r.seconds, expected.shift());
      assert.deepEqual(r.line[0], ll);
      assert.deepEqual(r.line.at(-1), target);
      const xy = r.line.map(project);
      const sum = xy.slice(1).reduce((s, x, j) => s + distance(x, xy[j]), 0);
      assert(Math.abs(sum - r.meters) < 0.01);
      assert(
        distance(xy[0], xy[1]) <= 30 && distance(xy.at(-1)!, xy.at(-2)!) <= 30,
      );
      assert(r.meters >= distance(project(ll), project(target)));
      if (i === 0 && step === 1)
        assert.deepEqual(r.bridges, [310849384, 266521393, 111808414]);
      if (i === 5) assert(r.bridges.length >= 1);
      if (i === 3) assert(r.steps.length >= 1);
    }
  }
  assert.equal(
    graph.from([121.5277556, 25.034084])!.route(exits[7])!.seconds,
    30,
  );
  assert.equal(
    graph.from([121.5354237, 25.033529])!.route(exits[8])!.seconds,
    152,
  );
});
test("Walk: nested grid, each boundary against full single-source paths", () => {
  const sources = exits.slice(0, 4).map((ll, i) => ({ ll, seconds: 600 * i }));
  const t = graph.multi(sources),
    cells = t.grid();
  const routes = sources.map((x) => graph.from(x.ll)!);
  let previous = new Set<XY>();
  for (const max of [900, 1800, 2700, 3600]) {
    const next = new Set(
      cells.filter((x) => x.seconds <= max).map((c) => c.ll),
    );
    for (const ll of previous) assert(next.has(ll));
    assert(next.size > previous.size);
    previous = next;
    for (const c of [...cells]
      .sort((a, b) => Math.abs(a.seconds - max) - Math.abs(b.seconds - max))
      .slice(0, 10)) {
      const expected = Math.min(
        ...routes.map(
          (tree, i) => tree.route(c.ll)!.seconds + sources[i].seconds,
        ),
      );
      assert.equal(expected, c.seconds);
      assert.equal(
        t.route(c.ll)!.seconds + sources.find((s) => s.ll === c.via)!.seconds,
        c.seconds,
      );
    }
  }
  console.log(
    "reachable cells",
    cells.length,
    [900, 1800, 2700, 3600].map(
      (s) => cells.filter((c) => c.seconds <= s).length,
    ),
  );
});
test("Walk: real stop timetable and 40 sampled isochrone boundaries trace back to the second", async () => {
  const { planner } = await import("../src/commuting.ts");
  const { transitStops } = await import("../src/transit.ts");
  const plan = planner(graph)(
    transitStops.find((s) => s.id === "板橋站出口1")!,
    0,
    "both",
  );
  const cells = plan.grid();
  let transit = 0;
  for (const max of [900, 1800, 2700, 3600]) {
    const sample = [...cells]
      .sort((a, b) => Math.abs(a.seconds - max) - Math.abs(b.seconds - max))
      .slice(0, 10);
    for (const c of sample) {
      const journey = plan.route({ id: "test", name: "格心", ll: c.ll }, c.via);
      if (typeof journey === "string") throw Error(journey);
      assert.equal(journey.seconds, c.seconds);
      assert.equal(
        journey.legs.reduce((s, l) => s + l.seconds, 0),
        c.seconds,
      );
      if (journey.legs.some((l) => l.kind === "ride")) transit++;
    }
  }
  console.log("Boarded transit", transit, "of 40 boundary samples");
  assert(transit > 0);
});
