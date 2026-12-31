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

    await click(".mapbar button");
    await el(".layerBox select").first().selectOption("night");
    assert.equal(await el(".map").getAttribute("data-tone"), "night");
    await page.keyboard.press("Escape");
    if (width < 760) {
      await el(".panelSize input").focus();
      await page.keyboard.press("ArrowRight");
      assert.equal(await el(".panelSize input").inputValue(), "59");
    }
    await click(".shortlist>button");
    await click(".visits summary");
    await click(".rating summary");
    for (const [i, v] of ["15000", "20", "1000"].entries())
      await el(".rating input").nth(i).fill(v);
    await el(".rating select").first().selectOption("5");
    await el(".rating input[type=datetime-local]").fill("2027-02-11T15:20");
    await click(".homeBoard summary");
    for (const [i, v] of [
      "20000",
      "30",
      "",
      "42000",
      "600",
      "7000",
      "500",
    ].entries())
      await el(".homeBoard input:not([type=checkbox])").nth(i).fill(v);
    assert.match(await el(".homeBoard").innerText(), /結餘 17900/);
    assert.match(await el(".homeBoard").innerText(), /15:20/);
    await check("decision", ".homeBoard article");
    await click(".homeBackup summary");
    const download = page.waitForEvent("download");
    await click(".homeBackup button:nth-of-type(2)");
    const file = await (await download).path();
    await el(".rating input").first().fill("20");
    page.once("dialog", (d) => d.accept());
    await el(".homeBackup input").setInputFiles(file);
    await el(".homeBackup [role=status]")
      .filter({ hasText: "已還原" })
      .waitFor();
    await click(".visits summary");
    await click(".rating summary");
    assert.equal(await el(".rating input").first().inputValue(), "15000");
    await page.goto(url + "#/commute");
    await page.getByLabel("時間圖層").selectOption("15");
    assert.equal(await page.getByLabel("時間圖層").inputValue(), "15");

    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
