import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
// Phone layout: reachable navigation, short lists and tables that work by keyboard.
const server = process.argv[2]
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url =
  process.argv[2] ||
  "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === "win32" ? "chrome" : undefined),
});
const errors = [];
try {
  for (const width of [320, 375, 430, 760]) {
    const page = await browser.newPage({ viewport: { width, height: 812 } });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.locator(".metric").first().waitFor();
    for (let i = 0; i < 8; i++) {
      const link = page.locator("header nav a").nth(i);
      await link.click();
      await page.waitForFunction(
        (n) => document.querySelectorAll("header nav a")[n]?.matches(".here"),
        i,
      );
      const seen = await page.evaluate(() => {
        const box = document
          .querySelector("header nav .here")
          .getBoundingClientRect();
        return {
          left: box.left,
          right: innerWidth - box.right,
          small: [...document.querySelectorAll("header nav a")].filter(
            (a) => a.offsetWidth < 44 || a.offsetHeight < 44,
          ).length,
          font: parseFloat(
            getComputedStyle(document.querySelector("header nav a")).fontSize,
          ),
          over: document.documentElement.scrollWidth - innerWidth,
        };
      });
      assert(seen.left >= 0 && seen.right >= 0, width + " tab " + i);
      assert.equal(seen.small, 0, width + " tab size");
      assert(seen.font >= 14, width + " tab " + i + " font " + seen.font);
      assert(seen.over <= 1, width + " tab " + i + " overflow");
    }
    await page.goto(url + "#/areas");
    const rows = page.locator(".areas button");
    await rows.first().waitFor();
    assert.equal(await rows.count(), 24);
    assert(
      (await page.evaluate(() => document.documentElement.scrollHeight)) <
        812 * 2.5,
    );
    await page.getByRole("button", { name: /^再顯示 24 處/ }).click();
    assert.equal(await rows.count(), 48);
    assert(await rows.nth(24).evaluate((e) => e === document.activeElement));
    await page.getByLabel("篩選名稱").fill("台電大樓");
    assert.equal(await page.getByRole("button", { name: /再顯示/ }).count(), 0);
    for (const name of await rows.allInnerTexts())
      assert.match(name, /台電大樓/);
    await page.getByLabel("篩選名稱").fill("沒有這個地方");
    await page.getByText("沒有符合的地點，請換個名稱或類型。").waitFor();
    await page.getByLabel("篩選名稱").fill("");
    // 瑞芳區 has no metro, so the list opens on the bike stations.
    await page.getByLabel("行政區").selectOption("瑞芳區");
    assert.equal(
      await page.locator('[aria-label="地點類型"] [aria-pressed=true]').count(),
      1,
    );
    assert((await rows.count()) > 0);
    await page.getByRole("button", { name: "500 m 格網" }).click();
    await page.getByText("可能落在山地或河川").waitFor();
    assert.match(await rows.first().innerText(), /探索格/);
    await page.close();
    console.log(width, "passed");
  }
  const page = await browser.newPage({ viewport: { width: 320, height: 812 } });
  await page.goto(url + "#/compare");
  const table = page.getByRole("region", { name: "原始值與加權貢獻" });
  await table.waitFor();
  await table.focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  const { left, wide } = await table.evaluate((e) => ({
    left: e.scrollLeft,
    wide: e.scrollWidth > e.clientWidth,
  }));
  assert.equal(left > 0, wide);
  console.log("Table scrolls by keyboard", { left, wide });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
