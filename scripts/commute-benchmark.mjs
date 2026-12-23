import { readFileSync } from "node:fs";
import { buildWalk } from "../src/walk.ts";
import { transitStops } from "../src/transit.ts";
import { planner, assess } from "../src/commuting.ts";
const read = (ext) =>
  Uint8Array.from(readFileSync("public/walk." + ext)).buffer;
const g = await buildWalk(read("json"), read("bin"));
for (let i = 0; i < 3; i++) {
  for (const count of [1, 4]) {
    const times = [];
    for (let k = 0; k < 20; k++) {
      const make = planner(g);
      const goals = [5, 7, 9]
        .slice(0, count === 1 ? 1 : 3)
        .map((i, t) => ({
          point: transitStops[i],
          required: true,
          limit: 45,
          weekly: 5,
          time: t,
        }));
      const start = performance.now();
      const matrix = transitStops
        .slice(0, count)
        .map((p) => goals.map((t) => make(p, t.time, "both").route(t.point)));
      assess(matrix, goals);
      times.push(performance.now() - start);
    }
    console.log({ round: i + 1, count, p95: times.sort((a, b) => a - b)[18] });
  }
}
