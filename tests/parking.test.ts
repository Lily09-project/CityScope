import test from "node:test";
import assert from "node:assert/strict";
import { timeOf, spaces, type Garage } from "../src/parking.ts";
test("Taiwan clock, true zero, stale, unavailable, above capacity and unsupported garages", () => {
  const stamp = timeOf("Thu Dec 24 01:20:00 CST 2026");
  assert.equal(stamp, Date.parse("2026-12-23T17:20:00Z"));
  const g: Garage = ["a", "場", 0, 0, 30, true];
  const data = { stamp, free: new Map([["a", "0"]]) };
  assert.equal(spaces(g, data, stamp), 0);
  for (const v of ["-9", "", "31", "2.4", "x"]) {
    data.free.set("a", v);
    assert.equal(spaces(g, data, stamp), null);
  }
  data.free.set("a", "20");
  assert.equal(spaces(g, data, stamp + 600001), null);
  assert.equal(spaces(g, data, stamp - 1), null);
  assert.equal(spaces(g, data, stamp + 1), 20);
  g[5] = false;
  assert.equal(spaces(g, data, stamp), null);
});
