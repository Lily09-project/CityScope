import {
  type Data,
  type XY,
  type Place,
  type Kind,
  distance,
  kinds,
  prepare,
  validateData,
} from "./model.ts";

export type NewTaipei = Omit<Data, "stats"> & {
  stats: Partial<Record<Kind | "food", number[]>>;
  unionCity: XY[][];
  codes: Record<string, string>;
  parkDirectory: Record<string, number>;
  coverage: Record<Kind | "food", string>;
};

function validRings(rings: XY[][]) {
  return (
    Array.isArray(rings) &&
    rings.length > 0 &&
    rings.every(
      (r) =>
        r.length >= 4 &&
        r.every(
          ([x, y]) =>
            Number.isFinite(x) &&
            Number.isFinite(y) &&
            x > 200000 &&
            x < 410000 &&
            y > 2600000 &&
            y < 2900000,
        ),
    )
  );
}
export function combine(taipei: Data, nt: NewTaipei): Data {
  validateData(taipei);
  const areas = Object.keys(nt.areas);
  if (
    nt.schema !== 1 ||
    nt.model !== taipei.model ||
    areas.length !== 29 ||
    !validRings(nt.unionCity) ||
    !validRings(nt.city) ||
    !Number.isFinite(Date.parse(nt.checked)) ||
    nt.housing.periods.length !== 4 ||
    nt.coverage.metro !== "partial" ||
    nt.coverage.bike !== "available" ||
    nt.coverage.parks !== "missing" ||
    nt.coverage.food !== "missing" ||
    nt.places.parks.length ||
    nt.food.length ||
    areas.some(
      (a) =>
        Object.hasOwn(taipei.areas, a) ||
        !validRings(nt.areas[a]) ||
        !Array.isArray(nt.housing.byArea[a]) ||
        !nt.codes[a],
    ) ||
    ["areas", "metro", "bike", "parkDirectory", ...nt.housing.periods].some(
      (k) =>
        !/^[0-9a-f]{64}$/.test(nt.sha256[k]) ||
        !nt.sources?.[k]?.url.startsWith("https://") ||
        !Number.isFinite(Date.parse(nt.sources[k].fetched)),
    )
  )
    throw Error("新北快照不完整");
  const places = { ...taipei.places };
  for (const kind of ["metro", "bike"] as const) {
    const rows = nt.places[kind],
      stats = nt.stats[kind];
    if (
      !stats ||
      stats[2] !== rows.length ||
      rows.length < 100 ||
      stats[0] < rows.length ||
      rows.some(
        ([name, x, y]) =>
          typeof name !== "string" ||
          !name.trim() ||
          !Number.isFinite(x) ||
          !Number.isFinite(y) ||
          x < 121 ||
          x > 122.1 ||
          y < 24.5 ||
          y > 25.4,
      )
    )
      throw Error("新北點位異常");
    const ids = new Set<string>();
    places[kind] = [...places[kind], ...rows].filter(([name, x, y]) => {
      const key = [
        name.normalize("NFKC").replace(/\s/g, "").replaceAll("台", "臺"),
        x.toFixed(6),
        y.toFixed(6),
      ].join("/");
      if (ids.has(key)) return false;
      ids.add(key);
      return true;
    });
  }
  return {
    ...taipei,
    places,
    areas: { ...taipei.areas, ...nt.areas },
    extension: nt,
    revision: taipei.revision + "-" + nt.revision,
  };
}

export function circle(
  index: ReturnType<typeof prepare>,
  point: Place,
  radius: number,
) {
  if (![300, 500, 1000].includes(radius)) throw RangeError("不支援的半徑");
  const nearby = index
    .near(point.xy, radius)
    .filter((p) => distance(p.xy, point.xy) <= radius);
  const counts = kinds.map(
    (kind) => nearby.filter((p) => p.kind === kind).length,
  );
  return { counts, ...index.meals(point.xy, radius) };
}
