import test from "node:test";
import assert from "node:assert/strict";
import { readCommute, writeCommute } from "../src/commuteShare.ts";
import { hours, slots, times } from "../src/commuting.ts";
import { transitStops as stops, version } from "../src/transit.ts";
const walk = "2026-12-22T21:21:12Z";
const goals = [
  { point: stops[3], time: 0 },
  { point: stops[10], time: 3 },
];
const link = writeCommute([stops[0], stops[5]], goals, "both", walk);
const old = (rest: string, v = version + walk) =>
  readCommute(
    "v=" + encodeURIComponent(v) + rest.replaceAll("|", "%7C"),
    walk,
  )!;
test("time windows keep their order and hour", () => {
  assert.equal(slots.length, times.length);
  slots.forEach((slot, i) => {
    assert.equal(Number(slot.slice(2)), hours[i]);
    assert.equal(slot.startsWith("we"), times[i].startsWith("假日"));
  });
});
test("a link round trips with its networks named", () => {
  const r = readCommute(link, walk)!;
  assert.deepEqual(r.origins, [stops[0], stops[5]]);
  assert.deepEqual(r.goals, goals);
  assert.deepEqual([r.mode, r.missing, r.changed, r.over], ["both", [], [], 0]);
  assert(r.usable && !r.reset);
  const q = new URLSearchParams(link);
  assert.equal(q.get("o"), "trtc:板橋站出口1");
  assert.match(q.get("net")!, /^trtc@[^,]+,tpebus@[^,]+$/);
  const onFoot = writeCommute([stops[0]], goals, "walk", walk);
  assert.equal(new URLSearchParams(onFoot).has("net"), false);
  assert.deepEqual(readCommute(onFoot, walk)!.changed, []);
});
test("an updated network is named, and unrelated ones do not matter", () => {
  const busUpdated = link.replace("tpebus%40B22", "tpebus%40B21");
  assert.notEqual(busUpdated, link);
  const r = readCommute(busUpdated, walk)!;
  assert.deepEqual(r.changed, ["臺北市公車 22 路"]);
  assert.deepEqual(r.origins, [stops[0], stops[5]]);
  assert.deepEqual(readCommute(link, "newer")!.changed, ["步行路網"]);
  const metro = writeCommute([stops[0]], goals.slice(0, 1), "metro", walk);
  assert.doesNotMatch(metro, /tpebus/);
  assert.deepEqual(readCommute(metro, walk)!.changed, []);
});
test("links from 1.7.0 still open, also after a data update", () => {
  const rest = "&m=metro&o=板橋站出口1&d=台北車站M4|2&d=1005700060|0";
  const same = old(rest);
  assert(same.usable && !same.reset && !same.missing.length);
  assert.deepEqual(same.changed, []);
  assert.deepEqual(
    same.goals.map((g) => [g.point.id, g.time]),
    [
      ["台北車站M4", 2],
      ["1005700060", 0],
    ],
  );
  const later = old(rest, "TRTC-older");
  assert.deepEqual(later.changed, ["路網或班表"]);
  assert.deepEqual(later.goals, same.goals);
  // A bare id is not accepted in the new format, nor a prefixed one in the old format.
  assert.equal(
    readCommute("f=2&m=both&o=板橋站出口1&d=x", walk)!.usable,
    false,
  );
  assert.equal(old("&m=both&o=trtc:板橋站出口1&d=x|0").usable, false);
});
test("missing stops, excess stops and bad values are reported", () => {
  assert.equal(readCommute("", walk), null);
  assert.equal(readCommute("o=trtc:板橋站出口1", walk), null);
  const partial = readCommute(link + "&o=tymc:A12", walk)!;
  assert(partial.usable);
  assert.deepEqual(partial.missing, ["tymc:A12"]);
  const bad = readCommute(
    "f=2&m=car&walk=" + walk + "&o=trtc:板橋站出口1&d=trtc:台北車站M4|we99",
    walk,
  )!;
  assert.deepEqual([bad.mode, bad.goals[0].time, bad.reset], ["both", 0, true]);
  assert(old("&m=both&o=板橋站出口1&d=台北車站M4|constructor").reset);
  const many = writeCommute(
    stops.slice(0, 6),
    stops.slice(0, 5).map((point) => ({ point, time: 0 })),
    "both",
    walk,
  );
  const r = readCommute(many, walk)!;
  assert.deepEqual([r.origins.length, r.goals.length, r.over], [4, 3, 4]);
  assert.equal(old("").usable, false);
});
