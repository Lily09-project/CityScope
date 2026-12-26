const months = "JanFebMarAprMayJunJulAugSepOctNovDec";
const two = (n: number | string) => String(n).padStart(2, "0");
/** Shows a source time as 2026-12-24 01:20 in Taipei. Unknown forms stay as they are. */
export function stamp(value = "") {
  const named =
    /^\w{3} (\w{3}) +(\d{1,2}) (\d\d:\d\d)(?::\d\d)? CST (\d{4})$/.exec(value);
  if (named) {
    const month = months.indexOf(named[1]);
    if (month >= 0 && month % 3 === 0)
      return `${named[4]}-${two(month / 3 + 1)}-${two(named[2])} ${named[3]}`;
  }
  const iso =
    /^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)?)?$/.exec(
      value,
    );
  if (!iso) return value;
  if (iso[3] && iso[3] !== "+08:00")
    return new Date(Date.parse(value) + 288e5)
      .toISOString()
      .slice(0, 16)
      .replace("T", " ");
  return iso[2] ? iso[1] + " " + iso[2] : iso[1];
}
