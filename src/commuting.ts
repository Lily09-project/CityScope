import { dates, transitStops, trip } from "./transit.ts";
import type { XY } from "./model.ts";
import type { Walk, WalkRoute, Tree } from "./walk.ts";
export type Point = { id: string; name: string; ll: XY; private?: boolean };
export const times = ["平日 08:00", "平日 13:00", "平日 18:00", "假日 10:00"];
export const hours = [8, 13, 18, 10];
// Shared links name the time window, so reordering the list above stays safe.
export const slots = ["wd08", "wd13", "wd18", "we10"];
export type Goal = {
  point: Point;
  limit: number;
  weekly: number;
  required: boolean;
  time: number;
};
export type Mode = "walk" | "metro" | "bus" | "both";
type Journey = Exclude<ReturnType<typeof trip>, string>;
export type Result = Journey & { paths: WalkRoute[]; start: XY; end: XY };
const same = (a: XY, b: XY) => a[0] === b[0] && a[1] === b[1];
const foot = (r: WalkRoute, from: string, to: string) => ({
  kind: "walk" as const,
  line: Math.round(r.meters) + " m · 路網步行",
  from,
  to,
  seconds: r.seconds,
});
type Source = Journey & { ll: XY; name: string; path?: WalkRoute };
export function planner(g: Walk) {
  const cache = new Map<string, ReturnType<typeof build>>();
  const roots = new Map<string, Tree | null>();
  function build(origin: Point, index: number, mode: Mode) {
    const id = origin.ll.join("/");
    if (!roots.has(id)) {
      if (roots.size >= 4) roots.delete(roots.keys().next().value!);
      roots.set(id, g.from(origin.ll));
    }
    const tree = roots.get(id);
    const start = hours[index] * 3600;
    const date = dates[index === 3 ? 1 : 0];
    const options: Source[] = [
      {
        ll: origin.ll,
        name: origin.name,
        seconds: 0,
        estimated: false,
        legs: [],
      },
    ];
    if (mode !== "walk") {
      const starts = transitStops
        .flatMap((s) => {
          if (
            (mode === "metro" && /^\d/.test(s.id)) ||
            (mode === "bus" && !/^\d/.test(s.id))
          )
            return [];
          const path = tree?.route(s.ll);
          if (same(s.ll, origin.ll))
            return [
              { s, seconds: 0, path: undefined as WalkRoute | undefined },
            ];
          if (!path || path.meters > 1200) return [];
          return [{ s, seconds: path.seconds, path }];
        })
        .sort((a, b) => a.seconds - b.seconds);
      for (const dest of transitStops) {
        let best: Source | undefined;
        for (const { s, seconds, path } of starts) {
          if (s.id === dest.id) continue;
          const route = trip(s.id, dest.id, date, start + seconds, mode);
          if (
            typeof route === "string" ||
            !route.legs.some((l) => l.kind === "ride")
          )
            continue;
          const total = seconds + route.seconds;
          if (best && best.seconds <= total) continue;
          best = {
            ll: dest.ll,
            name: dest.name,
            seconds: total,
            estimated: route.estimated,
            path,
            legs: [
              ...(path ? [foot(path, origin.name, s.name)] : []),
              ...route.legs,
            ],
          };
        }
        if (best) options.push(best);
      }
    }
    const reach = options.length === 1 ? tree : g.multi(options);
    const grid = () => reach?.grid() ?? [];
    function route(dest: Point, via?: XY): Result | string {
      const last = reach?.route(dest.ll);
      const direct = options.find((s) => same(s.ll, dest.ll));
      const source = options.find((s) =>
        same(s.ll, via ?? last?.via ?? dest.ll),
      );
      if (
        !via &&
        direct &&
        (!last || !source || direct.seconds <= source.seconds + last.seconds)
      ) {
        return {
          ...direct,
          start: origin.ll,
          end: direct.ll,
          paths: direct.path ? [direct.path] : [],
        };
      }
      if (!last || !source || !same(source.ll, last.via))
        return "未能接入試辦路網或缺少可通行路段";
      return {
        legs: [
          ...source.legs,
          ...(last.seconds ? [foot(last, source.name, dest.name)] : []),
        ],
        estimated: source.estimated,
        seconds: source.seconds + last.seconds,
        paths: [
          ...(source.path ? [source.path] : []),
          ...(last.seconds ? [last] : []),
        ],
        start: origin.ll,
        end: source.ll,
      };
    }
    return { grid, route };
  }
  return (origin: Point, index: number, mode: Mode) => {
    const key = [origin.id, ...origin.ll, index, mode].join("/");
    if (!cache.has(key)) {
      if (cache.size >= 12) cache.delete(cache.keys().next().value!);
      cache.set(key, build(origin, index, mode));
    }
    return cache.get(key)!;
  };
}
export function assess(matrix: (Result | string)[][], goals: Goal[]) {
  const rows = matrix.map((routes, i) => {
    const reasons = routes.map((r, j) =>
      typeof r === "string"
        ? r
        : r.estimated
          ? "班距估算，待確認"
          : r.seconds > goals[j].limit * 60
            ? "超時"
            : "符合",
    );
    const required = goals.flatMap((g, j) =>
      g.required && g.weekly > 0 ? [reasons[j]] : [],
    );
    const status = required.includes("超時")
      ? "超時"
      : required.some((r) => r !== "符合")
        ? "待確認"
        : "符合";
    return { i, status, reasons, routes };
  });
  const eligible = rows.filter((r) => r.status === "符合");
  const common = goals.map(
    (g, j) =>
      g.weekly > 0 &&
      eligible.length > 0 &&
      eligible.every((r) => {
        const x = r.routes[j];
        return typeof x !== "string" && !x.estimated;
      }),
  );
  const total = goals.reduce((n, g) => n + g.weekly, 0);
  const covered = goals.reduce((n, g, j) => n + (common[j] ? g.weekly : 0), 0);
  const ranking =
    eligible.length >= 2 && covered
      ? eligible
          .map((r) => ({
            i: r.i,
            seconds: r.routes.reduce(
              (n, x, j) =>
                n +
                (common[j] && typeof x !== "string"
                  ? goals[j].weekly * x.seconds
                  : 0),
              0,
            ),
          }))
          .sort((a, b) => a.seconds - b.seconds)
      : [];
  return { rows, common, total, covered, ranking };
}

