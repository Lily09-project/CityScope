import { schedule } from "./transitSchedule.ts";
import { networks, type City, type Network } from "./network.ts";

export const dates = ["2026-12-21", "2026-12-20"];
export const version =
  "TRTC-" + networks.trtc.version + "-" + networks.tpebus.version;
type Platform = { id: string; name: string; ll: [number, number] };
export type Stop = Platform & { network: Network; city: City };
const newTaipei = new Set(["板橋站出口1", "頂溪站出口1"]);
const metro: Stop[] = [
  ["板橋站出口1", 121.461838, 25.013314],
  ["龍山寺站出口1", 121.49953, 25.035484],
  ["西門站出口1", 121.507566, 25.042137],
  ["台北車站M4", 121.517345, 25.046485],
  ["忠孝新生站出口2", 121.532065, 25.042103],
  ["頂溪站出口1", 121.515414, 25.012895],
  ["古亭站出口1", 121.522973, 25.025976],
  ["東門站出口1", 121.527994, 25.034157],
  ["大安森林公園站出口1", 121.534442, 25.033693],
  ["中正紀念堂站出口1", 121.517599, 25.033345],
].map(([name, x, y]) => ({
  name: String(name),
  id: String(name),
  ll: [Number(x), Number(y)],
  network: "trtc",
  city: newTaipei.has(String(name)) ? "f" : "a",
}));
const station = (name: string) => name.replace(/出口\d+|M4/, "");
const entrances = new Map(metro.map((s) => [station(s.id), s.id]));
// 22 directional platforms, municipal route 0100002200. See docs/TRANSIT.md.
const bus: Platform[][] = [
  [
    {
      id: "1065600460",
      name: "捷運大安森林公園站",
      ll: [121.5359159, 25.03355],
    },
    { id: "1065600360", name: "信義新生路口", ll: [121.5333698, 25.033641] },
    { id: "1065100260", name: "信義永康街口", ll: [121.5303949, 25.033725] },
    { id: "1005700060", name: "捷運東門站", ll: [121.5277556, 25.034084] },
  ],
  [
    { id: "1064100120", name: "捷運東門站", ll: [121.5268262, 25.034191] },
    {
      id: "1065000320",
      name: "信義永康街口(捷運東門站)",
      ll: [121.5297253, 25.033726],
    },
    { id: "1006100020", name: "信義新生路口", ll: [121.5321735, 25.033583] },
    {
      id: "1065600420",
      name: "捷運大安森林公園站",
      ll: [121.5354237, 25.033529],
    },
  ],
];
const via = ["衡陽路", "松德站"];
export const transitStops: Stop[] = [
  ...metro,
  ...bus.flatMap((stops, i) =>
    stops
      .filter((s) => s.id !== "1065600360")
      .map((s) => ({
        ...s,
        name: s.name + " · 22 往" + via[i],
        network: "tpebus" as const,
        city: "a" as const,
      })),
  ),
];
const names = new Map(transitStops.map((s) => [s.id, s.name]));
const connections: [string, string, number][] = [
  ["1005700060", "東門站出口1", 30],
  ["1065600420", "大安森林公園站出口1", 152],
];
export type Leg = {
  kind: "walk" | "wait" | "ride";
  from: string;
  to: string;
  line: string;
  seconds: number;
};
export type Route = { legs: Leg[]; seconds: number; estimated: boolean };
type Candidate = Route & {
  node: string;
  previous: string;
  rides: number;
  walking: number;
  key: string;
};
const compare = (a: Candidate, b: Candidate) =>
  a.seconds - b.seconds ||
  a.rides - b.rides ||
  a.walking - b.walking ||
  a.key.localeCompare(b.key, "en");
