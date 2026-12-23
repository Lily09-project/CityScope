import { distance, project, type Details } from "./model.ts";
export const noiseKinds = ["一般地區", "道路交通"] as const;
type Row = [
  string,
  (typeof noiseKinds)[number],
  number,
  number,
  number,
  number,
  number,
];
type Noise = { quarter: string; unit: string; rows: Row[] };
export function noiseRows(data: Noise) {
  if (
    data.quarter !== "115S2" ||
    data.unit !== "dB(A)" ||
    !Array.isArray(data.rows) ||
    data.rows.length !== 24 ||
    !data.rows.every(
      (r) =>
        Array.isArray(r) &&
        r.length === 7 &&
        typeof r[0] === "string" &&
        r[0] &&
        r.slice(2).every(Number.isFinite) &&
        r[2] > 121.4 &&
        r[2] < 121.7 &&
        r[3] > 24.9 &&
        r[3] < 25.25 &&
        r.slice(4).every((n) => Number(n) > 0 && Number(n) < 150),
    ) ||
    new Set(data.rows.map((r) => r[0])).size !== 24 ||
    noiseKinds.some(
      (kind) => data.rows.filter((r) => r[1] === kind).length !== 12,
    )
  )
    throw Error("Invalid noise snapshot");
  return data.rows;
}
export function closestNoise(
  rows: Row[],
  place: Pick<Details, "area" | "isNew" | "p">,
  kind: (typeof noiseKinds)[number],
) {
  if (!place.area || place.isNew) return;
  return rows
    .filter((r) => r[1] === kind)
    .map(([name, , lon, lat, ...levels]) => ({
      name,
      levels,
      metres: Math.round(distance(place.p.xy, project([lon, lat]))),
    }))
    .sort((a, b) => a.metres - b.metres)[0];
}
