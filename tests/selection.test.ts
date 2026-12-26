import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adjust,
  differences,
  factors,
  snapshot,
  scopeKey,
} from "../src/selection.ts";
import { scenarioIntent, modelPrompt } from "../src/request.ts";
import { defaults, rank, type Cell } from "../src/recommendation.ts";
import type { Data } from "../src/model.ts";
const needs = {
  ...defaults,
  budget: 25000,
  minutes: 40,
  park: 500,
  library: 600,
  metro: 500,
};
const prices = { A: 24800, B: 24000, D: 25100 };
const cells: Cell[] = [39, 44, 35, 30].map((t, i) => ({
  area: "大安區",
  p: { id: "ABCD"[i], name: "ABCD"[i], xy: [i, 0], ll: [i, 1], kind: "pin" },
  seconds: t * 60,
  metro: 500,
  park: 500,
  library: 600,
  metrics: [80 - i, 50, 10 + i * 10, 40, 20],
}));
const build = (n = needs) => snapshot("100", "w", "l", n, prices, cells);
test("四地判定、撤銷、邊界及缺項", () => {
  const a = build(),
    b = build(adjust(needs, "minutes", 45));
  assert.deepEqual(
    a.rows.map((x) => x.status),
    ["符合", "不符合", "待確認", "不符合"],
  );
  assert.deepEqual(
    differences(a, b).added.map((x) => x.after.p.id),
    ["B"],
  );
  assert.deepEqual(
    differences(b, a).removed.map((x) => x.after.p.id),
    ["B"],
  );
  assert.deepEqual(
    differences(a, b).missing.map((x) => x.after.p.id),
    ["C"],
  );
  assert.deepEqual(build(adjust(b.needs, "minutes", 40)), a);
  const price = { A: 25000 };
  const row = (n = needs, seconds: number | null = 2400) =>
    rank([{ ...cells[0], seconds }], n, price)[0];
  assert.equal(row().status, "符合");
  assert.equal(row({ ...needs, under: true }).status, "不符合");
  assert.equal(row({ ...needs, exclusive: true }).status, "不符合");
  assert.equal(row(needs, null).status, "待確認");
  assert.equal(row({ ...needs, under: true }, null).status, "不符合");
  assert.ok(row({ ...needs, under: true }, null).missing.length);
  assert.ok(
    !build({ ...needs, minutes: 1 }).rows.some((r) => r.score !== null),
  );
  assert.throws(() => build({ ...needs, weights: Array(6).fill(0) }));
  assert.throws(() => adjust(defaults, "minutes", 40));
});
test("拒絕不同版本、範圍、候選、口徑及報價", () => {
  const a = build();
  for (const changed of [
    { key: "x" },
    { ids: ["A"] },
    { versions: { ...a.versions, walk: "new" } },
    { prices: { ...prices, B: 22000 } },
    { needs: { ...needs, unit: "每人" as const } },
  ])
    assert.throws(() => differences(a, { ...a, ...changed }));
  const data = { checked: "2026" } as Data;
  const places = cells.map((c) => c.p);
  const k = scopeKey(data, 0, places, needs);
  for (const n of [
    { time: 1 },
    { destination: "X" },
    { mode: "walk" as const },
  ])
    assert.notEqual(k, scopeKey(data, 0, places, { ...needs, ...n }));
  assert.notEqual(k, scopeKey({ ...data, revision: "next" }, 0, places, needs));
  assert.notEqual(k, scopeKey(data, 0, places.slice(1), needs));
  assert.equal(k, scopeKey(data, 0, places, adjust(needs, 1, 20)));
});
test("50 次改權重比對原始逐格分數、貢獻、名次與 Top 5", () => {
  const rows = Array.from({ length: 16 }, (_, i) => ({
    ...cells[i % 4],
    p: { ...cells[i % 4].p, id: String(16 - i) },
  }));
  const base = snapshot("g", "w", "l", defaults, {}, rows);
  for (let step = 0; step < 50; step++) {
    const n = adjust(defaults, 3, step + 25);
    const alt = snapshot("g", "w", "l", n, {}, rows);
    const all = rows
      .flatMap((row) => rank([row], n))
      .sort((a, b) => b.score! - a.score! || (a.p.id < b.p.id ? -1 : 1));
    assert.deepEqual(alt.rows, all);
    assert.deepEqual(alt.rows.slice(0, 5), all.slice(0, 10).slice(0, 5));
    for (const { before, after } of differences(base, alt).changes) {
      const fs = factors(defaults, n, before, after);
      assert.ok(
        Math.abs(
          fs.reduce((s, f) => s + f.delta!, 0) - (after.score! - before.score!),
        ) < 1e-9,
      );
      assert.ok(
        Math.abs(fs.reduce((s, f) => s + f.weights[1], 0) - 100) < 1e-9,
      );
    }
  }
});
for (const [raw, patch] of [
  ["放寬到 45 分鐘，其他不變", { minutes: 45 }],
  ["只多五分鐘會多哪些選擇？", { minutes: 45 }],
  ["通勤多 5 分鐘，其他不變", { minutes: 45 }],
  ["單程縮短五分鐘", { minutes: 35 }],
  ["預算增加 1,000 元", { budget: 26000 }],
  ["總支出減少一千元", { budget: 24000 }],
  ["捷運多一百公尺", { metro: 600 }],
  ["公園減少100公尺", { park: 400 }],
  ["圖書館增加50公尺", { library: 650 }],
] as const)
  test(raw, () => {
    const result = scenarioIntent(raw, needs);
    assert.ok(result?.type === "preview");
    assert.deepEqual(result.next, { ...needs, ...patch });
    assert.equal(build(result.next).rows.find((r) => r.p.id === "C")!.price, 0);
  });
for (const raw of [
  "不要多五分鐘",
  "不要放寬預算",
  "通勤多5分鐘預算增加1000元",
  "放寬一點",
  "多100公尺",
  "捷運多五分鐘",
  "預算加五分鐘",
  "通勤減40分鐘",
  "多500分鐘",
  "增加0分鐘",
  "別撤銷",
  "月租多1200元",
  "只多五分鐘也增加預算",
])
  test(raw, () => assert.equal(scenarioIntent(raw, needs)?.type, "ask"));
for (const raw of ["撤銷", "再復原", "取消預覽", "回到上一步"])
  test(raw, () => assert.equal(scenarioIntent(raw, needs)?.type, "undo"));
test("模型只收到詞表內容", () =>
  assert.equal(
    modelPrompt("秘密路23號月租24800元，通勤只多5分鐘"),
    modelPrompt("通勤"),
  ));
