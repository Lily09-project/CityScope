import {
  trip,
  dates,
  transitStops,
  version,
  type Leg,
  type Route,
} from "./transit.ts";
import { airport, ride } from "./tymc.ts";
import { schedule } from "./transitSchedule.ts";
import type { City } from "./network.ts";
const network = "trtc";
export const stations = transitStops.filter((s) => s.network === network);
const name = (s: string) => s.replace(/出口\d+|M4/, "");
const homes = new Map(stations.map((s) => [name(s.id), s.city]));
// Unknown stations must fail. Guessing a city would mix two networks.
export function cityOf(s: string): City {
  const city = homes.get(name(s));
  if (!city) throw Error("站點未涵蓋：" + s);
  return city;
}
export function shard(city: City, walk: string) {
  const rows = schedule.filter((s) => cityOf(s.origin) === city);
  return {
    network,
    city,
    walk,
    version,
    dates,
    stops: stations.filter((s) => cityOf(s.id) === city),
    rows,
    crossings: rows.flatMap((s) =>
      Object.keys(s.durations)
        .filter((d) => cityOf(d) !== city)
        .map((d) => [s.station, s.origin, d]),
    ),
  };
}
export async function corridor(
  a: string,
  b: string,
  date: string,
  start: number,
  walk: string,
  load: (city: City) => Promise<unknown>,
) {
  // Trips outside Taipei still cross its lines.
  const cities = new Set<City>(["a", cityOf(a), cityOf(b)]);
  const rows: typeof schedule = [];
  for (const city of cities) {
    const part = await load(city);
    const expected = shard(city, walk);
    if (JSON.stringify(part) !== JSON.stringify(expected))
      throw Error("城市分片與路網不符");
    rows.push(...expected.rows);
  }
  const available = new Set(rows.map((s) => s.origin));
  if (!available.has(name(a)) || !available.has(name(b)))
    throw Error("站點未涵蓋");
  return trip(
    a,
    b,
    date,
    start,
    "metro",
    rows.map((s) => ({
      ...s,
      durations: Object.fromEntries(
        Object.entries(s.durations).filter(([d]) => available.has(d)),
      ),
    })),
  );
}

const gate = 120;
// The operators state 10 to 15 minutes between the two Taipei Main Stations.
const link = 900;
const hub = "台北車站M4";
const airportStops = new Map(airport.map((s) => [s.id, s]));
const step = (
  from: string,
  to: string,
  line: string,
  seconds: number,
): Leg => ({
  kind: "walk",
  from,
  to,
  line,
  seconds,
});
function board(from: string, to: string, day: number, ready: number) {
  const best = ride(from, to, day, ready);
  if (!best) return null;
  const name = (code: string) => airportStops.get("tymc:" + code)!.name;
  const line =
    "機場捷運" +
    (best.train.express ? "直達車" : "普通車") +
    "往" +
    name(best.train.to);
  const legs: Leg[] = [
    {
      kind: "wait",
      from: name(from),
      to: name(from),
      line,
      seconds: best.leave - ready,
    },
    {
      kind: "ride",
      from: name(from),
      to: name(to),
      line,
      seconds: best.arrive - best.leave,
    },
  ];
  return legs;
}
/** Joins the airport line and the Taipei lines at Taipei Main Station. */
export async function journey(
  a: string,
  b: string,
  date: string,
  start: number,
  walk: string,
  load: (city: City) => Promise<unknown>,
): Promise<Route | string> {
  const from = airportStops.get(a),
    to = airportStops.get(b);
  if (!from && !to) return corridor(a, b, date, start, walk, load);
  const day = dates.indexOf(date);
  if (day < 0) return "未涵蓋此服務日或時刻";
  const legs: Leg[] = [];
  const now = () => legs.reduce((n, l) => n + l.seconds, start);
  const taipei = async (x: string, y: string, time: number) =>
    x === y ? [] : await corridor(x, y, date, time, walk, load);
  const none = "此時段沒有可搭的機場捷運班次";
  if (a === b) return { legs, seconds: 0, estimated: false };
  if (!from) {
    const first = await taipei(a, hub, start);
    if (typeof first === "string") return first;
    // The walk between the stations replaces leaving through the gates.
    if ("legs" in first) legs.push(...first.legs.slice(0, -1));
    legs.push(step("北捷台北車站", "機捷台北車站", "站際步行估時", link));
  } else if (from.code !== "A1" || to)
    legs.push(step(from.name, from.name, "站內進站估時", gate));
  const start1 = from?.code ?? "A1",
    end1 = to?.code ?? "A1";
  if (start1 !== end1) {
    const train = board(start1, end1, day, now());
    if (!train) return none;
    legs.push(...train);
  }
  if (!to) {
    legs.push(step("機捷台北車站", "北捷台北車站", "站際步行估時", link));
    const rest = await taipei(hub, b, now() - gate);
    if (typeof rest === "string") return rest;
    if ("legs" in rest) legs.push(...rest.legs.slice(1));
  } else if (start1 !== end1)
    legs.push(step(to.name, to.name, "站內出站估時", gate));
  return { legs, seconds: now() - start, estimated: false };
}
