import assert from "node:assert/strict";
import test from "node:test";
import { dates, nextTrain, transitStops, trip } from "../src/transit.ts";
import { schedule } from "../src/transitSchedule.ts";
const day = dates[0];
const route = (...args: Parameters<typeof trip>) => {
  const result = trip(...args);
  if (typeof result === "string") assert.fail(result);
  assert.equal(
    result.legs.reduce((n, l) => n + l.seconds, 0),
    result.seconds,
  );
  return result;
};
test("official boardings and three MRT transfer itineraries in seconds", () => {
  for (const [from, to, durations] of [
    ["板橋站出口1", "龍山寺站出口1", [120, 180, 432, 120]],
    [
      "板橋站出口1",
      "頂溪站出口1",
      [120, 180, 571, 240, 29, 311, 240, 49, 187, 120],
    ],
    ["龍山寺站出口1", "大安森林公園站出口1", [120, 60, 265, 360, 35, 499, 120]],
    ["頂溪站出口1", "台北車站M4", [120, 60, 597, 240, 123, 172, 120]],
  ] as const) {
    const r = route(from, to, day, 28800, "metro");
    assert(!r.estimated);
    assert.deepEqual(
      r.legs.map((l) => l.seconds),
      durations,
    );
  }
});
test("services across midnight, skipped operation, direction and cutoff", () => {
  const times = { x: [1439, 1444], y: [1440] };
  assert.deepEqual(nextTrain(times, 86341), { time: 86400, direction: "y" });
  assert.equal(nextTrain(times, 86401).time, 86640);
  assert.equal(nextTrain({}, 86401).time, Infinity);
  assert.equal(nextTrain(times, 86641).time, Infinity);
  const last = route(
    "板橋站出口1",
    "龍山寺站出口1",
    day,
    24 * 3600 + 34 * 60,
    "metro",
  );
  assert.equal(last.legs[1].seconds, 0);
  assert.equal(
    typeof trip(
      "板橋站出口1",
      "龍山寺站出口1",
      day,
      24 * 3600 + 34 * 60 + 1,
      "metro",
    ),
    "string",
  );
  assert.equal(
    typeof trip("板橋站出口1", "龍山寺站出口1", "2099-01-01", 28800, "metro"),
    "string",
  );
});
test("bus midpoint estimate, both directions, bus to metro and unverified stop", () => {
  const bus = (t: number) => route("1065600460", "1005700060", day, t, "bus");
  assert(bus(28800).estimated);
  assert.deepEqual(
    bus(28800).legs.map((l) => l.seconds),
    [270, 246],
  );
  assert.equal(bus(46800).legs[0].seconds, 525);
  assert.equal(
    route("1064100120", "1065600420", dates[1], 36000, "bus").legs[0].seconds,
    450,
  );
  const pair = route("1065600460", "頂溪站出口1", day, 28800, "both");
  assert(pair.estimated);
  assert.deepEqual(
    pair.legs.map((l) => l.seconds),
    [270, 246, 30, 120, 114, 428, 120],
  );
  for (const [a, b, t] of [
    ["1005700060", "1065600460", 28800],
    ["1065600360", "1005700060", 28800],
    ["1065600460", "1005700060", 68400],
  ] as const)
    assert.equal(typeof trip(a, b, day, t, "bus"), "string");
});
test("all metro pairs at four windows and schedule integrity", () => {
  let count = 0;
  for (const row of schedule) {
    assert.equal(row.schedules.length, 2);
    for (const table of row.schedules)
      for (const list of Object.values(table)) {
        count += list.length;
        assert(
          list.every(
            (m, i) => m >= 360 && m < 1620 && (!i || list[i - 1] <= m),
          ),
        );
      }
  }
  assert.equal(count, 12065);
  for (const t of [8, 13, 18, 10]) {
    const stations = transitStops.slice(0, 10);
    for (const a of stations)
      for (const b of stations) {
        const r = route(a.id, b.id, dates[t === 10 ? 1 : 0], t * 3600, "metro");
        assert(r.seconds >= 0 && r.seconds <= 3600);
      }
  }
});
