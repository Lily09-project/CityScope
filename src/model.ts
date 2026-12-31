import { project, unproject } from "./projection.ts";
import { tileStore, validManifest, type Manifest } from "./tiles.ts";
export type XY = [number, number];
export type Kind = "metro" | "bike" | "parks";
export type Place = {
  name: string;
  id: string;
  ll: XY;
  xy: XY;
  kind: Kind | "pin";
  enabled?: boolean;
};
export type Data = {
  extension?: import("./twin.ts").NewTaipei;
  schema: number;
  revision?: string;
  retained?: string[];
  parkCheck?: {
    reason?: "format" | "coverage" | "quality" | "network" | "timeout" | "429";
    source: string;
    checked: string;
    state: "reuse" | "fallback" | "loaded";
  };
  sources?: Record<string, { url: string; rows: number; fetched: string }>;
  model: string;
  checked: string;
  bikeTime: string;
  sha256: Record<string, string>;
  stats: Record<string, number[]>;
  city: XY[][];
  areas: Record<string, XY[][]>;
  food: [number, number, number][];
  foodManifest?: Manifest;
  places: Record<Kind, [string, number, number, boolean?][]>;
  housing: {
    periods: string[];
    dates: number[];
    byArea: Record<string, [string, number, ...number[]][]>;
  };
};
export { project, unproject };
export const kinds: Kind[] = ["metro", "bike", "parks"];
export const labels = [
  "預算符合度",
  "捷運出口",
  "YouBike 站",
  "公園類設施",
  "餐飲登記",
];
export const presets: Record<string, number[]> = {
  均衡: [30, 30, 10, 20, 10],
  通勤: [25, 45, 15, 10, 5],
  綠地: [25, 15, 5, 45, 10],
};
export const distance = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function inside([x, y]: XY, ring: XY[]) {
  let hit = false;
  for (let i = 1; i < ring.length; i++) {
    const [x1, y1] = ring[i - 1],
      [x2, y2] = ring[i];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1)
      hit = !hit;
  }
  return hit;
}
// Adjacent segments usually occupy a small area. Cache immutable polygon
// bounds and skip only blocks that cannot contain the closest projection.
type Block = {
  ring: XY[];
  start: number;
  end: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
};
const blocks = new WeakMap<XY[][], Block[]>();
export function edgeDistance([x, y]: XY, rings: XY[][]) {
  let parts = blocks.get(rings);
  if (!parts) {
    parts = [];
    for (const ring of rings)
      for (let start = 1; start < ring.length; start += 32) {
        const end = Math.min(start + 32, ring.length);
        let left = Infinity,
          right = -Infinity,
          top = -Infinity,
          bottom = Infinity;
        for (let j = start - 1; j < end; j++) {
          const [u, v] = ring[j];
          left = Math.min(left, u);
          right = Math.max(right, u);
          bottom = Math.min(bottom, v);
          top = Math.max(top, v);
        }
        parts.push({ ring, start, end, left, right, top, bottom });
      }
    blocks.set(rings, parts);
  }
  let min = Infinity;
  for (const { ring, start, end, left, right, top, bottom } of parts) {
    if (x + min < left || x - min > right || y + min < bottom || y - min > top)
      continue;
    for (let i = start; i < end; i++) {
      const [a, b] = ring[i - 1],
        dx = ring[i][0] - a,
        dy = ring[i][1] - b;
      const t = Math.min(
        1,
        Math.max(0, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)),
      );
      min = Math.min(min, Math.hypot(x - a - t * dx, y - b - t * dy));
    }
  }
  return min;
}
const bounds = new WeakMap<Data, [string, number, number, number, number][]>();
export function district(data: Data, p: XY) {
  let boxes = bounds.get(data);
  if (!boxes) {
    boxes = Object.entries(data.areas).map(([name, rings]) => {
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      for (const ring of rings)
        for (const [x, y] of ring) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      return [name, x0, y0, x1, y1];
    });
    bounds.set(data, boxes);
  }
  for (const [name, x0, y0, x1, y1] of boxes)
    if (
      p[0] >= x0 &&
      p[0] <= x1 &&
      p[1] >= y0 &&
      p[1] <= y1 &&
      data.areas[name].some((r) => inside(p, r))
    )
      return name;
}
export function bucket<T>(items: T[], coords: (item: T) => XY) {
  const bins = new Map<string, T[]>();
  const key = (x: number, y: number) =>
    Math.floor(x / 500) + "," + Math.floor(y / 500);
  for (const item of items) {
    const id = key(...coords(item));
    if (!bins.has(id)) bins.set(id, []);
    bins.get(id)!.push(item);
  }
  return ([x, y]: XY, r: number) => {
    const n = Math.ceil(r / 500),
      out: T[] = [];
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++) {
        const bin = bins.get(key(x + i * 500, y + j * 500));
        if (bin) out.push(...bin);
      }
    return out;
  };
}
export function prepare(
  data: Data,
  request = fetch,
  // Reuse downloaded tiles when only the region was added.
  previous?: ReturnType<typeof tileStore>,
) {
  const tiles =
    previous ??
    (data.foodManifest &&
      tileStore(data.foodManifest, request, (rows) =>
        bucket(rows, (p) => [p[0], p[1]]),
      ));
  const points: Place[] = kinds.flatMap((kind) =>
    data.places[kind].map(([name, x, y, enabled]) => ({
      name,
      id: kind + "-" + x + "-" + y + "-" + name,
      ll: [x, y] as XY,
      xy: project([x, y]),
      kind,
      enabled,
    })),
  );
  const near = bucket(points, (p) => p.xy),
    food = bucket(data.food, (p) => [p[0], p[1]]);
  function inspect(p: Place) {
    const edge = edgeDistance(p.xy, data.city);
    const area = district(data, p.xy);
    const isNew = !!(area && data.extension?.areas[area]);
    const regionalEdge = data.extension
      ? edgeDistance(p.xy, data.extension.unionCity)
      : edge;
    const neighbors = near(p.xy, 1500);
    const stations = kinds.map((kind, index) => {
      const max = [1500, 800, 1200][index];
      let nearest: Place | undefined;
      let d = Infinity;
      for (const point of neighbors) {
        if (point.kind !== kind) continue;
        const dist = distance(point.xy, p.xy);
        if (
          dist <= max &&
          (dist < d || (dist === d && point.id < nearest!.id))
        ) {
          nearest = point;
          d = dist;
        }
      }
      const partial =
        !area ||
        (kind === "bike"
          ? regionalEdge < Math.min(d, max) + 4
          : isNew || edge < Math.min(d, max) + 4);
      return {
        nearest,
        d,
        max,
        partial,
        score: partial ? null : Math.max(0, 100 * (1 - d / max)),
      };
    });
    const { estimate, low, high, foodStatus } = meals(p.xy, 500);
    const values = [
      ...stations.map((s) => s.score),
      isNew || !area || edge < 504 || foodStatus !== "ready"
        ? null
        : Math.min(100, estimate * 5),
    ];
    return {
      p,
      area,
      edge,
      regionalEdge,
      isNew,
      stations,
      foodStatus:
        !area || isNew ? "unavailable" : edge < 504 ? "partial" : foodStatus,
      estimate,
      low,
      high,
      values,
    };
  }
  function meals(xy: XY, radius: number) {
    let estimate = 0,
      low = 0,
      high = 0;
    const tile = tiles?.read(xy, radius + 36);
    for (const [x, y, n] of tile?.rows ?? food(xy, radius + 36)) {
      const dx = Math.abs(xy[0] - x),
        dy = Math.abs(xy[1] - y);
      if (Math.hypot(dx + 25, dy + 25) <= radius) low += n;
      if (Math.hypot(dx, dy) <= radius) estimate += n;
      if (Math.hypot(Math.max(dx - 25, 0), Math.max(dy - 25, 0)) <= radius)
        high += n;
    }
    return { estimate, low, high, foodStatus: tile?.status ?? "ready" };
  }
  return { points, inspect, near, meals, tiles };
}
export type Details = ReturnType<ReturnType<typeof prepare>["inspect"]>;
export function priceScore(price: number, budget: number) {
  if (
    !(
      price > 0 &&
      budget > 0 &&
      Number.isFinite(price) &&
      Number.isFinite(budget)
    )
  )
    return null;
  return Math.min(100, Math.max(0, 250 * (1.2 - price / budget)));
}
export type Score = number | null;
export function compare(values: Score[][], weights: number[]) {
  weights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const shared = weights.map((w, i) =>
    values.length && w > 0 && values.every((v) => Number.isFinite(v[i]))
      ? w
      : 0,
  );
  const sum = shared.reduce((n, w) => n + w, 0);
  const coverage = sum / (weights.reduce((n, w) => n + w, 0) || 1);
  const valid =
    values.length > 0 &&
    coverage >= 0.8 - Number.EPSILON &&
    shared.filter((w) => w > 0).length >= 2;
  const normalized = shared.map((w) => w / (sum || 1));
  const contributions = values.map((v) =>
    v.map((x, i) => (normalized[i] ? (x ?? 0) * normalized[i] : 0)),
  );
  const totals = contributions.map((row) =>
    valid ? row.reduce((a, b) => a + b, 0) : null,
  );
  return { coverage, normalized, contributions, totals, valid };
}

