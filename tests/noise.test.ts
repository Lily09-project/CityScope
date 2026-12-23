import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { closestNoise, noiseRows } from "../src/noiseData.ts";
import { project, type Place } from "../src/model.ts";
const data = JSON.parse(readFileSync("public/noise.json", "utf8"));
const rows = noiseRows(data);
test("Taipei quarter report keeps original daytime, evening and night values at matching locations", () => {
  const p: Place = {
    ll: [121.5504, 25.014569],
    xy: project([121.5504, 25.014569]),
    id: "a",
    name: "location",
    kind: "pin",
  };
  const here = { p, area: "大安區", isNew: false };
  assert.deepEqual(closestNoise(rows, here, "一般地區"), {
    name: "長興點",
    metres: 0,
    levels: [56.32, 50.68, 48.89],
  });
  assert.notEqual(closestNoise(rows, here, "道路交通")?.name, "長興點");
  assert.equal(
    closestNoise(rows, { ...here, isNew: true }, "道路交通"),
    undefined,
  );
  assert.equal(
    closestNoise(rows, { ...here, area: undefined }, "一般地區"),
    undefined,
  );
});
test("noise results reject mixed units, missing stations, negative or repeated levels at a duplicate station", () => {
  for (const payload of [
    { ...data, rows: rows.slice(1) },
    { ...data, rows: [rows[1], ...rows.slice(1)] },
    { ...data, unit: "dB" },
    { ...data, quarter: "114S2" },
    { ...data, rows: [[...rows[0].slice(0, 6), -9], ...rows.slice(1)] },
  ])
    assert.throws(() => noiseRows(payload));
});
