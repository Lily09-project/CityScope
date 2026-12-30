export type Ride = {
  frequency: string;
  unit: "monthly" | "weekly" | "single";
  out: string;
  back: string;
  seconds: string;
  returnSeconds: string;
  pass: boolean;
  uncertain?: boolean;
};
export type Home = {
  housing: string;
  fixed: string;
  ticket: string;
  rides: Ride[];
};
export function amount(s: string, cap = 10000000) {
  if (!/^\d+(\.\d{1,3})?$/.test(s) || +s > cap) return null;
  return +s;
}
export function cost(h: Home) {
  const home = amount(h.housing),
    fixed = amount(h.fixed),
    ticket = amount(h.ticket);
  let fares = 0,
    seconds = 0;
  let incomplete = home === null || fixed === null || ticket === null,
    timeMissing = false,
    uncertain = false;
  for (const r of h.rides) {
    const n = amount(r.frequency, r.unit === "monthly" ? 31 : 366);
    if (n === 0) continue;
    if (n === null) {
      incomplete = timeMissing = true;
      continue;
    }
    uncertain ||= !!r.uncertain;
    const trips = r.unit === "weekly" ? (n * 52) / 12 : n;
    const out = amount(r.out),
      back = r.unit === "monthly" ? amount(r.back) : 0;
    if (r.pass) {
      if (!ticket) incomplete = true;
    } else {
      if (out === null || back === null) incomplete = true;
      fares += trips * ((out ?? 0) + (back ?? 0));
    }
    const a = amount(r.seconds, 86400),
      b = r.unit === "monthly" ? amount(r.returnSeconds, 86400) : 0;
    if (a === null || b === null) timeMissing = true;
    seconds += trips * ((a ?? 0) + (b ?? 0));
  }
  return {
    fares,
    cash: Math.round((home ?? 0) + (fixed ?? 0) + (ticket ?? 0) + fares),
    seconds: Math.round(seconds),
    incomplete,
    timeMissing,
    uncertain,
  };
}
export const example: Home[] = [
  ["22000", "1000", "35", "30", "2400", "2100"],
  ["23000", "500", "15", "15", "1500", "1500"],
].map(([housing, fixed, out, back, seconds, returnSeconds]) => ({
  housing,
  fixed,
  ticket: "0",
  rides: [
    {
      frequency: "20",
      unit: "monthly",
      out,
      back,
      seconds,
      returnSeconds,
      pass: false,
    },
  ],
}));

export function moving(rent: string, income: string, extras: string[]) {
  const monthly = amount(rent),
    pay = amount(income);
  const fees = extras.map((s) => amount(s));
  return {
    monthly,
    ratio: pay && monthly !== null ? (monthly / pay) * 100 : null,
    initial:
      monthly !== null && fees.every((n) => n !== null)
        ? fees.reduce<number>((sum, n) => sum + (n ?? 0), monthly)
        : null,
  };
}
