import { test } from "node:test";
import assert from "node:assert/strict";
import { cost, example, type Home } from "../src/budget.ts";
import {
  byFrequency,
  byHourValue,
  comparable,
  most,
  standing,
} from "../src/costCompare.ts";

const home = (
  housing: number,
  fare: number,
  minutes: number,
  days = 20,
): Home => ({
  housing: String(housing),
  fixed: "0",
  ticket: "0",
  rides: [
    {
      frequency: String(days),
      unit: "monthly",
      out: String(fare),
      back: String(fare),
      seconds: String(minutes * 60),
      returnSeconds: String(minutes * 60),
      pass: false,
    },
  ],
});

test("the documented example, by hand", () => {
  const sums = example.map(cost);
  const s = standing(sums)!;
  assert.deepEqual(
    sums.map((x) => x.fares),
    [1300, 600],
  );
  // B costs 24,100 and takes 60,000 s. A costs 200 more and takes 30,000 s longer.
  assert.equal(s.base, 1);
  assert.equal(s.room, 200);
  assert.deepEqual(s.rows[1], {
    i: 0,
    extra: 200,
    saved: -30000,
    perHour: null,
  });
  // 23,000 + 65 a day against 23,500 + 30 a day: equal at 500 / 35 = 14.3 days.
  const f = byFrequency(example, 0)!;
  assert.deepEqual(f.ranges, [
    { from: 0, to: 14, best: [0] },
    { from: 15, to: 31, best: [1] },
  ]);
  // B is cheaper and faster, so no value of time makes A better.
  assert.deepEqual(byHourValue(sums), {
    steps: [{ from: 0, best: 1 }],
    never: [0],
  });
});
test("paying more to save time has a price per hour", () => {
  // Hours a month: 40, 20, 10, 30. Cash: 20,000, 22,000, 25,000, 24,000.
  const homes = [
    home(20000, 0, 60),
    home(22000, 0, 30),
    home(25000, 0, 15),
    home(24000, 0, 45),
  ];
  const sums = homes.map(cost);
  const s = standing(sums)!;
  assert.deepEqual(s.order, [0, 1, 3, 2]);
  assert.deepEqual(
    s.rows.map((r) => r.perHour),
    [null, 100, 400, 5000 / 30],
  );
  assert.deepEqual(byHourValue(sums), {
    steps: [
      { from: 0, best: 0 },
      { from: 100, best: 1 },
      { from: 300, best: 2 },
    ],
    never: [3],
  });
});
test("the value of time matches trying every value", () => {
  let seed = 7;
  const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 300; round++) {
    const homes = Array.from({ length: 2 + next(3) }, () =>
      home(15000 + 100 * next(150), next(60), 5 + next(80), 1 + next(31)),
    );
    const sums = homes.map(cost);
    const { steps } = byHourValue(sums)!;
    steps.forEach((s, i) => assert(!i || s.from > steps[i - 1].from));
    for (let v = 0.5; v < 3000; v += 97) {
      const total = (i: number) => sums[i].cash + (v * sums[i].seconds) / 3600;
      const chosen = steps.findLast((s) => s.from <= v)!.best;
      assert(sums.every((_, i) => total(chosen) <= total(i) + 1e-6));
    }
    const f = byFrequency(homes, 0)!;
    for (const { from, to, best } of f.ranges)
      for (let n = from; n <= to; n++) {
        const cash = homes.map(
          (h) =>
            cost({ ...h, rides: [{ ...h.rides[0], frequency: String(n) }] })
              .cash,
        );
        assert.deepEqual(
          best,
          cash.flatMap((c, i) => (c === Math.min(...cash) ? [i] : [])),
        );
      }
    assert.equal(f.ranges.at(-1)!.to, most.monthly);
  }
});
test("unknown amounts and doubtful routes stay out", () => {
  const a = home(20000, 20, 30),
    b = home(21000, 10, 20),
    c = home(18000, 10, 20);
  c.housing = "";
  const d = home(17000, 10, 20);
  d.rides[0].uncertain = true;
  const sums = [a, b, c, d].map(cost);
  assert.deepEqual(sums.map(comparable), [true, true, false, false]);
  assert.deepEqual(standing(sums)!.order, [0, 1]);
  assert.deepEqual(byFrequency([a, b, c, d], 0)!.members, [0, 1]);
  assert.equal(standing([sums[0], sums[2]]), null);
  assert.equal(byHourValue([sums[0], sums[2]]), null);
  b.rides[0].unit = "weekly";
  assert.equal(byFrequency([a, b], 0), null);
  const e = home(20500, 10, 20);
  e.rides[0].returnSeconds = "";
  const late = [a, e].map(cost);
  assert.equal(standing(late)!.rows[1].saved, null);
  assert.equal(byHourValue(late), null);
  // A place with no trips now, and no fare, cannot be followed to more trips.
  const f = home(20000, 0, 20, 0);
  f.rides[0].out = "";
  assert(comparable(cost(f)));
  assert.equal(byFrequency([a, f], 0), null);
});
test("a pass keeps the total level, ties name both places", () => {
  const a = home(20000, 50, 30),
    b = home(20000, 50, 30);
  assert.deepEqual(byFrequency([a, b], 0)!.ranges, [
    { from: 0, to: 31, best: [0, 1] },
  ]);
  b.rides[0].pass = true;
  b.ticket = "1200";
  const { totals, ranges } = byFrequency([a, b], 0)!;
  assert(totals.every((t) => t[1] === 21200));
  assert.deepEqual(ranges, [
    { from: 0, to: 11, best: [0] },
    { from: 12, to: 12, best: [0, 1] },
    { from: 13, to: 31, best: [1] },
  ]);
});
test("two destinations are varied one at a time", () => {
  const two = (rent: number, near: number, far: number): Home => {
    const h = home(rent, near, 20, 0);
    h.rides = [near, far].map((fare, j) => ({
      ...h.rides[0],
      unit: "weekly",
      frequency: j ? "2" : "5",
      out: String(fare),
    }));
    return h;
  };
  // A week holds 52 / 12 trips a month for each weekly trip.
  const homes = [two(20000, 30, 60), two(21000, 15, 10)];
  const month = (rent: number, a: number, b: number) =>
    Math.round(rent + ((a + b) * 52) / 12);
  const first = byFrequency(homes, 0)!,
    second = byFrequency(homes, 1)!;
  assert.deepEqual(first.totals[14], [
    month(20000, 14 * 30, 2 * 60),
    month(21000, 14 * 15, 2 * 10),
  ]);
  assert.deepEqual(second.totals[6], [
    month(20000, 5 * 30, 6 * 60),
    month(21000, 5 * 15, 6 * 10),
  ]);
  assert.deepEqual(first.ranges, [
    { from: 0, to: 8, best: [0] },
    { from: 9, to: 14, best: [1] },
  ]);
  assert.deepEqual(second.ranges, [
    { from: 0, to: 3, best: [0] },
    { from: 4, to: 14, best: [1] },
  ]);
});
