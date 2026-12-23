import { readFileSync, writeFileSync } from "node:fs";
import { buildWalk } from "../src/walk.ts";
import { trip, dates, transitStops } from "../src/transit.ts";
import assert from "node:assert/strict";
const rows = (file) =>
  readFileSync("docs/" + file + ".csv", "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(","));
const data = (ext) =>
  Uint8Array.from(readFileSync("public/walk." + ext)).buffer;
const g = await buildWalk(data("json"), data("bin"));
const loc = (name) => g.places.find((p) => p.name === name).ll;
const differences = [];
for (const [a, b, s, m] of rows("val")) {
  const path = g.from(loc(a)).route(loc(b));
  assert.equal(path.seconds, Number(s));
  const diff = Number(m) - path.meters;
  if (Math.abs(diff) > 100 || Math.abs(diff) > path.meters * 0.05)
    differences.push({
      a,
      b,
      points: [loc(a), loc(b)],
      delta: Math.round(diff),
      ways: path.ways,
    });
}
console.log(
  "walk",
  differences.map(({ a, b, delta }) => [a, b, delta]),
);
const id = (name) => transitStops.find((p) => p.name === name).id;
let total = 0;
for (const [date, hour, a, b, s, otp] of rows("otp")) {
  const day = dates.find((d) => d === date);
  assert.ok(day, date);
  const result = trip(id(a), id(b), day, Number(hour) * 3600, "metro");
  assert.equal(result.seconds, Number(s));
  if (a !== b) {
    assert(otp);
    assert.equal(result.seconds, Number(otp));
  }
  total++;
}
assert.equal(total, 400);
console.log("metro", total);
if (process.argv[2])
  writeFileSync(process.argv[2], JSON.stringify(differences));
