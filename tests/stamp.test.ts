import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stamp } from "../src/stamp.ts";

test("source times read the same way everywhere", () => {
  assert.equal(stamp("Thu Dec 24 01:20:00 CST 2026"), "2026-12-24 01:20");
  assert.equal(stamp("Fri Jan  1 09:05:00 CST 2027"), "2027-01-01 09:05");
  assert.equal(stamp("2026-12-22T19:37:29+08:00"), "2026-12-22 19:37");
  assert.equal(stamp("2026-12-22T19:38+08:00"), "2026-12-22 19:38");
  assert.equal(stamp("2026-12-22 19:37:20"), "2026-12-22 19:37");
  assert.equal(stamp("2026-12-22"), "2026-12-22");
  // Other time zones are shown in Taipei time, across midnight too.
  assert.equal(stamp("2026-12-22T17:30:00Z"), "2026-12-23 01:30");
  assert.equal(stamp("2026-12-22T19:38:01.250-05:00"), "2026-12-23 08:38");
});
test("unknown forms are left alone", () => {
  for (const raw of ["", "未記錄", "Thu Foo 24 01:20:00 CST 2026", "115S3"])
    assert.equal(stamp(raw), raw);
  assert.equal(stamp(undefined), "");
});
test("the published files only hold forms that can be shown", () => {
  const shown = /^\d{4}-\d\d-\d\d \d\d:\d\d$/;
  const read = (f: string) => JSON.parse(readFileSync("public/" + f, "utf8"));
  const taipei = read("taipei.json");
  assert.match(stamp(read("parking.json").updated), shown);
  assert.match(stamp(taipei.bikeTime), shown);
  for (const s of Object.values<{ fetched: string }>(taipei.sources))
    assert.match(stamp(s.fetched), shown);
});
