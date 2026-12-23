import { presets, type Place } from "./model.ts";

export function parseShare(
  hash: string,
  index: ReadonlyMap<string, Place>,
  revision: string,
  model: string,
) {
  const [route, query] = hash.split("?", 2);
  if (route !== "#/compare" || !query) return null;
  const params = new URLSearchParams(query);
  if (!params.has("p")) return null;
  const requested = params.getAll("p");
  const ids = [...new Set(requested)];
  const hits = ids.flatMap((id) => {
    const p = index.get(id);
    return p && p.kind !== "pin" ? [p] : [];
  });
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
    duplicates: requested.length - ids.length,
    missing: ids.length - hits.length,
    over: Math.max(0, hits.length - 4),
    points: hits.slice(0, 4),
    prefs,
    outdated,
    invalidWeights,
  };
}
export type Share = NonNullable<ReturnType<typeof parseShare>>;
