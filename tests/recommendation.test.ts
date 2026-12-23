import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  rank,
  defaults,
  templates,
  grid,
  cellFor,
  validate,
  type Cell,
} from "../src/recommendation.ts";
import { parseRequest, modelChoice, modelPrompt } from "../src/request.ts";
import { combine } from "../src/twin.ts";
import { prepare, type XY } from "../src/model.ts";

function example(id: string): Cell {
  return {
    p: { name: id, id, kind: "pin", xy: [1, 2], ll: [1, 2] },
    area: "測試區",
    seconds: 1500,
    metro: 500,
    park: 500,
    library: 100,
    metrics: [80, 40, 60, 100, 75],
  };
}
const needs = { ...defaults, budget: 24200, minutes: 40 };
const parse = (s: string, base = defaults) =>
  parseRequest(s, base, ["大安區", "中山區", "新店區", "板橋區"]);

test("費用、路線、權重、平分及未知資料", () => {
  const result = rank([example("A"), example("B"), example("C")], needs, {
    A: 24300,
    B: 24100,
  });
  assert.equal(result[0].p.id, "B");
  assert.equal(result[0].score, 73);
  assert.equal(result[1].fail[0], "超支 100 元");
  assert.equal(result[2].status, "待確認");
  assert.equal(
    rank([{ ...example("A"), seconds: 2400 }], needs, { A: 24200 })[0].status,
    "符合",
  );
  assert.equal(
    rank(
      [{ ...example("A"), seconds: 2400 }],
      { ...needs, exclusive: true },
      { A: 24200 },
    )[0].status,
    "不符合",
  );
  assert.equal(
    rank([{ ...example("A"), seconds: null }], needs, { A: 24200 })[0].status,
    "待確認",
  );
  assert.equal(
    rank([{ ...example("A"), metrics: [null, 40, 60, 100, 50] }], defaults)[0]
      .status,
    "待確認",
  );
  assert.equal(rank([example("B"), example("A")], defaults)[0].p.id, "A");
  assert.throws(() => rank([], { ...defaults, weights: [0, 0, 0, 0, 0, 0] }));
  for (const weights of Object.values(templates))
    assert.equal(validate({ ...needs, weights }), "");
});

test("雙北各十格與單點對照，跨區、無覆蓋及排序", () => {
  const read = (name: string) =>
    JSON.parse(readFileSync("public/" + name + ".json", "utf8"));
  const data = combine(read("taipei"), read("newtaipei"));
  const spatial = prepare(data);
  const libs: XY[] = read("facilities")
    .rows.filter((v: unknown[]) => v[0] === "圖書館")
    .map((x: number[]) => [x[2], x[3]]);
  for (const area of ["大安區", "板橋區"]) {
    const points = grid(data, area, 100);
    assert.equal(points.length, 100);
    const rows = points.map((p) => cellFor(spatial.inspect(p), libs, null));
    for (const c of rows.slice(0, 10)) {
      assert.equal(c.area, area);
      assert.deepEqual(c.metrics.slice(0, 4), spatial.inspect(c.p).values);
    }
    const all = rank(rows, { ...defaults, weights: [0, 0, 100, 0, 0, 0] });
    assert.deepEqual(
      all.slice(0, 5),
      rank(rows.reverse(), { ...defaults, weights: [0, 0, 100, 0, 0, 0] })
        .slice(0, 10)
        .slice(0, 5),
    );
    if (area === "板橋區")
      assert(rank(rows, defaults).every((r) => r.status === "待確認"));
  }
  assert.deepEqual(grid(data, "不存在區", 100), []);
});

test("規則題庫 30 題基本需求", () => {
  const amounts: [string, number][] = [
    ["25,000", 25000],
    ["兩萬五", 25000],
    ["二萬八千", 28000],
    ["一萬", 10000],
    ["2.5萬", 25000],
  ];
  for (const [value, money] of amounts)
    for (const area of ["大安區", "新店區", "板橋區"])
      for (const cost of ["月租", "總支出"]) {
        const r = parse(
          area + cost + value + "元內，搭捷運到台北車站，單程40分鐘",
        );
        assert.deepEqual(r.questions, []);
        assert.equal(r.n.area, area);
        assert.equal(r.n.cost, cost);
        assert.equal(r.n.budget, money);
        assert.equal(r.n.minutes, 40);
      }
});
test("規則題庫 15 題否定、單位與邊界", () => {
  for (const [s, v] of [
    ["不到半小時", 30],
    ["不到一小時", 60],
    ["低於二十分鐘", 20],
    ["少於1.5小時", 90],
    ["未滿四十分鐘", 40],
  ] as const) {
    const r = parse(s);
    assert.deepEqual(r.questions, []);
    assert.equal(r.n.exclusive, true);
    assert.equal(r.n.minutes, v);
  }
  for (const s of [
    "捷運500公尺",
    "公園0.5公里",
    "圖書館500公尺",
    "500公尺內有公園",
    "捷運0.5公里",
  ]) {
    const r = parse(s);
    assert.deepEqual(r.questions, []);
    assert.equal(r.n.park + r.n.metro + r.n.library, 500);
  }
  for (const s of [
    "排除餐飲",
    "不要公園",
    "不想考慮單車",
    "不要計入公園",
    "排除單車",
  ]) {
    const r = parse(s);
    assert.deepEqual(r.questions, []);
    assert(r.n.weights.reduce((a, b) => a + b) < 100);
  }
});
test("規則題庫 10 題追問與 10 題多輪", () => {
  for (const s of [
    "兩萬五內",
    "新北市",
    "桃園區",
    "月租一萬元至三萬元",
    "租金三萬以上",
    "單程20分鐘到40分鐘",
    "開車到西門站",
    "需要有公園",
    "台北車站到板橋站",
    "每月預算20000元",
  ])
    assert(parse(s).questions.length, s);
  for (let i = 41; i <= 50; i++) {
    const r = parse("放寬到" + i + "分鐘，其他不變", needs);
    assert.deepEqual(r.questions, []);
    assert.deepEqual(r.n, { ...needs, minutes: i });
  }
});
test("規則題庫 5 題無解，10 題隱私與異常回應", () => {
  for (const patch of [
    { budget: 100 },
    { minutes: 10 },
    { park: 200 },
    { library: 50 },
    { metro: 100 },
  ]) {
    assert.equal(
      rank([example("A")], { ...needs, ...patch }, { A: 24000 })[0].status,
      "不符合",
    );
  }
  for (const s of [
    "月租20783元",
    "信義路21號",
    "板橋站",
    "secret",
    "USER_999",
  ]) {
    assert(!modelPrompt("學生" + s).includes(s));
  }
  for (const value of [
    "{}",
    "null",
    '{"version":2,"template":"學生"}',
    '{"version":1,"template":"學生","cmd":"fetch"}',
    '{"version":1,"template":"__proto__"}',
  ])
    assert.throws(() => modelChoice(value));
});
