import test from "node:test";
import assert from "node:assert/strict";
import { lazySearch } from "../src/search.ts";
import type { Place } from "../src/model.ts";
const places = Array.from(
  { length: 50 },
  (_, i): Place => ({
    id: "p" + i,
    name: "第" + i + "處",
    ll: [121, 25],
    xy: [i, 0],
    kind: "parks",
  }),
);
test("districts are named once per place, in steps or on demand", () => {
  let asked = 0;
  const { warm, find } = lazySearch(places, (p) => {
    asked++;
    return p.xy[0] < 10 ? "大安區" : "中山區";
  });
  assert.equal(find(" ").items.length, 30);
  assert.equal(asked, 0);
  let budget = 20;
  assert.equal(
    warm(() => budget-- > 0),
    false,
  );
  assert.equal(asked, 20);
  // Typing early finishes the rest instead of searching half a list.
  assert.equal(find("大安").items.length, 10);
  assert.equal(find("中山區").items.length, 30);
  assert.equal(asked, 50);
  assert.equal(warm(), true);
  assert.equal(asked, 50);
});
