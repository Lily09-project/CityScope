export type Garage = [string, string, number, number, number, boolean];
export type Live = { stamp: number; free: Map<string, string> };
export function timeOf(text: string) {
  const m =
    /^[A-Za-z]{3} ([A-Za-z]{3}) (\d{1,2}) (\d\d:\d\d:\d\d) CST (\d{4})$/.exec(
      text.trim(),
    );
  if (!m) return NaN;
  const month =
    "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ").indexOf(m[1]) +
    1;
  return Date.parse(
    m[4] +
      "-" +
      String(month).padStart(2, "0") +
      "-" +
      m[2].padStart(2, "0") +
      "T" +
      m[3] +
      "+08:00",
  );
}
export function spaces(row: Garage, live: Live | undefined, now: number) {
  if (
    !row[5] ||
    !live ||
    !Number.isFinite(live.stamp) ||
    now - live.stamp > 600000 ||
    now < live.stamp
  )
    return null;
  const v = live.free.get(row[0]);
  return v !== undefined && /^\d+$/.test(v) && Number(v) <= row[4]
    ? Number(v)
    : null;
}
export async function loadSpaces(signal: AbortSignal): Promise<Live> {
  const res = await fetch(
    "https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_allavailable.xml",
    {
      signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
      credentials: "omit",
    },
  );
  if (!res.ok) throw Error("parking");
  const xml = new DOMParser().parseFromString(
    await res.text(),
    "application/xml",
  );
  const stamp = timeOf(
    xml.querySelector("DATA > UPDATETIME")?.textContent ?? "",
  );
  const free = new Map<string, string>();
  for (const park of xml.querySelectorAll("DATA > PARK")) {
    const key = park.querySelector("ID")?.textContent?.trim();
    if (key)
      free.set(
        key,
        free.has(key)
          ? ""
          : (park.querySelector("AVAILABLECAR")?.textContent?.trim() ?? ""),
      );
  }
  if (!free.size || !Number.isFinite(stamp)) throw Error("invalid feed");
  return { stamp, free };
}
