import test from "node:test";
import assert from "node:assert/strict";
import { createSearch } from "../src/search.ts";
import type { Place } from "../src/model.ts";
const points: Place[] = [
  "北投公園",
  "台北車站出口1",
  "臺北車站",
  "大安森林公園",
].map((name, i) => ({
  name,
  id: String(i),
  kind: "parks",
  xy: [0, 0],
  ll: [0, 0],
}));
const find = createSearch(points, new Map([["3", "臺北市大安區"]]));
test("rank direct matches before prefixes and normalize area, spaces and width", () => {
  assert.deepEqual(
    find("台北 車站").items.map((p) => p.id),
    ["2", "1"],
  );
  assert.equal(find("出口１").items[0].id, "1");
  assert.equal(find("大安區").items[0].id, "3");
});
test("offer a single edit only when exact search fails", () => {
  for (const s of ["大安森鄰公園", "大安林公園", "大安森林林公園"]) {
    assert.equal(find(s).approximate, true);
    assert.equal(find(s).items[0].id, "3");
  }
  assert.equal(find("龍龍龍").items.length, 0);
  assert.equal(find("大安").approximate, false);
});
