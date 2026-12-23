import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({
  preview: { host: "127.0.0.1", port: 0, open: false },
});
const browser = await chromium.launch({
  channel:
    process.platform === "win32" ? "chrome" : process.env.BROWSER_CHANNEL,
});
try {
  const page = await browser.newPage({ hasTouch: true });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(4500);
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    route.abort(),
  );
  await page.goto("http://127.0.0.1:" + server.httpServer.address().port);
  const view = page.locator(".viewbar button");
  const map = page.locator(".map");
  const info = page.locator("#info-panel");
  const layers = page.locator(".mapbar button");
  await map.waitFor();
  await layers.click();
  await page.locator(".layerBox input").first().uncheck();
  await page.keyboard.press("Escape");
  assert(await layers.evaluate((el) => el === document.activeElement));
  for (const width of [320, 375, 430, 600, 760, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 500 ? 667 : 900 });
    for (const mode of [1, 2, 0]) {
      await view.nth(mode).tap();
      assert.equal(await view.nth(mode).getAttribute("aria-pressed"), "true");
      assert.equal(await map.isVisible(), mode !== 2);
      assert.equal(await info.isVisible(), mode !== 1);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "overflow " + width,
      );
      if (mode !== 2) {
        await page.waitForFunction(() => {
          const pin = document
            .querySelector(".pin.active")
            ?.getBoundingClientRect();
          const rect = document.querySelector(".map").getBoundingClientRect();
          return (
            pin &&
            Math.abs(pin.left + 17 - rect.left - rect.width / 2) < 3 &&
            Math.abs(pin.top + 40 - rect.top - rect.height / 2) < 3
          );
        });
      }
    }
    console.log(width, "passed");
  }
  await layers.click();
  assert.equal(
    await page.locator(".layerBox input").first().isChecked(),
    false,
  );
  await page.keyboard.press("Escape");
  await page.locator(".pin").nth(1).press("Enter");
  await page.waitForSelector(".switcher>div:nth-child(2).chosen");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
