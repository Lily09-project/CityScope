import type { Data, XY } from "./model.ts";

type Row = Data["food"][number];
export type Manifest = {
  revision: string;
  tiles: Record<string, { rows: number; count: number; hash: string }>;
};
const cell = (n: number) => Math.floor(n / 3000);
const key = (x: number, y: number) => cell(x) + "-" + cell(y);
export const base = (rev: string) => "spatial/taipei/food/" + rev + "/";
const digest = async (text: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
export async function partition(data: Data) {
  const revision = data.revision!;
  const groups = new Map<string, Row[]>();
  const coords = new Set<string>();
  for (const row of data.food) {
    const [x, y] = row,
      id = key(x, y);
    if (coords.has(x + "," + y)) throw Error("重複餐飲格網");
    coords.add(x + "," + y);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(row);
  }
  const tiles: Manifest["tiles"] = {};
  const files = new Map<string, string>();
  for (const [id, rows] of groups) {
    const text = JSON.stringify({ revision, id, rows });
    tiles[id] = {
      rows: rows.length,
      count: rows.reduce((s, r) => s + r[2], 0),
      hash: await digest(text),
    };
    files.set(id, text);
  }
  return {
    index: { ...data, food: [], foodManifest: { revision, tiles } },
    files,
  };
}
export function validManifest(data: Data, manifest: Manifest) {
  const entries = Object.entries(manifest.tiles);
  return (
    data.food.length === 0 &&
    manifest.revision === data.revision &&
    /^[a-f0-9]{16}$/.test(manifest.revision) &&
    entries.every(
      ([id, t]) =>
        /^\d+-\d+$/.test(id) &&
        Number.isSafeInteger(t.rows) &&
        t.rows > 0 &&
        Number.isSafeInteger(t.count) &&
        t.count >= t.rows &&
        /^[a-f0-9]{64}$/.test(t.hash),
    ) &&
    entries.reduce((s, [, t]) => s + t.rows, 0) >= 100 &&
    entries.reduce((s, [, t]) => s + t.count, 0) === data.stats.food[2]
  );
}
export function tileStore(
  { tiles, revision }: Manifest,
  request: typeof fetch,
  build: (rows: Row[]) => (xy: XY, r: number) => Row[],
) {
  const cache = new Map<string, ReturnType<typeof build>>(),
    pending = new Map<string, Promise<void>>(),
    failed = new Set<string>();
  function ids([x, y]: XY, r: number) {
    const out: string[] = [];
    for (let a = cell(x - r); a <= cell(x + r); a++)
      for (let b = cell(y - r); b <= cell(y + r); b++) {
        const id = a + "-" + b;
        if (Object.hasOwn(tiles, id)) out.push(id);
      }
    return out;
  }
  async function download(id: string) {
    const r = await request("./" + base(revision) + id + ".json", {
      signal: AbortSignal.timeout(10000),
      cache: "no-cache",
    });
    if (!r.ok) throw Error("分區下載失敗");
    const text = await r.text();
    if ((await digest(text)) !== tiles[id].hash) throw Error("摘要不符");
    const file = JSON.parse(text);
    if (
      file.id !== id ||
      file.revision !== revision ||
      file.rows.length !== tiles[id].rows ||
      file.rows.some(
        ([x, y, n]: Row) =>
          key(x, y) !== id || ![x, y, n].every(Number.isSafeInteger) || n <= 0,
      ) ||
      file.rows.reduce((s: number, r: Row) => s + r[2], 0) !== tiles[id].count
    )
      throw Error("無效分區");
    cache.set(id, build(file.rows));
  }
  async function load(keys: string[]) {
    await Promise.all(
      [...new Set(keys)].map((id) => {
        if (cache.has(id)) return;
        if (!pending.has(id)) {
          failed.delete(id);
          pending.set(
            id,
            download(id)
              .catch(() => {
                failed.add(id);
              })
              .finally(() => pending.delete(id)),
          );
        }
        return pending.get(id);
      }),
    );
  }
  function read(xy: XY, r: number) {
    const keys = ids(xy, r);
    const status = keys.some((id) => failed.has(id))
      ? "failed"
      : keys.every((id) => cache.has(id))
        ? "ready"
        : "loading";
    return {
      status,
      rows:
        status === "ready" ? keys.flatMap((id) => cache.get(id)!(xy, r)) : [],
    };
  }
  return { load, read, ids, all: Object.keys(tiles) };
}