/** Seconds left under the one-way limit. An estimate cannot establish a margin. */
export function timeMargin(route: Result | string, limitMinutes: number) {
  return typeof route === "string" || route.estimated
    ? null
    : limitMinutes * 60 - route.seconds;
}

export function rankPair(
  matrix: (Result | string)[][],
  goals: [Goal, Goal],
  fair = false,
) {
  return matrix
    .flatMap((row, i) => {
      const [a, b] = row;
      if (
        !a ||
        !b ||
        typeof a === "string" ||
        typeof b === "string" ||
        a.estimated ||
        b.estimated ||
        a.seconds > goals[0].limit * 60 ||
        b.seconds > goals[1].limit * 60
      )
        return [];
      return [
        {
          i,
          gap: Math.abs(a.seconds - b.seconds),
          slowest: Math.max(a.seconds, b.seconds),
          total: a.seconds + b.seconds,
        },
      ];
    })
    .sort(
      (a, b) =>
        (fair ? a.gap - b.gap : 0) ||
        a.slowest - b.slowest ||
        a.total - b.total,
    );
}

export function suggestLimits(
  matrix: (Result | string)[][],
  goals: [Goal, Goal],
) {
  return matrix
    .flatMap(([a, b], i) => {
      if (
        !a ||
        !b ||
        typeof a === "string" ||
        typeof b === "string" ||
        a.estimated ||
        b.estimated
      )
        return [];
      const limits = [a, b].map((r, j) =>
        Math.max(goals[j].limit, Math.ceil(r.seconds / 60)),
      );
      const extra = limits[0] + limits[1] - goals[0].limit - goals[1].limit;
      return limits.some((v) => v > 360)
        ? []
        : [{ i, limits, extra, slowest: Math.max(a.seconds, b.seconds) }];
    })
    .sort((a, b) => a.extra - b.extra || a.slowest - b.slowest)[0];
}
export function monthlyTrip(
  routes: (Result | string)[],
  days: number | [number, number],
  fares: string[],
) {
  if (
    routes.length !== 2 ||
    routes.some((r) => typeof r === "string" || r.estimated)
  )
    return null;
  const counts = typeof days === "number" ? [days, days] : days;
  if (counts.some((n) => !Number.isInteger(n) || n < 0 || n > 31)) return null;
  const seconds = routes.reduce(
    (n, r, i) => n + (typeof r === "string" ? 0 : r.seconds) * counts[i] * 2,
    0,
  );
  const amount =
    fares.length === 2 &&
    fares.every((x, i) => !counts[i] || /^\d{1,5}$/.test(x))
      ? fares.reduce(
          (n, x, i) => n + (counts[i] ? Number(x) * counts[i] * 2 : 0),
          0,
        )
      : null;
  return { seconds, amount };
}
