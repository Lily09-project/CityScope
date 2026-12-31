import { amount } from "./budget.ts";
import { distance, type Place } from "./model.ts";
import type { Result } from "./commuting.ts";
type Leg = Result | string;
export function seconds(leg: Leg) {
  return typeof leg === "string" || leg.estimated ? null : leg.seconds;
}
export function familyRank(routes: Leg[][], limits: number[]) {
  return routes
    .flatMap((row, i) => {
      const times = row.map(seconds);
      if (
        row.length !== 3 ||
        times.some((s, j) => s === null || s > limits[j] * 60)
      )
        return [];
      return [
        {
          i,
          longest: Math.max(...(times as number[])),
          total: (times as number[]).reduce((a, b) => a + b, 0),
        },
      ];
    })
    .sort((a, b) => a.longest - b.longest || a.total - b.total);
}
export function costs(
  income: string,
  fixed: string,
  savings: string,
  fields: string[],
  fare: number | null,
) {
  const [pay, bills, save, rent, , agent, move] = [
    income,
    fixed,
    savings,
    ...fields,
  ].map((s) => amount(s));
  return {
    cap:
      pay && bills != null && save != null && fare != null
        ? pay - bills - save - fare
        : null,
    annual:
      rent != null && agent != null && move != null && fare != null
        ? (rent + fare) * 12 + agent + move
        : null,
  };
}
export function viewing(pins: Place[], first: number) {
  const start = pins[first];
  if (!start || pins.length > 4) return null;
  let best: Place[] = [],
    length = Infinity;
  function visit(path: Place[], rest: Place[], n: number) {
    if (!rest.length && n < length) {
      length = n;
      best = path;
    }
    for (const p of rest)
      visit(
        [...path, p],
        rest.filter((q) => q !== p),
        n + distance(path.at(-1)!.xy, p.xy),
      );
  }
  visit(
    [start],
    pins.filter((p) => p !== start),
    0,
  );
  return { best, length };
}
export const notebookKey = "cityscope-viewings-1";
export type Note = Partial<Record<import("./board.ts").Field, string>>;
export function notes(): Record<string, Note> {
  try {
    const data = JSON.parse(localStorage.getItem(notebookKey) ?? "{}");
    if (
      data &&
      typeof data === "object" &&
      !Array.isArray(data) &&
      Object.values(data).every(
        (x) =>
          x &&
          typeof x === "object" &&
          Object.values(x).every((s) => typeof s === "string"),
      )
    )
      return data;
  } catch {}
  return {};
}
export function updateNote(id: string, change: Note) {
  const data = notes();
  data[id] = { ...data[id], ...change };
  try {
    localStorage.setItem(notebookKey, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
