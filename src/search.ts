import type { Place } from "./model.ts";

function clean(value: string) {
  return value
    .normalize("NFKC")
    .replaceAll("台", "臺")
    .replace(/\s+/g, "")
    .toLowerCase();
}

const digits = "零一二三四五六七八九";
// Rewrite everyday wording into the way the sources name their places.
export function everyday(query: string) {
  let q = clean(query)
    .replace(/(?:附近|旁邊|周邊|那邊|這邊)$/, "")
    .replace(/^北車/, "臺北車站")
    .replace(
      /([一二三四五六七八九])號?出口$/,
      (_, n) => digits.indexOf(n) + "號出口",
    )
    .replace(/(\d+[a-z]?)號?出口$/, "出口$1");
  const kind = /捷運|mrt/.test(q)
    ? ("metro" as const)
    : /ubike|微笑單車|腳踏車站?|單車站/.test(q)
      ? ("bike" as const)
      : undefined;
  q = q
    .replace(/捷運|mrt/g, "")
    .replace(/(?:yo)?u?bike(?:2\.0)?|微笑單車|腳踏車站?|單車站?/g, "");
  if (kind === "metro") {
    const [, name, exit] = /^(.*?)(出口.*)?$/.exec(q)!;
    // A lone 站 is left when only the generic word was typed.
    const core = name.replace(/站+$/, "");
    q = core ? core + "站" + (exit ?? "") : "";
  }
  return { q, kind };
}
// Check a single substitution, omission or extra character in a substring.
function near(name: string, q: string) {
  if (q.length < 3 || q.length > name.length + 1) return false;
  for (let start = 0; start <= name.length - q.length + 1; start++) {
    let i = 0;
    while (i < q.length && name[start + i] === q[i]) i++;
    const tail = q.slice(i + 1);
    if (
      name.startsWith(tail, start + i) ||
      name.startsWith(tail, start + i + 1) ||
      name.startsWith(q.slice(i), start + i + 1)
    )
      return true;
  }
  return false;
}
export function createSearch(
  points: Place[],
  areas: ReadonlyMap<string, string | null | undefined>,
) {
  const rows = points.map((p) => ({
    p,
    name: clean(p.name),
    area: clean(areas.get(p.id) ?? ""),
  }));
  function exact(q: string, kind?: Place["kind"]) {
    const hits: Place[][] = [[], [], [], []];
    for (const { p, name, area } of rows) {
      if (kind && p.kind !== kind) continue;
      const rank =
        name === q
          ? 0
          : name.startsWith(q)
            ? 1
            : name.includes(q)
              ? 2
              : area.includes(q)
                ? 3
                : -1;
      if (rank >= 0 && hits[rank].length < 30) hits[rank].push(p);
    }
    return hits.flat();
  }
  return (query: string) => {
    const q = clean(query);
    if (!q) return { items: points.slice(0, 30), approximate: false };
    const said = everyday(query);
    // Only the generic word, for example 捷運站, was typed.
    if (said.kind && !said.q)
      return {
        items: points.filter((p) => p.kind === said.kind).slice(0, 30),
        approximate: false,
      };
    // Exits come first when the query asks for the metro, then anything named literally.
    const items = [
      ...new Set([
        ...(said.kind && said.q ? exact(said.q, said.kind) : []),
        ...exact(q),
        ...(!said.kind && said.q && said.q !== q ? exact(said.q) : []),
      ]),
    ].slice(0, 30);
    if (items.length || q.length < 3) return { items, approximate: false };
    for (const { name, area, p } of rows) {
      if (near(name, q) || near(area, q)) items.push(p);
      if (items.length === 30) break;
    }
    return { items, approximate: items.length > 0 };
  };
}

/** Names the district of each place in small steps, or all at once if asked early. */
export function lazySearch(
  points: Place[],
  area: (p: Place) => string | null | undefined,
) {
  const areas = new Map<string, string | null | undefined>();
  let search: ReturnType<typeof createSearch> | undefined;
  let done = 0;
  function warm(more: () => boolean = () => true) {
    while (done < points.length && more()) {
      const p = points[done++];
      areas.set(p.id, area(p));
    }
    if (done === points.length) search ??= createSearch(points, areas);
    return !!search;
  }
  return {
    warm,
    find(query: string) {
      if (!query.trim())
        return { items: points.slice(0, 30), approximate: false };
      warm();
      return search!(query);
    },
  };
}
