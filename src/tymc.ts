import { tymc } from "./tymcSchedule.ts";

// Times are minutes of the service day, so 00:10 after midnight is 1450.
type Call = { id: string; arrive: number; leave: number };
export type Train = {
  express: boolean;
  to: string;
  day: number;
  calls: Call[];
};
export const updated = tymc.updated.slice(0, 10);
export const airport = tymc.stations.map(([id, name, city]) => ({
  id: "tymc:" + id,
  code: id,
  name,
  city,
}));
const departures = (text: string) => {
  let time = 0;
  return text.split(".").flatMap((part) => {
    const [gap, times = "1"] = part.split("*");
    return gap
      ? Array.from({ length: +times }, () => (time += parseInt(gap, 36)))
      : [];
  });
};
export const trains: Train[] = tymc.trains.flatMap(([path, steps, ...days]) => {
  const [kind, to, last, stops] = tymc.paths[path];
  return days.flatMap((text, day) =>
    departures(text).map((first) => {
      let time = first;
      const calls = stops.split(" ").map((id, i) => {
        if (i) time += parseInt(steps[2 * i - 1], 36);
        const arrive = time;
        time += parseInt(steps[2 * i], 36);
        return { id, arrive, leave: time };
      });
      // The last station has no timetable of its own, only a running time.
      if (last !== null)
        calls.push({
          id: to,
          arrive: time + last / 60,
          leave: time + last / 60,
        });
      return { express: kind === 2, to, day, calls };
    }),
  );
});
/** The direct train that arrives first, and among those the one that leaves last. */
export function ride(from: string, to: string, day: number, ready: number) {
  let best: { train: Train; leave: number; arrive: number } | null = null;
  for (const train of trains) {
    if (train.day !== day) continue;
    const start = train.calls.findIndex((c) => c.id === from),
      end = train.calls.findIndex((c) => c.id === to);
    if (start < 0 || end <= start) continue;
    const leave = train.calls[start].leave * 60,
      arrive = train.calls[end].arrive * 60;
    if (
      leave >= ready &&
      (!best ||
        arrive < best.arrive ||
        (arrive === best.arrive && leave > best.leave))
    )
      best = { train, leave, arrive };
  }
  return best;
}
