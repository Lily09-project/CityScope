import test from "node:test";
import assert from "node:assert/strict";
import { parseShare, placeFinder } from "../src/share.ts";
import { presets, project, type Place } from "../src/model.ts";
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
test("a place moved slightly by its source is still found", () => {
  const place = (
    kind: "bike" | "metro",
    x: number,
    y: number,
    name: string,
  ) => ({
    id: kind + "-" + x + "-" + y + "-" + name,
    name,
    kind,
    ll: [x, y] as [number, number],
    xy: project([x, y]),
  });
  const list = [
    place("bike", 121.54, 25.03, "市民站"),
    place("bike", 121.56, 25.03, "市民站"),
    place("metro", 121.541, 25.03, "A-1 站"),
  ];
  const finder = placeFinder(list);
  assert.equal(finder.get(list[1].id), list[1]);
  assert.equal(finder.get("bike-121.5405-25.0302-市民站"), list[0]);
  assert.equal(finder.get("metro-121.5409-25.03-A-1 站"), list[2]);
  // Too far, another kind, another name, or not an id at all.
  for (const id of [
    "bike-121.55-25.03-市民站",
    "metro-121.54-25.03-市民站",
    "bike-121.54-25.03-市府站",
    "custom121.54,25.03",
    "",
  ])
    assert.equal(finder.get(id), undefined);
  const share = parseShare(
    "#/compare?v=abc&" +
      new URLSearchParams([
        ["p", "bike-121.5405-25.0302-市民站"],
        ["p", list[0].id],
        ["p", list[2].id],
        ["p", "bike-121.55-25.03-市民站"],
      ]),
    finder,
    "abc",
    "1",
  )!;
  assert.deepEqual(share.points, [list[0], list[2]]);
  assert.deepEqual([share.moved, share.duplicates, share.missing], [1, 1, 1]);
});
