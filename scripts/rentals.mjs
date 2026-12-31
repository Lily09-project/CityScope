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
      if (process.env.CAPTURE === "1" && width === 1280) {
        await el(selector)
          .first()
          .evaluate((node) => node.scrollIntoView({ block: "center" }));
        await el(selector)
          .first()
          .screenshot({ path: "docs/screenshots/" + name + ".png" });
      }
    }
    await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
    await page.goto(url);
    if (width < 760) {
      await el(".thumbNav").waitFor();
      const reachable = await el(".thumbNav button").evaluateAll((buttons) =>
        buttons.map((button) => {
          const box = button.getBoundingClientRect();
          return (
            box.height >= 44 &&
            box.bottom <= innerHeight &&
            document.elementFromPoint(
              box.left + box.width / 2,
              box.top + box.height / 2,
            ) === button
          );
        }),
      );
      assert.deepEqual(reachable, [true, true, true, true]);
    }

    await click("#ruler");
    const map = await el(".map").boundingBox();
    for (const r of [0.28, 0.72])
      await page.mouse.click(map.x + map.width * r, map.y + map.height * 0.42);
    assert.match(await el(".boxSearch").innerText(), /直線/);
    await click("#ruler");
    await click(".mapbar button");
    await el("#walkArea").selectOption("15");
    await el("#walkResult")
      .filter({ hasText: /分鐘內/ })
      .waitFor();
    await page.keyboard.press("Escape");
    if (width < 760) await click(".thumbNav button:nth-child(3)");
    else await click("#rentals summary");
    await click(".saveRental");
    assert.match(await el(".rentals [role=status]").innerText(), /名稱/);
    const fill = async (name, rent) => {
      for (const [i, v] of [name, rent, "12.5", "20", "1000"].entries())
        await el(".rentals fieldset input").nth(i).fill(v);
      await el(".rentals fieldset select").selectOption("4");
      await el(".rentals fieldset input[type=checkbox]").first().check();
      await el(".rentals textarea").first().fill("採光好");
    };
    await fill("春日公寓", "15000");
    await el(".rentals input[type=file]").setInputFiles(
      "docs/screenshots/decision.png",
    );
    await el(".rentals fieldset img").waitFor();
    await click(".saveRental");
    await fill("河畔雅房", "18000");
    await click(".saveRental");
    await page.reload();
    await click(".rentals summary");
    await el(".rentalReport article img").waitFor();
    await el(".rentalReport input").first().fill("18000");
    await el(".rentalReport input").last().fill("5000");
    assert.match(
      await el(".rentalReport article").first().innerText(),
      /-19000/,
    );
    assert.equal(await el(".rentalReport article").count(), 2);
    await click(".rentalReport article button:nth-child(2)");
    await click(".rentals fieldset div button");
    await click(".saveRental");
    assert.equal(await el(".rentalReport img").count(), 0);
    await check("rentals", ".rentalReport article");
    await click(".rentalReport article button:first-child");
    assert(!decodeURIComponent(page.url()).includes("春日公寓"));
    page.once("dialog", (d) => d.accept());
    await click(".rentalReport article button:last-child");
    assert.equal(await el(".rentalReport article").count(), 1);

    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
