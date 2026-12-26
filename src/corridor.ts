import { trip, dates, transitStops, version } from "./transit.ts";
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
