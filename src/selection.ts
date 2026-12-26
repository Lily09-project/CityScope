import {
  features,
  rank,
  validate,
  type Cell,
  type Needs,
  type Ranked,
} from "./recommendation.ts";
import type { Data, Place } from "./model.ts";
import { version } from "./transit.ts";

export function scopeKey(data: Data, size: number, places: Place[], n: Needs) {
  return JSON.stringify([
    data.checked,
    data.model,
    data.revision,
    data.sha256,
    data.extension?.checked,
    size,
    size ? n.area : places.map((p) => [p.id, p.xy, p.ll, p.name]),
    n.minutes ? [version, n.destination, n.time, n.mode] : null,
  ]);
}
export type Snapshot = {
  key: string;
  ids: string[];
  versions: { walk: string; library: string; transit: string };
  needs: Needs;
  prices: Record<string, number>;
  rows: Ranked[];
};
export function snapshot(
  key: string,
  walk: string,
  library: string,
  needs: Needs,
  prices: Record<string, number>,
  cells: Cell[],
): Snapshot {
  return {
    key,
    ids: cells.map((c) => c.p.id),
    versions: { walk, library, transit: version },
    needs,
    prices,
    rows: rank(cells, needs, prices),
  };
}
export function differences(a: Snapshot, b: Snapshot) {
  if (
    a.key !== b.key ||
    JSON.stringify(a.versions) !== JSON.stringify(b.versions) ||
    a.needs.unit !== b.needs.unit ||
    a.needs.cost !== b.needs.cost ||
    a.ids.length !== b.ids.length ||
    a.ids.some((id, i) => b.ids[i] !== id || a.prices[id] !== b.prices[id])
  )
    throw Error("掃描範圍、版本或報價不同，請重新確認選址");
  const prior = new Map(
    a.rows.map((r, i) => [
      r.p.id,
      { r, place: r.score === null ? null : i + 1 },
    ]),
  );
  const changes = b.rows.map((after, i) => {
    const { r: before, place: from } = prior.get(after.p.id)!;
    const to = after.score === null ? null : i + 1;
    return { before, after, from, to };
  });
  return {
    added: changes.filter((x) => !x.from && x.to),
    removed: changes.filter((x) => x.from && !x.to),
    missing: changes.filter((x) => x.after.missing.length),
    moved: changes.filter((x) => x.from && x.to && x.from !== x.to),
    changes,
  };
}
export const limits = {
  minutes: "通勤（分）",
  metro: "捷運（公尺）",
  park: "公園（公尺）",
  library: "圖書館（公尺）",
  budget: "預算（元）",
};
export type Limit = keyof typeof limits;
export function adjust(n: Needs, key: Limit | number, value: number) {
  const next =
    typeof key === "number"
      ? { ...n, weights: n.weights.map((w, i) => (i === key ? value : w)) }
      : { ...n, [key]: value };
  const issue = validate(next);
  if (issue) throw Error(issue);
  if (key === "minutes" && !value)
    throw Error("取消通勤限制請回到需求條件，清空單程分鐘數並重新確認。");
  if (key === "minutes" && !n.minutes && value)
    throw Error("請先設定目的地和通勤限制，再確認選址。");
  if (
    typeof key === "number"
      ? !features[key] || value === n.weights[key]
      : value === n[key]
  )
    throw Error("請填入不同的數值。");
  return next;
}
export function factors(a: Needs, b: Needs, before: Ranked, after: Ranked) {
  const total = (n: Needs) => n.weights.reduce((x, y) => x + y);
  return features
    .map((name, i) => {
      const prev = before.points[i],
        next = after.points[i];
      return {
        name,
        values: [before.values[i], after.values[i]],
        weights: [
          (100 * a.weights[i]) / total(a),
          (100 * b.weights[i]) / total(b),
        ],
        points: [prev, next],
        delta: prev === null || next === null ? null : next - prev,
      };
    })
    .filter((f) => f.weights.some((w) => w > 0));
}
