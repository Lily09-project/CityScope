import test from "node:test";
import assert from "node:assert/strict";
import { corridor, stations, shard, cityOf } from "../src/corridor.ts";
import { dates, trip } from "../src/transit.ts";
import { schedule } from "../src/transitSchedule.ts";
import { networks, refOf, type City } from "../src/network.ts";
import { transitStops, version } from "../src/transit.ts";
const load = async (c: City) => shard(c, "walk");
test("regional journeys match full graph and each timed segment", async () => {
  let same = 0,
    cross = 0;
  for (const day of dates)
    for (const hour of [8, 13, 18, 23, 24, 26])
      for (const { id: a } of stations)
        for (const { id: b } of stations) {
          if (a === b) continue;
          let time = hour * 3600;
          const r = await corridor(a, b, day, time, "walk", load);
          const full = trip(a, b, day, time, "metro");
          assert.equal(
            typeof r === "string" ? r : r.seconds,
            typeof full === "string" ? full : full.seconds,
          );
          if (typeof r === "string") continue;
          if (hour === 8 && day === dates[0])
            cityOf(a) === cityOf(b) ? same++ : cross++;
          for (const l of r.legs) {
            time += l.seconds;
            if (l.kind === "walk")
              assert.equal(
                l.seconds,
                l.line.includes("轉乘")
                  ? l.from === "台北車站"
                    ? 360
                    : 240
                  : 120,
              );
            if (l.kind === "ride")
              assert(
                schedule.some(
                  (s) =>
                    s.origin === l.from &&
                    s.durations[l.to] === l.seconds &&
                    l.line.startsWith(s.station),
                ),
              );
            if (l.kind === "wait")
              assert(
                schedule.some(
                  (s) =>
                    s.origin === l.from &&
                    l.line.startsWith(s.station) &&
                    Object.entries(s.schedules[dates.indexOf(day)]).some(
                      ([dir, minutes]) =>
                        l.line.endsWith(dir) && minutes.includes(time / 60),
                    ),
                ),
              );
          }
          assert.equal(time - hour * 3600, r.seconds);
        }
  assert(same >= 30 && cross >= 10);
});
test("missing, disabled or stale city isolates affected routes", async () => {
  const [a, b, c] = stations.map((s) => s.id);
  for (const broken of [
    null,
    shard("f", "older"),
    { ...shard("f", "walk"), stops: [] },
  ]) {
    const partial = async (k: City) => (k === "f" ? broken : load(k));
    await assert.rejects(corridor(a, c, dates[0], 28800, "walk", partial));
    assert.equal(
      typeof (await corridor(b, c, dates[0], 28800, "walk", partial)),
      "object",
    );
  }
});
test("every stop belongs to one network and city, unknown stations fail", () => {
  assert.equal(version, "TRTC-20261003-B22-20261223-1");
  assert.equal(new Set(transitStops.map(refOf)).size, transitStops.length);
  assert(transitStops.every((s) => Object.hasOwn(networks, s.network)));
  assert.deepEqual(
    stations.filter((s) => cityOf(s.id) === "f").map((s) => s.name),
    ["板橋站出口1", "頂溪站出口1"],
  );
  assert.equal(stations.length, 10);
  for (const s of schedule) assert(["a", "f"].includes(cityOf(s.origin)));
  assert.throws(() => cityOf("桃園機場站"));
});
