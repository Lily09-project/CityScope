import assert from "node:assert/strict";
import test from "node:test";
import { costs, viewing, familyRank } from "../src/plans.ts";
import type { Place } from "../src/model.ts";
import type { Result } from "../src/commuting.ts";
test("annual expense excludes deposit", () => {
  assert.deepEqual(
    costs("80000", "15000", "20000", ["20000", "40000", "10000", "5000"], 1000),
    { cap: 44000, annual: 267000 },
  );
  assert.equal(costs("", "0", "0", ["100", "0", "", "0"], null).annual, null);
});
test("shortest visit path", () => {
  const pins = [0, 5, 2, 9].map(
    (x, i) => ({ id: String(i), xy: [x, 0] }) as Place,
  );
  const path = viewing(pins, 0)!;
  assert.deepEqual(
    path.best.map((p) => p.id),
    ["0", "2", "1", "3"],
  );
  assert.equal(path.length, 9);
});
test("require all three routes within limits", () => {
  const r = (seconds: number, estimated = false) =>
    ({ seconds, estimated }) as Result;
  assert.deepEqual(
    familyRank(
      [
        [r(60), r(20), r(40)],
        [r(20), r(20), r(60, true)],
        [r(10), r(10), "缺值"],
        [r(50), r(40), r(40)],
        [r(61), r(5), r(5)],
      ],
      [1, 1, 1],
    ).map((r) => r.i),
    [3, 0],
  );
});
