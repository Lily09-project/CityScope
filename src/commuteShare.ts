import { slots, type Mode } from "./commuting.ts";
import { networkIds, networks, refOf } from "./network.ts";
import { transitStops, version, type Stop } from "./transit.ts";

const modes: Mode[] = ["both", "metro", "bus", "walk"];
const stops = new Map(transitStops.map((s) => [refOf(s), s]));
// Links made before format 2 carry bare ids, which only ever meant these two networks.
const bare = new Map(
  transitStops
    .filter((s) => s.network === "trtc" || s.network === "tpebus")
    .map((s) => [s.id, s]),
);
const used = (mode: Mode) =>
  networkIds.filter((id) =>
    (networks[id].modes as readonly string[]).includes(mode),
  );

export function writeCommute(
  origins: Stop[],
  goals: { point: Stop; time: number }[],
  mode: Mode,
  walk: string,
) {
  const q = new URLSearchParams({ f: "2", m: mode, walk });
  const net = used(mode).map((id) => id + "@" + networks[id].version);
  if (net.length) q.set("net", net.join(","));
  for (const s of origins) q.append("o", refOf(s));
  for (const g of goals) q.append("d", refOf(g.point) + "|" + slots[g.time]);
  return q.toString();
}

export function readCommute(query: string, walk: string) {
  const q = new URLSearchParams(query);
  const legacy = q.has("v");
  if (!legacy && !q.has("f")) return null;
  const missing: string[] = [],
    changed: string[] = [];
  const find = (id: string) => {
    const stop = (legacy ? bare : stops).get(id);
    if (!stop) missing.push(id.slice(0, 30));
    return stop;
  };
  const origins = q.getAll("o").flatMap((id) => find(id) ?? []);
  let reset = false;
  const goals = q.getAll("d").flatMap((value) => {
    const cut = value.lastIndexOf("|");
    const point = find(cut < 0 ? value : value.slice(0, cut));
    if (!point) return [];
    const code = cut < 0 ? "" : value.slice(cut + 1);
    const time = legacy
      ? /^[0-3]$/.test(code)
        ? Number(code)
        : -1
      : slots.indexOf(code);
    if (time < 0) reset = true;
    return [{ point, time: Math.max(0, time) }];
  });
  const m = q.get("m") as Mode;
  const mode = modes.includes(m) ? m : "both";
  if (reset || mode !== m) reset = true;
  if (legacy) {
    if (q.get("v") !== version + walk) changed.push("路網或班表");
  } else {
    if (q.get("f") !== "2") changed.push("連結格式");
    const net = new Map(
      (q.get("net") ?? "").split(",").map((part) => {
        const [id, ...rest] = part.split("@");
        return [id, rest.join("@")];
      }),
    );
    for (const id of used(mode))
      if (net.get(id) !== networks[id].version) changed.push(networks[id].name);
    if (q.get("walk") !== walk) changed.push("步行路網");
  }
  return {
    origins: origins.slice(0, 4),
    goals: goals.slice(0, 3),
    mode,
    missing,
    changed,
    over: Math.max(0, origins.length - 4) + Math.max(0, goals.length - 3),
    reset,
    usable: origins.length > 0 && goals.length > 0,
  };
}
