import test from "node:test";
import assert from "node:assert/strict";
import { createSearch } from "../src/search.ts";
import { readFileSync } from "node:fs";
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
const load = (name: string) =>
  JSON.parse(readFileSync("public/" + name + ".json", "utf8")).places;
const real: Place[] = (["metro", "bike", "parks"] as const).flatMap((kind) =>
  [...load("taipei")[kind], ...load("newtaipei")[kind]].map(
    ([name, x, y]: [string, number, number]) => ({
      name,
      kind,
      id: kind + "-" + x + "-" + y + "-" + name,
      ll: [x, y] as [number, number],
      xy: [0, 0] as [number, number],
    }),
  ),
);
const search = createSearch(real, new Map());
test("every station is found the way people say it", () => {
  const stations = new Set(
    real
      .filter((p) => p.kind === "metro")
      .map((p) => p.name.replace(/(?:出口.*|M\d+)$/, "")),
  );
  assert(stations.size > 100);
  for (const full of stations) {
    const core = full.replace(/站$/, "");
    for (const said of [
      core + "捷運站",
      "捷運" + core + "站",
      core + "站捷運",
      "捷運" + core,
      core + " MRT",
      core + "捷運站附近",
    ]) {
      const { items, approximate } = search(said);
      assert.equal(approximate, false, said);
      assert(items[0]?.kind === "metro", said);
      assert(items[0].name.startsWith(full), said + " → " + items[0].name);
    }
  }
});
test("exits, nicknames and bike stations", () => {
  const first = (q: string) => search(q).items[0]?.name;
  assert.equal(first("中山站1號出口"), "中山站出口1");
  assert.equal(first("中山捷運站四號出口"), "中山站出口4");
  assert.match(first("北車")!, /^台北車站/);
  assert.equal(search("中山國中 ubike").items[0].kind, "bike");
  assert.equal(search("大安森林公園").items[0].kind, "parks");
  assert.equal(search("捷運站").approximate, false);
});
