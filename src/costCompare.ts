import { cost, type Home, type Ride } from "./budget.ts";

export type Sum = ReturnType<typeof cost>;
// Only places with every amount known can be compared fairly.
export const comparable = (s: Sum) => !s.incomplete && !s.uncertain;

const cheaper = (sums: Sum[]) => (a: number, b: number) =>
  sums[a].cash - sums[b].cash || sums[a].seconds - sums[b].seconds || a - b;

// Each place against the cheapest one: what it costs more, what time it saves.
export function standing(sums: Sum[]) {
  const members = sums.flatMap((s, i) => (comparable(s) ? [i] : []));
  if (members.length < 2) return null;
  const order = [...members].sort(cheaper(sums));
  const base = order[0];
  return {
    base,
    order,
    // How much the cheapest can rise before another place costs the same.
    room: sums[order[1]].cash - sums[base].cash,
    rows: order.map((i) => {
      const extra = sums[i].cash - sums[base].cash;
      const saved =
        sums[i].timeMissing || sums[base].timeMissing
          ? null
          : sums[base].seconds - sums[i].seconds;
      return {
        i,
        extra,
        saved,
        perHour: saved && saved > 0 ? (extra * 3600) / saved : null,
      };
    }),
  };
}

export const most: Record<Ride["unit"], number> = {
  monthly: 31,
  weekly: 14,
  single: 60,
};
// The same number of trips for every place, from none to the most.
export function byFrequency(homes: Home[], ride: number) {
  const units = new Set(homes.map((h) => h.rides[ride]?.unit));
  const [unit] = units;
  if (units.size !== 1 || !unit) return null;
  const at = (n: number) =>
    homes.map((h) =>
      cost({
        ...h,
        rides: h.rides.map((r, j) =>
          j === ride ? { ...r, frequency: String(n) } : r,
        ),
      }),
    );
  const full = at(most[unit]);
  const members = full.flatMap((s, i) => (comparable(s) ? [i] : []));
  if (members.length < 2) return null;
  const totals = Array.from({ length: most[unit] + 1 }, (_, n) => {
    const sums = at(n);
    return members.map((i) => sums[i].cash);
  });
  const ranges: { from: number; to: number; best: number[] }[] = [];
  totals.forEach((row, n) => {
    const low = Math.min(...row);
    const best = members.filter((_, k) => row[k] === low);
    const last = ranges.at(-1);
    if (last && String(last.best) === String(best)) last.to = n;
    else ranges.push({ from: n, to: n, best });
  });
  return { unit, members, totals, ranges };
}

// Which place is cheapest once an hour of commuting is worth some money.
export function byHourValue(sums: Sum[]) {
  const members = sums.flatMap((s, i) =>
    comparable(s) && !s.timeMissing ? [i] : [],
  );
  if (members.length < 2) return null;
  let best = [...members].sort(cheaper(sums))[0];
  const steps = [{ from: 0, best }];
  for (;;) {
    const next = members
      .filter((j) => sums[j].seconds < sums[best].seconds)
      .map((j) => ({
        from:
          ((sums[j].cash - sums[best].cash) * 3600) /
          (sums[best].seconds - sums[j].seconds),
        best: j,
      }))
      .sort(
        (a, b) =>
          a.from - b.from || sums[a.best].seconds - sums[b.best].seconds,
      )[0];
    if (!next) break;
    steps.push(next);
    best = next.best;
  }
  return {
    steps,
    never: members.filter((i) => !steps.some((s) => s.best === i)),
  };
}
