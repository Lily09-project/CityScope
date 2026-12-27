// County letters follow the codes used by the interior ministry.
export const cities = { a: "臺北", f: "新北", h: "桃園" } as const;
export type City = keyof typeof cities;
// Each operator is versioned on its own, so a new city does not change the others.
export const networks = {
  trtc: { name: "臺北捷運", version: "20261003", modes: ["metro", "both"] },
  tpebus: {
    name: "臺北市公車 22 路",
    version: "B22-20261223-1",
    modes: ["bus", "both"],
  },
  // Only the corridor tool uses it, so commute links do not depend on its version.
  tymc: { name: "桃園捷運", version: "20261227", modes: [] },
} as const;
export type Network = keyof typeof networks;
export const networkIds = Object.keys(networks) as Network[];
// Names repeat between operators. Only this form is unique.
export const refOf = (stop: { network: Network; id: string }) =>
  stop.network + ":" + stop.id;
