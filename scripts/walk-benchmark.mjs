import { readFileSync } from "node:fs";
import { buildWalk } from "../src/walk.ts";
import { project, unproject } from "../src/model.ts";
const load = (ext) =>
  Uint8Array.from(readFileSync("public/walk." + ext)).buffer;
const start = performance.now();
const graph = await buildWalk(load("json"), load("bin"));
console.log("initialization (ms)", Math.round(performance.now() - start));
const roster = graph.places.map((x) => x.ll);
const seeds = roster.concat(
  graph
    .from(roster[0])
    .grid()
    .map((c) => c.ll),
);
const origins = seeds.slice();
for (const ll of seeds) {
  const [x, y] = project(ll);
  if (origins.length === 1000) break;
  origins.push(unproject([x + 1, y + 1]));
}
for (const [count, targetCount] of [
  [100, 10],
  [1000, 100],
]) {
  const costs = [];
  const matrix = new Uint16Array(count * targetCount);
  let missing = 0;
  const started = performance.now();
  for (let i = 0; i < count; i++) {
    const before = performance.now();
    const tree = graph.from(origins[i]);
    for (let j = 0; j < targetCount; j++) {
      const value = tree?.route(roster[j])?.seconds;
      if (value === undefined) missing++;
      matrix[i * targetCount + j] = value ?? 65535;
    }
    costs.push(performance.now() - before);
  }
  console.log({
    count,
    targetCount,
    ms: Math.round(performance.now() - started),
    missing,
    bytes: matrix.byteLength,
    p95ms: costs.sort((a, b) => a - b)[Math.ceil(count * 0.95) - 1],
    rssMiB: process.resourceUsage().maxRSS / 1024,
  });
}
