import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, ranking, conditions, scenarios } from "../src/model.ts";
const rows = [
  [90, 60, null],
  [70, 100, 100],
];
test("common denominator cutoffs, single metric, no eligible rows", () => {
  const result = compare(rows, [50, 30, 20]);
  assert.equal(result.coverage, 0.8);
  assert.deepEqual(result.normalized, [0.625, 0.375, 0]);
  assert.deepEqual(result.totals, [78.75, 81.25]);
  assert.deepEqual(ranking(result)[1].delta, [-12.5, 15, 0]);
  for (const weights of [
    [50, 29, 21],
    [0, 100, 0],
    [0, 0, 0],
  ]) {
    const r = compare(rows, weights);
    assert.deepEqual(r.totals, [null, null]);
    assert.deepEqual(ranking(r), []);
  }
  assert.equal(compare([], [50, 50]).coverage, 0);
  assert.equal(compare(rows, [50, 29, 21]).coverage, 0.79);
  assert.equal(compare(rows, [0, 100, 0]).coverage, 1);
});
test("all hard conditions and partial metro evidence", () => {
  const partial = { partial: true, d: 501 };
  assert.equal(
    conditions(partial, 500, 21, 20, true, true),
    "超出預算、捷運待確認",
  );
  assert.equal(
    conditions({ ...partial, partial: false }, 500, 0, 20, true, true),
    "待補價格或預算、超出捷運距離",
  );
  assert.equal(conditions(partial, 501, 21, 20, false, true), "");
  const flags = [18, 20, 21, 0].map((n) =>
    conditions(partial, 0, n, 20, true, true),
  );
  assert.deepEqual(flags, ["", "", "超出預算", "待補價格或預算"]);
  assert.equal(conditions(partial, 0, 0, 20, true, false), "");
});
test("sensitivity retains unavailable factors, retests 80%, preserves untouched weights", () => {
  const original = [50, 30, 20, 0];
  const trials = scenarios(
    rows.map((r) => [...r, 40]),
    original,
  );
  assert.equal(trials.length, 6);
  assert.equal(trials.filter((t) => t.status === "失去資格").length, 3);
  assert.equal(trials.at(-1)!.result.coverage, 0.75);
  for (const t of trials) {
    assert.equal(t.weights[3], 0);
    assert.ok(Math.abs(t.weights.reduce((a, b) => a + b) - 100) < 1e-10);
    assert.equal(t.weights[t.axis], original[t.axis] + t.step);
  }
  assert.deepEqual(original, [50, 30, 20, 0]);
});
test("sensitivity distinguishes flips, ties, unchanged, out of range, lost qualification", () => {
  const v = [
    [100, 0],
    [0, 100],
  ];
  for (const [w, s] of [
    [52, "首名翻轉"],
    [55, "同分"],
    [56, "名次維持"],
    [4, "不可行"],
    [5, "失去資格"],
  ] as const)
    assert.equal(scenarios(v, [w, 100 - w])[0].status, s);
  assert.equal(
    ranking(
      compare(
        [
          [1, 2],
          [1, 2.000001],
        ],
        [1, 1],
      ),
    )[0].i,
    1,
  );
});
