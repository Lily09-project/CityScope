import test from "node:test";
import assert from "node:assert/strict";
import { cost, example, amount } from "../src/budget.ts";
test("monthly cost separates time and money", () => {
  const [a, b] = example.map(cost);
  assert.deepEqual(
    [a.cash, b.cash, a.seconds, b.seconds],
    [24300, 24100, 90000, 60000],
  );
  for (const bad of ["", "Infinity", "-1", "3e4", " ", "2.3456"])
    assert.equal(amount(bad), null);
  assert.equal(amount("0"), 0);
});
test("weekly one-way, ticket and missing return", () => {
  const a = structuredClone(example[0]),
    r = a.rides[0];
  r.back = "";
  assert.equal(cost(a).incomplete, true);
  r.unit = "weekly";
  r.frequency = "6";
  assert.equal(cost(a).cash, 23910);
  r.pass = true;
  assert.equal(cost(a).incomplete, true);
  a.ticket = "1200";
  assert.equal(cost(a).cash, 24200);
  r.frequency = "0";
  r.uncertain = true;
  assert.equal(cost(a).uncertain, false);
});
