import test from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  readHomes,
  evaluate,
  validateHome,
  compareHomes,
  movingPlan,
  stayPlan,
  stayDetails,
  rentOffer,
  savingsGoal,
  leaseOptions,
  leaseCsv,
} from "../src/homes.ts";
const h = {
  ...blank(),
  id: "home",
  name: "近車站",
  rent: "15000",
  size: "12.5",
  minutes: "20",
  fare: "1000",
  quality: "4",
};
test("cumulative costs separate break-even from the first cheaper month", () => {
  const b = { ...h, rent: "12500", fare: "500" };
  assert.deepEqual(stayPlan(h, b, 2, 6000), {
    left: 32000,
    right: 32000,
    net: 0,
    fee: 6000,
    firstCheaper: 3,
  });
  assert.equal(stayPlan(h, b, 60, 0)?.firstCheaper, 1);
  assert.equal(stayPlan(h, h, 12, 0)?.firstCheaper, null);
  assert.equal(stayPlan(b, h, 1, 5000)?.net, -8000);
  assert.equal(stayPlan(h, b, 1, null), null);
  for (const n of [0, 1.5, 61]) assert.equal(stayPlan(h, b, n, 0), null);
});
test("independent limits use whole dollars, include fares and exclude private data", () => {
  const b = { ...h, rent: "12000", fare: "1500" };
  const details = stayDetails(h, b, 3, 5000)!;
  assert.equal(details.rentLimit, 12833);
  assert.equal(details.feeLimit, 7500);
  assert.equal(stayPlan(h, { ...b, rent: "12834" }, 3, 5000)?.net, -2);
  assert.equal(stayPlan(h, b, 3, details.feeLimit)?.net, 0);
  assert.equal(stayDetails(h, b, 1, null), null);
  assert.equal(stayDetails(b, h, 1, 20000)!.feeLimit, -2500);
  assert(stayDetails(b, h, 1, 20000)!.rentLimit < 0);
  assert.equal(stayDetails(h, h, 60, 0)!.feeLimit, 0);
  assert(!details.csv.includes(h.name));
  assert.deepEqual(details.csv.split("\r\n").slice(1), [
    "0,0,5000,-5000",
    "1,16000,18500,-2500",
    "2,32000,32000,0",
    "3,48000,45500,2500",
  ]);
});
test("temporary offers compare both baselines without changing the saved rent", () => {
  const b = Object.freeze({ ...h, rent: "14000", fare: "500" });
  assert.deepEqual(rentOffer(h, b, 12, 5000, "13000"), {
    rent: 13000,
    total: 167000,
    net: 25000,
    discount: 12000,
  });
  assert.equal(rentOffer(h, b, 1, 0, "15000")?.discount, -1000);
  assert.equal(rentOffer(h, b, 60, 0, "14000")?.discount, 0);
  assert.equal(rentOffer(h, b, 12, null, "13000"), null);
  for (const v of ["", "0", "1.5", "-5", "100000000"])
    assert.equal(rentOffer(h, b, 12, 0, v), null);
});
test("savings targets round down to a feasible rent and charge the fee once", () => {
  const b = { ...h, fare: "500" };
  const goal = savingsGoal(h, b, 3, 1000, "3000")!;
  assert.deepEqual(goal, { goal: 3000, limit: 14166, cut: 834 });
  assert.equal(rentOffer(h, b, 3, 1000, "14166")?.net, 3002);
  assert.equal(rentOffer(h, b, 3, 1000, "14167")?.net, 2999);
  assert.equal(savingsGoal(h, b, 1, 0, "0")?.cut, 0);
  assert.equal(savingsGoal(h, b, 1, 500, "15000")?.limit, 0);
  assert.equal(savingsGoal(h, b, 1, 500, "15001")?.limit, -1);
  assert.equal(savingsGoal(h, b, 1, null, "20"), null);
  for (const input of ["", "-1", "3.5", "100000000"])
    assert.equal(savingsGoal(h, b, 1, 0, input), null);
});
test("lease options use a single fee and search whole months up to 60", () => {
  const b = { ...h, rent: "14000" };
  const plan = leaseOptions(h, b, 2000, "", "58000")!;
  assert.equal(plan.first, 60);
  assert.deepEqual(
    plan.terms.map((r) => r.net),
    [4000, 10000, 22000, 34000],
  );
  assert.equal(leaseOptions(h, b, 2000, "", "58001")?.first, null);
  assert.equal(leaseOptions(h, b, 2000, "13000", "5000")?.first, 4);
  assert.equal(leaseOptions(h, h, 0, "", "0")?.first, 1);
  assert.equal(leaseOptions(b, h, 0, "", "0")?.first, null);
  assert.equal(leaseOptions(h, b, 0, "", "")?.first, null);
  assert.equal(leaseOptions(h, b, null, "", "0"), null);
  assert.equal(leaseOptions(h, b, 0, "0", "0"), null);
});
test("term exports distinguish a missing goal from an exact match and exclude personal fields", () => {
  const b = { ...h, rent: "14000", name: "Private", pros: "Sensitive" };
  const plan = leaseOptions(h, b, 5000, "13000", "19000")!;
  assert.deepEqual(
    plan.terms.map((t) => t.margin),
    [-12000, 0, 24000, 48000],
  );
  const csv = leaseCsv(plan);
  assert.equal(csv.split("\r\n")[2], "12,議價月租,13000,5000,19000,19000,0,12");
  assert.doesNotMatch(csv, /Private|Sensitive/);
  assert.equal(
    leaseCsv(leaseOptions(h, b, 0, "", "")!).split("\r\n")[1],
    "6,原月租,14000,0,6000,,,",
  );
});
test("comparison includes fares, rounds fractional size and reverses signs", () => {
  const b = { ...h, rent: "16000", fare: "500", size: "12.3" };
  const changes = compareHomes(h, b);
  assert.equal(changes.find((r) => r.label === "年支出（元）")?.delta, 6000);
  assert.equal(changes.find((r) => r.label === "室內坪數")?.delta, -0.2);
  assert(compareHomes(b, h).every((v, i) => v.delta === -changes[i].delta));
});
test("monthly travel and moving cost use independent inputs", () => {
  const cheaper = { ...h, rent: "13000", fare: "500", minutes: "30" };
  assert.deepEqual(movingPlan(h, cheaper, "20", "6100"), {
    trips: [800, 1200],
    saving: 2500,
    months: 3,
    fee: 6100,
  });
  assert.equal(movingPlan(cheaper, h, "0", "6100").months, null);
  assert.deepEqual(movingPlan(h, h, "0", "0").trips, [0, 0]);
  assert.equal(movingPlan(h, h, "31", "0").months, 0);
  assert.equal(movingPlan(h, h, "31", "1").months, null);
  assert.equal(movingPlan(h, cheaper, "32", "").trips, null);
  assert.equal(movingPlan(h, cheaper, "-1", "").months, null);
});
test("rent per ping, quality and first year difference", () => {
  assert.deepEqual(evaluate(h, "18000", "5000"), {
    score: 77,
    per: 1200,
    annual: 192000,
    diff: -19000,
  });
  assert.equal(evaluate(h, "", "0").diff, null);
  assert(evaluate({ ...h, minutes: "10" }, "", "").score > 77);
});
test("reject incomplete and corrupt home records", () => {
  assert(validateHome(blank()).length >= 5);
  assert.deepEqual(readHomes(JSON.stringify([h])), [h]);
  for (const data of [
    [h, h],
    [{ ...h, size: "0" }],
    [{ ...h, photos: ["https://test"] }],
    [{ ...h, minutes: "-1" }],
  ])
    assert.throws(() => readHomes(JSON.stringify(data)));
});
