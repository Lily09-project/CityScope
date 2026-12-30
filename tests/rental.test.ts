import assert from "node:assert/strict";
import test from "node:test";
import { moving } from "../src/budget.ts";
import { monthlyTrip, type Result } from "../src/commuting.ts";
test("upfront cash includes refundable deposit but rent share excludes fees", () => {
  assert.deepEqual(moving("20000", "80000", ["40000", "10000", "0"]), {
    monthly: 20000,
    ratio: 25,
    initial: 70000,
  });
  assert.equal(moving("20000", "0", ["", "0", "0"]).ratio, null);
  assert.equal(moving("20000", "50000", ["", "0", "0"]).initial, null);
});
test("individual workdays and remote work", () => {
  const routes = [{ seconds: 60 }, { seconds: 180 }] as Result[];
  assert.deepEqual(monthlyTrip(routes, [10, 20], ["5", "7"]), {
    seconds: 8400,
    amount: 380,
  });
  assert.deepEqual(monthlyTrip(routes, [0, 20], ["", "7"]), {
    seconds: 7200,
    amount: 280,
  });
  assert.equal(monthlyTrip(routes, [0, 32], ["", "7"]), null);
});
