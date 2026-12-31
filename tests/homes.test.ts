import test from "node:test";
import assert from "node:assert/strict";
import { blank, readHomes, evaluate, validateHome } from "../src/homes.ts";
const h = {
  ...blank(),
  id: "home",
  name: "近車站",
  rent: "15000",
  size: "12.5",
  minutes: "20",
  fare: "1000",
  quality: "4",
};
test("rent per ping, quality and first year difference", () => {
  assert.deepEqual(evaluate(h, "18000", "5000"), {
    score: 77,
    per: 1200,
    annual: 192000,
    diff: -19000,
  });
  assert.equal(evaluate(h, "", "0").diff, null);
  assert(evaluate({ ...h, minutes: "10" }, "", "").score > 77);
});
test("reject incomplete and corrupt home records", () => {
  assert(validateHome(blank()).length >= 5);
  assert.deepEqual(readHomes(JSON.stringify([h])), [h]);
  for (const data of [
    [h, h],
    [{ ...h, size: "0" }],
    [{ ...h, photos: ["https://test"] }],
    [{ ...h, minutes: "-1" }],
  ])
    assert.throws(() => readHomes(JSON.stringify(data)));
});
