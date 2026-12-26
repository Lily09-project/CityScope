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
test("常見說法：不寫「區」、上班地點、靠近與便宜", () => {
  const everywhere = Object.keys({
    ...JSON.parse(readFileSync("public/taipei.json", "utf8")).areas,
    ...JSON.parse(readFileSync("public/newtaipei.json", "utf8")).areas,
  });
  const say = (s: string, base = defaults) => parseRequest(s, base, everywhere);
  for (const area of everywhere) {
    const r = say("想住" + area.slice(0, -1) + "，單程40分鐘");
    assert.deepEqual([r.n.area, r.questions], [area, []], area);
  }
  const park = say("想住板橋，靠近公園");
  assert.deepEqual(park.questions, []);
  assert.deepEqual(
    [park.n.area, park.n.weights],
    ["板橋區", [0, 45, 20, 35, 20, 0]],
  );
  assert.deepEqual(park.edits, ["行政區 大安區 → 板橋區", "公園權重 15 → 35"]);
  const cheap = say("我在內湖上班，想租便宜一點的房子");
  assert.deepEqual(cheap.n, defaults);
  assert.match(cheap.questions.join(), /「內湖」不在試辦通勤站點內/);
  assert.match(cheap.questions.join(), /想找便宜的，請補上金額上限/);
  const priced = say("我在內湖上班，想租便宜一點的房子，月租兩萬元內");
  assert.deepEqual(priced.questions, []);
  assert.deepEqual(priced.n.weights, templates.預算優先);
  assert.equal(priced.n.area, defaults.area);
  const both = say("在西門上班，想住永和，離捷運近");
  assert.deepEqual(
    [both.n.area, both.n.destination, both.questions],
    ["永和區", "西門站出口1", []],
  );
  assert.deepEqual(say("在家工作，想住新店").n.weights, templates.遠端工作);
  // [sentence, area, destination, expected note or question]
  for (const [s, area, destination, hint] of [
    ["公司在南港，想住汐止", "汐止區", defaults.destination, /「南港」不在/],
    ["想住新店，40分鐘到西門", "新店區", "西門站出口1", /^$/],
    ["新店 不要太遠", "新店區", defaults.destination, /請補上時間上限/],
    ["想住三重，不要太貴", "三重區", defaults.destination, /金額上限/],
    ["想住公館附近", defaults.area, defaults.destination, /「公館」未設定/],
    ["想住西門站附近", defaults.area, defaults.destination, /「西門站」未設定/],
    ["想住新北", defaults.area, defaults.destination, /請選擇一個雙北/],
    ["板橋或中和都可以", defaults.area, defaults.destination, /請選擇一個/],
  ] as const) {
    const r = say(s);
    assert.deepEqual([r.n.area, r.n.destination], [area, destination], s);
    assert.match([...r.questions, ...r.notes].join(" "), hint, s);
    assert.equal(r.questions.length === 0, area !== defaults.area, s);
  }
});
test("常見說法不誤認站名、路名與排除的地區", () => {
  for (const s of [
    "到中正紀念堂站30分鐘",
    "搭淡水信義線30分鐘",
    "搭中和新蘆線30分鐘",
    "信義路30分鐘",
    "中山北路30分鐘",
    "大安森林公園站30分鐘",
    "松山機場30分鐘",
  ]) {
    const everywhere = ["大安區", "中山區", "中正區", "信義區", "淡水區"];
    const n = parseRequest(s, { ...defaults, area: "北投區" }, [
      ...everywhere,
      "中和區",
      "松山區",
    ]).n;
    assert.equal(n.area, "北投區", s);
    assert.deepEqual(n.weights, defaults.weights, s);
  }
  for (const s of ["不想住板橋", "不要板橋", "不住板橋"]) {
    const r = parse(s);
    assert(r.questions.length, s);
    assert.equal(r.n.area, defaults.area);
  }
  const w = parseRequest("萬華月租兩萬五元內", defaults, ["萬華區"]);
  assert.deepEqual([w.n.area, w.n.budget, w.questions], ["萬華區", 25000, []]);
  assert.match(parse("想住大安").questions.join(), /和目前設定相同：大安區/);
  assert.match(parse("你好").questions.join(), /條件未變更/);
  assert(parse("想住板橋或中山").questions.length);
});
