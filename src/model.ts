import proj4 from "proj4";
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
  sources?: Record<string, { url: string; rows: number; fetched: string }>;
  model: string;
  checked: string;
  bikeTime: string;
  sha256: Record<string, string>;
  stats: Record<string, number[]>;
  city: XY[][];
  areas: Record<string, XY[][]>;
  food: [number, number, number][];
  places: Record<Kind, [string, number, number, boolean?][]>;
  housing: {
    periods: string[];
    dates: number[];
    byArea: Record<string, [string, number, ...number[]][]>;
  };
};
const projection = proj4(
  "EPSG:4326",
  "+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +units=m",
);
export const project = (ll: XY) => projection.forward(ll) as XY;
export const unproject = (xy: XY) => projection.inverse(xy) as XY;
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
function edgeDistance([x, y]: XY, rings: XY[][]) {
  let min = Infinity;
  for (const ring of rings)
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = ring[i - 1],
        dx = ring[i][0] - a,
        dy = ring[i][1] - b;
      const t = Math.min(
        1,
        Math.max(0, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)),
      );
      min = Math.min(min, Math.hypot(x - a - t * dx, y - b - t * dy));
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
export function prepare(data: Data) {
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
        if (dist < d && dist <= max) {
          nearest = point;
          d = dist;
        }
      }
      const partial =
        kind === "bike"
          ? regionalEdge < Math.min(d, max) + 4
          : isNew || edge < Math.min(d, max) + 4;
      return {
        nearest,
        d,
        max,
        partial,
        score: partial ? null : Math.max(0, 100 * (1 - d / max)),
      };
    });
    const { estimate, low, high } = meals(p.xy, 500);
    const values = [
      ...stations.map((s) => s.score),
      isNew || edge < 504 ? null : Math.min(100, estimate * 5),
    ];
    return {
      p,
      area,
      edge,
      regionalEdge,
      isNew,
      stations,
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
    for (const [x, y, n] of food(xy, radius + 36)) {
      const dx = Math.abs(xy[0] - x),
        dy = Math.abs(xy[1] - y);
      if (Math.hypot(dx + 25, dy + 25) <= radius) low += n;
      if (Math.hypot(dx, dy) <= radius) estimate += n;
      if (Math.hypot(Math.max(dx - 25, 0), Math.max(dy - 25, 0)) <= radius)
        high += n;
    }
    return { estimate, low, high };
  }
  return { points, inspect, near, meals };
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
  const shared = weights.map((w, i) =>
    values.every((v) => v[i] != null) ? w : 0,
  );
  const sum = shared.reduce((n, w) => n + w, 0);
  const coverage = sum / (weights.reduce((n, w) => n + w, 0) || 1);
  const valid =
    values.length > 0 &&
    coverage >= 0.8 &&
    shared.filter((w) => w > 0).length >= 2;
  const normalized = shared.map((w) => w / (sum || 1));
  const contributions = values.map((v) =>
    v.map((x, i) => (x ?? 0) * normalized[i]),
  );
  const totals = contributions.map((row) =>
    valid ? row.reduce((a, b) => a + b, 0) : null,
  );
  return { coverage, normalized, contributions, totals, valid };
}
export function sensitivity(values: Score[][], weights: number[]) {
  const { valid, normalized, totals } = compare(values, weights);
  if (!valid || values.length < 2) return [];
  const changes: string[] = [];
  normalized.forEach((w, i) => {
    if (!w || w >= 1) return;
    for (const step of [-0.05, 0.05]) {
      const next = w + step;
      if (next <= 0 || next >= 1) continue;
      const trial = normalized.map((n, j) =>
        i === j ? next : (n * (1 - next)) / (1 - w),
      );
      const alt = compare(values, trial).totals;
      if (
        alt.some((v, k) =>
          alt.some(
            (b, j) => Math.sign(v! - b!) !== Math.sign(totals[k]! - totals[j]!),
          ),
        )
      )
        changes.push(labels[i] + (step > 0 ? " +5" : " −5"));
    }
  });
  return changes;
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
export function validateData(data: Data) {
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
    data.food.length < 100 ||
    data.food.some(
      (row) =>
        row.length !== 3 || !row.every(Number.isSafeInteger) || row[2] <= 0,
    ) ||
    data.food.reduce((n, row) => n + row[2], 0) !== data.stats.food[2]
  )
    throw Error("快照驗證失敗");
}
