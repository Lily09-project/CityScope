import { chromium, firefox } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const server = process.argv[2]
  ? null
  : await preview({
      build: { outDir: process.env.TREND_DIST || "dist" },
      preview: { host: "127.0.0.1", port: 0 },
    });
const base =
  process.argv[2] ||
  "http://127.0.0.1:" + server.httpServer.address().port + "/";
const channel =
  process.env.BROWSER_CHANNEL ||
  (process.platform === "win32" ? "chrome" : undefined);
const browser =
  channel === "firefox"
    ? await firefox.launch()
    : await chromium.launch({ channel });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1040 },
  });
  page.setDefaultTimeout(13000);
  const errors = [],
    requests = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => requests.push(r.url()));
  const locate = (s) => page.locator(s);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto(base + "#/trends");
  await locate(".tr-stats").waitFor();
  assert.equal(requests.filter((r) => /trends\/[a-z]-/.test(r)).length, 1);
  for (const width of [1440, 1280, 1024, 900, 768, 540, 414, 375, 320]) {
    await page.setViewportSize({ width, height: 1040 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "overflow " + width,
    );
    if (process.env.CAPTURE && [1440, 768, 375].includes(width))
      await page.screenshot({
        path: process.env.CAPTURE + "/trends-" + width + ".png",
        animations: "disabled",
        fullPage: true,
      });
  }
  await locate(".tr-panel button").first().click();
  for (const [city, n] of [
    ["新北市", 29],
    ["桃園市", 13],
    ["臺中市", 29],
    ["臺南市", 37],
    ["高雄市", 38],
    ...Object.values(
      JSON.parse(await readFile("public/trends/index.json", "utf8")).cities,
    )
      .slice(6)
      .map((v) => [v.city, v.zones]),
    ["臺北市", 12],
  ]) {
    await click(city);
    await locate(".tr-grid h2").first().filter({ hasText: city }).waitFor();
    assert.equal(await locate(".tr-map path").count(), n);
    if (["新北市", "桃園市"].includes(city))
      await locate(".tr-panel button").first().click();
    if (city === "臺中市") {
      assert.equal(await locate(".tr-panel button").first().isDisabled(), true);
      const pending = page.waitForEvent("download");
      await click("下載比較 CSV");
      const csv = await readFile(await (await pending).path(), "utf8");
      assert.match(csv, /臺中市西屯區/);
      assert.match(csv, /臺北市大安區/);
      assert.doesNotMatch(csv, /地址|姓名/);
      assert.equal(
        await locate(".tr-scroll").nth(1).locator("tbody tr").count(),
        48,
      );
    }
  }
  await page.getByLabel("交易類別").selectOption("買賣");
  await page.getByLabel("成交屋齡").selectOption("30年以上");
  await page.getByLabel("起季").selectOption({ index: 11 });
  assert.equal(
    await locate(".tr-scroll").nth(1).locator("tbody tr").count(),
    3,
  );
  await page.route(
    "**/trends/f-*.json",
    (route) => route.fulfill({ body: "{}" }),
    { times: 1 },
  );
  await click("新北市");
  await locate(".tr-page [role=alert]").waitFor();
  assert.equal(await locate(".tr-stats").count(), 0);
  await click("重試並更新資料");
  await locate(".tr-stats").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "22 cities, 368 districts, 9 widths, 4-way CSV, mismatched shard and retry passed",
    browser.version(),
  );
} finally {
  await browser.close();
  await server?.close();
}
