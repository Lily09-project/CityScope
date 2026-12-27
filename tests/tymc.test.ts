import test from "node:test";
import assert from "node:assert/strict";
import { corridor, journey, shard, stations } from "../src/corridor.ts";
import { dates } from "../src/transit.ts";
import { networkIds, networks, type City } from "../src/network.ts";
import { airport, ride, trains, updated } from "../src/tymc.ts";
const load = async (c: City) => shard(c, "walk");
const at = (text: string) => {
  const [h, m] = text.split(":").map(Number);
  return h * 60 + m;
};
test("the timetable holds every published call and runs forward in time", () => {
  assert.equal(updated.replaceAll("-", ""), networks.tymc.version);
  assert.equal(airport.length, 22);
  assert.equal(trains.length, 600);
  // The last call of a train is a running time, all others are published times.
  const cut = trains.filter((t) => t.calls.at(-1)!.id !== t.to);
  assert.equal(cut.length, 4);
  assert.equal(
    trains.reduce((n, t) => n + t.calls.length, 0) - (600 - cut.length),
    7402,
  );
  const known = new Set(airport.map((s) => s.code));
  for (const t of trains)
    for (const [i, c] of t.calls.entries()) {
      assert(known.has(c.id) && c.leave >= c.arrive);
      if (i) assert(c.arrive > t.calls[i - 1].leave);
    }
});
test("departures match times copied from the source page", () => {
  const leaves = (id: string, to: string, day: number, express: boolean) =>
    trains
      .filter((t) => t.day === day && t.to === to && t.express === express)
      .flatMap((t) => t.calls.filter((c) => c.id === id).map((c) => c.leave))
      .sort((a, b) => a - b);
  const weekday = leaves("A1", "A13", 0, true);
  assert.deepEqual(
    weekday.slice(0, 9),
    "05:30 06:00 06:30 06:45 07:15 07:30 07:45 08:15 08:30".split(" ").map(at),
  );
  assert.equal(weekday.at(-1), at("23:00"));
  assert.deepEqual(
    leaves("A1", "A13", 0, false),
    "18:04 18:19 18:34 23:23 23:38".split(" ").map(at),
  );
  assert.deepEqual(
    leaves("A1", "A13", 1, true).slice(0, 6),
    "05:30 06:00 06:15 06:30 06:45 07:00".split(" ").map(at),
  );
});
test("the first arrival wins, and nothing is offered after the last train", () => {
  // The 08:13 local reaches the airport after the 08:15 express.
  const best = ride("A1", "A12", 0, at("08:05") * 60)!;
  assert.equal(best.train.express, true);
  assert.equal(best.leave, at("08:15") * 60);
  // Expresses do not stop at Sanchong.
  assert.equal(ride("A2", "A12", 0, 28800)!.train.express, false);
  for (const day of [0, 1])
    for (const a of airport)
      for (const b of airport)
        if (a !== b) {
          assert(ride(a.code, b.code, day, 8 * 3600));
          assert.equal(ride(a.code, b.code, day, 26 * 3600), null);
        }
});
test("journeys join both networks once, in order and without gaps", async () => {
  for (const date of dates)
    for (const hour of [8, 13, 18])
      for (const a of ["tymc:A1", "tymc:A9", "tymc:A18", "tymc:A22"])
        for (const { id: b } of stations)
          for (const [from, to] of [
            [a, b],
            [b, a],
          ]) {
            const r = await journey(from, to, date, hour * 3600, "walk", load);
            assert(typeof r !== "string", from + to);
            assert.equal(
              r.legs.reduce((n, l) => n + l.seconds, 0),
              r.seconds,
            );
            assert(r.legs.every((l) => l.seconds >= 0));
            const links = r.legs.filter((l) => l.line === "站際步行估時");
            assert.equal(links.length, 1);
            assert.equal(links[0].seconds, 900);
          }
  // 高鐵桃園 08:02 to 台北車站 09:11, 15 minutes on foot, then the 09:27 to 忠孝新生.
  const r = await journey(
    "tymc:A18",
    "忠孝新生站出口2",
    dates[0],
    8 * 3600,
    "walk",
    load,
  );
  assert(typeof r !== "string");
  assert.deepEqual(
    r.legs.map((l) => l.seconds),
    [120, 0, 4140, 900, 60, 172, 120],
  );
});
test("each network keeps working without the other", async () => {
  const broken = async () => {
    throw Error("missing");
  };
  const alone = await journey(
    "tymc:A18",
    "tymc:A1",
    dates[0],
    28800,
    "walk",
    broken,
  );
  assert.equal(typeof alone, "object");
  await assert.rejects(
    journey("tymc:A18", stations[0].id, dates[0], 28800, "walk", broken),
  );
  const [a, b] = stations.map((s) => s.id);
  assert.deepEqual(
    await journey(a, b, dates[0], 28800, "walk", load),
    await corridor(a, b, dates[0], 28800, "walk", load),
  );
  assert.equal(
    await journey("tymc:A1", "tymc:A2", "2026-01-01", 28800, "walk", load),
    "未涵蓋此服務日或時刻",
  );
  await assert.rejects(
    journey("tymc:A99", stations[0].id, dates[0], 28800, "walk", load),
  );
});
test("commute links stay free of the airport line", () => {
  assert.deepEqual(
    networkIds.filter((id) => !networks[id].modes.length),
    ["tymc"],
  );
});
