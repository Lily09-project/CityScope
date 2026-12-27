import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import proj4 from "proj4";
import { project, unproject } from "../src/projection.ts";
const reference = proj4(
  "EPSG:4326",
  "+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +units=m",
);
test("the grid matches proj4 within a hundredth of a millimetre", () => {
  // Taiwan with its islands, wider than any place the site shows.
  let forward = 0,
    back = 0;
  for (let lon = 119; lon <= 123; lon += 0.05)
    for (let lat = 21; lat <= 27; lat += 0.05) {
      const xy = project([lon, lat]),
        want = reference.forward([lon, lat]);
      forward = Math.max(forward, Math.hypot(xy[0] - want[0], xy[1] - want[1]));
      const ll = unproject(xy),
        was = reference.inverse(xy);
      back = Math.max(back, Math.abs(ll[0] - was[0]), Math.abs(ll[1] - was[1]));
      assert(Math.abs(ll[0] - lon) < 1e-10 && Math.abs(ll[1] - lat) < 1e-10);
    }
  assert(forward < 1e-5, String(forward));
  assert(back < 1e-10, String(back));
});
test("every published place keeps its position", () => {
  for (const city of ["taipei", "newtaipei"]) {
    const { places } = JSON.parse(
      readFileSync(`public/${city}.json`, "utf8"),
    ) as { places: Record<string, [string, number, number][]> };
    let count = 0;
    for (const [, lon, lat] of Object.values(places).flat()) {
      const a = project([lon, lat]),
        b = reference.forward([lon, lat]);
      assert(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-5);
      count++;
    }
    assert(count > 1000);
  }
});
