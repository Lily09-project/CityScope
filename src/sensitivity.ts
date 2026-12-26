import { rank, type Needs, type Ranked } from "./recommendation.ts";
import { limits, type Limit, type Snapshot } from "./selection.ts";

// The largest value each condition accepts.
export const caps: Record<Limit, number> = {
  minutes: 360,
  metro: 1500,
  park: 1200,
  library: 1500,
  budget: 10000000,
};
// The smallest whole limit that still admits this place.
export function needed(r: Ranked, key: Limit, n: Needs) {
  if (key === "budget") return r.price > 0 ? r.price + Number(n.under) : null;
  const value = key === "minutes" ? r.seconds : r[key];
  if (value === null || !Number.isFinite(value)) return null;
  if (key === "minutes")
    return Math.max(
      1,
      n.exclusive ? Math.floor(value / 60) + 1 : Math.ceil(value / 60),
    );
  return Math.max(1, Math.ceil(value));
}
export function at(base: Snapshot, key: Limit, value: number) {
  const fits = rank(
    base.rows,
    { ...base.needs, [key]: value },
    base.prices,
  ).filter((r) => r.score !== null);
  return { count: fits.length, top: fits[0] };
}
// One condition at a time, with every other condition left as it is.
export function study(base: Snapshot) {
  const n = base.needs;
  const leader = base.rows[0]?.score === null ? undefined : base.rows[0];
  return (Object.keys(limits) as Limit[]).map((key) => {
    const current = n[key];
    const issue =
      key === "minutes" && !n.minutes
        ? "未設定通勤條件"
        : key === "budget" && !base.rows.some((r) => r.price > 0)
          ? "尚未填報價"
          : "";
    const needs = issue
      ? []
      : rank(base.rows, { ...n, [key]: caps[key] }, base.prices)
          .filter((r) => r.score !== null)
          .map((r) => needed(r, key, n)!)
          .sort((a, b) => a - b);
    const over = current ? needs.filter((v) => v > current) : [];
    return {
      key,
      current,
      issue,
      // Places kept out by this condition alone.
      blocked: over.length,
      next: over[0] ?? null,
      leader: !issue && leader ? needed(leader, key, n) : null,
      needs,
      stops: [...new Set(current ? [...needs, current] : needs)].sort(
        (a, b) => a - b,
      ),
    };
  });
}
export type Study = ReturnType<typeof study>[number];

// Each preference five points up or down, the others scaled to fit.
export function weightTrials(base: Snapshot) {
  const n = base.needs,
    top = base.rows[0];
  if (!top || top.score === null) return [];
  const sum = n.weights.reduce((a, b) => a + b, 0);
  return n.weights.flatMap((w, axis) =>
    !w || w === sum
      ? []
      : [-5, 5].flatMap((step) => {
          const next = (100 * w) / sum + step;
          if (next < 0 || next > 100) return [];
          const weights = n.weights.map((v, j) =>
            j === axis ? next : (v * (100 - next)) / (sum - w),
          );
          const first = rank(base.rows, { ...n, weights }, base.prices)[0];
          return [{ axis, step, first, same: first.p.id === top.p.id }];
        }),
  );
}
