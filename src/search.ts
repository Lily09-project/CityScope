import type { Place } from "./model.ts";

function clean(value: string) {
  return value
    .normalize("NFKC")
    .replaceAll("台", "臺")
    .replace(/\s+/g, "")
    .toLowerCase();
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
  return (query: string) => {
    const q = clean(query);
    if (!q) return { items: points.slice(0, 30), approximate: false };
    const hits: Place[][] = [[], [], [], []];
    for (const { p, name, area } of rows) {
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
    const items = hits.flat().slice(0, 30);
    if (items.length || q.length < 3) return { items, approximate: false };
    for (const { name, area, p } of rows) {
      if (near(name, q) || near(area, q)) items.push(p);
      if (items.length === 30) break;
    }
    return { items, approximate: items.length > 0 };
  };
}
