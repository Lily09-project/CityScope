import { chromium } from "playwright";
import { preview } from "vite";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const project = "CityScope";
const server = process.argv[2]
  ? null
  : await preview({
      base: "/" + project + "/",
      preview: { port: 0, host: "127.0.0.1", open: false },
    });
const url =
  process.argv[2] ||
  "http://127.0.0.1:" + server.httpServer.address().port + "/" + project + "/";
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "chrome" : process.env.BROWSER_CHANNEL,
});
const errors = [];
mkdirSync(".local", { recursive: true });
const captures = process.env.CAPTURE === "1";
if (captures) mkdirSync("docs/screenshots", { recursive: true });
try {
  for (const [name, width, height] of [
    ["desktop", 1440, 900],
    ["mobile", 390, 844],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: width < 500,
      hasTouch: width < 500,
    });
    page.on("pageerror", (e) => {
      errors.push(String(e));
      console.log(e.message);
    });
    page.setDefaultTimeout(12000);
    await page.goto(url, { waitUntil: "domcontentloaded" });
    async function capture() {
      await page.waitForTimeout(900);
      const dest = captures ? "docs/screenshots" : ".local";
      await page.screenshot({ path: dest + "/" + name + ".png" });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "horizontal overflow",
      );
    }
    await page.locator(".metric").first().waitFor();
    await capture();
    console.log(await page.locator(".metric").allTextContents());
    await page.locator(".picker input").fill("台北車站");
    await page.locator(".results button").first().click();
    await page.locator(".cta").click();
    await page.locator(".score").nth(2).waitFor();
    await page.getByText("綠地", { exact: true }).click();
    await page.locator(".settings select").first().selectOption({ index: 1 });
    const prices = page.locator("input[type=number]");
    for (let i = 1; i <= 3; i++) await prices.nth(i).fill("20000");
    assert(
      !(await page.locator(".score b").first().innerText()).includes("待補"),
    );
    await page.locator("nav a").nth(2).click();
    await page.locator(".areas button").first().waitFor();
    await page.locator("nav a").nth(3).click();
    await page.reload();
    await page.locator(".docs").waitFor();
    console.log(name, "passed");
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
