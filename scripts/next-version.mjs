import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";
import { rankPair, timeMargin } from "../src/commuting.ts";

const read = (name) =>
  JSON.parse(readFileSync("public/" + name + ".json", "utf8"));
for (const [name, areas, kinds] of [
  ["facilities", 41, ["醫院", "超市", "便利商店"]],
  ["newtaipei-osm", 29, ["捷運出入口", "公園", "餐飲"]],
]) {
  const { version, rows } = read(name);
  assert(Number.isFinite(Date.parse(version)));
  assert.equal(new Set(rows.map((r) => r[4])).size, areas);
  assert.equal(new Set(rows.map((r) => r[5])).size, rows.length);
  for (const kind of kinds) assert(rows.some((r) => r[0] === kind));
}
const route = (seconds, estimated = false) => ({ seconds, estimated });
assert.equal(timeMargin(route(599), 10), 1);
assert.equal(timeMargin(route(600), 10), 0);
assert.equal(timeMargin(route(601), 10), -1);
assert.equal(timeMargin(route(599, true), 10), null);
assert.equal(timeMargin("缺路網", 10), null);
assert.deepEqual(
  rankPair(
    [
      [route(300), route(900)],
      [route(600), route(600)],
      [route(600), route(500)],
      [route(61), route(61, true)],
      [route(61), "缺路網"],
      [route(900), route(601)],
    ],
    [{ limit: 15 }, { limit: 10 }],
  ).map((r) => r.i),
  [2, 1],
);

const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const base = "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === "win32" ? "chrome" : undefined),
});
try {
  for (const width of [1440, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    let attempts = 0;
    await page.route("**/newtaipei-osm.json", (r) =>
      ++attempts === 1 ? r.abort() : r.continue(),
    );
    await page.goto(base + "#/areas");
    const district = page.getByLabel("行政區", { exact: true });
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll("option")).some(
        (o) => o.value === "板橋區",
      ),
    );
    await district.selectOption("板橋區");
    await page.getByRole("button", { name: "重試新北補充點位" }).click();
    const extra = page.getByRole("region", { name: "新北補充點位" });
    for (const name of ["捷運出入口", "公園", "餐飲"]) {
      await extra.getByLabel("補充點位類別").selectOption(name);
      assert.match(await extra.getByRole("status").innerText(), /找到 [1-9]/);
    }
    await page.getByLabel("篩選名稱").fill("zqx-inexistent");
    assert.match(await extra.getByRole("status").innerText(), /沒有符合/);
    await page.getByLabel("篩選名稱").clear();
    await extra.locator(".areas button").first().click();
    await page.waitForURL("**/#/");
    await page.goto(base + "#/living");
    for (const kind of ["醫院", "超市", "便利商店"])
      await page.getByLabel("設施類別").selectOption(kind);
    assert.match(await page.locator(".living").innerText(), /ODbL/);
    await page.goto(base + "#/commute");
    const toggle = page.getByRole("button", { name: "雙人通勤選址" });
    await toggle.click();
    await page.getByLabel("目的地 第一人").selectOption({ index: 0 });
    await page.getByLabel("目的地 第二人").selectOption({ index: 1 });
    const result = page.locator(".tripTable");
    assert.match(await result.locator("ol").innerText(), /較久一程/);
    assert(
      (await result.locator(".commuteCandidate .commuteBar").count()) >= 2,
    );
    assert.match(
      await result.locator(".commuteCandidate").first().innerText(),
      /多花|時間相同|時間差待確認/,
    );
    assert.match(
      await page
        .locator(".journeyMap .tripPin")
        .allTextContents()
        .then((labels) => labels.join(" ")),
      /A/,
    );
    const filtered = page.getByRole("checkbox", {
      name: "只看兩人都符合的住所",
    });
    const margins = result.locator(".tripMargin");
    assert.match((await margins.allTextContents()).join(" "), /還有/);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await filtered.check();
    assert.equal(
      await result.locator(".commuteCandidate").count(),
      await result.locator("ol li").count(),
    );
    await page.getByLabel("第一人上限分鐘").fill("1");
    await page.getByLabel("第二人上限分鐘").fill("1");
    assert.equal(await result.locator(".commuteCandidate").count(), 0);
    assert.equal(await page.locator(".journeyMap").isVisible(), false);
    assert.match(await result.getByRole("status").innerText(), /顯示 0／2/);
    await filtered.uncheck();
    assert.equal(await result.locator(".commuteCandidate").count(), 2);
    assert.match(await result.innerText(), /超時/);
    assert.match((await margins.allTextContents()).join(" "), /超出/);
    await toggle.click();
    await result.getByRole("heading", { name: "每週通勤比較" }).waitFor();
    assert.equal(await margins.count(), 0);
    await page.goto(base + "#/recommend");
    await page.getByText("理想住所配對", { exact: true }).click();
    await page.getByLabel("最看重什麼？").selectOption("公園");
    await page.getByLabel("也希望附近有什麼？").selectOption("圖書館");
    await page.getByRole("button", { name: "套用住所偏好" }).click();
    await page.getByRole("button", { name: "確認選址" }).click();
    await page.getByRole("heading", { name: /候選清單/ }).waitFor();
    assert.match(await page.locator(".recList").innerText(), /大安區/);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    await page.close();
    console.log(
      width,
      "New Taipei supplement, facilities and dual commute passed",
    );
  }
} finally {
  await browser.close();
  await server.close();
}
