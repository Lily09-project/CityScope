import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  amount,
  best,
  change,
  checkCity,
  checkManifest,
  checkQuality,
  choose,
  groups,
  registered,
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
test("figures read exactly as the browser would write them", () => {
  const intl = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 2 });
  let seen = 0;
  for (const [id, { sha256 }] of Object.entries(index.cities)) {
    const file = `public/trends/${id}-${sha256.slice(0, 16)}.json`;
    for (const zone of JSON.parse(readFileSync(file, "utf8")).zones)
      for (const [, , , ...values] of zone.rows as TrendRow[])
        values.forEach((n, i) => {
          assert.equal(amount(n), intl.format(n));
          const less = n - (values[i - 1] ?? 0);
          assert.equal(amount(less), intl.format(less));
          seen++;
        });
  }
  assert(seen > 10000);
  for (const n of [0, 7, 999, 1000, -1234.5, 1234567.89, 0.1 + 0.2])
    assert.equal(amount(n), intl.format(n));
});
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
    20,
  );
  assert.equal(rows.length, 20);
  assert.equal(rows[1], undefined);
  assert.equal(rows[2]?.[5], 42);
});
test("the usual group stays unless it has no price, and a picked one is respected", () => {
  const row = (kind: string, age: string, quarter: number, n: number) =>
    (n < 30
      ? [kind, age, quarter, n]
      : [kind, age, quarter, n, 1, 2, 3]) as TrendRow;
  const zone = (rows: TrendRow[]) => ({
    name: "test",
    code: "A",
    path: "",
    schools: [],
    rows,
  });
  const usual = { category: "住宅大樓", age: "10至29年" },
    old = { category: "公寓", age: "30年以上" };
  const one = row("住宅大樓", "10至29年", 1, 30);
  const many = [0, 1, 2].map((q) => row("公寓", "30年以上", q, 40));
  assert.deepEqual(choose(zone([one, ...many]), false, {}, 0, 3), usual);
  const thin = zone([row("住宅大樓", "10至29年", 1, 29), ...many]);
  assert.deepEqual(choose(thin, false, {}, 0, 3), { ...old, instead: usual });
  // Quarters outside the range do not count.
  assert.deepEqual(choose(thin, false, {}, 3, 5), usual);
  // Picking a kind leaves the age open. Picking both leaves nothing to change.
  assert.deepEqual(choose(thin, false, { category: "公寓" }, 0, 3), {
    ...old,
    instead: { category: "公寓", age: "10至29年" },
  });
  assert.deepEqual(choose(thin, false, usual, 0, 3), usual);
  // Rentals are not split by age and never borrow a purchase group.
  assert.deepEqual(choose(thin, true, {}, 0, 3), {
    category: "整棟(戶)出租",
    age: "全屋齡",
  });
  assert.deepEqual(groups(thin, false, 0, 3)[0], {
    ...old,
    priced: 3,
    trades: 120,
  });
});
test("no district of the published data opens empty while another group has a price", () => {
  const latest = index.batches.length - 2;
  let changed = 0;
  for (const [id, item] of Object.entries(index.cities)) {
    const city = JSON.parse(
      readFileSync(
        "public/trends/" + id + "-" + item.sha256.slice(0, 16) + ".json",
        "utf8",
      ),
    );
    for (const zone of city.zones)
      for (const rent of [false, true]) {
        const from = rent ? index.rentFrom : 0,
          list = groups(zone, rent, from, latest),
          group = choose(zone, rent, {}, from, latest);
        const prices = series(
          zone,
          group.category,
          group.age,
          index.batches.length,
        ).filter((r) => r && r[2] <= latest && r.length === 7).length;
        assert.equal(prices > 0, (list[0]?.priced ?? 0) > 0, zone.code);
        if (group.instead) changed++;
      }
  }
  assert(changed > 0);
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
test("rentals start where the files name the kind of home", async () => {
  assert.equal(index.batches[index.rentFrom], "112S4");
  assert.throws(() => checkManifest({ ...index, rentFrom: -1 }));
  const item = index.cities.a,
    file = "public/trends/a-" + item.sha256.slice(0, 16) + ".json";
  const bytes = new Uint8Array(readFileSync(file));
  await assert.rejects(
    checkCity(bytes.buffer, { ...index, rentFrom: 9 }, "a"),
    /分組錯誤/,
  );
});
test("reliability figures agree with the city files", async () => {
  const bytes = new Uint8Array(readFileSync("public/trends/quality.json"));
  const quality = await checkQuality(bytes.buffer, index);
  let groups = 0;
  for (const [id, item] of Object.entries(index.cities)) {
    const { zones } = JSON.parse(
      readFileSync(
        "public/trends/" + id + "-" + item.sha256.slice(0, 16) + ".json",
        "utf8",
      ),
    ) as { zones: Parameters<typeof best>[0][] };
    for (const rent of [false, true])
      quality.coverage[rent ? "c" : "a"][id].forEach(([some, priced], q) => {
        const sizes = zones.map((z) => best(z, rent, q));
        assert.equal(sizes.filter((n) => n >= 10).length, some);
        assert.equal(sizes.filter((n) => n >= 30).length, priced);
      });
    groups += zones
      .flatMap((z) => z.rows)
      .filter((r) => r[2] >= index.rentFrom).length;
    for (const kind of ["a", "c"] as const) {
      const shares = quality.late[kind][id];
      assert(shares.every((n) => n === null || (n > 0 && n <= 1)));
    }
  }
  // Nothing moved in the quarters that were already published.
  const [first] = quality.revisions;
  assert.equal(first.files, 12);
  assert.deepEqual(first.changed, []);
  assert.equal(
    first.groups.reduce((n, g) => n + g[1], 0),
    groups,
  );
  assert(first.groups.every((g) => g[2] === 0));
  const last = index.batches.length - 1;
  assert.equal(registered(quality, "a", false, last), quality.late.a.a[0]);
  assert.equal(registered(quality, "a", true, last - 1), quality.late.c.a[1]);
  assert.equal(registered(quality, "a", true, last - 4), 1);
  assert.equal(registered(quality, "z", true, last), null);
  assert.equal(registered(undefined, "a", true, last), null);
  bytes[20] ^= 1;
  await assert.rejects(checkQuality(bytes.buffer, index));
});
