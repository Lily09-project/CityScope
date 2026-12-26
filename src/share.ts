import { distance, presets, project, type Place } from "./model.ts";

const parts = /^(metro|bike|parks)-(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)-(.+)$/s;
// Ids contain coordinates. Follow a place that the source moved slightly since the link was made.
export function placeFinder(points: Place[]) {
  const index = new Map(points.map((p) => [p.id, p]));
  let named: Map<string, Place[]> | undefined;
  return {
    get(id: string) {
      const exact = index.get(id);
      if (exact) return exact;
      const match = parts.exec(id);
      if (!match) return undefined;
      if (!named) {
        named = new Map();
        for (const p of points) {
          const key = p.kind + "-" + p.name;
          named.set(key, [...(named.get(key) ?? []), p]);
        }
      }
      const at = project([Number(match[2]), Number(match[3])]);
      const near = (named.get(match[1] + "-" + match[4]) ?? [])
        .map((p) => ({ p, d: distance(p.xy, at) }))
        .filter(({ d }) => d <= 300)
        .sort((a, b) => a.d - b.d);
      return near[0]?.p;
    },
  };
}

export function parseShare(
  hash: string,
  index: { get(id: string): Place | undefined },
  revision: string,
  model: string,
) {
  const [route, query] = hash.split("?", 2);
  if (route !== "#/compare" || !query) return null;
  const params = new URLSearchParams(query);
  if (!params.has("p")) return null;
  const requested = params.getAll("p");
  const ids = [...new Set(requested)];
  const found = ids.flatMap((id) => {
    const p = index.get(id);
    return p && p.kind !== "pin" ? [{ id, p }] : [];
  });
  const hits = [...new Set(found.map(({ p }) => p))];
  const raw = params.get("w")?.split(",");
  const valid =
    raw?.length === 5 &&
    raw.every(
      (token) => /^\d{1,3}(?:\.\d{1,20})?$/.test(token) && Number(token) <= 100,
    );
  const invalidWeights = params.has("w") && !valid;
  const prefs = valid ? raw.map(Number) : presets.均衡;
  const outdated =
    params.get("v") !== revision ||
    (params.has("model") && params.get("model") !== model);
  return {
    requested: requested.length,
    duplicates: requested.length - ids.length + found.length - hits.length,
    missing: ids.length - found.length,
    moved: found.filter(({ id, p }) => id !== p.id).length,
    over: Math.max(0, hits.length - 4),
    points: hits.slice(0, 4),
    prefs,
    outdated,
    invalidWeights,
  };
}
export type Share = NonNullable<ReturnType<typeof parseShare>>;
