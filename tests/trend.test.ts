import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  change,
  checkCity,
  checkManifest,
  series,
  type TrendRow,
  type Manifest,
} from "../src/trendModel.ts";

const index: Manifest = JSON.parse(
  readFileSync("public/trends/index.json", "utf8"),
);
const prices: TrendRow[] = [
  ["公寓", "30年以上", 0, 30, 25, 40, 50],
  ["公寓", "30年以上", 2, 35, 20, 42, 60],
  ["公寓", "30年以上", 3, 29],
];
test("comparable quarters respect missing data, sale mix, zero and sample thresholds", () => {
  const [base, now, small] = prices;
  assert.equal(change(now, base)?.toFixed(1), "5.0");
  assert.equal(change(now, now), 0);
  assert.equal(change(now, undefined), undefined);
  assert.equal(change(now, small), undefined);
  assert.equal(change(now, ["公寓", "30年以上", 0, 30, 0, 0, 0]), undefined);
  assert.equal(change(now, ["公寓", "未知", 0, 30, 10, 20, 30]), undefined);
  assert.equal(change(now, ["華廈", "30年以上", 0, 30, 10, 20, 30]), undefined);
  const rows = series(
    { name: "test", code: "A", path: "", schools: [], rows: prices },
    "公寓",
    "30年以上",
  );
  assert.equal(rows[1], undefined);
  assert.equal(rows[2]?.[5], 42);
});
test("manifest requires consecutive archive batches, known cities and a pinned revision", () => {
  checkManifest(index);
  assert.throws(() =>
    checkManifest({ ...index, batches: index.batches.toReversed() }),
  );
  assert.throws(() => checkManifest({ ...index, cities: {} }));
  assert.throws(() => checkManifest({ ...index, schoolYears: [114, 116] }));
});
test("all 22 files verify independently, isolate 368 unique districts and contain no raw contacts", async () => {
  const ids = new Set<string>();
  for (const [id, item] of Object.entries(index.cities)) {
    const data = readFileSync(
      "public/trends/" + id + "-" + item.sha256.slice(0, 16) + ".json",
    );
    const bytes = new Uint8Array(data);
    assert.doesNotMatch(
      data.toString(),
      /交易年月日|門牌|編號|電話|地址|學校名稱|網址/,
    );
    const result = await checkCity(bytes.buffer, index, id);
    for (const z of result.zones) {
      assert(!ids.has(z.code));
      ids.add(z.code);
      assert.match(z.path, /^M[\d., MZ-]+Z$/);
      assert(z.schools.every((n) => n === null || n > 0));
      if ("afhbde".includes(id)) assert(z.schools.some(Boolean));
      assert(
        z.rows.every(
          (r) => r[3] >= 10 && (r[3] < 30 ? r.length === 4 : r.length === 7),
        ),
      );
    }
    bytes[4] ^= 1;
    await assert.rejects(checkCity(bytes.buffer, index, id));
  }
  assert.equal(ids.size, 368);
});
