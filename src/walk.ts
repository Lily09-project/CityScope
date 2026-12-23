import { project, unproject, distance, type XY } from "./model.ts";
export type WalkRoute = {
  via: XY;
  meters: number;
  seconds: number;
  line: XY[];
  ways: number[];
  bridges: number[];
  steps: number[];
};
export type WalkCell = { ll: XY; seconds: number; via: XY };
export type Tree = {
  route: (ll: XY) => WalkRoute | null;
  grid: () => WalkCell[];
};
export type Walk = {
  streets: (line: (a: XY, b: XY) => void) => void;
  places: { name: string; ll: XY }[];
  version: string;
  from: (ll: XY) => Tree | null;
  multi: (sources: { ll: XY; seconds: number }[]) => Tree;
};
type Manifest = {
  version: string;
  sha256: string;
  places: [string, number, number][];
  grid: [number, number, number, number][];
};
async function digest(raw: ArrayBuffer) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", raw)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function loadWalk(): Promise<Walk> {
  const [info, bin] = await Promise.all(
    ["walk.json", "walk.bin"].map((x) =>
      fetch("./" + x, { signal: AbortSignal.timeout(20000) }),
    ),
  );
  if (!info.ok || !bin.ok) throw Error("步行路網下載失敗");
  return buildWalk(await info.arrayBuffer(), await bin.arrayBuffer());
}
const speed = 1.2;
export async function buildWalk(
  info: ArrayBuffer,
  bin: ArrayBuffer,
): Promise<Walk> {
  if (
    (await digest(info)) !==
    "222211dc1b051e0c6837f38f6fafa5c3c12af121a07d57bc3fb7af39953e37e2"
  )
    throw Error("步行路網版本不符");
  const manifest: Manifest = JSON.parse(new TextDecoder().decode(info));
  if ((await digest(bin)) !== manifest.sha256) throw Error("步行路網損壞");
  const raw = new Int32Array(bin),
    [n, m, w] = raw;
  if (raw.length !== 3 + n * 2 + 4 * (m + w) || n <= 0 || m <= 0 || w <= 0)
    throw Error("路網長度錯誤");
  const point = (a: number): XY => [raw[a] / 100, raw[a + 1] / 100];
  const nodes = Array.from({ length: n }, (_, i) => point(3 + 2 * i));
  const head = new Int32Array(n).fill(-1),
    next = new Int32Array(2 * m),
    to = new Int32Array(2 * m),
    length = new Float64Array(m);
  const base = 3 + 2 * n;
  for (let i = 0; i < m; i++) {
    const a = raw[base + 4 * i],
      b = raw[base + 4 * i + 1];
    length[i] = distance(nodes[a], nodes[b]);
    for (let j = 2 * i; j < 2 * i + 2; j++) {
      const u = j % 2 ? b : a;
      to[j] = j % 2 ? a : b;
      next[j] = head[u];
      head[u] = j;
    }
  }
  const walls = Array.from({ length: w }, (_, i) => {
    const start = base + 4 * (m + i);
    return [point(start), point(start + 2)];
  });
  const side = ([x, y]: XY, [a, b]: XY, [c, d]: XY) =>
    (a - x) * (d - y) - (b - y) * (c - x);
  // Published coordinates and grid centres repeat across multiple queries.
  // Pre-index locally, without persisting private pins.
  const bins = new Map<number, number[]>();
  const cell = (v: number) => Math.floor(v / 50);
  nodes.forEach(([x, y], i) => {
    const k = cell(x) * 100000 + cell(y);
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k)!.push(i);
  });
  const blockers = new Map<number, XY[][]>();
  for (const wall of walls) {
    const [a, b] = wall;
    for (
      let x = cell(Math.min(a[0], b[0]) - 30);
      x <= cell(Math.max(a[0], b[0]) + 30);
      x++
    )
      for (
        let y = cell(Math.min(a[1], b[1]) - 30);
        y <= cell(Math.max(a[1], b[1]) + 30);
        y++
      ) {
        const key = x * 100000 + y;
        if (!blockers.has(key)) blockers.set(key, []);
        blockers.get(key)!.push(wall);
      }
  }
  function snap(ll: XY) {
    if (
      !(
        ll[0] >= 121.45 &&
        ll[0] <= 121.545 &&
        ll[1] >= 25.003 &&
        ll[1] <= 25.055
      )
    )
      return null;
    const p = project(ll);
    let id = -1,
      dist = 30;
    for (let x = cell(p[0] - 30); x <= cell(p[0] + 30); x++)
      for (let y = cell(p[1] - 30); y <= cell(p[1] + 30); y++)
        for (const i of bins.get(x * 100000 + y) ?? []) {
          const q = nodes[i];
          if (Math.abs(p[0] - q[0]) > dist || Math.abs(p[1] - q[1]) > dist)
            continue;
          const d = distance(p, q);
          if (
            d > dist ||
            blockers
              .get(cell(p[0]) * 100000 + cell(p[1]))
              ?.some(
                ([u, v]) =>
                  side(p, q, u) * side(p, q, v) < 0 &&
                  side(u, v, p) * side(u, v, q) < 0,
              )
          )
            continue;
          id = i;
          dist = d;
        }
    return id < 0 ? null : { id, dist };
  }
  const gridLocations = manifest.grid.flatMap(([x, y]) => {
    const ll = unproject([x, y]);
    const p = snap(ll);
    return p && p.dist <= 20 ? [{ ll, ...p }] : [];
  });
  function multi(sources: { ll: XY; seconds: number }[]): Tree {
    const dist = new Float64Array(n).fill(Infinity),
      prev = new Int32Array(n).fill(-1),
      root = new Int32Array(n).fill(-1);
    const queue = new Int32Array(n),
      at = new Int32Array(n).fill(-1);
    let size = 0;
    function place(i: number, u: number) {
      queue[i] = u;
      at[u] = i;
    }
    function push(u: number, d: number, j: number, start: number) {
      if (d >= dist[u]) return;
      dist[u] = d;
      prev[u] = j;
      root[u] = start;
      let i = at[u] < 0 ? size++ : at[u];
      while (i) {
        const parent = (i - 1) >> 1;
        if (dist[queue[parent]] <= d) break;
        place(i, queue[parent]);
        i = parent;
      }
      place(i, u);
    }
    sources.forEach(({ ll, seconds }, i) => {
      const p = snap(ll);
      if (p && Number.isFinite(seconds) && seconds >= 0)
        push(p.id, seconds * speed + p.dist, -1, i);
    });
    while (size) {
      const u = queue[0],
        last = queue[--size];
      at[u] = -1;
      let i = 0;
      while (i * 2 + 1 < size) {
        let j = i * 2 + 1;
        if (j + 1 < size && dist[queue[j + 1]] < dist[queue[j]]) j++;
        if (dist[queue[j]] >= dist[last]) break;
        place(i, queue[j]);
        i = j;
      }
      if (size) place(i, last);
      for (let j = head[u]; j !== -1; j = next[j])
        push(to[j], dist[u] + length[j >> 1], j, root[u]);
    }
    function route(ll: XY) {
      const p = snap(ll);
      if (!p || root[p.id] < 0) return null;
      const { ll: via, seconds: offset } = sources[root[p.id]];
      const meters =
        via[0] === ll[0] && via[1] === ll[1]
          ? 0
          : Math.max(0, dist[p.id] + p.dist - offset * speed);
      const line = [ll],
        ways: number[] = [],
        bridges: number[] = [],
        steps: number[] = [];
      if (meters)
        for (let u = p.id; ; ) {
          line.push(unproject(nodes[u]));
          const j = prev[u];
          if (j < 0) break;
          const index = base + 4 * (j >> 1),
            way = raw[index + 2],
            kind = raw[index + 3];
          if (way !== ways.at(-1)) ways.push(way);
          if (kind === 2 && way !== bridges.at(-1)) bridges.push(way);
          if (kind === 1 && way !== steps.at(-1)) steps.push(way);
          u = to[j ^ 1];
        }
      line.push(via);
      return {
        via,
        meters,
        seconds: Math.ceil(meters / speed),
        ways: ways.reverse(),
        line: line.reverse(),
        bridges: bridges.reverse(),
        steps: steps.reverse(),
      };
    }
    return {
      route,
      grid: () =>
        root[0] < 0
          ? []
          : gridLocations.map(({ ll, id, dist: d }) => ({
              ll,
              via: sources[root[id]].ll,
              seconds: Math.ceil((dist[id] + d) / speed),
            })),
    };
  }
  return {
    streets: (line) => {
      for (let i = 0; i < m; i++)
        line(nodes[raw[base + 4 * i]], nodes[raw[base + 4 * i + 1]]);
    },
    version: manifest.version,
    places: manifest.places.flatMap(([name, x, y]) => {
      const ll: XY = [x, y];
      return snap(ll) ? [{ name, ll }] : [];
    }),
    from: (ll) => (snap(ll) ? multi([{ ll, seconds: 0 }]) : null),
    multi,
  };
}
