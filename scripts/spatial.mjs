import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const arg = process.argv[2];
const remote = arg?.startsWith("https://");
const baseline = !!arg && !remote;
const server = remote
  ? null
  : await preview({
      build: { outDir: arg || "dist" },
      preview: { host: "127.0.0.1", port: 0 },
    });
const url = remote
  ? arg.replace(/\/?$/, "/")
  : "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser = await chromium.launch({
  channel:
    process.platform === "win32" ? "chrome" : process.env.BROWSER_CHANNEL,
});
const read = (city) =>
  JSON.parse(readFileSync("public/" + city + ".json", "utf8"));
const deployed = async (path) => {
  const ctx = await browser.newContext();
  try {
    const response = await ctx.request.get(url + path, { timeout: 15000 });
    assert(response.ok());
    return await response.json();
  } catch (error) {
    await browser.close();
    throw error;
  } finally {
    await ctx.close();
  }
};
const tp = remote ? await deployed("spatial/index.json") : read("taipei"),
  nt = remote ? await deployed("newtaipei.json") : read("newtaipei");
const params = new URLSearchParams({
  v: tp.revision + "-" + nt.revision,
  model: tp.model,
});
for (const name of [
  "中山站出口1",
  "古亭站出口1",
  "大安森林公園站出口1",
  "松江南京站出口1",
]) {
  const [, x, y] = tp.places.metro.find((p) => p[0] === name);
  params.append("p", ["metro", x, y, name].join("-"));
}
const tile = "**/spatial/taipei/food/**/*.json";
const errors = [];
async function fresh() {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  return p;
}
try {
  console.log("Chrome", browser.version(), params.get("v"), arg || "dist");
  for (const four of [false, true]) {
    for (let round = 0; round < 3; round++) {
      const p = await fresh();
      await p.goto(url + (four ? "#/compare?" + params : ""), {
        waitUntil: "domcontentloaded",
      });
      await p
        .locator(four ? ".score" : ".map")
        .first()
        .waitFor();
      if (four) {
        await p.locator(".ranking").first().waitFor();
        assert.equal(await p.locator(".score").count(), 4);
      } else
        await p
          .locator(".local-counts")
          .filter({ hasText: /餐飲估計/ })
          .waitFor();
      const result = await p.evaluate(async (four) => {
        const tick = () => new Promise((r) => requestAnimationFrame(r));
        await tick();
        await tick();
        const entries = [
          ...performance.getEntriesByType("navigation"),
          ...performance.getEntriesByType("resource"),
        ].filter((e) => new URL(e.name).origin === location.origin);
        const urls = entries
          .filter((e) => e.name.includes("/spatial/taipei/food/"))
          .map((e) => e.name);
        const record = {
          ms: Math.round(performance.now()),
          bytes: entries.reduce((sum, e) => sum + e.encodedBodySize, 0),
          tiles: urls.length,
          unique: new Set(urls).size,
          heap: performance.memory?.usedJSHeapSize,
        };
        const buttons = document.querySelectorAll(
          four ? ".presets button" : ".circletools button",
        );
        const times = [];
        for (let i = 0; i < 46; i++) {
          await tick();
          const start = performance.now();
          buttons[i % 2 === 0 ? 0 : 1].click();
          await tick();
          document.body.getBoundingClientRect();
          if (i >= 6) times.push(performance.now() - start);
        }
        return {
          ...record,
          p95: Number(times.sort((a, b) => a - b)[37].toFixed(2)),
        };
      }, four);
      console.log(JSON.stringify({ four, round, ...result }));
      assert.equal(result.unique, result.tiles);
      if (!baseline) assert(result.tiles > 0 && result.tiles < 36);
      if (!four) assert(result.p95 < 200);
      await p.close();
    }
  }
  if (!baseline) {
    const p = await fresh();
    let fail = true;
    await p.route(tile, (r) => (fail ? r.abort("timedout") : r.continue()));
    await p.goto(url);
    const retry = p.getByRole("button", { name: /餐飲分區載入失敗/ });
    await retry.waitFor();
    assert.match(await p.locator(".local-counts").innerText(), /載入失敗/);
    fail = false;
    await retry.click();
    await p
      .locator(".local-counts")
      .filter({ hasText: /餐飲估計/ })
      .waitFor();
    await retry.waitFor({ state: "hidden" });
    await p.getByRole("button", { name: /圖層 · 底圖不全/ }).click();
    await p.getByText("重試街道底圖").click();
    await p.close();
    const late = await fresh();
    let release;
    const hold = new Promise((r) => {
      release = r;
    });
    await late.route(tile, async (r) => {
      await hold;
      await r.continue();
    });
    await late.goto(url, { waitUntil: "domcontentloaded" });
    await late
      .locator(".local-counts")
      .filter({ hasText: /載入中/ })
      .waitFor();
    const search = late.locator(".picker input");
    await search.fill("板橋站出口1");
    await late.locator(".results button").first().waitFor();
    await search.press("Enter");
    const selected = late.getByText(/新北市板橋區/).first();
    await selected.waitFor();
    release();
    await late.waitForLoadState("networkidle");
    assert(await selected.isVisible());
    assert.match(await late.locator(".m3").innerText(), /涵蓋不足/);
    await late.close();
    console.log(
      "tile timeout → retry, blocked basemap and fast selection passed",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