const walk = (
  from: string,
  to: string,
  seconds: number,
  line: string,
): Leg => ({ kind: "walk", from, to, line, seconds });
const lineNames: Record<string, string> = {
  G: "松山新店",
  O: "中和新蘆",
  R: "淡水信義",
  BL: "板南",
};
export function nextTrain(table: Record<string, number[]>, ready: number) {
  let time = Infinity,
    direction = "";
  for (const [dest, list] of Object.entries(table)) {
    let lo = 0,
      hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid] * 60 < ready) lo = mid + 1;
      else hi = mid;
    }
    if (lo < list.length && list[lo] * 60 < time) {
      time = list[lo] * 60;
      direction = dest;
    }
  }
  return { time, direction };
}
export function trip(
  from: string,
  to: string,
  date: string,
  startSeconds: number,
  mode: "metro" | "bus" | "both",
  timetable: typeof schedule = schedule,
): Route | string {
  const day = dates.indexOf(date);
  if (
    day < 0 ||
    !Number.isSafeInteger(startSeconds) ||
    startSeconds < 0 ||
    startSeconds >= 27 * 3600
  )
    return "未涵蓋此服務日或時刻";
  if (!names.has(from) || !names.has(to)) return "起訖點未驗證";
  if (from === to) return { legs: [], seconds: 0, estimated: false };
  const queue: Candidate[] = [
    {
      node: from,
      previous: "",
      legs: [],
      seconds: 0,
      estimated: false,
      rides: 0,
      walking: 0,
      key: from,
    },
  ];
  const visited = new Set<string>();
  while (queue.length) {
    queue.sort(compare);
    const current = queue.shift()!;
    const { node, previous } = current;
    const state = node + "/" + previous;
    if (visited.has(state)) continue;
    visited.add(state);
    const now = startSeconds + current.seconds;
    function extend(
      target: string,
      line: string,
      legs: Leg[],
      estimate = false,
    ) {
      if (visited.has(target + "/" + line)) return;
      queue.push({
        node: target,
        previous: line,
        seconds: current.seconds + legs.reduce((n, l) => n + l.seconds, 0),
        estimated: current.estimated || estimate,
        legs: [...current.legs, ...legs],
        rides: current.rides + legs.filter((l) => l.kind === "ride").length,
        walking:
          current.walking +
          legs.reduce((n, l) => n + (l.kind === "walk" ? l.seconds : 0), 0),
        key: current.key + "/" + line + target,
      });
    }
    if (node === to)
      return {
        legs: current.legs,
        seconds: current.seconds,
        estimated: current.estimated,
      };
    if (entrances.has(node)) {
      const exit = entrances.get(node)!;
      extend(exit, "exit", [walk(node, exit, 120, "站內出站估時")]);
    }
    if (mode !== "bus" && previous !== "exit") {
      for (const s of timetable) {
        if (s.origin !== station(node) || previous === s.line) continue;
        const transfer = entrances.has(node);
        const access = transfer ? (node === "台北車站" ? 360 : 240) : 120;
        const ready = now + access;
        const { time, direction } = nextTrain(s.schedules[day], ready);
        if (!Number.isFinite(time)) continue;
        const line = s.station + " " + lineNames[s.line] + "線往" + direction;
        for (const [target, duration] of Object.entries(s.durations)) {
          extend(target, s.line, [
            walk(
              node,
              s.origin,
              access,
              transfer ? "站內轉乘估時" : "站內進站估時",
            ),
            {
              kind: "wait",
              from: s.origin,
              to: s.origin,
              line,
              seconds: time - ready,
            },
            {
              kind: "ride",
              from: s.origin,
              to: target,
              line,
              seconds: duration,
            },
          ]);
        }
      }
    }
    if (mode === "both" && previous !== "link")
      for (const [stop, exit, seconds] of connections) {
        if (node === stop || node === exit) {
          const target = node === stop ? exit : stop;
          extend(target, "link", [
            walk(names.get(node)!, names.get(target)!, seconds, "站牌轉接步行"),
          ]);
        }
      }
    if (
      mode !== "metro" &&
      previous !== "22" &&
      now >= 6 * 3600 &&
      now < 19 * 3600
    ) {
      for (const [dir, stops] of bus.entries()) {
        const pos = stops.findIndex((s) => s.id === node);
        if (pos < 0) continue;
        const headway = day
          ? 15
          : (now >= 7 * 3600 && now < 9 * 3600) ||
              (now >= 17 * 3600 && now < 19 * 3600)
            ? 9
            : 17.5;
        const wait = headway * 30;
        if (now + wait >= 19 * 3600) continue;
        const line = "22 往" + via[dir] + " · 班距與車程估算";
        let duration = 0;
        for (let j = pos + 1; j < stops.length; j++) {
          const a = stops[j - 1].ll,
            b = stops[j].ll;
          duration +=
            Math.round(
              Math.hypot((a[0] - b[0]) * 100900, (a[1] - b[1]) * 110800) / 4,
            ) + (j === pos + 1 ? 0 : 20);
          if (names.has(stops[j].id))
            extend(
              stops[j].id,
              "22",
              [
                {
                  kind: "wait",
                  from: stops[pos].name,
                  to: stops[pos].name,
                  line,
                  seconds: wait,
                },
                {
                  kind: "ride",
                  from: stops[pos].name,
                  to: stops[j].name,
                  line,
                  seconds: duration,
                },
              ],
              true,
            );
        }
      }
    }
  }
  return mode === "metro" &&
    entrances.has(station(from)) &&
    entrances.has(station(to))
    ? "試辦捷運班表內無可搭班次"
    : "未涵蓋此方向、運具或班次時窗";
}
