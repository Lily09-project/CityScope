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
  schema: 2;
  /** First quarter whose rental file names the kind of home. */
  rentFrom: number;
  quality: string;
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
type Kind = "a" | "c";
/** Built with the shards by scripts/trends.py. "a" is purchases, "c" is rentals. */
export type Quality = {
  schema: 1;
  batches: string[];
  late: Record<Kind, Record<string, Array<number | null>>>;
  coverage: Record<Kind, Record<string, Array<[number, number]>>>;
  drift: Record<
    Kind,
    { groups: number; ready: number[]; moves: Array<[number, number]> }
  >;
  revisions: Array<{
    date: string;
    files: number;
    since: string;
    changed: string[];
    groups: Array<[string, number, number]>;
  }>;
};
export const lease = ["整棟(戶)出租", "獨立套房", "分租套房", "分租雅房"];
export const purchase = ["住宅大樓", "公寓", "華廈", "透天厝"];
export const ages = ["未滿10年", "10至29年", "30年以上", "未知"];
const allAges = "全屋齡";
/** Size of the largest published group of a district in one quarter, 0 when none has 10. */
export function best(zone: Zone, rent: boolean, quarter: number) {
  return zone.rows.reduce(
    (n, r) =>
      r[2] === quarter && (r[1] === allAges) === rent ? Math.max(n, r[3]) : n,
    0,
  );
}
/** Share of a quarter's settled count that is registered so far. */
export function registered(
  quality: Quality | undefined,
  city: string,
  rent: boolean,
  quarter: number,
) {
  if (!quality) return null;
  const lag = quality.batches.length - 1 - quarter;
  return lag > 3 ? 1 : (quality.late[rent ? "c" : "a"][city]?.[lag] ?? null);
}
export function series(
  zone: Zone,
  category: string,
  age: string,
  quarters: number,
) {
  const out: Array<TrendRow | undefined> = Array(quarters).fill(undefined);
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
    manifest.schema !== 2 ||
    ![..."afhbdecgijkmnopqtuvwxz"].every(
      (key) => cities[key] && /^[0-9a-f]{64}$/.test(cities[key].sha256),
    ) ||
    Object.keys(cities).length !== 22 ||
    batches.length < 12 ||
    !Number.isInteger(manifest.rentFrom) ||
    manifest.rentFrom < 0 ||
    manifest.rentFrom > batches.length - 5 ||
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
const digest = async (bytes: ArrayBuffer) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
export async function checkQuality(bytes: ArrayBuffer, manifest: Manifest) {
  if ((await digest(bytes)) !== manifest.quality) throw Error("資料版本不合");
  const quality: Quality = JSON.parse(new TextDecoder().decode(bytes));
  if (
    quality.schema !== 1 ||
    quality.batches.join() !== manifest.batches.join() ||
    !(["a", "c"] as const).every((kind) =>
      Object.keys(manifest.cities).every(
        (id) =>
          quality.late[kind][id]?.length === 4 &&
          quality.coverage[kind][id]?.length === manifest.batches.length,
      ),
    )
  )
    throw Error("品質資料版本不合");
  return quality;
}
export async function checkCity(
  bytes: ArrayBuffer,
  manifest: Manifest,
  key: string,
): Promise<City> {
  const record = manifest.cities[key];
  if ((await digest(bytes)) !== record.sha256) throw Error("資料版本不合");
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
            r[2] >= (r[1] === allAges ? manifest.rentFrom : 0) &&
            r[2] < manifest.batches.length &&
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
