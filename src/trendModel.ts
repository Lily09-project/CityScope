export type TrendRow =
  | [string, string, number, number]
  | [string, string, number, number, number, number, number];
export type Zone = {
  name: string;
  code: string;
  schools: Array<number | null>;
  path: string;
  rows: TrendRow[];
};
export type City = { city: string; view: [number, number]; zones: Zone[] };
export type Manifest = {
  schema: 1;
  boundary: string;
  batches: string[];
  schoolYears: number[];
  cities: Record<
    string,
    {
      city: string;
      sha256: string;
      zones: number;
      schools: number;
      samples: number;
      prices: number;
      missingRent: string[];
    }
  >;
};
export const lease = ["整棟(戶)出租", "獨立套房", "分租套房", "分租雅房"];
export const purchase = ["住宅大樓", "公寓", "華廈", "透天厝"];
export const ages = ["未滿10年", "10至29年", "30年以上", "未知"];
export function series(zone: Zone, category: string, age: string) {
  const out: Array<TrendRow | undefined> = Array(12).fill(undefined);
  for (const row of zone.rows)
    if (row[0] === category && row[1] === age) out[row[2]] = row;
  return out;
}
export function change(current?: TrendRow, previous?: TrendRow) {
  if (
    !current ||
    !previous ||
    current[0] !== previous[0] ||
    current[1] !== previous[1] ||
    current[3] < 30 ||
    previous[3] < 30 ||
    !current[5] ||
    !previous[5]
  )
    return;
  return (current[5] / previous[5] - 1) * 100;
}
export function checkManifest(manifest: Manifest) {
  const { cities, batches, schoolYears } = manifest;
  if (
    manifest.schema !== 1 ||
    ![..."afhbdecgijkmnopqtuvwxz"].every(
      (key) => cities[key] && /^[0-9a-f]{64}$/.test(cities[key].sha256),
    ) ||
    Object.keys(cities).length !== 22 ||
    batches.length !== 12 ||
    !batches.every(
      (q, i) =>
        /^\d{3}S[1-4]$/.test(q) &&
        Number(q.slice(0, 3)) * 4 + Number(q[4]) ===
          Number(batches[0].slice(0, 3)) * 4 + Number(batches[0][4]) + i,
    ) ||
    schoolYears.length < 2 ||
    schoolYears.some((y, i) => !Number.isInteger(y) || y !== schoolYears[0] + i)
  )
    throw Error("清單版本不合");
  return manifest;
}
export async function checkCity(
  bytes: ArrayBuffer,
  manifest: Manifest,
  key: string,
): Promise<City> {
  const record = manifest.cities[key];
  const sum = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  if (sum !== record.sha256) throw Error("資料版本不合");
  const city: City = JSON.parse(new TextDecoder().decode(bytes));
  if (
    city.city !== record.city ||
    city.zones.length !== record.zones ||
    city.zones.filter((z) => z.rows.length).length !== record.samples ||
    city.zones.filter((z) => z.rows.some((r) => r.length === 7)).length !==
      record.prices ||
    city.zones.filter((z) => z.schools.at(-1)).length !== record.schools ||
    !city.zones.every(
      (z) =>
        z.schools.length === manifest.schoolYears.length &&
        z.rows.every(
          (r) =>
            Number.isInteger(r[2]) &&
            r[2] >= 0 &&
            r[2] < 12 &&
            r[3] >= 10 &&
            (r[3] < 30
              ? r.length === 4
              : r.length === 7 && r[4] > 0 && r[4] <= r[5] && r[5] <= r[6]),
        ),
    )
  )
    throw Error("分組錯誤");
  return city;
}
