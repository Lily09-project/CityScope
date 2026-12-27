// TWD97 / TM2 zone 121 (EPSG:3826), the grid every snapshot uses. Krüger series
// to the fourth order, as in Karney 2011, "Transverse Mercator with an accuracy
// of a few nanometers". tests/projection.test.ts compares it with proj4.
type Pair = [number, number];
const radian = Math.PI / 180;
const f = 1 / 298.257222101;
const n = f / (2 - f);
const e = Math.sqrt(f * (2 - f));
const central = 121 * radian;
const east = 250000;
const scale = ((0.9999 * 6378137) / (1 + n)) * (1 + n ** 2 / 4 + n ** 4 / 64);
const alpha = [
  n / 2 - (2 * n ** 2) / 3 + (5 * n ** 3) / 16 + (41 * n ** 4) / 180,
  (13 * n ** 2) / 48 - (3 * n ** 3) / 5 + (557 * n ** 4) / 1440,
  (61 * n ** 3) / 240 - (103 * n ** 4) / 140,
  (49561 * n ** 4) / 161280,
];
const beta = [
  n / 2 - (2 * n ** 2) / 3 + (37 * n ** 3) / 96 - n ** 4 / 360,
  n ** 2 / 48 + n ** 3 / 15 - (437 * n ** 4) / 1440,
  (17 * n ** 3) / 480 - (37 * n ** 4) / 840,
  (4397 * n ** 4) / 161280,
];
const delta = [
  2 * n - (2 * n ** 2) / 3 - 2 * n ** 3 + (116 * n ** 4) / 45,
  (7 * n ** 2) / 3 - (8 * n ** 3) / 5 - (227 * n ** 4) / 45,
  (56 * n ** 3) / 15 - (136 * n ** 4) / 35,
  (4279 * n ** 4) / 630,
];
/** Longitude and latitude in degrees to metres. */
export function project([lon, lat]: Pair): Pair {
  const sin = Math.sin(lat * radian);
  const t = Math.sinh(Math.atanh(sin) - e * Math.atanh(e * sin));
  const turn = lon * radian - central;
  const a = Math.atan2(t, Math.cos(turn));
  const b = Math.atanh(Math.sin(turn) / Math.hypot(1, t));
  let x = b,
    y = a;
  alpha.forEach((k, i) => {
    const m = 2 * (i + 1);
    y += k * Math.sin(m * a) * Math.cosh(m * b);
    x += k * Math.cos(m * a) * Math.sinh(m * b);
  });
  return [east + scale * x, scale * y];
}
/** Metres to longitude and latitude in degrees. */
export function unproject([x, y]: Pair): Pair {
  const a = y / scale,
    b = (x - east) / scale;
  let u = a,
    v = b;
  beta.forEach((k, i) => {
    const m = 2 * (i + 1);
    u -= k * Math.sin(m * a) * Math.cosh(m * b);
    v -= k * Math.cos(m * a) * Math.sinh(m * b);
  });
  const c = Math.asin(Math.sin(u) / Math.cosh(v));
  const lat = delta.reduce((s, k, i) => s + k * Math.sin(2 * (i + 1) * c), c);
  const lon = central + Math.atan2(Math.sinh(v), Math.cos(u));
  return [lon / radian, lat / radian];
}
