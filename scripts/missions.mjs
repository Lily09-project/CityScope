import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import { createRequire } from "node:module";
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url = "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser = await chromium.launch({
  channel:
    process.platform === "win32" ? "chrome" : process.env.BROWSER_CHANNEL,
});
try {
  for (const width of [1280, 375, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      colorScheme: width === 320 ? "dark" : "light",
    });
    page.setDefaultTimeout(18000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const el = (s) => page.locator(s),
      click = async (s) => el(s).first().click();
    async function check(name, selector) {
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        name + " overflow " + width,
      );
      await page.addScriptTag({
        path: createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
      });
      const issues = await page.evaluate(async () =>
        (await axe.run()).violations.map((x) => [
          x.id,
          x.nodes.slice(0, 2).map((n) => n.target),
        ]),
      );
      if (issues.length) errors.push([name, ...issues]);
      if (process.env.CAPTURE === "1" && width === 375)
        await el(selector)
          .first()
          .screenshot({ path: "docs/screenshots/" + name + ".png" });
    }
    await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
    await page.goto(url);
    await click(".nearbyPair summary");
    await el(".nearbyPair svg").nth(1).waitFor();
    assert((await el(".nearbyPair svg").first().boundingBox()).height > 90);
    await check("nearby-pair", ".nearbyPair > div");
    await click(".boxSearch>button");
    const rect = await el(".map").boundingBox();
    await page.mouse.click(
      rect.x + rect.width * 0.22,
      rect.y + rect.height * 0.35,
    );
    await page.mouse.click(
      rect.x + rect.width * 0.78,
      rect.y + rect.height * 0.65,
    );
    await el(".boxSearch b").waitFor();
    await click(".boxSearch>button");
    await click(".boxSearch>button");
    await click(".boxSearch div button");
    await el(".boxSearch div button").first().waitFor();
    await click(".boxSearch>button");
    await page.getByRole("button", { name: "縮小", exact: true }).click();
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: "縮小", exact: true }).click();
    await el(".facilityCluster").first().waitFor({ state: "attached" });
    await click(".shortlist>button");
    if (width < 760) await click(".quickPlaces button:nth-child(2)");
    else await click(".switcher>div:nth-child(2) button");
    await click(".shortlist>button");
    await click(".visits summary");
    await el(".visitCard textarea").first().fill("採光充足");
    await el(".visitCard select").first().selectOption("已看");
    await page.reload();
    await click(".visits summary");
    assert.equal(
      await el(".visitCard textarea").first().inputValue(),
      "採光充足",
    );
    assert.equal(await el(".visitCard select").first().inputValue(), "已看");
    await el(".visitRoute").waitFor();
    await check("visits", ".visitCard");
    page.once("dialog", (d) => d.dismiss());
    await click(".shortlist>button");
    assert.equal(await el(".visitCard").count(), 2);
    await page.goto(url + "#/commute");
    await page.getByRole("button", { name: "雙人通勤選址" }).click();
    await page.getByLabel("目的地 第一人").selectOption({ index: 0 });
    await page.getByLabel("目的地 第二人").selectOption({ index: 1 });
    await click(".familyPlan summary");
    await page.getByLabel("就學地點").selectOption({ index: 0 });
    await el(".familyPlan li").first().waitFor();
    await click(".tripBudget > summary");
    await page.getByLabel("第一人回程時段").selectOption("2");
    await click(".backLeg summary");
    await el(".backLeg .tripDetail").first().waitFor();
    await check("family-routes", ".familyPlan");
    await page.getByRole("button", { name: /載入收藏住所/ }).click();
    await page
      .getByRole("button", { name: "儲存月費與通勤至收藏" })
      .first()
      .click();
    assert(!decodeURIComponent(page.url()).includes("採光"));
    await page.goto(url);
    await click(".visits summary");
    assert.match(await el(".visitCard").first().innerText(), /月租加交通/);
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
