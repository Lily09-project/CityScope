import { trip, dates, transitStops, version } from "./transit.ts";
import { schedule } from "./transitSchedule.ts";
export const stations = transitStops.slice(0, 10);
export const cityOf = (s: string) => (/^(板橋站|頂溪站)/.test(s) ? "f" : "a");
const name = (s: string) => s.replace(/出口\d+|M4/, "");
export function shard(city: string, walk: string) {
  const rows = schedule.filter((s) => cityOf(s.origin) === city);
  return {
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
  load: (city: string) => Promise<unknown>,
) {
  const cities = cityOf(a) === "a" && cityOf(b) === "a" ? ["a"] : ["a", "f"];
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