export function conditions(
  station: { partial: boolean; d: number },
  limit: number,
  price: number,
  budget: number,
  strict: boolean,
  priced: boolean,
) {
  const reasons = [];
  if (priced) {
    if (priceScore(price, budget) === null) reasons.push("待補價格或預算");
    else if (strict && price > budget) reasons.push("超出預算");
  }
  if (limit && station.d > limit)
    reasons.push(station.partial ? "捷運待確認" : "超出捷運距離");
  return reasons.join("、");
}

export const tied = (gap: number) => Math.abs(gap) < 1e-12;
export function scenarios(values: Score[][], weights: number[]) {
  const base = ranking(compare(values, weights));
  const sum = weights.reduce((a, b) => a + b, 0);
  const trials: {
    axis: number;
    step: number;
    weights: number[];
    result: ReturnType<typeof compare>;
    status: string;
    order: ReturnType<typeof ranking>;
  }[] = [];
  if (base.length < 2) return trials;
  weights.forEach((w, axis) => {
    if (!w) return;
    for (const step of [-5, 5]) {
      const next = (100 * w) / sum + step;
      const feasible = next >= 0 && next <= 100;
      const adjusted = weights.map((n, j) =>
        !feasible ? 0 : axis === j ? next : (n * (100 - next)) / (sum - w),
      );
      const result = compare(values, adjusted);
      const order = ranking(result);
      const status = !feasible
        ? "不可行"
        : !order.length
          ? "失去資格"
          : order.some(({ gap }, i) => i && tied(gap - order[i - 1].gap))
            ? "同分"
            : !tied(base.find((x) => x.i === order[0].i)!.gap)
              ? "首名翻轉"
              : order.some(
                    ({ i }, j) =>
                      base[j].i !== i ||
                      (j > 0 && tied(base[j].gap - base[j - 1].gap)),
                  )
                ? "名次變動"
                : "名次維持";
      trials.push({ axis, step, weights: adjusted, result, status, order });
    }
  });
  return trials;
}
export function sensitivity(values: Score[][], weights: number[]) {
  return scenarios(values, weights)
    .filter((t) => t.status !== "名次維持" && t.order.length)
    .map((t) => labels[t.axis] + (t.step > 0 ? " +5" : " −5"));
}
export function ranking(result: ReturnType<typeof compare>) {
  if (!result.valid) return [];
  const order = result.totals
    .map((_, i) => i)
    .sort((a, b) => result.totals[b]! - result.totals[a]!);
  return order.map((i) => {
    const delta = result.contributions[order[0]].map(
      (v, j) => v - result.contributions[i][j],
    );
    return {
      i,
      delta,
      gap: delta.reduce((a, b) => a + b, 0),
      factor: delta.indexOf(Math.max(...delta)),
    };
  });
}
const layerNames: Record<string, string> = {
  metro: "捷運",
  bike: "單車",
  parks: "公園",
  food: "餐飲",
  housing: "住宅",
};
export function retainedText(data: Data) {
  return (
    "沿用前版：" +
    (data.retained ?? [])
      .map((key) => {
        const source =
          data.sources?.[key === "housing" ? data.housing.periods[3] : key];
        const day = source?.fetched.slice(0, 10);
        return (layerNames[key] ?? key) + (day ? " " + day : "");
      })
      .join("、")
  );
}
export function validateData(data: Data) {
  const check = data.parkCheck;
  if (
    check !== undefined &&
    (!check ||
      !["API", "Pages", "park-data", "snapshot", "offline"].includes(
        check.source,
      ) ||
      !["reuse", "fallback", "loaded"].includes(check.state) ||
      typeof check.checked !== "string" ||
      !Number.isFinite(Date.parse(check.checked)))
  )
    throw Error("公園更新紀錄格式不符");
  const keys = [
    "areas",
    "metro",
    "food",
    "parks",
    "bike",
    ...data.housing.periods,
  ];
  if (
    data.schema !== 1 ||
    data.model !== "1.0" ||
    !Number.isFinite(Date.parse(data.checked)) ||
    data.housing.periods.length !== 4 ||
    Object.keys(data.areas).length !== 12 ||
    !data.city.length ||
    Object.keys(data.areas).some((k) => !data.housing.byArea[k]?.length) ||
    [...kinds, "food"].some((k) => {
      const counts = data.stats[k];
      if (
        !Array.isArray(counts) ||
        counts.length !== 3 ||
        !counts.every((n) => Number.isSafeInteger(n) && n >= 0)
      )
        return true;
      const [rows, bad, count] = counts;
      return rows === 0 || count + bad > rows;
    }) ||
    !keys.every((k) => /^[0-9a-f]{64}$/.test(data.sha256[k])) ||
    kinds.some(
      (k) =>
        data.places[k].length < 100 ||
        data.places[k].length !== data.stats[k][2] ||
        data.places[k].some(
          ([name, x, y]) =>
            typeof name !== "string" ||
            !name.trim() ||
            !Number.isFinite(x) ||
            !Number.isFinite(y) ||
            !(x > 121 && x < 122 && y > 24 && y < 26),
        ),
    ) ||
    (data.foodManifest
      ? !validManifest(data, data.foodManifest)
      : data.food.length < 100 ||
        data.food.some(
          (row) =>
            row.length !== 3 || !row.every(Number.isSafeInteger) || row[2] <= 0,
        ) ||
        data.food.reduce((n, row) => n + row[2], 0) !== data.stats.food[2])
  )
    throw Error("快照驗證失敗");
}
