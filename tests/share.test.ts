import test from "node:test";
import assert from "node:assert/strict";
import { parseShare } from "../src/share.ts";
import { presets, type Place } from "../src/model.ts";
const points = new Map<string, Place>(
  ["a", "b", "c", "d", "e", "private"].map((id) => [
    id,
    {
      id,
      name: id,
      ll: [0, 0],
      xy: [0, 0],
      kind: id === "private" ? "pin" : "metro",
    },
  ]),
);
const parse = (str: string) =>
  parseShare("#/compare?v=abc&" + str, points, "abc", "1");
test("share distinguishes ordinary navigation, missing and private points", () => {
  assert.equal(parse(""), null);
  const x = parse("p=bad&p=private")!;
  assert.equal(x.missing, 2);
  assert.deepEqual(x.points, []);
  assert.equal(parse("p=a")!.points.length, 1);
});
test("shares keep order, report duplicates and cap at four", () => {
  const x = parse("p=b&p=a&p=x&p=a&p=d&p=c&p=e&w=1,2,3,4,5")!;
  assert.deepEqual(
    x.points.map((p) => p.id),
    ["b", "a", "d", "c"],
  );
  assert.deepEqual(x.prefs, [1, 2, 3, 4, 5]);
  assert.deepEqual([x.duplicates, x.missing, x.over], [1, 1, 1]);
});
test("old models and malformed weights require review", () => {
  for (const weights of ["1,2,,4,5", "101,2,3,4,5", "-1", "NaN", ""]) {
    const x = parse("p=a&p=b&model=0&w=" + weights)!;
    assert(x.invalidWeights && x.outdated);
    assert.deepEqual(x.prefs, presets.均衡);
  }
});
