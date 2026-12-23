import {
  district,
  unproject,
  priceScore,
  distance,
  type Data,
  type XY,
  type Place,
  type Details,
} from "./model.ts";
import type { Mode } from "./commuting.ts";

export const features = ["預算", "捷運", "單車", "公園", "餐飲", "圖書館"];
export const templates: Record<string, number[]> = {
  上班族: [0, 45, 20, 15, 20, 0],
  學生: [0, 30, 20, 10, 15, 25],
  小家庭: [0, 20, 10, 35, 15, 20],
  高齡生活: [0, 30, 0, 45, 15, 10],
  遠端工作: [0, 5, 10, 30, 20, 35],
  預算優先: [60, 20, 5, 10, 5, 0],
};
export type Needs = {
  area: string;
  budget: number;
  cost: "月租" | "總支出";
  unit: "整戶" | "每人";
  minutes: number;
  exclusive: boolean;
  under: boolean;
  mode: Mode;
  time: number;
  destination: string;
  metro: number;
  park: number;
  library: number;
  weights: number[];
};
export const defaults: Needs = {
  area: "大安區",
  budget: 0,
  cost: "總支出",
  unit: "整戶",
  minutes: 0,
  exclusive: false,
  under: false,
  mode: "metro",
  time: 0,
  destination: "台北車站M4",
  metro: 0,
  park: 0,
  library: 0,
  weights: templates.上班族,
};
export type Cell = {
  p: Place;
  area: string;
  metrics: (number | null)[];
  metro: number | null;
  park: number | null;
  library: number | null;
  seconds: number | null;
};
export type Status = "符合" | "待確認" | "不符合";
export type Ranked = Cell & {
  price: number;
  values: (number | null)[];
  points: (number | null)[];
  score: number | null;
  status: Status;
  fail: string[];
  missing: string[];
};

export function validate(n: Needs) {
  if (
    !n.area ||
    ![n.budget, n.minutes, n.metro, n.park, n.library].every(
      (x) => Number.isSafeInteger(x) && x >= 0,
    ) ||
    n.budget > 10000000 ||
    n.minutes > 360 ||
    n.metro > 1500 ||
    n.park > 1200 ||
    n.library > 1500
  )
    return "請檢查金額、時間或距離範圍";
  if (
    n.weights.length !== features.length ||
    n.weights.some((x) => !Number.isFinite(x) || x < 0 || x > 100) ||
    !n.weights.some((x) => x > 0)
  )
    return "請至少設定一個正權重，範圍 0～100";
  if (n.weights[0] && !n.budget) return "預算有權重時請填預算上限";
  if (n.minutes && !n.destination) return "請選擇通勤目的地";
  return "";
}

export function rank(
  cells: Cell[],
  n: Needs,
  prices: Record<string, number> = {},
): Ranked[] {
  const error = validate(n);
  if (error) throw Error(error);
  const sum = n.weights.reduce((a, b) => a + b, 0);
  return cells
    .map((c): Ranked => {
      const price = prices[c.p.id] || 0;
      const fail: string[] = [],
        missing = new Set<string>();
      if (n.budget) {
        if (priceScore(price, n.budget) === null) missing.add(n.cost);
        else if (price > n.budget)
          fail.push("超支 " + (price - n.budget) + " 元");
        else if (n.under && price === n.budget) fail.push("須低於預算");
      }
      if (n.minutes) {
        if (c.seconds === null) missing.add("通勤路線或班次");
        else if (
          c.seconds > n.minutes * 60 ||
          (n.exclusive && c.seconds === n.minutes * 60)
        )
          fail.push("超出通勤限制");
      }
      for (const [key, label] of [
        ["metro", "捷運"],
        ["park", "公園"],
        ["library", "圖書館"],
      ] as const) {
        if (!n[key]) continue;
        if (c[key] === null) missing.add(label);
        else if (c[key]! > n[key]) fail.push(label + "超距");
      }
      const values = [priceScore(price, n.budget), ...c.metrics];
      const points = n.weights.map((w, i) => {
        if (!w) return 0;
        const value = values[i];
        if (value === null || !Number.isFinite(value)) {
          missing.add(features[i]);
          return null;
        }
        return (w * value) / sum;
      });
      return {
        ...c,
        price,
        values,
        points,
        fail,
        missing: [...missing],
        score:
          missing.size || fail.length
            ? null
            : points.reduce<number>((a, v) => a + (v ?? 0), 0),
        status: fail.length ? "不符合" : missing.size ? "待確認" : "符合",
      };
    })
    .sort(
      (a, b) =>
        Number(b.score !== null) - Number(a.score !== null) ||
        (b.score ?? 0) - (a.score ?? 0) ||
        (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0),
    );
}

export function cellFor(
  d: Details,
  libs: XY[] | null,
  seconds: number | null,
): Cell {
  const distanceAt = (index: number) =>
    d.stations[index].partial ? null : d.stations[index].d;
  const nearest =
    libs && d.area
      ? libs.reduce((a, xy) => Math.min(a, distance(d.p.xy, xy)), Infinity)
      : null;
  const library =
    nearest !== null && d.regionalEdge >= Math.min(nearest, 1500) + 4
      ? nearest
      : null;
  return {
    p: d.p,
    area: d.area ?? "未涵蓋",
    metro: distanceAt(0),
    park: distanceAt(2),
    seconds,
    library,
    metrics: [
      ...d.values,
      library === null ? null : Math.max(0, 100 * (1 - library / 1500)),
    ],
  };
}

// Choose the closest points to the district bounding box centre on a stable TWD97 grid.
export function grid(data: Data, area: string, size: number) {
  const rings = data.areas[area];
  if (!rings || ![100, 1000].includes(size)) return [];
  const vertices = rings.flat(),
    xs = vertices.map((x) => x[0]),
    ys = vertices.map((x) => x[1]);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const step = size === 100 ? 250 : 100;
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2,
    coords: XY[] = [];
  for (let x = Math.floor(x0 / step) * step + step / 2; x <= x1; x += step)
    for (let y = Math.floor(y0 / step) * step + step / 2; y <= y1; y += step)
      coords.push([x, y]);
  const norm = ([x, y]: XY) => (x - cx) ** 2 + (y - cy) ** 2;
  coords.sort((a, b) => norm(a) - norm(b));
  const out: Place[] = [];
  for (const xy of coords) {
    if (district(data, xy) !== area) continue;
    out.push({
      id: "grid-" + xy.join("-"),
      name: area + "・" + String(out.length + 1).padStart(3, "0"),
      kind: "pin",
      xy,
      ll: unproject(xy),
    });
    if (out.length === size) break;
  }
  return out;
}
